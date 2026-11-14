"""SQLite persistence layer for AI DevOps Agent."""
import sqlite3
import json
from pathlib import Path
from typing import List, Optional, Dict, Any
from app.config import settings

def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(settings.database_path)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initialize database tables."""
    conn = get_db_connection()
    with conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS log_batches (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                total_lines INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS parsed_logs (
                id TEXT PRIMARY KEY,
                batch_id TEXT,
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
                generated_at TEXT NOT NULL,
                report_json TEXT NOT NULL,
                analysis_mode TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );
        """)
    conn.close()

def save_batch(batch_id: str, filename: str, total_lines: int, created_at: str):
    conn = get_db_connection()
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO log_batches (id, filename, total_lines, created_at) VALUES (?, ?, ?, ?)",
            (batch_id, filename, total_lines, created_at)
        )
    conn.close()

def save_parsed_logs(logs: List[Dict[str, Any]], batch_id: Optional[str] = None):
    conn = get_db_connection()
    with conn:
        cursor = conn.cursor()
        for log in logs:
            cursor.execute("""
                INSERT OR REPLACE INTO parsed_logs 
                (id, batch_id, timestamp, severity, service, message, raw_log, line_number, metadata_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                log["id"],
                batch_id or log.get("batch_id"),
                log.get("timestamp"),
                log["severity"],
                log["service"],
                log["message"],
                log["raw_log"],
                log["line_number"],
                json.dumps(log.get("metadata", {}))
            ))
    conn.close()

def get_all_logs(limit: int = 500, offset: int = 0, severity: Optional[str] = None, service: Optional[str] = None, search: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    query = "SELECT * FROM parsed_logs WHERE 1=1"
    params = []
    
    if severity and severity.upper() != "ALL":
        query += " AND severity = ?"
        params.append(severity.upper())
    if service and service.lower() != "all":
        query += " AND service = ?"
        params.append(service)
    if search:
        query += " AND (message LIKE ? OR raw_log LIKE ?)"
        params.extend([f"%{search}%", f"%{search}%"])
        
    query += " ORDER BY line_number ASC LIMIT ? OFFSET ?"
    params.extend([limit, offset])
    
    cursor = conn.cursor()
    rows = cursor.execute(query, params).fetchall()
    
    results = []
    for r in rows:
        results.append({
            "id": r["id"],
            "batch_id": r["batch_id"],
            "timestamp": r["timestamp"],
            "severity": r["severity"],
            "service": r["service"],
            "message": r["message"],
            "raw_log": r["raw_log"],
            "line_number": r["line_number"],
            "metadata": json.loads(r["metadata_json"] or "{}")
        })
    conn.close()
    return results

def get_logs_by_ids(ids: List[str]) -> List[Dict[str, Any]]:
    if not ids:
        return []
    conn = get_db_connection()
    placeholders = ",".join("?" for _ in ids)
    rows = conn.execute(f"SELECT * FROM parsed_logs WHERE id IN ({placeholders}) ORDER BY line_number ASC", ids).fetchall()
    results = []
    for r in rows:
        results.append({
            "id": r["id"],
            "batch_id": r["batch_id"],
            "timestamp": r["timestamp"],
            "severity": r["severity"],
            "service": r["service"],
            "message": r["message"],
            "raw_log": r["raw_log"],
            "line_number": r["line_number"],
            "metadata": json.loads(r["metadata_json"] or "{}")
        })
    conn.close()
    return results

def save_incident(incident_dict: Dict[str, Any]):
    conn = get_db_connection()
    with conn:
        conn.execute("""
            INSERT OR REPLACE INTO incidents 
            (id, batch_id, title, service, severity, status, created_at, first_seen, last_seen, 
             error_count, detection_method, detection_reason, ml_anomaly_score, evidence_log_ids_json, incident_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            incident_dict["id"],
            incident_dict.get("batch_id"),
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
            json.dumps(incident_dict)
        ))
    conn.close()

def get_all_incidents() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT incident_json FROM incidents ORDER BY created_at DESC").fetchall()
    results = [json.loads(r["incident_json"]) for r in rows]
    conn.close()
    return results

def get_incident_by_id(incident_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT incident_json FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    conn.close()
    if row:
        return json.loads(row["incident_json"])
    return None

def update_incident_status(incident_id: str, status: str):
    inc = get_incident_by_id(incident_id)
    if inc:
        inc["status"] = status
        save_incident(inc)

def save_incident_report(report_dict: Dict[str, Any]):
    conn = get_db_connection()
    with conn:
        conn.execute("""
            INSERT OR REPLACE INTO incident_reports 
            (incident_id, report_id, generated_at, report_json, analysis_mode)
            VALUES (?, ?, ?, ?, ?)
        """, (
            report_dict["incident_id"],
            report_dict["report_id"],
            report_dict["generated_at"],
            json.dumps(report_dict),
            report_dict.get("analysis_mode", "fallback_deterministic")
        ))
    conn.close()

def get_incident_report(incident_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT report_json FROM incident_reports WHERE incident_id = ?", (incident_id,)).fetchone()
    conn.close()
    if row:
        return json.loads(row["report_json"])
    return None

def get_dashboard_metrics() -> Dict[str, Any]:
    conn = get_db_connection()
    cursor = conn.cursor()
    
    total_logs = cursor.execute("SELECT COUNT(*) FROM parsed_logs").fetchone()[0]
    total_errors = cursor.execute("SELECT COUNT(*) FROM parsed_logs WHERE severity IN ('ERROR', 'CRITICAL', 'FATAL')").fetchone()[0]
    total_warnings = cursor.execute("SELECT COUNT(*) FROM parsed_logs WHERE severity IN ('WARN', 'WARNING')").fetchone()[0]
    total_info = cursor.execute("SELECT COUNT(*) FROM parsed_logs WHERE severity = 'INFO'").fetchone()[0]
    
    total_incidents = cursor.execute("SELECT COUNT(*) FROM incidents").fetchone()[0]
    critical_incidents = cursor.execute("SELECT COUNT(*) FROM incidents WHERE severity = 'CRITICAL'").fetchone()[0]
    high_incidents = cursor.execute("SELECT COUNT(*) FROM incidents WHERE severity = 'HIGH'").fetchone()[0]
    medium_incidents = cursor.execute("SELECT COUNT(*) FROM incidents WHERE severity = 'MEDIUM'").fetchone()[0]
    low_incidents = cursor.execute("SELECT COUNT(*) FROM incidents WHERE severity = 'LOW'").fetchone()[0]
    
    services_rows = cursor.execute("SELECT DISTINCT service FROM parsed_logs WHERE service != 'unknown'").fetchall()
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
        "active_llm_provider": settings.llm_provider
    }

def clear_all_data():
    """Clear database for fresh runs or tests."""
    conn = get_db_connection()
    with conn:
        conn.execute("DELETE FROM incident_reports")
        conn.execute("DELETE FROM incidents")
        conn.execute("DELETE FROM parsed_logs")
        conn.execute("DELETE FROM log_batches")
    conn.close()
