"""Tests for universal search endpoint."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/search/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_search_block_by_hash(
    api: QaspaAPIClient,
    sample_block: dict,
):
    """Search by block hash returns block."""
    block_hash = sample_block["verboseData"]["hash"]
    result = await api.search(block_hash)

    assert result["type"] == "block"
    assert result["block"] is not None
    assert result["block"]["verboseData"]["hash"] == block_hash


@pytest.mark.e2e
async def test_search_transaction_by_id(
    api: QaspaAPIClient,
    sample_transaction: dict | None,
):
    """Search by transaction ID returns transaction."""
    if sample_transaction is None:
        pytest.skip("No sample transaction available")

    tx_id = sample_transaction["transaction_id"]
    result = await api.search(tx_id)

    assert result["type"] == "transaction"
    assert result["transaction"] is not None


@pytest.mark.e2e
async def test_search_address(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """Search by address returns address info."""
    if sample_address is None:
        pytest.skip("No sample address available")

    result = await api.search(sample_address)

    assert result["type"] == "address"
    assert result["address"] is not None
    assert "balance" in result["address"]


@pytest.mark.e2e
async def test_search_empty_query_returns_400(api: QaspaAPIClient):
    """Search with empty query returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api.search("")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_search_invalid_format_returns_400(api: QaspaAPIClient):
    """Search with invalid format returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api.search("not-a-valid-query")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_search_not_found_returns_404(api: QaspaAPIClient):
    """Search for non-existent hash returns 404."""
    fake_hash = "0" * 64
    with pytest.raises(api.NotFoundError):
        await api.search(fake_hash)


@pytest.mark.e2e
async def test_search_stealth_address_returns_400(api: QaspaAPIClient):
    """Search for stealth address returns 400 (not supported)."""
    stealth_addr = "qs:test123"
    with pytest.raises(api.APIError) as exc_info:
        await api.search(stealth_addr)
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_search_uppercase_address(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """Search handles uppercase addresses (bech32 case-insensitive)."""
    if sample_address is None:
        pytest.skip("No sample address available")

    # Search with uppercase
    result = await api.search(sample_address.upper())
    assert result["type"] == "address"
