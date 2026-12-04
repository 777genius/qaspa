"""Strict smoke checks for the live devnet services used by Explorer E2E."""

import pytest

from helpers.testnet_client import TestnetClient


@pytest.mark.e2e
async def test_controller_registered_three_live_miners(testnet: TestnetClient):
    """The full-stack workflow must create three miners, not just start containers."""
    nodes = await testnet.get_nodes()
    seed_nodes = [node for node in nodes if node.get("name") == "seed"]
    assert len(seed_nodes) == 1, f"Expected exactly one seed node, got {len(seed_nodes)}"

    miners = await testnet.get_miners()
    assert len(miners) >= 3, f"Expected at least three registered miners, got {len(miners)}"


@pytest.mark.e2e
async def test_indexer_exposes_live_coinbase_transaction(api, sample_block):
    """A mined block must be indexed and retrievable through the REST API."""
    transaction_ids = sample_block.get("verboseData", {}).get("transactionIds", [])
    assert transaction_ids, "Indexed live block has no transaction IDs"

    coinbase = await api.get_transaction(transaction_ids[0])
    assert coinbase.get("transaction_id") == transaction_ids[0]
    assert not coinbase.get("inputs"), "First transaction in the indexed block is not coinbase"
    assert coinbase.get("outputs"), "Indexed coinbase transaction has no outputs"
