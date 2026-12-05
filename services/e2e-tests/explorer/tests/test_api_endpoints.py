"""Tests for REST API endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/ for corresponding Go tests.
# Go tests provide better integration with the codebase and faster execution.

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_ping(api: QaspaAPIClient):
    """GET /ping returns 'pong'."""
    response = await api.ping()
    assert response == "pong"


@pytest.mark.e2e
async def test_health(api: QaspaAPIClient):
    """GET /health returns healthy status."""
    health = await api.health()
    assert "status" in health
    assert health["status"] == "healthy"


@pytest.mark.e2e
async def test_blockdag_info(api: QaspaAPIClient, wait_for_blocks: int):
    """GET /info/blockdag returns network info."""
    info = await api.get_blockdag_info()

    assert info["networkName"] == "qaspa-devnet", (
        f"Devnet API must not advertise a mainnet label: {info['networkName']}"
    )
    assert "blockCount" in info
    assert int(info["blockCount"]) > 0
    assert "virtualDaaScore" in info
    assert "difficulty" in info


@pytest.mark.e2e
async def test_coin_supply(api: QaspaAPIClient):
    """GET /info/coinsupply returns supply info."""
    supply = await api.get_coin_supply()

    assert "maxSompi" in supply
    assert "circulatingSompi" in supply
    assert int(supply["maxSompi"]) > 0


@pytest.mark.e2e
async def test_halving(api: QaspaAPIClient):
    """GET /info/halving returns halving info."""
    halving = await api.get_halving()

    assert "nextHalvingTimestamp" in halving or "daysUntilNextHalving" in halving


@pytest.mark.e2e
async def test_blocks_list(api: QaspaAPIClient, wait_for_blocks: int):
    """GET /blocks returns list of blocks."""
    blocks = await api.get_blocks(limit=10)

    assert isinstance(blocks, list)
    assert len(blocks) > 0
    assert len(blocks) <= 10

    block = blocks[0]
    assert "hash" in block


@pytest.mark.e2e
async def test_blocks_pagination(api: QaspaAPIClient, wait_for_blocks: int):
    """GET /blocks with pagination returns different pages."""
    page1 = await api.get_blocks(limit=5, offset=0)
    page2 = await api.get_blocks(limit=5, offset=5)

    if len(page1) == 5 and len(page2) > 0:
        hashes1 = {b["hash"] for b in page1}
        hashes2 = {b["hash"] for b in page2}
        assert hashes1.isdisjoint(hashes2), "Pagination returns duplicate blocks"


@pytest.mark.e2e
async def test_block_by_hash(api: QaspaAPIClient, sample_block: dict):
    """GET /blocks/{hash} returns block details."""
    block_hash = sample_block["verboseData"]["hash"]
    block = await api.get_block(block_hash)

    assert "header" in block
    assert "verboseData" in block
    assert block["verboseData"]["hash"] == block_hash


@pytest.mark.e2e
async def test_invalid_block_hash_returns_404(api: QaspaAPIClient):
    """GET /blocks/{invalid_hash} returns 404."""
    invalid_hash = "0" * 64

    with pytest.raises(api.NotFoundError):
        await api.get_block(invalid_hash)


@pytest.mark.e2e
async def test_transaction_by_id(
    api: QaspaAPIClient,
    sample_transaction: dict,
):
    """GET /transactions/{tx_id} returns transaction details."""
    tx_id = sample_transaction["transaction_id"]
    tx = await api.get_transaction(tx_id)

    assert "transaction_id" in tx
    assert tx["transaction_id"] == tx_id


@pytest.mark.e2e
async def test_transaction_search(api: QaspaAPIClient, sample_block: dict):
    """POST /transactions/search returns matching transactions."""
    tx_ids = sample_block.get("verboseData", {}).get("transactionIds", [])
    assert tx_ids, "Indexed live block has no transaction IDs (including coinbase)"

    result = await api.search_transactions(tx_ids[:3])

    assert isinstance(result, list)
    assert len(result) > 0


@pytest.mark.e2e
async def test_invalid_transaction_returns_404(api: QaspaAPIClient):
    """GET /transactions/{invalid_id} returns 404."""
    invalid_id = "0" * 64

    with pytest.raises(api.NotFoundError):
        await api.get_transaction(invalid_id)


@pytest.mark.e2e
async def test_network_info_reports_configured_devnet_and_unknown_node_status(api: QaspaAPIClient):
    """The API must not label the devnet as mainnet or invent node readiness."""
    info = await api.get_network_info()

    assert info["networkName"] == "qaspa-devnet"
    assert info["nodeStatusKnown"] is False
    assert info["isSynced"] is False
    assert info["isUtxoIndexed"] is False
