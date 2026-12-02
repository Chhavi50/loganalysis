"""Configuration management for AI DevOps Agent."""
import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel, Field

# Base directories
BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
SAMPLE_LOGS_DIR = ROOT_DIR / "sample_logs"
SAMPLE_CODEBASE_DIR = ROOT_DIR / "sample_codebase"
DEFAULT_DB_PATH = BASE_DIR / "devops_agent.db"

# Load .env from project root if present (without overriding existing shell env vars)
load_dotenv(dotenv_path=ROOT_DIR / ".env", override=False)

class Settings(BaseModel):
    # Application Info
    app_name: str = "AI DevOps Agent"
    app_version: str = "0.5.0"
    app_env: str = os.getenv("APP_ENV", "development")
    host: str = os.getenv("HOST", "127.0.0.1")
    port: int = int(os.getenv("PORT", "8000"))
    
    # CORS (explicit origins; override via CORS_ORIGINS comma-separated env var)
    cors_origins: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
        ).split(",")
        if origin.strip()
    ]

    # Security & Rate Limiting
    rate_limit_requests_per_minute: int = int(os.getenv("RATE_LIMIT_RPM", "120"))
    admin_api_key: str = os.getenv("ADMIN_API_KEY", "")

    # Authentication & Session Settings
    session_cookie_name: str = os.getenv("SESSION_COOKIE_NAME", "devops_session")
    cookie_samesite: str = (
        os.getenv("COOKIE_SAMESITE", "lax").strip().lower()
        if os.getenv("COOKIE_SAMESITE", "lax").strip().lower() in ("lax", "strict", "none")
        else "lax"
    )
    cookie_secure: bool = (
        True
        if os.getenv("COOKIE_SAMESITE", "lax").strip().lower() == "none"
        else (
            os.getenv("COOKIE_SECURE", "").lower() == "true"
            if os.getenv("COOKIE_SECURE", "") != ""
            else (app_env == "production")
        )
    )
    session_ttl_seconds: int = int(os.getenv("SESSION_TTL_SECONDS", str(24 * 60 * 60)))  # 24h
    session_remember_ttl_seconds: int = int(os.getenv("SESSION_REMEMBER_TTL_SECONDS", str(30 * 24 * 60 * 60)))  # 30d
    reset_token_ttl_seconds: int = int(os.getenv("RESET_TOKEN_TTL_SECONDS", "900"))  # 15m

    # Optional SMTP Configuration for Password Reset Emails
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_username: str = os.getenv("SMTP_USERNAME", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_from_email: str = os.getenv("SMTP_FROM_EMAIL", "")
    
    # Persistence
    database_path: str = os.getenv("DATABASE_PATH", str(DEFAULT_DB_PATH))
    
    # Log Processing Limits
    max_upload_size_bytes: int = int(os.getenv("MAX_UPLOAD_SIZE_BYTES", str(10 * 1024 * 1024))) # 10MB
    allowed_extensions: list[str] = [".log", ".txt"]
    
    # Anomaly Detection Heuristics
    error_spike_window_seconds: int = int(os.getenv("ERROR_SPIKE_WINDOW_SECONDS", "60"))
    error_spike_threshold: int = int(os.getenv("ERROR_SPIKE_THRESHOLD", "3"))
    incident_grouping_window_seconds: int = int(os.getenv("INCIDENT_GROUPING_WINDOW_SECONDS", "300")) # 5 mins

    # Service Health Score Configuration (Feature 5)
    health_score_window_hours: int = int(os.getenv("HEALTH_SCORE_WINDOW_HOURS", "24"))
    health_penalty_critical: int = int(os.getenv("HEALTH_PENALTY_CRITICAL", "20"))
    health_penalty_high: int = int(os.getenv("HEALTH_PENALTY_HIGH", "10"))
    health_penalty_medium: int = int(os.getenv("HEALTH_PENALTY_MEDIUM", "5"))
    health_penalty_low: int = int(os.getenv("HEALTH_PENALTY_LOW", "2"))

    # Security Center Detection Thresholds
    security_brute_force_threshold: int = int(os.getenv("SECURITY_BRUTE_FORCE_THRESHOLD", "5"))
    security_brute_force_window_seconds: int = int(os.getenv("SECURITY_BRUTE_FORCE_WINDOW_SECONDS", "300"))
    security_unauth_threshold: int = int(os.getenv("SECURITY_UNAUTH_THRESHOLD", "3"))
    security_suspicious_ip_threshold: int = int(os.getenv("SECURITY_SUSPICIOUS_IP_THRESHOLD", "4"))
    
    # LLM Settings (Optional)
    llm_provider: str = os.getenv("LLM_PROVIDER", "none").lower() # 'none', 'gemini', 'openai'
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    
    # Paths
    sample_logs_dir: Path = SAMPLE_LOGS_DIR
    sample_codebase_dir: Path = SAMPLE_CODEBASE_DIR

settings = Settings()
