"""Helpers for the tests."""

from __future__ import annotations

from typing import Any

from homeassistant.components.energy.data import EnergyManager, async_get_manager
from homeassistant.core import HomeAssistant


async def save_grid(hass: HomeAssistant, **grid: Any) -> None:
    """Save one grid source, in the format of the installed Home Assistant."""
    source = {
        "stat_energy_from": None,
        "stat_energy_to": None,
        "stat_cost": None,
        "entity_energy_price": None,
        "number_energy_price": None,
        "stat_compensation": None,
        "entity_energy_price_export": None,
        "number_energy_price_export": None,
        "cost_adjustment_day": 0,
        **grid,
    }
    manager = await async_get_manager(hass)
    if "sources" in EnergyManager.default_preferences():
        update = {"sources": [{"resource": "electricity", "type": "meter", **source}]}
    else:
        update = {"energy_sources": [{"type": "grid", **source}]}
    await manager.async_update(update)
