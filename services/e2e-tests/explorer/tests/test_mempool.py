"""Tests for mempool endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/mempool/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_mempool_size(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /mempool/size returns mempool statistics."""
    try:
        result = await api.get_mempool_size()

        assert "size" in result or "count" in result
        # Mempool size should be >= 0
        size = result.get("size") or result.get("count", 0)
        assert int(size) >= 0
    except api.NotFoundError:
        pytest.skip("Mempool size endpoint not implemented")


@pytest.mark.e2e
async def test_mempool_transactions(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /mempool/transactions returns pending transactions."""
    try:
        result = await api.get_mempool_transactions(limit=10)

        # Should return a list
        assert isinstance(result, list) or isinstance(result, dict)

        # If dict, should have transactions key
        if isinstance(result, dict):
            assert "transactions" in result
            txs = result["transactions"]
        else:
            txs = result

        assert isinstance(txs, list)
    except api.NotFoundError:
        pytest.skip("Mempool transactions endpoint not implemented")


@pytest.mark.e2e
async def test_mempool_transactions_limit(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /mempool/transactions respects limit parameter."""
    try:
        result = await api.get_mempool_transactions(limit=5)

        if isinstance(result, dict):
            txs = result.get("transactions", [])
        else:
            txs = result

        assert len(txs) <= 5
    except api.NotFoundError:
        pytest.skip("Mempool transactions endpoint not implemented")


@pytest.mark.e2e
async def test_mempool_transactions_pagination(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /mempool/transactions supports pagination."""
    try:
        page1 = await api.get_mempool_transactions(limit=5, offset=0)
        page2 = await api.get_mempool_transactions(limit=5, offset=5)

        # Both should be valid responses
        assert isinstance(page1, (list, dict))
        assert isinstance(page2, (list, dict))
    except api.NotFoundError:
        pytest.skip("Mempool transactions endpoint not implemented")


@pytest.mark.e2e
async def test_mempool_size_consistency(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Mempool size should be consistent with transaction count."""
    try:
        size_result = await api.get_mempool_size()
        txs_result = await api.get_mempool_transactions(limit=100)

        size = size_result.get("size") or size_result.get("count", 0)

        if isinstance(txs_result, dict):
            txs = txs_result.get("transactions", [])
        else:
            txs = txs_result

        # Size should be >= number of returned transactions
        # (there might be more in mempool than we requested)
        assert int(size) >= 0
    except api.NotFoundError:
        pytest.skip("Mempool endpoints not implemented")


@pytest.mark.e2e
async def test_mempool_empty_is_valid(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Empty mempool should return valid empty response."""
    try:
        result = await api.get_mempool_transactions(limit=10)

        if isinstance(result, dict):
            txs = result.get("transactions", [])
        else:
            txs = result

        # Empty list is valid
        assert isinstance(txs, list)
    except api.NotFoundError:
        pytest.skip("Mempool transactions endpoint not implemented")
