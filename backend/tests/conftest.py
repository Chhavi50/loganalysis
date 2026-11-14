"""Pytest fixtures and configuration."""
import os
import pytest
from pathlib import Path

# Ensure temporary test DB is used during tests
os.environ["APP_ENV"] = "testing"

@pytest.fixture(autouse=True)
def setup_test_environment(tmp_path):
    from app.config import settings
    from app.database import init_db, clear_all_data
    
    test_db = tmp_path / "test_devops.db"
    settings.database_path = str(test_db)
    init_db()
    clear_all_data()
    yield
    clear_all_data()
