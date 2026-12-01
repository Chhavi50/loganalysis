"""Tests for Phase 2 (Incident Assignment) and Phase 3 (Incident Comments)."""
from fastapi.testclient import TestClient
from app.main import app


def _register_and_login(client: TestClient, email: str, name: str):
    resp = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "Password123",
            "accept_terms": True,
        },
    )
    assert resp.status_code == 201
    return resp.json()["user"]


def test_incident_assignment_reassign_unassign_and_permissions():
    anon = TestClient(app)
    assert anon.get("/api/users").status_code == 401

    client_a = TestClient(app)
    client_b = TestClient(app)

    user_a = _register_and_login(client_a, "owner@example.com", "Alice Owner")
    user_b = _register_and_login(client_b, "assignee@example.com", "Bob Assignee")

    # User A creates an incident
    ingest = client_a.post("/api/logs/sample/pool_exhaustion")
    assert ingest.status_code == 200
    inc_id = ingest.json()["incidents"][0]["id"]

    # Initially unassigned
    initial = client_a.get(f"/api/incidents/{inc_id}/assignment")
    assert initial.status_code == 200
    assert initial.json()["assigned"] is False

    # Assign to User B
    assign_resp = client_a.post(
        f"/api/incidents/{inc_id}/assign",
        json={"assigned_to_user_id": user_b["id"]},
    )
    assert assign_resp.status_code == 200
    assert assign_resp.json()["assigned_to_user_id"] == user_b["id"]
    assert assign_resp.json()["assigned_to_name"] == "Bob Assignee"
    assert assign_resp.json()["assigned_to_email"] == "assignee@example.com"

    # User B can now see the assigned incident in their list
    b_list = client_b.get("/api/incidents").json()
    assert any(i["id"] == inc_id and i["assignment"]["assigned_to_user_id"] == user_b["id"] for i in b_list)

    # Reassign to User A
    reassign_resp = client_a.put(
        f"/api/incidents/{inc_id}/assign",
        json={"assigned_to_user_id": user_a["id"]},
    )
    assert reassign_resp.status_code == 200
    assert reassign_resp.json()["assigned_to_user_id"] == user_a["id"]

    # Missing user returns 404
    missing_user = client_a.post(
        f"/api/incidents/{inc_id}/assign",
        json={"assigned_to_user_id": "usr_nonexistent"},
    )
    assert missing_user.status_code == 404

    # Missing incident returns 404
    missing_inc = client_a.post(
        "/api/incidents/inc_nonexistent/assign",
        json={"assigned_to_user_id": user_a["id"]},
    )
    assert missing_inc.status_code == 404

    # Remove assignment
    del_resp = client_a.delete(f"/api/incidents/{inc_id}/assign")
    assert del_resp.status_code == 200
    assert del_resp.json()["assigned"] is False
    assert client_a.get(f"/api/incidents/{inc_id}/assignment").json()["assigned"] is False


def test_incident_comments_crud_chronological_and_permissions():
    client_a = TestClient(app)
    client_b = TestClient(app)

    _register_and_login(client_a, "c_owner@example.com", "Alice Author")
    user_b = _register_and_login(client_b, "c_collab@example.com", "Bob Collaborator")

    ingest = client_a.post("/api/logs/sample/database_timeout")
    assert ingest.status_code == 200
    inc_id = ingest.json()["incidents"][0]["id"]

    # Assign to Bob so Bob also has access to the incident
    assert client_a.post(f"/api/incidents/{inc_id}/assign", json={"assigned_to_user_id": user_b["id"]}).status_code == 200

    # Add two comments chronologically
    c1 = client_a.post(f"/api/incidents/{inc_id}/comments", json={"content": "Investigating DB network latency."})
    assert c1.status_code == 201
    c1_id = c1.json()["id"]
    assert c1.json()["author_name"] == "Alice Author"

    c2 = client_b.post(f"/api/incidents/{inc_id}/comments", json={"content": "Checking VPC security groups."})
    assert c2.status_code == 201

    comments = client_a.get(f"/api/incidents/{inc_id}/comments").json()
    assert len(comments) == 2
    assert comments[0]["id"] == c1_id

    # Bob cannot edit or delete Alice's comment -> 403
    assert client_b.put(f"/api/incidents/{inc_id}/comments/{c1_id}", json={"content": "Tampered"}).status_code == 403
    assert client_b.delete(f"/api/incidents/{inc_id}/comments/{c1_id}").status_code == 403

    # Alice can edit and delete her own comment
    edited = client_a.put(f"/api/incidents/{inc_id}/comments/{c1_id}", json={"content": "Updated latency note."})
    assert edited.status_code == 200
    assert edited.json()["content"] == "Updated latency note."

    deleted = client_a.delete(f"/api/incidents/{inc_id}/comments/{c1_id}")
    assert deleted.status_code == 200

    remaining = client_a.get(f"/api/incidents/{inc_id}/comments").json()
    assert len(remaining) == 1
    assert remaining[0]["author_name"] == "Bob Collaborator"
