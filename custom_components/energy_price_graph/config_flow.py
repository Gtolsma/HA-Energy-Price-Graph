"""Config flow for Energy Price Graph."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import (
    BooleanSelector,
    EntitySelector,
    EntitySelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
)
import voluptuous as vol

from .check import async_check
from .const import (
    CONF_BLOCK_HOURS,
    CONF_CHEAPEST_HOURS,
    CONF_EXPENSIVE_HOURS,
    CONF_EXPORT_ENTITY,
    CONF_EXPORT_NAME,
    CONF_EXPORT_SURCHARGE,
    CONF_FORECAST_ATTRIBUTE,
    CONF_FORECAST_AUTO,
    CONF_FORECAST_EXPORT_ENTITY,
    CONF_FORECAST_GAS_ENTITY,
    CONF_FORECAST_IMPORT_ENTITY,
    CONF_FORECAST_VALUE_KEY,
    CONF_GAS_CHEAPEST_HOURS,
    CONF_GAS_ENTITY,
    CONF_GAS_EXPENSIVE_HOURS,
    CONF_GAS_VIEWS,
    CONF_HIGHLIGHT_NEGATIVE,
    CONF_IMPORT_ENTITY,
    CONF_IMPORT_NAME,
    CONF_IMPORT_SURCHARGE,
    CONF_LINE_STYLE,
    CONF_MINMAX,
    CONF_PERIOD,
    CONF_PRICE_COLOR_THRESHOLD,
    CONF_SHOW_AVERAGE,
    CONF_SHOW_AVERAGE_LINE,
    CONF_SHOW_COMPARE,
    CONF_SHOW_CURRENT,
    CONF_SHOW_EXPORT,
    CONF_SHOW_GAS,
    CONF_SHOW_HOURS_CARD,
    CONF_SHOW_NOW_LINE,
    CONF_SHOW_PRICE_COLORS,
    CONF_SHOW_SAVINGS,
    CONF_SHOW_TIMING,
    CONF_SHOW_WATER,
    CONF_TITLE,
    CONF_VIEWS,
    DEFAULT_OPTIONS,
    DOMAIN,
    GAS_VIEWS,
    LINE_STYLES,
    PERIODS,
    SECTION_ADVANCED,
    SECTION_AVERAGE,
    SECTION_CURRENT,
    SECTION_FORECAST,
    SECTION_GAS,
    SECTION_GRAPH,
    SECTION_MARKERS,
    SECTION_WATER,
    SECTIONS,
    STEP_CHECK,
    VIEWS,
)

SENSOR = EntitySelector(EntitySelectorConfig(domain="sensor"))
HOURS = vol.All(
    NumberSelector(
        NumberSelectorConfig(min=0, max=12, step=1, mode=NumberSelectorMode.SLIDER)
    ),
    vol.Coerce(int),
)
SURCHARGE = NumberSelector(
    NumberSelectorConfig(min=-10, max=10, step="any", mode=NumberSelectorMode.BOX)
)


def _select(options: list[str], key: str, *, multiple: bool = False) -> SelectSelector:
    return SelectSelector(
        SelectSelectorConfig(
            options=options,
            translation_key=key,
            multiple=multiple,
            mode=SelectSelectorMode.LIST if multiple else SelectSelectorMode.DROPDOWN,
        )
    )


STEP_SCHEMAS: dict[str, vol.Schema] = {
    SECTION_GRAPH: vol.Schema(
        {
            vol.Required(CONF_PERIOD): _select(PERIODS, CONF_PERIOD),
            vol.Required(CONF_LINE_STYLE): _select(LINE_STYLES, CONF_LINE_STYLE),
            vol.Required(CONF_VIEWS): _select(VIEWS, CONF_VIEWS, multiple=True),
            vol.Required(CONF_SHOW_EXPORT): BooleanSelector(),
            vol.Required(CONF_MINMAX): BooleanSelector(),
            vol.Required(CONF_SHOW_COMPARE): BooleanSelector(),
        }
    ),
    SECTION_MARKERS: vol.Schema(
        {
            vol.Required(CONF_SHOW_NOW_LINE): BooleanSelector(),
            vol.Required(CONF_SHOW_AVERAGE_LINE): BooleanSelector(),
            vol.Required(CONF_CHEAPEST_HOURS): HOURS,
            vol.Required(CONF_EXPENSIVE_HOURS): HOURS,
            vol.Required(CONF_SHOW_HOURS_CARD): BooleanSelector(),
            vol.Required(CONF_BLOCK_HOURS): HOURS,
            vol.Required(CONF_HIGHLIGHT_NEGATIVE): BooleanSelector(),
        }
    ),
    SECTION_CURRENT: vol.Schema(
        {
            vol.Required(CONF_SHOW_CURRENT): BooleanSelector(),
            vol.Required(CONF_SHOW_PRICE_COLORS): BooleanSelector(),
            vol.Required(CONF_PRICE_COLOR_THRESHOLD): vol.All(
                NumberSelector(
                    NumberSelectorConfig(
                        min=1,
                        max=50,
                        step=1,
                        unit_of_measurement="%",
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Coerce(int),
            ),
        }
    ),
    SECTION_AVERAGE: vol.Schema(
        {
            vol.Required(CONF_SHOW_AVERAGE): BooleanSelector(),
            vol.Required(CONF_SHOW_SAVINGS): BooleanSelector(),
            vol.Required(CONF_SHOW_TIMING): BooleanSelector(),
            vol.Required(CONF_IMPORT_SURCHARGE): SURCHARGE,
            vol.Required(CONF_EXPORT_SURCHARGE): SURCHARGE,
        }
    ),
    SECTION_GAS: vol.Schema(
        {
            vol.Required(CONF_SHOW_GAS): BooleanSelector(),
            vol.Required(CONF_GAS_VIEWS): _select(
                GAS_VIEWS, CONF_GAS_VIEWS, multiple=True
            ),
            vol.Required(CONF_GAS_CHEAPEST_HOURS): HOURS,
            vol.Required(CONF_GAS_EXPENSIVE_HOURS): HOURS,
        }
    ),
    SECTION_WATER: vol.Schema({vol.Required(CONF_SHOW_WATER): BooleanSelector()}),
    SECTION_FORECAST: vol.Schema(
        {
            vol.Required(CONF_FORECAST_AUTO): BooleanSelector(),
            vol.Optional(CONF_FORECAST_IMPORT_ENTITY): SENSOR,
            vol.Optional(CONF_FORECAST_EXPORT_ENTITY): SENSOR,
            vol.Optional(CONF_FORECAST_GAS_ENTITY): SENSOR,
            vol.Optional(CONF_FORECAST_ATTRIBUTE): TextSelector(),
            vol.Optional(CONF_FORECAST_VALUE_KEY): TextSelector(),
        }
    ),
    SECTION_ADVANCED: vol.Schema(
        {
            vol.Optional(CONF_TITLE): TextSelector(),
            vol.Optional(CONF_IMPORT_ENTITY): SENSOR,
            vol.Optional(CONF_EXPORT_ENTITY): SENSOR,
            vol.Optional(CONF_GAS_ENTITY): SENSOR,
            vol.Optional(CONF_IMPORT_NAME): TextSelector(),
            vol.Optional(CONF_EXPORT_NAME): TextSelector(),
        }
    ),
}


def step_options(step: str, user_input: dict[str, Any]) -> dict[str, Any]:
    """The values of one step; fields that were left empty are left out."""
    return {k: v for k, v in user_input.items() if k in SECTIONS[step]}


class EnergyPriceGraphConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle the initial setup (no questions, everything is in options)."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle the user step."""
        if user_input is not None:
            return self.async_create_entry(
                title="Energy Price Graph", data={}, options=dict(DEFAULT_OPTIONS)
            )
        return self.async_show_form(step_id="user")

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: ConfigEntry,
    ) -> EnergyPriceGraphOptionsFlow:
        """Return the options flow."""
        return EnergyPriceGraphOptionsFlow()


