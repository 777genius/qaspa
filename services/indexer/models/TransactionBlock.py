from sqlalchemy import Column, String, ForeignKey, Index

from dbsession import Base


class TransactionBlock(Base):
    """Many-to-many relationship between transactions and blocks.

    A transaction can be included in multiple blocks in the DAG.
    """
    __tablename__ = 'transaction_blocks'

    transaction_id = Column(String(64), ForeignKey('transactions.transaction_id', ondelete='CASCADE'), primary_key=True)
    block_hash = Column(String(64), ForeignKey('blocks.hash', ondelete='CASCADE'), primary_key=True)


Index('idx_transaction_blocks_block', TransactionBlock.block_hash)
