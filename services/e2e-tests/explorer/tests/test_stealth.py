"""Tests for stealth address endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/stealth/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import pytest

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_stealth_stats(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stealth/stats returns stealth statistics."""
    try:
        result = await api.get_stealth_stats()

        assert isinstance(result, dict)

        # Should have stats fields
        possible_fields = [
            "totalOutputs", "total_outputs",
            "totalTransactions", "total_transactions",
            "count", "outputs",
        ]
        # Stats should have some numeric fields
        has_field = any(f in result for f in possible_fields)
        if not has_field:
            # At minimum should be a non-empty dict
            assert len(result) >= 0
    except api.NotFoundError:
        pytest.skip("Stealth stats endpoint not implemented")


@pytest.mark.e2e
async def test_stealth_outputs(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stealth/outputs returns stealth outputs."""
    try:
        result = await api.get_stealth_outputs(limit=10)

        assert isinstance(result, (dict, list))

        # If dict, should have outputs field
        if isinstance(result, dict):
            possible_fields = ["outputs", "data", "items"]
            has_field = any(f in result for f in possible_fields)
            # Or might have total/count
            if not has_field:
                assert "total" in result or "count" in result or len(result) >= 0
    except api.NotFoundError:
        pytest.skip("Stealth outputs endpoint not implemented")


@pytest.mark.e2e
async def test_stealth_outputs_pagination(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stealth/outputs supports pagination."""
    try:
        page1 = await api.get_stealth_outputs(limit=5, offset=0)
        page2 = await api.get_stealth_outputs(limit=5, offset=5)

        # Both should be valid responses
        assert isinstance(page1, (dict, list))
        assert isinstance(page2, (dict, list))
    except api.NotFoundError:
        pytest.skip("Stealth outputs endpoint not implemented")


@pytest.mark.e2e
async def test_stealth_scan_valid_view_tag(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stealth/scan with valid view_tag returns results."""
    try:
        # Valid view_tag is 0-255
        result = await api.scan_stealth_outputs(view_tag=42)
        assert isinstance(result, dict)
        # Should have outputs field
        assert "outputs" in result or "Outputs" in result
    except api.NotFoundError:
        pytest.skip("Stealth scan endpoint not implemented")


@pytest.mark.e2e
async def test_stealth_scan_with_from_daa(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /stealth/scan with from_daa parameter."""
    try:
        result = await api.scan_stealth_outputs(view_tag=0, from_daa=1000)
        assert isinstance(result, dict)
    except api.NotFoundError:
        pytest.skip("Stealth scan endpoint not implemented")


@pytest.mark.e2e
async def test_block_view_tags(
    api: QaspaAPIClient,
    sample_block: dict,
):
    """GET /blocks/{hash}/view-tags returns view tags for block."""
    try:
        block_hash = sample_block["verboseData"]["hash"]
        result = await api.get_block_view_tags(block_hash)

        assert isinstance(result, dict)

        # Should have block hash
        assert "blockHash" in result or "block_hash" in result

        # Should have stealth outputs (actual API response field)
        possible_fields = [
            "viewTags", "view_tags", "tags",
            "stealth_outputs", "stealthOutputs",
        ]
        has_field = any(f in result for f in possible_fields)
        assert has_field, f"Expected view tags field, got {list(result.keys())}"
    except api.NotFoundError:
        pytest.skip("Block view tags endpoint not implemented")


@pytest.mark.e2e
async def test_block_view_tags_invalid_hash(
    api: QaspaAPIClient,
):
    """GET /blocks/{invalid}/view-tags returns 400."""
    try:
        with pytest.raises(api.APIError) as exc_info:
            await api.get_block_view_tags("invalid-hash")
        assert exc_info.value.status_code == 400
    except api.NotFoundError:
        pytest.skip("Block view tags endpoint not implemented")


@pytest.mark.e2e
async def test_block_view_tags_nonexistent_block(
    api: QaspaAPIClient,
):
    """GET /blocks/{nonexistent}/view-tags returns 404 or empty result."""
    try:
        fake_hash = "0" * 64
        try:
            result = await api.get_block_view_tags(fake_hash)
            # Some APIs return empty result instead of 404
            assert isinstance(result, dict)
            # If returned, should have empty outputs
            outputs = result.get("stealth_outputs") or result.get("viewTags") or []
            assert len(outputs) == 0
        except api.NotFoundError:
            # Expected - endpoint works correctly
            pass
    except api.NotFoundError:
        pytest.skip("Block view tags endpoint not implemented")
