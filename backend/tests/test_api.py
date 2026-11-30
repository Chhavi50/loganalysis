"""API integration tests using httpx / TestClient."""
import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app

@pytest.mark.asyncio
async def test_health_check_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "healthy"
        assert data["version"] == "0.5.0"

@pytest.mark.asyncio
async def test_load_sample_and_investigate_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 0. Register and authenticate
        reg_resp = await client.post(
            "/api/auth/register",
            json={
                "full_name": "API Integration User",
                "email": "api_flow@example.com",
                "password": "TestPassword123",
                "accept_terms": True,
            },
        )
        assert reg_resp.status_code == 201

        # 1. Reset database
        reset_resp = await client.post("/api/reset")
        assert reset_resp.status_code == 200

        # 2. Check empty dashboard metrics
        dash_resp = await client.get("/api/dashboard")
        assert dash_resp.status_code == 200
        assert dash_resp.json()["total_logs"] == 0

        # 3. Load sample log: database_timeout
        load_resp = await client.post("/api/logs/sample/database_timeout")
        assert load_resp.status_code == 200
        load_data = load_resp.json()
        assert load_data["incidents_detected"] >= 1
        assert load_data["error_count"] > 0
        
        incident_id = load_data["incidents"][0]["id"]

        # 4. List incidents
        inc_list_resp = await client.get("/api/incidents")
        assert inc_list_resp.status_code == 200
        inc_list = inc_list_resp.json()
        assert len(inc_list) >= 1

        # 5. Get single incident details
        inc_detail_resp = await client.get(f"/api/incidents/{incident_id}")
        assert inc_detail_resp.status_code == 200
        inc_detail = inc_detail_resp.json()
        assert len(inc_detail["evidence_logs"]) > 0

        # 6. Run multi-agent investigation workflow
        inv_resp = await client.post(f"/api/incidents/{incident_id}/investigate")
        assert inv_resp.status_code == 200
        inv_data = inv_resp.json()
        assert inv_data["status"] in ("SUCCESS", "PARTIAL_SUCCESS")
        assert len(inv_data["hypotheses"]) > 0
        assert len(inv_data["proposed_fixes"]) > 0

        # 7. Fetch generated report
        rep_resp = await client.get(f"/api/incidents/{incident_id}/report")
        assert rep_resp.status_code == 200
        rep_data = rep_resp.json()
        assert rep_data["incident_id"] == incident_id

        # 8. Download report as Markdown
        dl_resp = await client.get(f"/api/incidents/{incident_id}/report/download?format=markdown")
        assert dl_resp.status_code == 200
        assert dl_resp.headers["content-type"].startswith("text/markdown")
        assert f"incident_report_{incident_id}.md" in dl_resp.headers["content-disposition"]
        assert "# Incident Report" in dl_resp.text

        # 9. Verify dashboard metrics updated
        updated_dash = await client.get("/api/dashboard")
        assert updated_dash.status_code == 200
        assert updated_dash.json()["total_logs"] > 0
        assert updated_dash.json()["total_incidents"] >= 1
