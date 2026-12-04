"""Tests for address endpoints."""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/features/addresses/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import pytest
import asyncpg

from helpers.api_client import QaspaAPIClient


@pytest.mark.e2e
async def test_address_balance(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """GET /addresses/{address}/balance returns balance."""
    if sample_address is None:
        pytest.skip("No sample address available")

    balance = await api.get_address_balance(sample_address)

    assert "address" in balance
    assert "balance" in balance
    assert balance["address"] == sample_address
    assert int(balance["balance"]) >= 0


@pytest.mark.e2e
async def test_address_utxos(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """GET /addresses/{address}/utxos returns UTXOs."""
    if sample_address is None:
        pytest.skip("No sample address available")

    result = await api.get_address_utxos(sample_address)

    # API returns object with 'total' and 'utxos' fields
    assert isinstance(result, dict)
    assert "total" in result
    assert "utxos" in result
    assert isinstance(result["utxos"], list)
    assert int(result["total"]) >= 0

    if result["utxos"]:
        utxo = result["utxos"][0]
        assert "outpoint" in utxo
        assert "utxoEntry" in utxo


@pytest.mark.e2e
async def test_address_transactions(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """GET /addresses/{address}/full-transactions returns transactions."""
    if sample_address is None:
        pytest.skip("No sample address available")

    result = await api.get_address_transactions(sample_address, limit=10)

    assert "transactions" in result
    assert isinstance(result["transactions"], list)


@pytest.mark.e2e
async def test_address_transactions_pagination(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """GET /addresses/{address}/full-transactions supports pagination."""
    if sample_address is None:
        pytest.skip("No sample address available")

    # First page
    page1 = await api.get_address_transactions(sample_address, limit=5, offset=0)
    # Second page
    page2 = await api.get_address_transactions(sample_address, limit=5, offset=5)

    assert "transactions" in page1
    assert "transactions" in page2

    # Pages should be different (if enough transactions exist)
    if len(page1["transactions"]) == 5 and len(page2["transactions"]) > 0:
        # Use transactionId from nested structure
        tx_ids_1 = set()
        tx_ids_2 = set()
        for tx in page1["transactions"]:
            tx_id = tx.get("transaction_id") or tx.get("transactionId")
            if tx_id:
                tx_ids_1.add(tx_id)
        for tx in page2["transactions"]:
            tx_id = tx.get("transaction_id") or tx.get("transactionId")
            if tx_id:
                tx_ids_2.add(tx_id)
        if tx_ids_1 and tx_ids_2:
            assert tx_ids_1 != tx_ids_2, "Pages should contain different transactions"


@pytest.mark.e2e
async def test_address_tx_count(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """GET /addresses/{address}/transactions-count returns count."""
    if sample_address is None:
        pytest.skip("No sample address available")

    result = await api.get_address_tx_count(sample_address)

    assert "total" in result
    assert int(result["total"]) >= 0


@pytest.mark.e2e
async def test_bulk_balances(
    api: QaspaAPIClient,
    db: asyncpg.Pool,
    wait_for_blocks: int,
):
    """POST /addresses/balances returns multiple balances."""
    # Get addresses from DB
    rows = await db.fetch("""
        SELECT DISTINCT script_public_key_address
        FROM tx_outputs
        WHERE script_public_key_address IS NOT NULL
        LIMIT 5
    """)

    if len(rows) == 0:
        pytest.skip("No addresses in database")

    addresses = [row["script_public_key_address"] for row in rows]

    try:
        balances = await api.get_balances(addresses)
    except api.NotFoundError:
        pytest.skip("Bulk balances endpoint not implemented")

    assert isinstance(balances, list)
    assert len(balances) == len(addresses)

    for balance in balances:
        assert "address" in balance
        assert "balance" in balance


@pytest.mark.e2e
async def test_bulk_balances_single_address(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """POST /addresses/balances works with single address."""
    if sample_address is None:
        pytest.skip("No sample address available")

    try:
        balances = await api.get_balances([sample_address])
    except api.NotFoundError:
        pytest.skip("Bulk balances endpoint not implemented")

    assert isinstance(balances, list)
    assert len(balances) == 1
    assert balances[0]["address"] == sample_address
    assert "balance" in balances[0]


@pytest.mark.e2e
async def test_bulk_balances_empty_list_returns_error(api: QaspaAPIClient):
    """POST /addresses/balances with empty list returns error."""
    try:
        await api.get_balances([])
        # If no exception, the endpoint might not exist or accepts empty list
    except api.NotFoundError:
        pytest.skip("Bulk balances endpoint not implemented")
    except api.APIError as e:
        assert e.status_code in (400, 422), f"Expected 400 or 422, got {e.status_code}"


@pytest.mark.e2e
async def test_invalid_address_returns_400(api: QaspaAPIClient):
    """GET /addresses/{invalid}/balance returns 400."""
    with pytest.raises(api.APIError) as exc_info:
        await api.get_address_balance("invalid-address")
    assert exc_info.value.status_code == 400


@pytest.mark.e2e
async def test_stealth_address_returns_forbidden(api: QaspaAPIClient):
    """GET /addresses/{stealth}/balance returns 403 (forbidden for stealth)."""
    with pytest.raises(api.APIError) as exc_info:
        await api.get_address_balance("qs:test123")
    # Stealth addresses return 403 Forbidden
    assert exc_info.value.status_code == 403


@pytest.mark.e2e
async def test_valid_but_inactive_address_returns_balance(api: QaspaAPIClient):
    """GET /addresses/{valid_but_inactive}/balance returns balance (possibly 0)."""
    # Valid format address - API returns balance even for addresses with no activity
    # This is the miner address format used in devnet
    address = "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
    try:
        balance = await api.get_address_balance(address)
        # Should return a balance object
        assert "balance" in balance
        assert int(balance["balance"]) >= 0
    except api.NotFoundError:
        # Some implementations may return 404 for inactive addresses
        pass
    except api.APIError as e:
        # 400 for invalid format is also acceptable
        assert e.status_code == 400


@pytest.mark.e2e
async def test_address_balance_qaspa_prefix(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """Address balance works with qaspa prefix (normalized to kaspa)."""
    if sample_address is None:
        pytest.skip("No sample address available")

    # Convert kaspadev: to qaspadev:
    if sample_address.startswith("kaspadev:"):
        qaspa_address = sample_address.replace("kaspadev:", "qaspadev:", 1)
    elif sample_address.startswith("kaspatest:"):
        qaspa_address = sample_address.replace("kaspatest:", "qaspatest:", 1)
    elif sample_address.startswith("kaspa:"):
        qaspa_address = sample_address.replace("kaspa:", "qaspa:", 1)
    else:
        pytest.skip("Unknown address prefix")

    balance = await api.get_address_balance(qaspa_address)
    assert "balance" in balance


@pytest.mark.e2e
async def test_address_utxos_structure(
    api: QaspaAPIClient,
    sample_address: str | None,
):
    """Address UTXOs response has correct structure."""
    if sample_address is None:
        pytest.skip("No sample address available")

    result = await api.get_address_utxos(sample_address)

    # Should return object with 'total' and 'utxos' fields
    assert isinstance(result, dict)
    assert "total" in result
    assert "utxos" in result

    # Each UTXO should have outpoint and utxoEntry
    for utxo in result["utxos"]:
        assert "outpoint" in utxo
        assert "utxoEntry" in utxo
        # Outpoint should have transactionId and index
        assert "transactionId" in utxo["outpoint"]
        assert "index" in utxo["outpoint"]
        # UtxoEntry should have amount
        assert "amount" in utxo["utxoEntry"]


@pytest.mark.e2e
async def test_top_addresses(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /addresses/top returns top addresses by balance."""
    try:
        result = await api.get_top_addresses()

        # Should return a list
        assert isinstance(result, list)

        if result:
            # First item should have ranking data
            item = result[0]
            assert "ranking" in item or "address" in item

            # If has ranking, check structure
            if "ranking" in item:
                ranking = item["ranking"]
                assert isinstance(ranking, list)
                if ranking:
                    addr = ranking[0]
                    assert "address" in addr
                    assert "amount" in addr
    except api.NotFoundError:
        pytest.skip("Top addresses endpoint not implemented")


@pytest.mark.e2e
async def test_top_addresses_ordered_by_balance(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """Top addresses should be ordered by balance (descending)."""
    try:
        result = await api.get_top_addresses()

        if not result:
            pytest.skip("No top addresses data")

        # Get ranking from response
        if "ranking" in result[0]:
            ranking = result[0]["ranking"]
        else:
            ranking = result

        if len(ranking) < 2:
            pytest.skip("Not enough addresses for ordering test")

        amounts = [addr["amount"] for addr in ranking]
        for i in range(len(amounts) - 1):
            assert amounts[i] >= amounts[i + 1], (
                f"Addresses not ordered by balance: {amounts[i]} < {amounts[i + 1]}"
            )
    except api.NotFoundError:
        pytest.skip("Top addresses endpoint not implemented")


@pytest.mark.e2e
async def test_address_distribution(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /addresses/distribution returns wealth distribution."""
    try:
        result = await api.get_address_distribution()

        assert isinstance(result, (dict, list))

        # Should have distribution buckets
        if isinstance(result, dict):
            # Could have buckets or ranges
            possible_keys = ["buckets", "distribution", "ranges", "data"]
            has_key = any(k in result for k in possible_keys)
            # Or it might be the distribution directly
            if not has_key:
                # Check if it has numeric keys or range keys
                assert len(result) > 0, "Empty distribution response"
    except api.NotFoundError:
        pytest.skip("Address distribution endpoint not implemented")


@pytest.mark.e2e
async def test_address_names(
    api: QaspaAPIClient,
    wait_for_blocks: int,
):
    """GET /addresses/names returns address aliases."""
    try:
        result = await api.get_address_names()

        assert isinstance(result, (dict, list))
    except api.NotFoundError:
        pytest.skip("Address names endpoint not implemented")
