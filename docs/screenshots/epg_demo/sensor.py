"""Sensors of the demo data."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType
from homeassistant.util import dt as dt_util

from . import data


async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Add the sensors."""
    totals = discovery_info or {}
    async_add_entities(
        DemoPrice(entity_id)
        if entity_id in data.PRICES
        else DemoMeter(entity_id, totals)
        for entity_id in data.ENTITIES
    )


class DemoSensor(SensorEntity):
    """A sensor with the name and unit from the table."""

    _attr_should_poll = False

    def __init__(self, entity_id: str) -> None:
        """Take the name and unit from the table."""
        self.entity_id = entity_id
        name, unit, device_class, _ = data.ENTITIES[entity_id]
        self._attr_name = name
        self._attr_native_unit_of_measurement = unit
        self._attr_device_class = device_class


class DemoPrice(DemoSensor):
    """A price sensor with the prices of today and tomorrow as an attribute."""

    _attr_state_class = SensorStateClass.MEASUREMENT
    _unrecorded_attributes = frozenset({"prices"})

    @property
    def native_value(self) -> float:
        """The current price."""
        return data.PRICES[self.entity_id](dt_util.now())

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """The prices of today and tomorrow, per quarter of an hour."""
        midnight = dt_util.start_of_local_day()
        price = data.PRICES[self.entity_id]
        quarters: list[datetime] = [
            midnight + timedelta(minutes=15 * i) for i in range(192)
        ]
        return {
            "prices": [{"start": t.isoformat(), "value": price(t)} for t in quarters]
        }


class DemoMeter(DemoSensor):
    """A meter that stays at the last recorded total."""

    def __init__(self, entity_id: str, totals: dict[str, float]) -> None:
        """Start at the last recorded total."""
        super().__init__(entity_id)
        self._attr_state_class = (
            SensorStateClass.TOTAL
            if self._attr_device_class == "monetary"
            else SensorStateClass.TOTAL_INCREASING
        )
        self._attr_native_value = round(totals[entity_id], 4)
