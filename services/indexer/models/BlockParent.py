from sqlalchemy import Column, String, SmallInteger, ForeignKey, Index

from dbsession import Base


class BlockParent(Base):
    """Many-to-many relationship between blocks and their parent hashes."""
    __tablename__ = 'block_parents'

    block_hash = Column(String(64), ForeignKey('blocks.hash', ondelete='CASCADE'), primary_key=True)
    parent_hash = Column(String(64), primary_key=True)
    parent_level = Column(SmallInteger, default=0)


Index('idx_block_parents_parent', BlockParent.parent_hash)
