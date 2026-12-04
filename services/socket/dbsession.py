import atexit
import logging
import os

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.orm import declarative_base, sessionmaker

_logger = logging.getLogger(__name__)

engine = create_async_engine(os.getenv("SQL_URI"), pool_pre_ping=True, echo=False)
Base = declarative_base()

session_maker = sessionmaker(engine)
async_session = sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


def create_all(drop=False):
    if drop:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


async def dispose_engine():
    """Dispose the database engine, closing all connections."""
    global engine
    if engine:
        await engine.dispose()
        _logger.debug("Database engine disposed")


def _sync_dispose():
    """Synchronous wrapper for atexit - runs async dispose in event loop."""
    import asyncio
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            loop.create_task(dispose_engine())
        else:
            loop.run_until_complete(dispose_engine())
    except Exception as e:
        _logger.debug(f"Engine disposal at exit: {e}")


# Register cleanup on exit
atexit.register(_sync_dispose)
