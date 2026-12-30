import json
from datetime import UTC, datetime
from typing import Literal

import httpx
import structlog
from redis.exceptions import RedisError

from repalis.kit.currency import PresentmentCurrency, get_currency_decimal_factor
from repalis.redis import Redis

log = structlog.get_logger(__name__)

FX_CACHE_KEY = "repalis:fx:usd:rates:v1"
FX_STALE_CACHE_KEY = "repalis:fx:usd:rates:stale:v1"
FX_CACHE_TTL_SECONDS = 3600  # 1 hour
FX_STALE_TTL_SECONDS = 7 * 24 * 3600  # 7 days

_FALLBACK_USD_RATES: dict[str, float] = {
    "USD": 1.0,
    "INR": 86.5,
    "EUR": 0.96,
    "GBP": 0.79,
    "CAD": 1.43,
    "AUD": 1.60,
    "SGD": 1.36,
    "JPY": 157.0,
    "AED": 3.67,
    "PLN": 4.08,
    "HUF": 395.0,
    "CHF": 0.90,
    "SEK": 11.0,
    "NOK": 11.3,
    "DKK": 7.15,
    "BRL": 6.15,
    "MXN": 20.5,
    "NZD": 1.77,
    "KRW": 1460.0,
    "SAR": 3.75,
    "ZAR": 18.7,
    "TRY": 35.3,
    "ILS": 3.65,
    "CZK": 24.1,
    "RON": 4.77,
    "HKD": 7.78,
    "THB": 34.2,
    "IDR": 16200.0,
    "MYR": 4.47,
    "PHP": 58.0,
    "TWD": 32.7,
    "VND": 25400.0,
}

_SUPPORTED_CODES = {c.value.upper() for c in PresentmentCurrency}


def _normalize_rates(raw_rates: dict[str, object]) -> dict[str, float]:
    normalized: dict[str, float] = {"USD": 1.0}
    for code, value in raw_rates.items():
        upper = str(code).upper()
        if upper not in _SUPPORTED_CODES:
            continue
        try:
            rate = float(value)  # type: ignore[arg-type]
        except (TypeError, ValueError):
            continue
        if rate > 0:
            normalized[upper] = rate
    return normalized


async def _fetch_live_usd_rates() -> dict[str, float] | None:
    endpoints = (
        ("https://open.er-api.com/v6/latest/USD", "rates"),
        ("https://api.frankfurter.dev/v1/latest?base=USD", "rates"),
    )
    async with httpx.AsyncClient(timeout=4.0) as client:
        for url, key in endpoints:
            try:
                resp = await client.get(url)
                resp.raise_for_status()
                payload = resp.json()
                raw_rates = payload.get(key)
                if isinstance(raw_rates, dict) and raw_rates:
                    normalized = _normalize_rates(raw_rates)
                    if len(normalized) > 1:
                        return normalized
            except Exception as exc:
                log.warning("fx.fetch_failed", url=url, error=str(exc))
    return None


async def get_usd_fx_rates(
    redis: Redis | None = None,
) -> tuple[dict[str, float], Literal["live", "cache", "fallback"], str]:
    """Return USD-based FX rates for all supported presentment currencies."""
    if redis is not None:
        try:
            cached = await redis.get(FX_CACHE_KEY)
            if cached:
                parsed = json.loads(cached)
                if isinstance(parsed, dict) and isinstance(parsed.get("rates"), dict):
                    return (
                        parsed["rates"],
                        "cache",
                        str(parsed.get("updated_at") or datetime.now(UTC).isoformat()),
                    )
        except (RedisError, ValueError, TypeError):
            pass

    live_rates = await _fetch_live_usd_rates()
    now_iso = datetime.now(UTC).isoformat()

    if live_rates is not None:
        merged = {**_FALLBACK_USD_RATES, **live_rates}
        payload = json.dumps({"rates": merged, "updated_at": now_iso})
        if redis is not None:
            try:
                await redis.set(FX_CACHE_KEY, payload, ex=FX_CACHE_TTL_SECONDS)
                await redis.set(FX_STALE_CACHE_KEY, payload, ex=FX_STALE_TTL_SECONDS)
            except RedisError:
                pass
        return merged, "live", now_iso

    if redis is not None:
        try:
            stale = await redis.get(FX_STALE_CACHE_KEY)
            if stale:
                parsed = json.loads(stale)
                if isinstance(parsed, dict) and isinstance(parsed.get("rates"), dict):
                    return (
                        parsed["rates"],
                        "cache",
                        str(parsed.get("updated_at") or now_iso),
                    )
        except (RedisError, ValueError, TypeError):
            pass

    return dict(_FALLBACK_USD_RATES), "fallback", now_iso


def convert_minor_amount(
    amount_minor: int,
    from_currency: str,
    to_currency: str,
    usd_rates: dict[str, float],
) -> tuple[int, float]:
    """Convert minor units between currencies using USD-based rates.

    Returns `(converted_minor_amount, cross_rate)`.
    """
    from_code = from_currency.upper()
    to_code = to_currency.upper()
    if from_code == to_code:
        return amount_minor, 1.0

    from_rate = usd_rates.get(from_code) or _FALLBACK_USD_RATES.get(from_code)
    to_rate = usd_rates.get(to_code) or _FALLBACK_USD_RATES.get(to_code)
    if not from_rate or not to_rate:
        return amount_minor, 1.0

    from_factor = get_currency_decimal_factor(from_code)
    to_factor = get_currency_decimal_factor(to_code)
    major_from = amount_minor / from_factor
    cross_rate = to_rate / from_rate
    converted_minor = round(major_from * cross_rate * to_factor)
    return max(0, converted_minor), cross_rate

