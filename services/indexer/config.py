"""
Configuration for qaspa-db-filler.
"""
import os


class Config:
    """Configuration from environment variables."""

    # Database
    DATABASE_URL = os.getenv('DATABASE_URL', 'postgresql://qaspa:qaspa@localhost:5432/qaspa')

    # Kaspad/Qaspad connection
    KASPAD_HOST = os.getenv('KASPAD_HOST', 'localhost')
    KASPAD_PORT = int(os.getenv('KASPAD_PORT', '16110'))

    # Feature flags
    ENABLE_STEALTH_INDEXING = os.getenv('ENABLE_STEALTH_INDEXING', 'true').lower() == 'true'
    ENABLE_UTXO_TABLE = os.getenv('ENABLE_UTXO_TABLE', 'true').lower() == 'true'
    ENABLE_ADDRESS_TX = os.getenv('ENABLE_ADDRESS_TX', 'true').lower() == 'true'

    # Processing
    BATCH_SIZE = int(os.getenv('BATCH_SIZE', '100'))

    # Logging
    LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO')

    @classmethod
    def kaspad_address(cls):
        return f"{cls.KASPAD_HOST}:{cls.KASPAD_PORT}"


# Global config instance
config = Config()
