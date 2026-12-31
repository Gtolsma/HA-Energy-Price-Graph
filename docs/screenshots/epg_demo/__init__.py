"""Demo data for the README screenshots: sensors, statistics, energy settings.

Only used by docs/screenshots/make.py; not part of the integration.
"""

from __future__ import annotations

from datetime import timedelta
from itertools import accumulate

from homeassistant.components.energy.data import EnergyManager, async_get_manager
from homeassistant.components.recorder import get_instance
from homeassistant.components.recorder.db_schema import (
    Statistics,
    StatisticsMeta,
    StatisticsShortTerm,
)
from homeassistant.components.recorder.models import StatisticMeanType
from homeassistant.components.recorder.statistics import async_import_statistics
from homeassistant.components.recorder.util import session_scope
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import Event, HomeAssistant
from homeassistant.helpers.discovery import async_load_platform
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from . import data

DOMAIN = "epg_demo"
SHORT_TERM_DAYS = 9


def _insert(hass: HomeAssistant, rows: dict[str, tuple[list, list]]) -> None:
    """Write the hourly and 5-minute statistics straight into the database."""
    with session_scope(hass=hass) as session:
        ids = dict(session.query(StatisticsMeta.statistic_id, StatisticsMeta.id).all())
        for entity_id, (hours, fine) in rows.items():
            for table, values in ((Statistics, hours), (StatisticsShortTerm, fine)):
                session.add_all(
                    table(metadata_id=ids[entity_id], **value) for value in values
                )


def _mean(start: float, values: list[float]) -> dict[str, float]:
    return {
        "start_ts": start,
        "mean": sum(values) / len(values),
        "min": min(values),
        "max": max(values),
    }


def _rows() -> dict[str, tuple[list, list]]:
    """Statistics from the first of the previous month up to now."""
    now = dt_util.now()
    start = (now.replace(day=1) - timedelta(days=1)).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    first = dt_util.as_utc(start)
    count = int((dt_util.utcnow() - first) / data.STEP)
    times = [first + i * data.STEP for i in range(count)]
    local = [dt_util.as_local(t) for t in times]
    fine_from = (now - timedelta(days=SHORT_TERM_DAYS)).timestamp()
    starts = [t.timestamp() for t in times]
    full = count // 12 * 12  # the current hour has no hourly row yet

    out: dict[str, tuple[list, list]] = {}
    for entity_id, price in data.PRICES.items():
        values = [price(t) for t in local]
        out[entity_id] = (
            [_mean(starts[i], values[i : i + 12]) for i in range(0, full, 12)],
            [
                _mean(s, [v])
                for s, v in zip(starts, values, strict=True)
                if s >= fine_from
            ],
        )
    for entity_id, meter in data.METERS.items():
        totals = list(accumulate(meter(t) for t in local))
        out[entity_id] = (
            [
                {"start_ts": starts[i], "state": totals[i + 11], "sum": totals[i + 11]}
                for i in range(0, full, 12)
            ],
            [
                {"start_ts": s, "state": v, "sum": v}
                for s, v in zip(starts, totals, strict=True)
                if s >= fine_from
            ],
        )
    return out


async def _save_energy_settings(hass: HomeAssistant) -> None:
    grid = {
        "stat_energy_from": data.GRID_IMPORT,
        "stat_cost": data.GRID_IMPORT_COST,
        "entity_energy_price": data.IMPORT_PRICE,
        "number_energy_price": None,
        "stat_energy_to": data.GRID_EXPORT,
        "stat_compensation": data.GRID_EXPORT_COMPENSATION,
        "entity_energy_price_export": data.EXPORT_PRICE,
        "number_energy_price_export": None,
        "cost_adjustment_day": 0,
    }
    gas = {
        "stat_energy_from": data.GAS,
        "stat_cost": data.GAS_COST,
        "entity_energy_price": data.GAS_PRICE,
        "number_energy_price": None,
    }
    water = {
        "stat_energy_from": data.WATER,
        "stat_cost": data.WATER_COST,
        "entity_energy_price": None,
        "number_energy_price": data.WATER_PRICE,
    }
    manager = await async_get_manager(hass)
    if "sources" in EnergyManager.default_preferences():  # Home Assistant 2027.1
        sources = {"electricity": grid, "gas": gas, "water": water}
        await manager.async_update(
            {
                "sources": [
                    {"resource": resource, "type": "meter", **source}
                    for resource, source in sources.items()
                ]
            }
        )
        return
    await manager.async_update(
        {
            "energy_sources": [
                {"type": "grid", **grid},
                {"type": "gas", **gas},
                {"type": "water", **water},
            ]
        }
    )


async def _fill(hass: HomeAssistant, config: ConfigType) -> None:
    """Fill the database, save the energy settings and add the sensors."""
    for entity_id, (name, unit, _, unit_class) in data.ENTITIES.items():
        price = entity_id in data.PRICES
        async_import_statistics(
            hass,
            {
                "mean_type": StatisticMeanType.ARITHMETIC
                if price
                else StatisticMeanType.NONE,
                "has_sum": not price,
                "name": name,
                "source": "recorder",
                "statistic_id": entity_id,
                "unit_class": unit_class,
                "unit_of_measurement": unit,
            },
            [],
        )
    recorder = get_instance(hass)
    await recorder.async_block_till_done()
    rows = await hass.async_add_executor_job(_rows)
    await recorder.async_add_executor_job(_insert, hass, rows)
    totals = {k: fine[-1]["sum"] for k, (_, fine) in rows.items() if k in data.METERS}
    await _save_energy_settings(hass)
    await async_load_platform(hass, "sensor", DOMAIN, totals, config)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Add the demo data once the recorder is running."""

    async def started(_event: Event) -> None:
        await _fill(hass, config)

    hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, started)
    return True
