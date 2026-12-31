"""What the integration found, for the check in the options menu."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant

from . import frontend_reports
from .const import DEFAULT_OPTIONS
from .forecast import CACHE_KEY
from .prefs import async_energy_setup

if TYPE_CHECKING:
    from . import EnergyPriceGraphConfigEntry

NONE = "—"
OK = "✓"
PROBLEM = "✗"


def _sensor(hass: HomeAssistant, entity_id: str | None) -> str:
    """A price sensor with a mark for whether it has a value."""
    if not entity_id:
        return NONE
    state = hass.states.get(entity_id)
    try:
        float(state.state if state else "")
    except ValueError:
        return f"{PROBLEM} {entity_id}"
    return f"{OK} {entity_id}"


def _hours(entry: EnergyPriceGraphConfigEntry) -> str:
    """Whether upcoming prices are known, and where they come from."""
    data = getattr(getattr(entry, "runtime_data", None), "hours", None)
    data = data.data if data else None
    if data is None or not (
        data.cheapest_count or data.expensive_count or data.block_count
    ):
        return NONE
    if data.reason:
        return f"{PROBLEM} {data.source or NONE}"
    return f"{OK} {data.source}"


def _forecast(hass: HomeAssistant) -> str:
    """The price integrations that gave upcoming prices through their action."""
    cache: dict[str, tuple[float, dict[str, Any]]] = hass.data.get(CACHE_KEY) or {}
    found = sorted(
        f"{result['source']} ({len(result['points'])})"
        for _, result in cache.values()
        if result.get("source") and result.get("points")
    )
    return ", ".join(found) if found else NONE


def _frontend(reports: dict[str, Any]) -> str:
    """The last report of the frontend module."""
    failed = reports.get("failed") or reports.get("not_active")
    ok = reports.get("ok")
    if failed and (not ok or failed["time"] > ok["time"]):
        return f"{PROBLEM} {failed.get('error') or ''}".strip()
    if ok:
        return f"{OK} {ok.get('module_version') or ''}".strip()
    return NONE


async def async_check(
    hass: HomeAssistant, entry: EnergyPriceGraphConfigEntry
) -> dict[str, str]:
    """Placeholders for the check step of the options menu."""
    options = {**DEFAULT_OPTIONS, **entry.options}
    setup = await async_energy_setup(hass, options)
    return {
        "import_sensor": _sensor(hass, setup.import_price if setup else None),
        "export_sensor": _sensor(hass, setup.export_price if setup else None),
        "gas_sensor": _sensor(hass, setup.gas_price if setup else None),
        "hours": _hours(entry),
        "forecast": _forecast(hass),
        "frontend": _frontend(frontend_reports(hass)),
    }
