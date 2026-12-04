"""Tests for block mining and indexing flow."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/blocks/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import asyncio

import pytest

from helpers.api_client import QaspaAPIClient
from helpers.testnet_client import TestnetClient


async def _seed_node_id(testnet: TestnetClient) -> str:
    """Resolve the seed node from the controller instead of assuming a container ID."""
    nodes = await testnet.get_nodes()
    seed = next((node for node in nodes if node.get("name") == "seed"), None)
    if seed is None:
        pytest.fail(f"Testnet controller did not report a seed node: {nodes}")
    return str(seed["id"])


async def _wait_for_new_block(
    api: QaspaAPIClient,
    testnet: TestnetClient,
    node_id: str,
    initial_node_count: int,
    initial_indexed_count: int,
    timeout: int = 90,
) -> tuple[int, int, int]:
    """Wait for a new node block and for the indexer/API to persist it."""
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    last_node_count = initial_node_count
    last_indexed_count = initial_indexed_count
    last_daa = 0

    while loop.time() < deadline:
        node_dag = await testnet.get_dag_info(node_id)
        api_info = await api.get_blockdag_info()
        last_node_count = int(node_dag["block_count"])
        last_daa = int(node_dag["virtual_daa_score"])
        last_indexed_count = int(api_info["blockCount"])
        try:
            sink_block = await api.get_block(node_dag["sink_hash"])
            sink_is_indexed = sink_block.get("verboseData", {}).get("hash") == node_dag["sink_hash"]
        except QaspaAPIClient.NotFoundError:
            sink_is_indexed = False
        if (
            last_node_count > initial_node_count
            and last_indexed_count > initial_indexed_count
            and last_indexed_count <= last_node_count
            and last_node_count - last_indexed_count <= 10
            and sink_is_indexed
        ):
            return last_node_count, last_indexed_count, last_daa
        await asyncio.sleep(2)

    pytest.fail(
        f"No fresh node block was indexed within {timeout}s: "
        f"node={last_node_count} (initial {initial_node_count}), "
        f"indexed={last_indexed_count} (initial {initial_indexed_count}), "
        f"node sink indexed={sink_is_indexed}, DAA={last_daa}"
    )


@pytest.mark.e2e
async def test_blocks_are_mined_and_indexed(
    api: QaspaAPIClient,
    testnet: TestnetClient,
    wait_for_blocks: int,
):
    """
    Test that blocks are mined and indexed.

    This test verifies that:
    1. Block count is recorded
    2. Blocks are indexed and available via API

    Note: Miners are managed via Makefile (make up-dag), not via API.
    """
    node_id = await _seed_node_id(testnet)
    initial_node = await testnet.get_dag_info(node_id)
    initial_indexed = int((await api.get_blockdag_info())["blockCount"])
    initial_node_count = int(initial_node["block_count"])

    node_count, indexed_count, current_daa = await _wait_for_new_block(
        api, testnet, node_id, initial_node_count, initial_indexed
    )

    assert node_count > initial_node_count
    assert indexed_count > initial_indexed, "New node blocks were not persisted by the indexer"
    assert current_daa > int(initial_node["virtual_daa_score"])

    blocks = await api.get_blocks(limit=10)
    assert len(blocks) > 0, "API returned no blocks"


@pytest.mark.e2e
async def test_block_daa_score_increases(
    api: QaspaAPIClient,
    testnet: TestnetClient,
    wait_for_blocks: int,
):
    """DAA score should increase with new blocks."""
    node_id = await _seed_node_id(testnet)
    info1 = await testnet.get_dag_info(node_id)
    indexed1 = int((await api.get_blockdag_info())["blockCount"])

    node_count2, indexed_count2, daa2 = await _wait_for_new_block(
        api, testnet, node_id, int(info1["block_count"]), indexed1
    )

    assert node_count2 > int(info1["block_count"])
    assert indexed_count2 > indexed1, "Indexer did not persist the newly produced block"
    assert daa2 > int(info1["virtual_daa_score"]), "Node DAA score did not increase with a new block"


@pytest.mark.e2e
async def test_blocks_have_required_fields(
    api: QaspaAPIClient,
    sample_block: dict,
):
    """Block details contain all required fields."""
    header = sample_block.get("header", {})
    verbose = sample_block.get("verboseData", {})

    required_header_fields = [
        "version",
        "hashMerkleRoot",
        "acceptedIdMerkleRoot",
        "utxoCommitment",
        "timestamp",
        "bits",
        "nonce",
        "daaScore",
        "blueScore",
        "blueWork",
        "pruningPoint",
    ]

    for field in required_header_fields:
        assert field in header, f"Missing header field: {field}"

    required_verbose_fields = [
        "hash",
        "difficulty",
        "isChainBlock",
        "transactionIds",
    ]

    for field in required_verbose_fields:
        assert field in verbose, f"Missing verboseData field: {field}"


@pytest.mark.e2e
async def test_blocks_order_by_daa_score(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Blocks should be ordered by DAA score (descending by default)."""
    blocks = await api.get_blocks(limit=10, order="desc")

    if len(blocks) < 2:
        pytest.skip("Not enough blocks for ordering test")

    daa_scores = []
    for b in blocks:
        block = await api.get_block(b["hash"])
        daa_scores.append(block["header"]["daaScore"])

    for i in range(len(daa_scores) - 1):
        assert daa_scores[i] >= daa_scores[i + 1], (
            f"Blocks not in descending order: {daa_scores}"
        )


@pytest.mark.e2e
@pytest.mark.slow
async def test_continuous_block_production(
    testnet: TestnetClient,
    wait_for_blocks: int,
):
    """
    Test that blocks are continuously produced over time.

    This is a longer test that verifies block production over 60 seconds.
    Note: Miners are managed via Makefile (make up-dag), not via API.
    """
    node_id = await _seed_node_id(testnet)
    samples = []
    for _ in range(6):
        info = await testnet.get_dag_info(node_id)
        samples.append(int(info["block_count"]))
        await asyncio.sleep(10)

    assert samples[-1] > samples[0], (
        f"Block count did not increase during the 60-second production window: {samples[0]} -> {samples[-1]}"
    )

    for i in range(1, len(samples)):
        assert samples[i] >= samples[i - 1], (
            f"Block count decreased at sample {i}: {samples}"
        )


@pytest.mark.e2e
async def test_daa_score_strictly_increases(
    api: QaspaAPIClient,
    testnet: TestnetClient,
    wait_for_blocks: int,
):
    """DAA score must strictly increase when miners are active."""
    node_id = await _seed_node_id(testnet)
    info1 = await testnet.get_dag_info(node_id)
    indexed1 = int((await api.get_blockdag_info())["blockCount"])

    node_count2, indexed_count2, daa2 = await _wait_for_new_block(
        api, testnet, node_id, int(info1["block_count"]), indexed1
    )

    assert node_count2 > int(info1["block_count"])
    assert indexed_count2 > indexed1, "Indexer did not persist the newly produced block"
    assert daa2 > int(info1["virtual_daa_score"]), "Node DAA score did not strictly increase"


@pytest.mark.e2e
async def test_block_count_and_header_count_consistency(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Header count should be >= block count (if available)."""
    info = await api.get_blockdag_info()

    block_count = int(info["blockCount"])
    header_count = int(info.get("headerCount", 0))

    # Skip if headerCount is not implemented (returns 0)
    if header_count == 0:
        pytest.skip("headerCount not implemented in this API version")

    assert header_count >= block_count, (
        f"Header count ({header_count}) should be >= block count ({block_count})"
    )