class EnergyPriceGraphOptionsFlow(OptionsFlowWithReload):
    """Options as a menu: one short form per subject, and a check."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the menu."""
        return self.async_show_menu(
            step_id="init", menu_options=[*SECTIONS, STEP_CHECK]
        )

    async def _async_step(
        self, step: str, user_input: dict[str, Any] | None
    ) -> ConfigFlowResult:
        """Show the form of one step and save its options."""
        errors: dict[str, str] = {}
        saved = {**DEFAULT_OPTIONS, **self.config_entry.options}
        if user_input is not None:
            values = step_options(step, user_input)
            if step == SECTION_GRAPH and not values.get(CONF_VIEWS):
                errors["base"] = "no_views"
            elif (
                step == SECTION_GAS
                and values.get(CONF_SHOW_GAS)
                and not values.get(CONF_GAS_VIEWS)
            ):
                errors["base"] = "no_gas_views"
            else:
                # The other steps keep what they had; a field of this step
                # that was emptied is removed.
                kept = {k: v for k, v in saved.items() if k not in SECTIONS[step]}
                return self.async_create_entry(data={**kept, **values})
            saved = {**saved, **values}
        return self.async_show_form(
            step_id=step,
            data_schema=self.add_suggested_values_to_schema(STEP_SCHEMAS[step], saved),
            errors=errors,
        )

    async def async_step_graph(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Price graph."""
        return await self._async_step(SECTION_GRAPH, user_input)

    async def async_step_markers(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Markers and hours."""
        return await self._async_step(SECTION_MARKERS, user_input)

    async def async_step_current(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Current price."""
        return await self._async_step(SECTION_CURRENT, user_input)

    async def async_step_average(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Average price."""
        return await self._async_step(SECTION_AVERAGE, user_input)

    async def async_step_gas(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Gas."""
        return await self._async_step(SECTION_GAS, user_input)

    async def async_step_water(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Water."""
        return await self._async_step(SECTION_WATER, user_input)

    async def async_step_forecast(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Upcoming prices."""
        return await self._async_step(SECTION_FORECAST, user_input)

    async def async_step_advanced(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Advanced."""
        return await self._async_step(SECTION_ADVANCED, user_input)

    async def async_step_check(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show what the integration found; nothing to fill in."""
        if user_input is not None:
            return await self.async_step_init()
        return self.async_show_form(
            step_id=STEP_CHECK,
            data_schema=vol.Schema({}),
            description_placeholders=await async_check(self.hass, self.config_entry),
            last_step=False,
        )
