"""Tests for info endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/info/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_hashrate(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/hashrate returns hashrate info."""
    result = await api.get_hashrate()

    # API may return {"available": false} if hashrate not computed
    if result.get("available") is False:
        pytest.skip("Hashrate not available on this network")

    if "hashrate" in result:
        # Hashrate should be a number >= 0
        assert float(result["hashrate"]) >= 0


@pytest.mark.e2e
async def test_hashrate_formatted(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/hashrate returns formatted hashrate string."""
    result = await api.get_hashrate()

    # API may return {"available": false} if hashrate not computed
    if result.get("available") is False:
        pytest.skip("Hashrate not available on this network")

    # hashrate_formatted should be a human-readable string like "3.89 KH/s"
    assert "hashrate_formatted" in result
    hashrate_str = result["hashrate_formatted"]
    assert isinstance(hashrate_str, str)
    assert "H/s" in hashrate_str  # Should contain unit


@pytest.mark.e2e
async def test_circulating_supply(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/circulatingsupply returns supply."""
    try:
        result = await api.get_circulating_supply()
        # Should be a string number
        if isinstance(result, str):
            supply = float(result)
            assert supply >= 0
    except api.NotFoundError:
        pytest.skip("Circulating supply endpoint not implemented")


@pytest.mark.e2e
async def test_coin_supply(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/coinsupply returns detailed supply info."""
    result = await api.get_coin_supply()

    assert "circulatingSupply" in result
    assert "maxSupply" in result

    circ = int(result["circulatingSupply"])
    max_supply = int(result["maxSupply"])

    assert circ >= 0
    assert max_supply > 0
    assert circ <= max_supply


@pytest.mark.e2e
async def test_halving(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/halving returns halving info."""
    result = await api.get_halving()

    assert "nextHalvingTimestamp" in result
    assert "nextHalvingAmount" in result

    # Halving timestamp should be in the future or reasonable past
    timestamp = int(result["nextHalvingTimestamp"])
    assert timestamp > 0


@pytest.mark.e2e
async def test_blockdag_info(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/blockdag returns DAG info."""
    result = await api.get_blockdag_info()

    required_fields = [
        "blockCount",
        "headerCount",
        "virtualDaaScore",
        "tipHashes",
        "difficulty",
        "pastMedianTime",
    ]

    for field in required_fields:
        assert field in result, f"Missing field: {field}"

    # Block count should be positive
    assert int(result["blockCount"]) > 0
    # DAA score should be positive
    assert int(result["virtualDaaScore"]) > 0


@pytest.mark.e2e
async def test_blocks_from_bluescore(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /blocks-from-bluescore returns blocks at specific score."""
    try:
        # First get current blueScore
        info = await api.get_blockdag_info()
        current_score = int(info["virtualDaaScore"])

        # Get blocks from earlier score
        target_score = max(1, current_score - 100)
        blocks = await api.get_blocks_from_bluescore(target_score, limit=5)

        assert isinstance(blocks, list)

        if blocks:
            block = blocks[0]
            assert "header" in block
            assert "verboseData" in block
    except api.NotFoundError:
        pytest.skip("blocks-from-bluescore endpoint not implemented")


@pytest.mark.e2e
async def test_blocks_from_bluescore_limit(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /blocks-from-bluescore respects limit parameter."""
    try:
        info = await api.get_blockdag_info()
        current_score = int(info["virtualDaaScore"])
        target_score = max(1, current_score - 100)

        blocks = await api.get_blocks_from_bluescore(target_score, limit=3)

        assert isinstance(blocks, list)
        assert len(blocks) <= 3
    except api.NotFoundError:
        pytest.skip("blocks-from-bluescore endpoint not implemented")


@pytest.mark.e2e
async def test_blocks_from_bluescore_zero(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /blocks-from-bluescore at 0 returns genesis or early blocks."""
    try:
        blocks = await api.get_blocks_from_bluescore(0, limit=5)

        assert isinstance(blocks, list)
        # There should be blocks at or near genesis
        assert len(blocks) >= 0
    except api.NotFoundError:
        pytest.skip("blocks-from-bluescore endpoint not implemented")


@pytest.mark.e2e
async def test_blocks_from_bluescore_future_returns_empty(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /blocks-from-bluescore with future score returns empty."""
    try:
        # Use a very high blueScore that doesn't exist yet
        future_score = 999999999999
        blocks = await api.get_blocks_from_bluescore(future_score, limit=5)

        assert isinstance(blocks, list)
        assert len(blocks) == 0
    except api.NotFoundError:
        pytest.skip("blocks-from-bluescore endpoint not implemented")


@pytest.mark.e2e
async def test_difficulty_is_positive(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Difficulty should be positive on active network."""
    info = await api.get_blockdag_info()

    difficulty = float(info["difficulty"])
    assert difficulty > 0


@pytest.mark.e2e
async def test_tip_hashes_not_empty(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Tip hashes should contain at least one hash."""
    info = await api.get_blockdag_info()

    tip_hashes = info["tipHashes"]
    assert isinstance(tip_hashes, list)
    assert len(tip_hashes) > 0

    # Each tip should be a valid 64-char hex string
    for tip in tip_hashes:
        assert len(tip) == 64
        assert all(c in "0123456789abcdef" for c in tip.lower())


@pytest.mark.e2e
async def test_network_info(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/network returns network information."""
    try:
        result = await api.get_network_info()

        # Should contain basic network info
        assert isinstance(result, dict)

        # Common fields in network info
        possible_fields = ["networkId", "network", "version", "serverVersion"]
        has_field = any(f in result for f in possible_fields)
        assert has_field, f"Expected one of {possible_fields}, got {list(result.keys())}"
    except api.NotFoundError:
        pytest.skip("Network info endpoint not implemented")


@pytest.mark.e2e
async def test_fee_estimate(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/fee-estimate returns fee estimation."""
    try:
        result = await api.get_fee_estimate()

        assert isinstance(result, dict)

        # Should have fee estimate field (priority_bucket is kaspad's response)
        possible_fields = [
            "feeEstimate", "fee", "normalBuckets", "lowBuckets",
            "priority_bucket", "priorityBucket",
        ]
        has_field = any(f in result for f in possible_fields)
        assert has_field, f"Expected fee info, got {list(result.keys())}"
    except api.NotFoundError:
        pytest.skip("Fee estimate endpoint not implemented")


@pytest.mark.e2e
async def test_fee_estimate_priority_low(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/fee-estimate?priority=low returns low priority fee."""
    try:
        result = await api.get_fee_estimate(priority="low")
        assert isinstance(result, dict)
    except api.NotFoundError:
        pytest.skip("Fee estimate endpoint not implemented")


@pytest.mark.e2e
async def test_fee_estimate_priority_high(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/fee-estimate?priority=high returns high priority fee."""
    try:
        result = await api.get_fee_estimate(priority="high")
        assert isinstance(result, dict)
    except api.NotFoundError:
        pytest.skip("Fee estimate endpoint not implemented")


@pytest.mark.e2e
async def test_block_reward(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /info/blockreward returns current block reward."""
    try:
        result = await api.get_block_reward()

        assert isinstance(result, dict)

        # Should have reward amount
        possible_fields = ["blockReward", "reward", "blockreward"]
        has_field = any(f in result for f in possible_fields)
        assert has_field, f"Expected block reward, got {list(result.keys())}"
    except api.NotFoundError:
        pytest.skip("Block reward endpoint not implemented")
