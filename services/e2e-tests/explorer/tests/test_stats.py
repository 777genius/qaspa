"""Tests for network statistics endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/stats/*_test.go
# Go tests provide better integration with the codebase and faster execution.

from datetime import datetime, timedelta

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_network_stats_with_period(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stats/network?period=7d returns stats."""
    stats = await api.get_network_stats(period="7d")

    assert "from" in stats
    assert "to" in stats
    assert "tps" in stats
    assert "totalVolume" in stats
    assert "activeAddresses" in stats
    assert "totalTxCount" in stats
    assert "totalBlockCount" in stats

    assert stats["totalBlockCount"] >= 0
    assert float(stats["tps"]) >= 0


@pytest.mark.e2e
async def test_network_stats_with_date_range(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stats/network with from/to returns stats."""
    to_date = datetime.now().strftime("%Y-%m-%d")
    from_date = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")

    stats = await api.get_network_stats(from_date=from_date, to_date=to_date)

    assert stats["from"] == from_date
    assert stats["to"] == to_date


@pytest.mark.e2e
async def test_network_stats_missing_params_returns_400(api: QaspaAPIClient):
    """GET /stats/network without params returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api._get("/stats/network")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_network_stats_invalid_date_range_returns_400(api: QaspaAPIClient):
    """GET /stats/network with from > to returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api.get_network_stats(from_date="2024-12-31", to_date="2024-01-01")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_network_stats_range_too_long_returns_400(api: QaspaAPIClient):
    """GET /stats/network with >90 days returns 400."""
    to_date = datetime.now().strftime("%Y-%m-%d")
    from_date = (datetime.now() - timedelta(days=100)).strftime("%Y-%m-%d")

    with pytest.raises(api.APIError) as exc_info:
        await api.get_network_stats(from_date=from_date, to_date=to_date)
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_stats_history_tps(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stats/history?metric=tps returns TPS history."""
    history = await api.get_stats_history(metric="tps", period="7d")

    assert history["metric"] == "tps"
    assert "from" in history
    assert "to" in history
    assert "data" in history
    assert isinstance(history["data"], list)


@pytest.mark.e2e
async def test_stats_history_volume(api: QaspaAPIClient, wait_for_blocks: int):
    """GET /stats/history?metric=volume returns volume history."""
    history = await api.get_stats_history(metric="volume", period="7d")

    assert history["metric"] == "volume"
    assert isinstance(history["data"], list)


@pytest.mark.e2e
async def test_stats_history_active_addresses(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stats/history?metric=active_addresses returns address history."""
    history = await api.get_stats_history(metric="active_addresses", period="7d")

    assert history["metric"] == "active_addresses"
    assert isinstance(history["data"], list)


@pytest.mark.e2e
async def test_stats_history_invalid_metric_returns_400(api: QaspaAPIClient):
    """GET /stats/history with invalid metric returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api.get_stats_history(metric="invalid_metric", period="7d")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_stats_history_data_ordered_by_date(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Stats history data is ordered by date ascending."""
    history = await api.get_stats_history(metric="tps", period="30d")

    data = history["data"]
    if len(data) < 2:
        pytest.skip("Not enough data points")

    dates = [point["date"] for point in data]
    assert dates == sorted(dates), "Data not ordered by date"
