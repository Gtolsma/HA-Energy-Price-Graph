"""Tests for the setup form and the options menu."""

from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
import pytest
import voluptuous as vol

from custom_components.energy_price_graph.config_flow import STEP_SCHEMAS
from custom_components.energy_price_graph.const import (
    DEFAULT_OPTIONS,
    DOMAIN,
    SECTIONS,
    STEP_CHECK,
)

from .common import save_grid


async def _entry(hass: HomeAssistant) -> config_entries.ConfigEntry:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    await hass.async_block_till_done()
    return result["result"]


def _values(step: str, **options) -> dict:
    """Input for one step: the defaults of that step with some changed."""
    merged = {**DEFAULT_OPTIONS, **options}
    return {k: merged[k] for k in SECTIONS[step] if k in merged}


def _suggested(result) -> dict:
    """Suggested (pre-filled) values of a form."""
    out = {}
    for key in result["data_schema"].schema:
        suggested = (key.description or {}).get("suggested_value")
        if suggested is not None:
            out[str(key)] = suggested
    return out


async def _open(hass: HomeAssistant, entry, step: str):
    """Open the options menu and choose a step."""
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU
    return await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": step}
    )


async def test_setup_form_has_no_fields(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "user"
    assert result["data_schema"] is None

    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Energy Price Graph"
    assert result["data"] == {}
    # All defaults are stored, so the frontend gets a complete set.
    assert result["result"].options == DEFAULT_OPTIONS


async def test_options_start_with_a_menu(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU
    assert result["step_id"] == "init"
    # Every step is there, in the order of SECTIONS, with the check last.
    assert result["menu_options"] == [*SECTIONS, STEP_CHECK]


@pytest.mark.parametrize("step", list(SECTIONS))
async def test_step_is_prefilled_with_the_defaults(
    hass: HomeAssistant, step: str
) -> None:
    entry = await _entry(hass)
    result = await _open(hass, entry, step)
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == step
    assert [str(k) for k in result["data_schema"].schema] == SECTIONS[step]
    assert _suggested(result) == _values(step)


async def test_step_shows_the_saved_options(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    hass.config_entries.async_update_entry(
        entry,
        options={**DEFAULT_OPTIONS, "cheapest_hours": 4, "title": "Stroom"},
    )
    assert _suggested(await _open(hass, entry, "markers"))["cheapest_hours"] == 4
    assert _suggested(await _open(hass, entry, "advanced"))["title"] == "Stroom"


async def test_a_step_only_changes_its_own_options(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    hass.config_entries.async_update_entry(
        entry, options={**DEFAULT_OPTIONS, "title": "Stroom", "show_gas": False}
    )
    result = await _open(hass, entry, "markers")
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], _values("markers", cheapest_hours=3, block_hours=2)
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {
        **DEFAULT_OPTIONS,
        "title": "Stroom",
        "show_gas": False,
        "cheapest_hours": 3,
        "block_hours": 2,
    }


async def test_an_emptied_field_is_removed(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    hass.config_entries.async_update_entry(
        entry,
        options={**DEFAULT_OPTIONS, "title": "Stroom", "import_name": "Inkoop"},
    )
    result = await _open(hass, entry, "advanced")
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"import_name": "Inkoop"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert "title" not in entry.options
    assert entry.options["import_name"] == "Inkoop"


async def test_invalid_input_keeps_what_was_entered(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    result = await _open(hass, entry, "graph")
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], _values("graph", views=[], minmax=True)
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "no_views"}
    # The form is shown again with the values just entered, not the saved ones.
    assert _suggested(result)["minmax"] is True
    # Nothing was saved.
    assert entry.options == DEFAULT_OPTIONS


async def test_gas_needs_a_tab_unless_it_is_off(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    result = await _open(hass, entry, "gas")
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], _values("gas", gas_views=[])
    )
    assert result["errors"] == {"base": "no_gas_views"}
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], _values("gas", show_gas=False, gas_views=[])
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options["show_gas"] is False


async def test_sliders_are_stored_as_whole_numbers(hass: HomeAssistant) -> None:
    entry = await _entry(hass)
    result = await _open(hass, entry, "markers")
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        _values("markers", cheapest_hours=3.0, expensive_hours=2.0),
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    for key, value in (("cheapest_hours", 3), ("expensive_hours", 2)):
        assert entry.options[key] == value
        assert isinstance(entry.options[key], int)


@pytest.mark.parametrize(
    ("step", "key", "value"),
    [
        ("markers", "cheapest_hours", 13),
        ("markers", "expensive_hours", -1),
        ("current", "price_color_threshold", 0),
        ("graph", "period", "week"),
        ("graph", "line_style", "dotted"),
        ("graph", "views", ["energy"]),
    ],
)
def test_schema_rejects_out_of_range_values(step: str, key: str, value) -> None:
    with pytest.raises(vol.Invalid):
        STEP_SCHEMAS[step](_values(step, **{key: value}))


def test_schemas_accept_the_defaults() -> None:
    merged = {}
    for step, schema in STEP_SCHEMAS.items():
        merged.update(schema(_values(step)))
    assert merged == DEFAULT_OPTIONS


def test_every_option_is_in_exactly_one_step() -> None:
    keys = [k for section in SECTIONS.values() for k in section]
    assert len(keys) == len(set(keys))
    assert set(DEFAULT_OPTIONS) <= set(keys)
    assert set(STEP_SCHEMAS) == set(SECTIONS)
    for name, schema in STEP_SCHEMAS.items():
        assert [str(k) for k in schema.schema] == SECTIONS[name]


async def test_check_shows_what_was_found(hass: HomeAssistant) -> None:
    await save_grid(hass, entity_energy_price="sensor.price")
    hass.states.async_set("sensor.price", "0.25")
    entry = await _entry(hass)
    result = await _open(hass, entry, STEP_CHECK)
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == STEP_CHECK
    found = result["description_placeholders"]
    assert found["import_sensor"] == "✓ sensor.price"
    assert found["export_sensor"] == "—"
    assert found["gas_sensor"] == "—"
    assert found["frontend"] == "—"
    # Continuing goes back to the menu; nothing is saved.
    result = await hass.config_entries.options.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.MENU
    assert entry.options == DEFAULT_OPTIONS


async def test_check_marks_a_sensor_without_a_value(hass: HomeAssistant) -> None:
    await save_grid(hass, entity_energy_price="sensor.price")
    hass.states.async_set("sensor.price", "unavailable")
    entry = await _entry(hass)
    result = await _open(hass, entry, STEP_CHECK)
    assert result["description_placeholders"]["import_sensor"] == "✗ sensor.price"
