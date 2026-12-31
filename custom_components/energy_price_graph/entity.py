"""Shared parts of the entities."""

from __future__ import annotations

from typing import TYPE_CHECKING

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo

from .const import DOMAIN

if TYPE_CHECKING:
    from . import EnergyPriceGraphConfigEntry


def device_info(entry: EnergyPriceGraphConfigEntry) -> DeviceInfo:
    """The service device that holds all sensors."""
    return DeviceInfo(
        identifiers={(DOMAIN, entry.entry_id)},
        name="Energy Price Graph",
        entry_type=DeviceEntryType.SERVICE,
    )


@callback
def remove_unused_entities(
    hass: HomeAssistant,
    entry: EnergyPriceGraphConfigEntry,
    domain: str,
    unique_ids: set[str],
) -> None:
    """Remove the entities of features that are switched off.

    Entities are only created for what is in use (the cheapest hours, the
    cheapest block, export). The ones that were created before would otherwise
    stay behind as unavailable.
    """
    registry = er.async_get(hass)
    for item in er.async_entries_for_config_entry(registry, entry.entry_id):
        if item.domain == domain and item.unique_id not in unique_ids:
            registry.async_remove(item.entity_id)
