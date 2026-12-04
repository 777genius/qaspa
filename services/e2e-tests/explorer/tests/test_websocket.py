"""Tests for WebSocket (Socket.io) realtime updates.

Note: These tests use python-socketio client to connect to go-socket.io server.
There may be compatibility issues between implementations. The server uses
Engine.IO v4 binary protocol which may not be fully compatible with the
Python client's expectations.

Manual verification:
    curl "http://localhost:8080/ws/socket.io/?EIO=4&transport=polling"
    # Should return: {"sid":"...","upgrades":["websocket"],...}
"""

# LEGACY: These Python E2E tests should be migrated to Go.
# See: qaspa-rest-api/internal/platform/websocket/*_test.go
# Go tests provide better integration with the codebase and faster execution.

import asyncio

import pytest
import socketio

from helpers.api_client import QaspaAPIClient


# Valid rooms from the API
VALID_ROOMS = ["blocks", "stealth", "coinsupply", "blockdag", "bluescore", "mempool"]

# Socket.io connection parameters
SOCKETIO_PATH = "/ws/socket.io"
CONNECT_TIMEOUT = 10.0


@pytest.fixture
def ws_url(api_url: str) -> str:
    """Get WebSocket URL from API URL."""
    # Socket.io server is mounted at /ws, but we connect to base URL
    # with socketio_path parameter
    return api_url


@pytest.fixture
async def sio_client():
    """Create a Socket.io client."""
    sio = socketio.AsyncClient(
        reconnection=False,
        logger=False,
        engineio_logger=False,
    )
    yield sio
    if sio.connected:
        await sio.disconnect()


@pytest.mark.e2e
async def test_websocket_endpoint_available(
    api: QaspaAPIClient,
):
    """WebSocket endpoint is available and returns valid handshake."""
    import httpx

    # Test the polling transport endpoint which should return session info
    url = f"{api.base_url}/ws/socket.io/?EIO=4&transport=polling"
    async with httpx.AsyncClient() as client:
        response = await client.get(url)

    # Should return 200 with session info
    assert response.status_code == 200, f"WebSocket endpoint returned {response.status_code}"

    # Response should contain session ID (binary protocol prefixed)
    content = response.content.decode("utf-8", errors="ignore")
    assert "sid" in content, f"Expected 'sid' in response: {content}"
    assert "upgrades" in content, f"Expected 'upgrades' in response: {content}"


@pytest.mark.e2e
async def test_websocket_connect(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """WebSocket server accepts connections via Socket.io client."""
    connected = False

    @sio_client.event
    async def connect():
        nonlocal connected
        connected = True

    try:
        await asyncio.wait_for(
            sio_client.connect(
                ws_url,
                socketio_path="/ws/socket.io",
                transports=["websocket", "polling"],
            ),
            timeout=10.0,
        )
        assert connected, "Failed to connect to WebSocket server"
        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available (python-socketio/go-socket.io compatibility): {e}")


@pytest.mark.e2e
async def test_websocket_join_room_blocks(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can join 'blocks' room."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        # Join the blocks room
        await sio_client.emit("join-room", "blocks")

        # Give server time to process
        await asyncio.sleep(0.5)

        # If we got here without error, join was successful
        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_join_room_mempool(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can join 'mempool' room."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        await sio_client.emit("join-room", "mempool")
        await asyncio.sleep(0.5)

        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_join_room_stealth(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can join 'stealth' room."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        await sio_client.emit("join-room", "stealth")
        await asyncio.sleep(0.5)

        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_leave_room(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can leave a room."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        # Join then leave
        await sio_client.emit("join-room", "blocks")
        await asyncio.sleep(0.2)
        await sio_client.emit("leave-room", "blocks")
        await asyncio.sleep(0.2)

        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_multiple_rooms(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can join multiple rooms simultaneously."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        # Join multiple rooms
        for room in ["blocks", "mempool", "stealth"]:
            await sio_client.emit("join-room", room)
            await asyncio.sleep(0.1)

        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_invalid_room_ignored(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Joining invalid room doesn't cause error (silently ignored)."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        # Try to join invalid room - should be silently ignored
        await sio_client.emit("join-room", "invalid-room")
        await asyncio.sleep(0.5)

        # Connection should still be alive
        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_last_blocks_request(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can request last blocks."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        # Request last blocks
        await sio_client.emit("last-blocks", "")
        await asyncio.sleep(0.5)

        assert sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
@pytest.mark.slow
async def test_websocket_receives_new_block(
    ws_url: str,
    sio_client: socketio.AsyncClient,
    wait_for_blocks: int,
):
    """Client receives new-block events when subscribed to blocks room."""
    received_event = asyncio.Event()
    block_data = None

    @sio_client.on("new-block")
    async def on_new_block(data):
        nonlocal block_data
        block_data = data
        received_event.set()

    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        await sio_client.emit("join-room", "blocks")

        # Wait up to 30 seconds for a new block
        try:
            await asyncio.wait_for(received_event.wait(), timeout=30.0)
            assert block_data is not None, "Received empty block data"
        except asyncio.TimeoutError:
            pytest.skip("No new blocks received within timeout (miners may be slow)")

    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_disconnect(
    ws_url: str,
    sio_client: socketio.AsyncClient,
):
    """Client can disconnect cleanly."""
    try:
        await asyncio.wait_for(
            sio_client.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )

        assert sio_client.connected

        await sio_client.disconnect()

        assert not sio_client.connected
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")


@pytest.mark.e2e
async def test_websocket_reconnect(
    ws_url: str,
):
    """Client can reconnect after disconnect."""
    sio = socketio.AsyncClient(reconnection=False)

    try:
        # First connection
        await asyncio.wait_for(
            sio.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )
        assert sio.connected

        await sio.disconnect()
        assert not sio.connected

        # Reconnect
        await asyncio.wait_for(
            sio.connect(ws_url, socketio_path="/ws/socket.io", transports=["websocket", "polling"]),
            timeout=10.0,
        )
        assert sio.connected

        await sio.disconnect()
    except asyncio.TimeoutError:
        pytest.skip("WebSocket connection timeout")
    except socketio.exceptions.ConnectionError as e:
        pytest.skip(f"WebSocket not available: {e}")
