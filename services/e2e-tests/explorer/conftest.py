"""Pytest fixtures for E2E tests."""

import asyncio
import os

import asyncpg
import pytest

from helpers.api_client import QaspaAPIClient
from helpers.testnet_client import TestnetClient

# Configuration from environment or defaults
API_URL = os.getenv("API_URL", "http://localhost:8080")
TESTNET_API = os.getenv("TESTNET_API", "http://localhost:8081")
DB_URL = os.getenv("DB_URL", "postgresql://qaspa:qaspa_dev@localhost:5434/qaspa_testnet")


@pytest.fixture
def api_url() -> str:
    """Return the API base URL."""
    return API_URL


@pytest.fixture
async def api() -> QaspaAPIClient:
    """REST API client fixture."""
    async with QaspaAPIClient(API_URL) as client:
        yield client


@pytest.fixture
async def testnet() -> TestnetClient:
    """Testnet controller client fixture."""
    async with TestnetClient(TESTNET_API) as client:
        yield client


@pytest.fixture
async def db() -> asyncpg.Pool:
    """PostgreSQL connection pool fixture."""
    pool = await asyncpg.create_pool(DB_URL)
    yield pool
    await pool.close()


@pytest.fixture(autouse=True)
async def wait_for_services(api: QaspaAPIClient):
    """Wait for all services to be ready before running tests."""
    max_retries = 60
    last_error: Exception | None = None
    for attempt in range(max_retries):
        try:
            health = await api.health()
            if (
                health.get("status") == "healthy"
                and health.get("database") == "connected"
                and health.get("node") == "connected"
            ):
                print(f"\nREST API, PostgreSQL and Kaspad ready after {attempt + 1} attempts")
                return
            last_error = RuntimeError(f"dependencies are not ready: {health}")
        except Exception as error:
            last_error = error
        await asyncio.sleep(1)

    pytest.fail(f"REST API, PostgreSQL and Kaspad not ready after {max_retries} attempts: {last_error}")


@pytest.fixture
async def wait_for_blocks(
    api: QaspaAPIClient,
    db: asyncpg.Pool,
    wait_for_services: None,
) -> int:
    """Wait until the node has mined blocks and the indexer has persisted them."""
    max_retries = 180
    min_blocks = 10
    last_node_count = 0
    last_indexed_count = 0

    for attempt in range(max_retries):
        try:
            info = await api.get_blockdag_info()
            last_node_count = int(info.get("blockCount", 0))
            last_indexed_count = int(await db.fetchval("SELECT COUNT(*) FROM blocks") or 0)
            api_blocks = await api.get_blocks(limit=1)

            if (
                last_node_count >= min_blocks
                and last_indexed_count >= min_blocks
                and api_blocks
            ):
                print(
                    f"\nDevnet/indexer ready after {attempt + 1} attempts: "
                    f"node={last_node_count}, indexed={last_indexed_count}"
                )
                return last_indexed_count
        except Exception:
            # Startup races are expected while the indexer catches up; the final
            # failure reports both node and database counts for diagnosis.
            pass
        await asyncio.sleep(1)

    pytest.fail(
        f"Indexer did not catch up after {max_retries}s: "
        f"node blocks={last_node_count}, indexed DB blocks={last_indexed_count}"
    )


@pytest.fixture
async def miner(testnet: TestnetClient):
    """Create a temporary miner and clean it up after test."""
    miner_info = await testnet.add_miner(threads=2)
    miner_id = miner_info.get("id")
    yield miner_info
    if miner_id:
        try:
            await testnet.delete_miner(miner_id)
        except Exception:
            pass


@pytest.fixture
async def sample_block(api: QaspaAPIClient, wait_for_blocks: int) -> dict:
    """Get a sample block for testing."""
    blocks = await api.get_blocks(limit=1)
    if not blocks:
        pytest.fail("No blocks available")
    return await api.get_block(blocks[0]["hash"])


@pytest.fixture
async def sample_transaction(
    api: QaspaAPIClient,
    sample_block: dict,
) -> dict | None:
    """Get a sample transaction for testing."""
    tx_ids = sample_block.get("verboseData", {}).get("transactionIds", [])
    if not tx_ids:
        pytest.fail(
            "The live devnet block contains no transaction IDs; "
            "the E2E environment must index real miner/coinbase transactions"
        )
    return await api.get_transaction(tx_ids[0])


@pytest.fixture
async def sample_address(db: asyncpg.Pool, wait_for_blocks: int) -> str | None:
    """Get a sample address from indexed outputs."""
    row = await db.fetchrow("""
        SELECT DISTINCT script_public_key_address
        FROM tx_outputs
        WHERE script_public_key_address IS NOT NULL
        LIMIT 1
    """)
    if row:
        return row["script_public_key_address"]
    return None
