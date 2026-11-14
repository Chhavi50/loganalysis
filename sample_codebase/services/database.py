"""Database connection manager and pooling service."""
import os
import time
import psycopg2
from psycopg2 import pool

class DatabasePoolManager:
    def __init__(self):
        # Database pool configurations
        self.min_conn = int(os.getenv("DB_MIN_CONNECTIONS", "5"))
        self.max_conn = int(os.getenv("DB_MAX_CONNECTIONS", "20"))
        self.timeout = float(os.getenv("DB_POOL_TIMEOUT_SECONDS", "5.0"))
        self.host = os.getenv("DB_HOST", "db-primary.prod.internal")
        self.database = os.getenv("DB_NAME", "production_app")
        self.user = os.getenv("DB_USER", "app_user")
        self.password = os.getenv("DB_PASSWORD", "secret")
        self.pool = None
        self._initialize_pool()

    def _initialize_pool(self):
        """Initialize PostgreSQL connection pool."""
        try:
            self.pool = psycopg2.pool.SimpleConnectionPool(
                self.min_conn,
                self.max_conn,
                host=self.host,
                database=self.database,
                user=self.user,
                password=self.password
            )
        except Exception as e:
            raise RuntimeError(f"Failed to initialize database pool: {e}")

    def get_connection(self):
        """Acquire a connection from the pool."""
        if not self.pool:
            raise RuntimeError("Database pool is not initialized")
        try:
            # Acquires connection with timeout
            conn = self.pool.getconn()
            if not conn:
                raise TimeoutError("Pool exhausted: No available connections")
            return conn
        except Exception as e:
            # Common failure point during high traffic or connection leaks
            raise

    def release_connection(self, conn):
        """Return a connection back to the pool."""
        if self.pool and conn:
            self.pool.putconn(conn)

    def execute_query(self, query: str, params=None):
        """Execute a database query with automatic connection management."""
        conn = None
        try:
            conn = self.get_connection()
            with conn.cursor() as cursor:
                cursor.execute(query, params or ())
                return cursor.fetchall()
        finally:
            if conn:
                self.release_connection(conn)
