"""Made-up prices, energy, gas and water for the README screenshots.

Everything follows from the time and a fixed seed, so every run gives the same
figures. Nothing here comes from a real home.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from math import exp, pi, sin
import random

STEP = timedelta(minutes=5)

IMPORT_PRICE = "sensor.electricity_price"
EXPORT_PRICE = "sensor.electricity_export_price"
GAS_PRICE = "sensor.gas_price"
GRID_IMPORT = "sensor.grid_import"
GRID_IMPORT_COST = "sensor.grid_import_cost"
GRID_EXPORT = "sensor.grid_export"
GRID_EXPORT_COMPENSATION = "sensor.grid_export_compensation"
GAS = "sensor.gas_consumption"
GAS_COST = "sensor.gas_cost"
WATER = "sensor.water_consumption"
WATER_COST = "sensor.water_cost"

WATER_PRICE = 1.85
GAS_PRICES = [1.268, 1.284, 1.311, 1.336, 1.322, 1.297, 1.259, 1.231]


def _noise(key: str, spread: float) -> float:
    return random.Random(key).uniform(-spread, spread)


def _bump(hour: float, center: float, width: float) -> float:
    return exp(-(((hour - center) / width) ** 2))


def import_price(t: datetime) -> float:
    """Price per kWh of the quarter of an hour that `t` is in (local time)."""
    t = t.replace(minute=t.minute // 15 * 15, second=0, microsecond=0)
    hour = t.hour + t.minute / 60 + 0.125
    # Sundays are sunny, with a negative price early in the afternoon.
    sun = 0.33 if t.weekday() == 6 else 0.2 + _noise(f"sun{t.date()}", 0.06)
    price = (
        0.235
        + 0.085 * _bump(hour, 8, 1.7)
        - sun * _bump(hour, 14.6, 2.1)
        + (0.21 if t.weekday() == 6 else 0.17) * _bump(hour, 19.6, 1.6)
    )
    return round(price + _noise(f"price{t.isoformat()}", 0.008), 4)


def export_price(t: datetime) -> float:
    """Price per kWh for export: without energy tax and VAT."""
    return round((import_price(t) - 0.145) / 1.21, 4)


def gas_price(t: datetime) -> float:
    """Gas price per m³; it changes once a day at 06:00."""
    day = (t - timedelta(hours=6)).date().toordinal()
    return GAS_PRICES[day % len(GAS_PRICES)]


def _hour(t: datetime) -> float:
    return t.hour + t.minute / 60


def grid_import(t: datetime) -> float:
    """Imported kWh in the 5 minutes from `t`."""
    hour = _hour(t)
    power = 0.22 + 0.35 * _bump(hour, 7.5, 1) + 0.55 * _bump(hour, 19.5, 1.8)
    if 9.5 <= hour < 16.5:
        power = 0.02
    if 13 <= hour < 15:  # the car charges in the cheapest hours
        power = 1.9
    return power * (1 + _noise(f"import{t.isoformat()}", 0.2)) / 12


def grid_export(t: datetime) -> float:
    """Exported kWh in the 5 minutes from `t`."""
    hour = _hour(t)
    if not 9 <= hour < 17 or 13 <= hour < 15:
        return 0
    power = 2.1 * sin((hour - 9) / 8 * pi)
    return power * (1 + _noise(f"export{t.isoformat()}", 0.2)) / 12


def gas(t: datetime) -> float:
    """Gas in m³ in the 5 minutes from `t`."""
    hour = _hour(t)
    flow = 0.02 + 0.45 * _bump(hour, 7, 1.2) + 0.3 * _bump(hour, 20, 2)
    return flow * (1 + _noise(f"gas{t.date()}", 0.25)) / 12


def water(t: datetime) -> float:
    """Water in m³ in the 5 minutes from `t`."""
    hour = _hour(t)
    flow = 0.004 + 0.08 * _bump(hour, 7.5, 1) + 0.05 * _bump(hour, 19, 2)
    level = 1.2 if t.month == 9 else 1.08
    return flow * (level + _noise(f"water{t.date()}", 0.25)) / 12


PRICES = {IMPORT_PRICE: import_price, EXPORT_PRICE: export_price, GAS_PRICE: gas_price}

METERS = {
    GRID_IMPORT: grid_import,
    GRID_IMPORT_COST: lambda t: grid_import(t) * import_price(t),
    GRID_EXPORT: grid_export,
    GRID_EXPORT_COMPENSATION: lambda t: grid_export(t) * export_price(t),
    GAS: gas,
    GAS_COST: lambda t: gas(t) * gas_price(t),
    WATER: water,
    WATER_COST: lambda t: water(t) * WATER_PRICE,
}

# entity -> (name, unit, device class, statistics unit class)
ENTITIES = {
    IMPORT_PRICE: ("Electricity price", "EUR/kWh", None, None),
    EXPORT_PRICE: ("Electricity export price", "EUR/kWh", None, None),
    GAS_PRICE: ("Gas price", "EUR/m³", None, None),
    GRID_IMPORT: ("Grid import", "kWh", "energy", "energy"),
    GRID_IMPORT_COST: ("Grid import cost", "EUR", "monetary", None),
    GRID_EXPORT: ("Grid export", "kWh", "energy", "energy"),
    GRID_EXPORT_COMPENSATION: ("Grid export compensation", "EUR", "monetary", None),
    GAS: ("Gas consumption", "m³", "gas", "volume"),
    GAS_COST: ("Gas cost", "EUR", "monetary", None),
    WATER: ("Water consumption", "m³", "water", "volume"),
    WATER_COST: ("Water cost", "EUR", "monetary", None),
}
