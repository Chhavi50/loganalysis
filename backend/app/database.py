"""SQLite persistence layer for AI DevOps Agent."""
import sqlite3
import json
from pathlib import Path
from typing import List, Optional, Dict, Any
from app.config import settings


def get_db_connection() -> sqlite3.Connection:
    db_file = Path(settings.database_path)
    db_file.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_file), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    """Non-destructive migration helper: adds column only if missing."""
    cols = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition};")


def init_db():
    """Initialize database tables and run non-destructive migrations."""
    conn = get_db_connection()
    with conn:
        # Authentication & session tables
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                token_hash TEXT NOT NULL UNIQUE,
                user_id TEXT NOT NULL,
                remember_me INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
        """)

        # Core operational tables
        conn.execute("""
            CREATE TABLE IF NOT EXISTS log_batches (
                id TEXT PRIMARY KEY,
                user_id TEXT,
                filename TEXT NOT NULL,
                total_lines INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS parsed_logs (
                id TEXT PRIMARY KEY,
                batch_id TEXT,
                user_id TEXT,
                timestamp TEXT,
                severity TEXT NOT NULL,
                service TEXT NOT NULL,
                message TEXT NOT NULL,
                raw_log TEXT NOT NULL,
                line_number INTEGER NOT NULL,
                metadata_json TEXT,
                FOREIGN KEY (batch_id) REFERENCES log_batches(id) ON DELETE CASCADE
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                batch_id TEXT,
                user_id TEXT,
                title TEXT NOT NULL,
                service TEXT NOT NULL,
                severity TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                first_seen TEXT NOT NULL,
                last_seen TEXT NOT NULL,
                error_count INTEGER NOT NULL,
                detection_method TEXT NOT NULL,
                detection_reason TEXT NOT NULL,
                ml_anomaly_score REAL,
                evidence_log_ids_json TEXT NOT NULL,
                incident_json TEXT NOT NULL
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS incident_reports (
                incident_id TEXT PRIMARY KEY,
                report_id TEXT NOT NULL,
                user_id TEXT,
                generated_at TEXT NOT NULL,
                report_json TEXT NOT NULL,
                analysis_mode TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS incident_assignments (
                incident_id TEXT PRIMARY KEY,
                assigned_to_user_id TEXT NOT NULL,
                assigned_by_user_id TEXT,
                assigned_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
                FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON DELETE SET NULL
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS incident_comments (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS security_alerts (
                id TEXT PRIMARY KEY,
                user_id TEXT,
                batch_id TEXT,
                fingerprint TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                source_ip TEXT,
                service TEXT NOT NULL,
                sanitized_evidence TEXT NOT NULL,
                detection_rule TEXT NOT NULL,
                explanation TEXT NOT NULL,
                recommended_steps_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'New',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, fingerprint)
            );
        """)

        # Non-destructive migrations for pre-existing databases
        _ensure_column(conn, "log_batches", "user_id", "TEXT")
        _ensure_column(conn, "parsed_logs", "user_id", "TEXT")
        _ensure_column(conn, "incidents", "user_id", "TEXT")
        _ensure_column(conn, "incident_reports", "user_id", "TEXT")

        # Indexes
        conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_reset_token_hash ON password_reset_tokens(token_hash);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_parsed_logs_severity ON parsed_logs(severity);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_parsed_logs_service ON parsed_logs(service);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_parsed_logs_timestamp ON parsed_logs(timestamp);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_parsed_logs_user ON parsed_logs(user_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_incidents_service ON incidents(service);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_incidents_user ON incidents(user_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON incidents(created_at DESC);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_reports_user ON incident_reports(user_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_assignments_assignee ON incident_assignments(assigned_to_user_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_comments_incident ON incident_comments(incident_id, created_at ASC);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sec_alerts_user_status ON security_alerts(user_id, status);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sec_alerts_user_cat ON security_alerts(user_id, category);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sec_alerts_user_sev ON security_alerts(user_id, severity);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sec_alerts_created ON security_alerts(created_at DESC);")
    conn.close()


# ---------------------------------------------------------------------------
# User, Session, and Password Reset Persistence
# ---------------------------------------------------------------------------

def create_user(user_id: str, full_name: str, email: str, password_hash: str, now_iso: str) -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO users (id, full_name, email, password_hash, role, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'user', ?, ?)
                """,
                (user_id, full_name, email.lower(), password_hash, now_iso, now_iso),
            )
    finally:
        conn.close()
    return {
        "id": user_id,
        "full_name": full_name,
        "email": email.lower(),
        "role": "user",
        "created_at": now_iso,
        "updated_at": now_iso,
    }


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.lower(),)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def list_registered_users() -> List[Dict[str, Any]]:
    """Return sanitized list of registered users for incident assignment."""
    conn = get_db_connection()
    rows = conn.execute(
        "SELECT id, full_name, email FROM users ORDER BY full_name ASC"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def update_user_profile(user_id: str, full_name: str, now_iso: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                "UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?",
                (full_name, now_iso, user_id),
            )
    finally:
        conn.close()
    return get_user_by_id(user_id)


def update_user_password(user_id: str, password_hash: str, now_iso: str) -> None:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (password_hash, now_iso, user_id),
            )
    finally:
        conn.close()


def create_session(
    session_id: str,
    token_hash: str,
    user_id: str,
    remember_me: bool,
    created_at: str,
    expires_at: str,
) -> None:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO sessions (id, token_hash, user_id, remember_me, created_at, expires_at, revoked)
                VALUES (?, ?, ?, ?, ?, ?, 0)
                """,
                (session_id, token_hash, user_id, 1 if remember_me else 0, created_at, expires_at),
            )
    finally:
        conn.close()


def get_session_by_token_hash(token_hash: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM sessions WHERE token_hash = ?", (token_hash,)).fetchone()
    conn.close()
    return dict(row) if row else None


def revoke_session(token_hash: str) -> None:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute("UPDATE sessions SET revoked = 1 WHERE token_hash = ?", (token_hash,))
    finally:
        conn.close()


def revoke_user_sessions(user_id: str, except_token_hash: Optional[str] = None) -> None:
    conn = get_db_connection()
    try:
        with conn:
            if except_token_hash:
                conn.execute(
                    "UPDATE sessions SET revoked = 1 WHERE user_id = ? AND token_hash != ?",
                    (user_id, except_token_hash),
                )
            else:
                conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ?", (user_id,))
    finally:
        conn.close()


def create_password_reset_token(
    token_id: str, user_id: str, token_hash: str, created_at: str, expires_at: str
) -> None:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at, used)
                VALUES (?, ?, ?, ?, ?, 0)
                """,
                (token_id, user_id, token_hash, created_at, expires_at),
            )
    finally:
        conn.close()


def get_password_reset_token(token_hash: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute(
        "SELECT * FROM password_reset_tokens WHERE token_hash = ?", (token_hash,)
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def mark_password_reset_token_used(token_id: str) -> None:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute("UPDATE password_reset_tokens SET used = 1 WHERE id = ?", (token_id,))
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Operational Log, Incident, and Report Persistence (User-Isolated)
# ---------------------------------------------------------------------------

def save_batch(
    batch_id: str, filename: str, total_lines: int, created_at: str, user_id: Optional[str] = None
):
    conn = get_db_connection()
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO log_batches (id, user_id, filename, total_lines, created_at) VALUES (?, ?, ?, ?, ?)",
            (batch_id, user_id, filename, total_lines, created_at),
        )
    conn.close()


def save_parsed_logs(
    logs: List[Dict[str, Any]], batch_id: Optional[str] = None, user_id: Optional[str] = None
):
    if not logs:
        return
    conn = get_db_connection()
    rows = [
        (
            log["id"],
            batch_id or log.get("batch_id"),
            user_id,
            log.get("timestamp"),
            log["severity"],
            log["service"],
            log["message"],
            log["raw_log"],
            log["line_number"],
            json.dumps(log.get("metadata", {})),
        )
        for log in logs
    ]
    with conn:
        conn.executemany(
            """
            INSERT OR REPLACE INTO parsed_logs
            (id, batch_id, user_id, timestamp, severity, service, message, raw_log, line_number, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )
    conn.close()


def get_user_batches(user_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    """Return upload batch history ordered by most recent."""
    conn = get_db_connection()
    if user_id is not None:
        rows = conn.execute(
            "SELECT * FROM log_batches WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM log_batches ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_all_logs(
    limit: int = 500,
    offset: int = 0,
    severity: Optional[str] = None,
    service: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    query = "SELECT * FROM parsed_logs WHERE 1=1"
    params: List[Any] = []

    if user_id is not None:
        query += " AND user_id = ?"
        params.append(user_id)
    if severity and severity.upper() != "ALL":
        query += " AND severity = ?"
        params.append(severity.upper())
    if service and service.lower() != "all":
        query += " AND service = ?"
        params.append(service)
    if start_date:
        query += " AND timestamp >= ?"
        params.append(start_date)
    if end_date:
        query += " AND timestamp <= ?"
        params.append(end_date)
    if search:
        query += " AND (message LIKE ? OR raw_log LIKE ?)"
        params.extend([f"%{search}%", f"%{search}%"])

    query += " ORDER BY line_number ASC LIMIT ? OFFSET ?"
    params.extend([limit, offset])

    rows = conn.cursor().execute(query, params).fetchall()
    results = [
        {
            "id": r["id"],
            "batch_id": r["batch_id"],
            "timestamp": r["timestamp"],
            "severity": r["severity"],
            "service": r["service"],
            "message": r["message"],
            "raw_log": r["raw_log"],
            "line_number": r["line_number"],
            "metadata": json.loads(r["metadata_json"] or "{}"),
        }
        for r in rows
    ]
    conn.close()
    return results


def get_logs_by_ids(ids: List[str], user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    if not ids:
        return []
    conn = get_db_connection()
    placeholders = ",".join("?" for _ in ids)
    params: List[Any] = list(ids)
    query = f"SELECT * FROM parsed_logs WHERE id IN ({placeholders})"
    if user_id is not None:
        query += " AND user_id = ?"
        params.append(user_id)
    query += " ORDER BY line_number ASC"
    rows = conn.execute(query, params).fetchall()
    results = [
        {
            "id": r["id"],
            "batch_id": r["batch_id"],
            "timestamp": r["timestamp"],
            "severity": r["severity"],
            "service": r["service"],
            "message": r["message"],
            "raw_log": r["raw_log"],
            "line_number": r["line_number"],
            "metadata": json.loads(r["metadata_json"] or "{}"),
        }
        for r in rows
    ]
    conn.close()
    return results


def save_incident(incident_dict: Dict[str, Any], user_id: Optional[str] = None):
    conn = get_db_connection()
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO incidents
            (id, batch_id, user_id, title, service, severity, status, created_at, first_seen, last_seen,
             error_count, detection_method, detection_reason, ml_anomaly_score, evidence_log_ids_json, incident_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                incident_dict["id"],
                incident_dict.get("batch_id"),
                user_id,
                incident_dict["title"],
                incident_dict["service"],
                incident_dict["severity"],
                incident_dict.get("status", "DETECTED"),
                incident_dict["created_at"],
                incident_dict["first_seen"],
                incident_dict["last_seen"],
                incident_dict["error_count"],
                incident_dict["detection_method"],
                incident_dict["detection_reason"],
                incident_dict.get("ml_anomaly_score"),
                json.dumps(incident_dict.get("evidence_log_ids", [])),
                json.dumps(incident_dict),
            ),
        )
    conn.close()


def get_all_incidents(user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    if user_id is not None:
        rows = conn.execute(
            """
            SELECT i.incident_json
            FROM incidents i
            LEFT JOIN incident_assignments a ON a.incident_id = i.id
            WHERE i.user_id = ? OR a.assigned_to_user_id = ?
            ORDER BY i.created_at DESC
            """,
            (user_id, user_id),
        ).fetchall()
    else:
        rows = conn.execute("SELECT incident_json FROM incidents ORDER BY created_at DESC").fetchall()

    results = []
    for r in rows:
        inc = json.loads(r["incident_json"])
        assignment = _fetch_assignment_row(conn, inc["id"])
        inc["assignment"] = assignment
        results.append(inc)
    conn.close()
    return results


def get_incident_by_id(incident_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    if user_id is not None:
        row = conn.execute(
            """
            SELECT i.incident_json
            FROM incidents i
            LEFT JOIN incident_assignments a ON a.incident_id = i.id
            WHERE i.id = ? AND (i.user_id = ? OR a.assigned_to_user_id = ?)
            """,
            (incident_id, user_id, user_id),
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT incident_json FROM incidents WHERE id = ?", (incident_id,)
        ).fetchone()
    if not row:
        conn.close()
        return None
    inc = json.loads(row["incident_json"])
    inc["assignment"] = _fetch_assignment_row(conn, incident_id)
    conn.close()
    return inc


def _fetch_assignment_row(conn: sqlite3.Connection, incident_id: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(
        """
        SELECT a.incident_id, a.assigned_to_user_id, a.assigned_by_user_id, a.assigned_at,
               u.full_name as assigned_to_name, u.email as assigned_to_email
        FROM incident_assignments a
        JOIN users u ON u.id = a.assigned_to_user_id
        WHERE a.incident_id = ?
        """,
        (incident_id,),
    ).fetchone()
    return dict(row) if row else None


def assign_incident(
    incident_id: str, assigned_to_user_id: str, assigned_by_user_id: str, assigned_at: str
) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO incident_assignments
                (incident_id, assigned_to_user_id, assigned_by_user_id, assigned_at)
                VALUES (?, ?, ?, ?)
                """,
                (incident_id, assigned_to_user_id, assigned_by_user_id, assigned_at),
            )
        return _fetch_assignment_row(conn, incident_id)
    finally:
        conn.close()


def unassign_incident(incident_id: str) -> bool:
    conn = get_db_connection()
    try:
        with conn:
            cur = conn.execute(
                "DELETE FROM incident_assignments WHERE incident_id = ?", (incident_id,)
            )
            return cur.rowcount > 0
    finally:
        conn.close()


def get_incident_assignment(incident_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    res = _fetch_assignment_row(conn, incident_id)
    conn.close()
    return res


def create_incident_comment(
    comment_id: str, incident_id: str, user_id: str, content: str, now_iso: str
) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO incident_comments (id, incident_id, user_id, content, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (comment_id, incident_id, user_id, content, now_iso, now_iso),
            )
        row = conn.execute(
            """
            SELECT c.*, u.full_name as author_name, u.email as author_email
            FROM incident_comments c
            JOIN users u ON u.id = c.user_id
            WHERE c.id = ?
            """,
            (comment_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_incident_comments(incident_id: str) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT c.*, u.full_name as author_name, u.email as author_email
        FROM incident_comments c
        JOIN users u ON u.id = c.user_id
        WHERE c.incident_id = ?
        ORDER BY c.created_at ASC
        """,
        (incident_id,),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_comment_by_id(comment_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute(
        """
        SELECT c.*, u.full_name as author_name, u.email as author_email
        FROM incident_comments c
        JOIN users u ON u.id = c.user_id
        WHERE c.id = ?
        """,
        (comment_id,),
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def update_incident_comment(comment_id: str, content: str, updated_at: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                "UPDATE incident_comments SET content = ?, updated_at = ? WHERE id = ?",
                (content, updated_at, comment_id),
            )
    finally:
        conn.close()
    return get_comment_by_id(comment_id)


def delete_incident_comment(comment_id: str) -> bool:
    conn = get_db_connection()
    try:
        with conn:
            cur = conn.execute("DELETE FROM incident_comments WHERE id = ?", (comment_id,))
            return cur.rowcount > 0
    finally:
        conn.close()


def update_incident_status(incident_id: str, status: str):
    """Atomically update incident status inside a single database transaction."""
    conn = get_db_connection()
    try:
        with conn:
            row = conn.execute(
                "SELECT incident_json FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
            if row:
                inc = json.loads(row["incident_json"])
                inc["status"] = status
                conn.execute(
                    "UPDATE incidents SET status = ?, incident_json = ? WHERE id = ?",
                    (status, json.dumps(inc), incident_id),
                )
    finally:
        conn.close()


def save_incident_report(report_dict: Dict[str, Any], user_id: Optional[str] = None):
    conn = get_db_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO incident_reports
                (incident_id, report_id, user_id, generated_at, report_json, analysis_mode)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    report_dict["incident_id"],
                    report_dict["report_id"],
                    user_id,
                    report_dict["generated_at"],
                    json.dumps(report_dict),
                    report_dict.get("analysis_mode", "fallback_deterministic"),
                ),
            )
    finally:
        conn.close()


def get_incident_report(incident_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    if user_id is not None:
        row = conn.execute(
            "SELECT report_json FROM incident_reports WHERE incident_id = ? AND user_id = ?",
            (incident_id, user_id),
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT report_json FROM incident_reports WHERE incident_id = ?", (incident_id,)
        ).fetchone()
    conn.close()
    if row:
        return json.loads(row["report_json"])
    return None


def get_all_incident_reports(user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Return all persisted incident reports ordered by most recent."""
    conn = get_db_connection()
    if user_id is not None:
        rows = conn.execute(
            "SELECT report_json FROM incident_reports WHERE user_id = ? ORDER BY generated_at DESC",
            (user_id,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT report_json FROM incident_reports ORDER BY generated_at DESC"
        ).fetchall()
    conn.close()
    return [json.loads(r["report_json"]) for r in rows]


def get_dashboard_metrics(user_id: Optional[str] = None) -> Dict[str, Any]:
    conn = get_db_connection()
    cursor = conn.cursor()
    user_clause = " AND user_id = ?" if user_id is not None else ""
    user_where = " WHERE user_id = ?" if user_id is not None else ""
    p = (user_id,) if user_id is not None else ()

    total_logs = cursor.execute(f"SELECT COUNT(*) FROM parsed_logs{user_where}", p).fetchone()[0]
    total_errors = cursor.execute(
        f"SELECT COUNT(*) FROM parsed_logs WHERE severity IN ('ERROR', 'CRITICAL', 'FATAL'){user_clause}", p
    ).fetchone()[0]
    total_warnings = cursor.execute(
        f"SELECT COUNT(*) FROM parsed_logs WHERE severity IN ('WARN', 'WARNING'){user_clause}", p
    ).fetchone()[0]
    total_info = cursor.execute(
        f"SELECT COUNT(*) FROM parsed_logs WHERE severity = 'INFO'{user_clause}", p
    ).fetchone()[0]

    total_incidents = cursor.execute(f"SELECT COUNT(*) FROM incidents{user_where}", p).fetchone()[0]
    critical_incidents = cursor.execute(
        f"SELECT COUNT(*) FROM incidents WHERE severity = 'CRITICAL'{user_clause}", p
    ).fetchone()[0]
    high_incidents = cursor.execute(
        f"SELECT COUNT(*) FROM incidents WHERE severity = 'HIGH'{user_clause}", p
    ).fetchone()[0]
    medium_incidents = cursor.execute(
        f"SELECT COUNT(*) FROM incidents WHERE severity = 'MEDIUM'{user_clause}", p
    ).fetchone()[0]
    low_incidents = cursor.execute(
        f"SELECT COUNT(*) FROM incidents WHERE severity = 'LOW'{user_clause}", p
    ).fetchone()[0]

    services_rows = cursor.execute(
        f"SELECT DISTINCT service FROM parsed_logs WHERE service != 'unknown'{user_clause}", p
    ).fetchall()
    services = [r[0] for r in services_rows]

    conn.close()
    return {
        "total_logs": total_logs,
        "total_errors": total_errors,
        "total_warnings": total_warnings,
        "total_info": total_info,
        "total_incidents": total_incidents,
        "critical_incidents": critical_incidents,
        "high_incidents": high_incidents,
        "medium_incidents": medium_incidents,
        "low_incidents": low_incidents,
        "services_detected": services,
        "is_demo_mode": total_logs > 0 and any("prod.internal" in (s or "") for s in services or [""]),
        "active_llm_provider": settings.llm_provider,
    }


def get_analytics_summary(user_id: Optional[str] = None) -> Dict[str, Any]:
    """Compute historical incident analytics, error frequency buckets, and per-service health."""
    conn = get_db_connection()
    cursor = conn.cursor()
    user_clause = " AND user_id = ?" if user_id is not None else ""
    user_where = " WHERE user_id = ?" if user_id is not None else ""
    p = (user_id,) if user_id is not None else ()

    svc_log_rows = cursor.execute(
        f"""
        SELECT service,
               COUNT(*) as total_logs,
               SUM(CASE WHEN severity IN ('ERROR', 'CRITICAL', 'FATAL') THEN 1 ELSE 0 END) as error_logs,
               SUM(CASE WHEN severity IN ('WARN', 'WARNING') THEN 1 ELSE 0 END) as warn_logs,
               MAX(timestamp) as last_seen
        FROM parsed_logs
        WHERE service != 'unknown'{user_clause}
        GROUP BY service
        """,
        p,
    ).fetchall()

    svc_inc_rows = cursor.execute(
        f"""
        SELECT service,
               COUNT(*) as incident_count,
               SUM(CASE WHEN severity = 'CRITICAL' THEN 1 ELSE 0 END) as critical_count,
               SUM(CASE WHEN status = 'ANALYZED' THEN 1 ELSE 0 END) as analyzed_count
        FROM incidents{user_where}
        GROUP BY service
        """,
        p,
    ).fetchall()
    inc_by_svc = {r["service"]: dict(r) for r in svc_inc_rows}

    service_health = []
    for r in svc_log_rows:
        svc = r["service"]
        inc_info = inc_by_svc.get(svc, {})
        err_cnt = r["error_logs"] or 0
        crit_cnt = inc_info.get("critical_count") or 0
        if crit_cnt > 0 or err_cnt >= 5:
            health_status = "CRITICAL"
        elif err_cnt > 0 or (inc_info.get("incident_count") or 0) > 0:
            health_status = "DEGRADED"
        else:
            health_status = "HEALTHY"

        service_health.append(
            {
                "service": svc,
                "health_status": health_status,
                "total_logs": r["total_logs"],
                "error_logs": err_cnt,
                "warn_logs": r["warn_logs"] or 0,
                "incident_count": inc_info.get("incident_count") or 0,
                "analyzed_count": inc_info.get("analyzed_count") or 0,
                "last_seen": r["last_seen"],
            }
        )

    freq_rows = cursor.execute(
        f"""
        SELECT substr(COALESCE(timestamp, ''), 1, 16) as bucket,
               SUM(CASE WHEN severity IN ('ERROR', 'CRITICAL', 'FATAL') THEN 1 ELSE 0 END) as errors,
               SUM(CASE WHEN severity IN ('WARN', 'WARNING') THEN 1 ELSE 0 END) as warnings,
               SUM(CASE WHEN severity = 'INFO' THEN 1 ELSE 0 END) as info
        FROM parsed_logs
        WHERE timestamp IS NOT NULL AND timestamp != ''{user_clause}
        GROUP BY bucket
        ORDER BY bucket ASC
        LIMIT 24
        """,
        p,
    ).fetchall()
    error_frequency = [
        {
            "bucket": r["bucket"].replace("T", " "),
            "errors": r["errors"] or 0,
            "warnings": r["warnings"] or 0,
            "info": r["info"] or 0,
        }
        for r in freq_rows
    ]

    sev_rows = cursor.execute(
        f"SELECT severity, COUNT(*) as count FROM incidents{user_where} GROUP BY severity", p
    ).fetchall()
    severity_counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for r in sev_rows:
        if r["severity"] in severity_counts:
            severity_counts[r["severity"]] = r["count"]

    status_rows = cursor.execute(
        f"SELECT status, COUNT(*) as count FROM incidents{user_where} GROUP BY status", p
    ).fetchall()
    status_counts = {r["status"]: r["count"] for r in status_rows}

    conn.close()
    return {
        "service_health": service_health,
        "error_frequency": error_frequency,
        "severity_distribution": severity_counts,
        "status_distribution": status_counts,
    }


def clear_all_data(user_id: Optional[str] = None):
    """Clear operational data (scoped to user_id when provided, or all tables in tests)."""
    conn = get_db_connection()
    with conn:
        if user_id is not None:
            conn.execute("DELETE FROM security_alerts WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM incident_reports WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM incidents WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM parsed_logs WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM log_batches WHERE user_id = ?", (user_id,))
        else:
            conn.execute("DELETE FROM security_alerts")
            conn.execute("DELETE FROM incident_reports")
            conn.execute("DELETE FROM incidents")
            conn.execute("DELETE FROM parsed_logs")
            conn.execute("DELETE FROM log_batches")
            conn.execute("DELETE FROM password_reset_tokens")
            conn.execute("DELETE FROM sessions")
            conn.execute("DELETE FROM users")
    conn.close()


# ---------------------------------------------------------------------------
# Security Center Alert Persistence (User-Isolated & Deduplicated)
# ---------------------------------------------------------------------------

def save_security_alerts(alerts: List[Dict[str, Any]]) -> int:
    """Persist deduplicated security alerts (ignores duplicate user_id+fingerprint)."""
    if not alerts:
        return 0
    conn = get_db_connection()
    inserted = 0
    try:
        with conn:
            for a in alerts:
                cur = conn.execute(
                    """
                    INSERT OR IGNORE INTO security_alerts (
                        id, user_id, batch_id, fingerprint, category, severity, timestamp,
                        source_ip, service, sanitized_evidence, detection_rule, explanation,
                        recommended_steps_json, status, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        a["id"],
                        a.get("user_id"),
                        a.get("batch_id"),
                        a["fingerprint"],
                        a["category"],
                        a["severity"],
                        a["timestamp"],
                        a.get("source_ip"),
                        a["service"],
                        a["sanitized_evidence"],
                        a["detection_rule"],
                        a["explanation"],
                        json.dumps(a.get("recommended_steps", [])),
                        a.get("status", "New"),
                        a["created_at"],
                        a["updated_at"],
                    ),
                )
                inserted += cur.rowcount
    finally:
        conn.close()
    return inserted


def get_security_alerts(
    user_id: str,
    severity: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    query = "SELECT * FROM security_alerts WHERE user_id = ?"
    params: List[Any] = [user_id]

    if severity and severity.upper() != "ALL":
        query += " AND severity = ?"
        params.append(severity.upper())
    if category and category.lower() != "all":
        query += " AND category = ?"
        params.append(category)
    if status and status.lower() != "all":
        query += " AND status = ?"
        params.append(status)
    if start_date:
        query += " AND timestamp >= ?"
        params.append(start_date)
    if end_date:
        query += " AND timestamp <= ?"
        params.append(end_date)
    if search:
        query += " AND (sanitized_evidence LIKE ? OR explanation LIKE ? OR source_ip LIKE ? OR service LIKE ?)"
        like = f"%{search}%"
        params.extend([like, like, like, like])

    query += " ORDER BY created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [
        {
            **dict(r),
            "recommended_steps": json.loads(r["recommended_steps_json"] or "[]"),
        }
        for r in rows
    ]


def update_security_alert_status(alert_id: str, user_id: str, status: str, updated_at: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        with conn:
            cur = conn.execute(
                "UPDATE security_alerts SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (status, updated_at, alert_id, user_id),
            )
            if cur.rowcount == 0:
                return None
        row = conn.execute(
            "SELECT * FROM security_alerts WHERE id = ? AND user_id = ?", (alert_id, user_id)
        ).fetchone()
        if not row:
            return None
        return {
            **dict(row),
            "recommended_steps": json.loads(row["recommended_steps_json"] or "[]"),
        }
    finally:
        conn.close()
