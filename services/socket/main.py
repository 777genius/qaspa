# encoding: utf-8
import asyncio
import os
from asyncio import Task, InvalidStateError

from fastapi_utils.tasks import repeat_every
from starlette.responses import RedirectResponse

import sockets
from server import app, kaspad_client
from sockets import blocks
from sockets.blockdag import periodical_blockdag
from sockets.bluescore import periodical_blue_score
from sockets.coinsupply import periodic_coin_supply
from sockets.mempool import periodical_mempool
from sockets.stealth import emit_stealth_stats, EMIT_STEALTH_STATS

print(
    f"Loaded: {sockets.join_room}"
    f"{periodic_coin_supply} {periodical_blockdag} {periodical_blue_score} {periodical_mempool}")

BLOCKS_TASK = None  # type: Task
_blocks_task_lock = asyncio.Lock()


@app.on_event("startup")
async def startup():
    global BLOCKS_TASK
    # find kaspad before staring webserver
    await kaspad_client.initialize_all()
    BLOCKS_TASK = asyncio.create_task(blocks.config())


@app.on_event("startup")
@repeat_every(seconds=5)
async def watchdog():
    global BLOCKS_TASK

    async with _blocks_task_lock:
        if BLOCKS_TASK is None:
            return

        try:
            exception = BLOCKS_TASK.exception()
        except InvalidStateError:
            # Task is still running, all good
            return

        print(f"Watch found an error! {exception}\n"
              f"Reinitialize kaspads and start task again")
        await kaspad_client.initialize_all()
        BLOCKS_TASK = asyncio.create_task(blocks.config())


@app.on_event("startup")
@repeat_every(seconds=60)
async def periodic_stealth_stats():
    """Emit accumulated stealth stats every 60 seconds"""
    if EMIT_STEALTH_STATS:
        await emit_stealth_stats()


@app.get("/", include_in_schema=False)
async def docs_redirect():
    return RedirectResponse(url='/docs')


if __name__ == '__main__':
    if os.getenv("DEBUG"):
        import uvicorn

        uvicorn.run(app)
