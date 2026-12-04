"""Unit tests for the testnet controller HTTP contract."""

import json

import httpx
import pytest

from helpers.testnet_client import TestnetClient as ControllerClient


@pytest.mark.asyncio
async def test_add_miner_uses_controller_node_id_and_default_payout_address():
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if request.url.path == "/api/v1/nodes":
            return httpx.Response(200, json=[{"id": "node-seed-uuid", "name": "seed"}])
        if request.url.path == "/api/v1/cluster":
            return httpx.Response(200, json={"default_address": "kaspadev:test-payout"})
        if request.url.path == "/api/v1/miners" and request.method == "POST":
            return httpx.Response(200, json={"id": "miner-container-id", "name": "e2e-miner"})
        return httpx.Response(404)

    async with httpx.AsyncClient(base_url="http://controller.test", transport=httpx.MockTransport(handler)) as http:
        client = ControllerClient("http://controller.test")
        client._client = http

        miner = await client.add_miner(threads=2)

    assert miner["id"] == "miner-container-id"
    create_request = next(request for request in requests if request.method == "POST")
    assert create_request.url.path == "/api/v1/miners"
    assert json.loads(create_request.content) == {
        "target_node": "node-seed-uuid",
        "payout_address": "kaspadev:test-payout",
        "threads": 2,
    }


@pytest.mark.asyncio
async def test_get_block_resolves_node_name_to_controller_id():
    requested_paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requested_paths.append(request.url.path)
        if request.url.path == "/api/v1/nodes":
            return httpx.Response(200, json=[{"id": "node-seed-uuid", "name": "seed"}])
        if request.url.path == "/api/v1/nodes/node-seed-uuid/dag/blocks/block-123":
            return httpx.Response(200, json={"hash": "block-123"})
        return httpx.Response(404)

    async with httpx.AsyncClient(base_url="http://controller.test", transport=httpx.MockTransport(handler)) as http:
        client = ControllerClient("http://controller.test")
        client._client = http

        block = await client.get_block("block-123")

    assert block["hash"] == "block-123"
    assert "/api/v1/nodes/node-seed-uuid/dag/blocks/block-123" in requested_paths


@pytest.mark.asyncio
async def test_health_uses_controller_root_health_route():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/health"
        return httpx.Response(200, json={"status": "ok"})

    async with httpx.AsyncClient(base_url="http://controller.test", transport=httpx.MockTransport(handler)) as http:
        client = ControllerClient("http://controller.test")
        client._client = http

        assert await client.health() == {"status": "ok"}
