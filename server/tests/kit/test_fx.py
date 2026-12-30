import json
from unittest.mock import AsyncMock, patch

import pytest

from repalis.kit.fx import convert_minor_amount, get_usd_fx_rates


def test_convert_minor_amount_same_currency() -> None:
    amount, rate = convert_minor_amount(200000, "INR", "INR", {"USD": 1.0, "INR": 90.0})
    assert amount == 200000
    assert rate == 1.0


def test_convert_minor_amount_usd_to_inr() -> None:
    rates = {"USD": 1.0, "INR": 90.0}
    amount, rate = convert_minor_amount(19900, "USD", "INR", rates)
    assert rate == 90.0
    assert amount == 1791000


def test_convert_minor_amount_inr_to_usd() -> None:
    rates = {"USD": 1.0, "INR": 80.0}
    amount, rate = convert_minor_amount(800000, "INR", "USD", rates)
    assert rate == pytest.approx(0.0125)
    assert amount == 10000


def test_convert_minor_amount_zero_decimal_jpy() -> None:
    rates = {"USD": 1.0, "JPY": 150.0}
    amount, rate = convert_minor_amount(1000, "USD", "JPY", rates)
    assert rate == 150.0
    assert amount == 1500


@pytest.mark.asyncio
async def test_get_usd_fx_rates_uses_redis_cache() -> None:
    mock_redis = AsyncMock()
    mock_redis.get.return_value = json.dumps(
        {
            "rates": {"USD": 1.0, "INR": 93.5, "EUR": 0.94},
            "updated_at": "2026-12-30T10:00:00+00:00",
        }
    )

    rates, source, updated_at = await get_usd_fx_rates(mock_redis)
    assert source == "cache"
    assert rates["INR"] == 93.5
    assert updated_at == "2026-12-30T10:00:00+00:00"


@pytest.mark.asyncio
async def test_get_usd_fx_rates_falls_back_when_offline() -> None:
    mock_redis = AsyncMock()
    mock_redis.get.return_value = None

    with patch("repalis.kit.fx._fetch_live_usd_rates", return_value=None):
        rates, source, _ = await get_usd_fx_rates(mock_redis)

    assert source == "fallback"
    assert rates["USD"] == 1.0
    assert "INR" in rates
