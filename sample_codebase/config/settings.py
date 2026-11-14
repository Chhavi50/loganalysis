"""System settings and environment variables."""
import os

DB_HOST = os.getenv("DB_HOST", "db-primary.prod.internal")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_MIN_CONNECTIONS = int(os.getenv("DB_MIN_CONNECTIONS", "5"))
DB_MAX_CONNECTIONS = int(os.getenv("DB_MAX_CONNECTIONS", "20"))
DB_POOL_TIMEOUT_SECONDS = float(os.getenv("DB_POOL_TIMEOUT_SECONDS", "5.0"))

AUTH_JWT_ALGORITHM = "RS256"
AUTH_KEY_CACHE_TTL_SECONDS = int(os.getenv("AUTH_KEY_CACHE_TTL_SECONDS", "3600"))

WORKER_MEMORY_LIMIT_MB = int(os.getenv("WORKER_MEMORY_LIMIT_MB", "4096"))
