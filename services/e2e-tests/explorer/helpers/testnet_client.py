"""Client for testnet controller API."""

from typing import Any

import httpx


class TestnetClient:
    """Async HTTP client for testnet controller."""

    def __init__(self, base_url: str, timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> "TestnetClient":
        self._client = httpx.AsyncClient(
            base_url=self.base_url,
            timeout=self.timeout,
        )
        return self

    async def __aexit__(self, *args: Any) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError("Client not initialized. Use 'async with' context.")
        return self._client

    async def get_miners(self) -> list[dict[str, Any]]:
        """GET /api/v1/miners - list all miners."""
        response = await self.client.get("/api/v1/miners")
        response.raise_for_status()
        return response.json()

    async def get_cluster(self) -> dict[str, Any]:
        """GET /api/v1/cluster - read controller defaults."""
        response = await self.client.get("/api/v1/cluster")
        response.raise_for_status()
        return response.json()

    async def _resolve_node_id(self, node_name_or_id: str) -> str:
        nodes = await self.get_nodes()
        node = next(
            (item for item in nodes if item.get("id") == node_name_or_id or item.get("name") == node_name_or_id),
            None,
        )
        if node is None:
            raise ValueError(f"Testnet node {node_name_or_id!r} was not found")
        return str(node["id"])

    async def add_miner(
        self,
        threads: int = 1,
        node: str = "seed",
    ) -> dict[str, Any]:
        """Create a miner using the controller's validated node ID and payout address."""
        target_node = await self._resolve_node_id(node)
        cluster = await self.get_cluster()
        payout_address = cluster.get("default_address")
        if not payout_address:
            raise RuntimeError("Testnet controller did not provide a default payout address")

        response = await self.client.post(
            "/api/v1/miners",
            json={
                "target_node": target_node,
                "payout_address": payout_address,
                "threads": threads,
            },
        )
        response.raise_for_status()
        return response.json()

    async def delete_miner(self, miner_id: str) -> None:
        """DELETE /api/v1/miners/{id} - remove a miner."""
        response = await self.client.delete(f"/api/v1/miners/{miner_id}")
        response.raise_for_status()

    async def get_nodes(self) -> list[dict[str, Any]]:
        """GET /api/v1/nodes - list all kaspad nodes."""
        response = await self.client.get("/api/v1/nodes")
        response.raise_for_status()
        return response.json()

    async def get_node_info(self, node_id: str) -> dict[str, Any]:
        """GET /api/v1/nodes/{id} - get node info."""
        response = await self.client.get(f"/api/v1/nodes/{node_id}")
        response.raise_for_status()
        return response.json()

    async def get_dag_info(self, node_id: str) -> dict[str, Any]:
        """GET /api/v1/nodes/{id}/dag - read authoritative node DAG counters."""
        response = await self.client.get(f"/api/v1/nodes/{node_id}/dag")
        response.raise_for_status()
        return response.json()

    async def get_block(self, block_hash: str, node: str = "seed") -> dict[str, Any]:
        """Get block from kaspad node via controller."""
        node_id = await self._resolve_node_id(node)
        response = await self.client.get(
            f"/api/v1/nodes/{node_id}/dag/blocks/{block_hash}",
        )
        response.raise_for_status()
        return response.json()

    async def health(self) -> dict[str, Any]:
        """GET /health - controller health check."""
        response = await self.client.get("/health")
        response.raise_for_status()
        return response.json()
