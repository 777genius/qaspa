"""Behavioral tests for Socket.IO room lifecycle handlers."""

import importlib
import sys
import types
from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def room_handlers(monkeypatch):
    socket_root = "services/socket"
    monkeypatch.syspath_prepend(socket_root)

    handlers = {}
    fake_sio = types.SimpleNamespace(
        on=lambda event: lambda handler: handlers.setdefault(event, handler),
        enter_room=AsyncMock(),
        leave_room=AsyncMock(),
    )
    fake_server = types.ModuleType("server")
    fake_server.sio = fake_sio
    monkeypatch.setitem(sys.modules, "server", fake_server)

    # The room module imports these event emitters; keep this test focused on
    # room membership and replace their external RPC/database side effects.
    for module_name, function_name in (
        ("sockets.blockdag", "emit_blockdag"),
        ("sockets.bluescore", "emit_bluescore"),
        ("sockets.coinsupply", "emit_coin_supply"),
        ("sockets.mempool", "emit_mempool"),
    ):
        fake_module = types.ModuleType(module_name)
        setattr(fake_module, function_name, AsyncMock())
        monkeypatch.setitem(sys.modules, module_name, fake_module)

    sys.modules.pop("sockets", None)
    module = importlib.import_module("sockets")
    yield module, fake_sio, handlers
    sys.modules.pop("sockets", None)


@pytest.mark.asyncio
async def test_join_room_awaits_membership(room_handlers):
    module, sio, handlers = room_handlers

    await handlers["join-room"]("client-1", "blocks")

    sio.enter_room.assert_awaited_once_with("client-1", "blocks")


@pytest.mark.asyncio
async def test_leave_room_awaits_membership_removal(room_handlers):
    module, sio, handlers = room_handlers

    await handlers["leave-room"]("client-1", "blocks")

    sio.leave_room.assert_awaited_once_with("client-1", "blocks")


@pytest.mark.asyncio
async def test_unknown_room_is_ignored(room_handlers):
    module, sio, handlers = room_handlers

    await handlers["join-room"]("client-1", "admin")
    await handlers["leave-room"]("client-1", "admin")

    sio.enter_room.assert_not_awaited()
    sio.leave_room.assert_not_awaited()
