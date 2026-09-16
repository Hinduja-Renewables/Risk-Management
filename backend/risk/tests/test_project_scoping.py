from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from risk.models import Department, Project, RiskCategory, SubRisk, RiskEntry


class RiskProjectScopingTest(APITestCase):
    """A superuser editing one project's risk sheet must not rewrite the same
    sub-risk on every other project. Fan-out is opt-in per request (the Master
    Data page sets apply_to_all_projects), not implied by being a superuser."""

    def setUp(self):
        self.admin = User.objects.create_superuser(username="admin", password="pw")
        self.client.force_authenticate(self.admin)
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")
        self.p1 = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.p2 = Project.objects.create(name="P2", code="P2", stage="Pipeline")
        self.r1 = RiskEntry.objects.create(
            project=self.p1, sub_risk=self.sub_risk, description="orig",
            likelihood=3, impact=3, weightage=1.0,
        )
        self.r2 = RiskEntry.objects.create(
            project=self.p2, sub_risk=self.sub_risk, description="orig",
            likelihood=3, impact=3, weightage=1.0,
        )

    def test_edit_stays_on_its_project(self):
        # owner is one of the fields sync_risk_across_projects copies onto every
        # mirror entry, so it's the right canary for accidental fan-out.
        dept = Department.objects.create(name="Finance")
        resp = self.client.patch(
            f"/api/risks/{self.r1.id}/", {"owner": dept.id}, format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.r1.refresh_from_db()
        self.r2.refresh_from_db()
        self.assertEqual(self.r1.owner_id, dept.id)
        self.assertIsNone(self.r2.owner_id)
        self.assertEqual(RiskEntry.objects.count(), 2)

    def test_master_data_edit_still_propagates(self):
        resp = self.client.patch(
            f"/api/risks/{self.r1.id}/",
            {"description": "changed", "apply_to_all_projects": True},
            format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.r2.refresh_from_db()
        self.assertEqual(self.r2.description, "changed")

    def test_create_always_reaches_every_project(self):
        # A new risk is portfolio-wide even when added from a single project's
        # risk sheet (no apply_to_all_projects flag). Only later edits stay local.
        other = SubRisk.objects.create(category=self.category, name="S2")
        resp = self.client.post(
            "/api/risks/",
            {"project": self.p1.id, "sub_risk": other.id, "description": "new",
             "likelihood": 2, "impact": 2, "weightage": 1.0},
            format="json",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            set(RiskEntry.objects.filter(sub_risk=other).values_list("project_id", flat=True)),
            {self.p1.id, self.p2.id},
        )

    def test_delete_stays_on_its_project(self):
        resp = self.client.delete(f"/api/risks/{self.r1.id}/")
        self.assertEqual(resp.status_code, 204)
        self.assertFalse(RiskEntry.objects.filter(id=self.r1.id).exists())
        self.assertTrue(RiskEntry.objects.filter(id=self.r2.id).exists())

    def test_master_data_delete_still_propagates(self):
        resp = self.client.delete(
            f"/api/risks/{self.r1.id}/?apply_to_all_projects=true"
        )
        self.assertEqual(resp.status_code, 204)
        self.assertFalse(RiskEntry.objects.filter(sub_risk=self.sub_risk).exists())


class RiskDescriptionLockedOnUpdateTest(APITestCase):
    """Description/taxonomy are Master-Data-only. A score edit that echoes the
    current description back must not record it as a proposed change."""

    def setUp(self):
        self.admin = User.objects.create_superuser(username="admin2", password="pw")
        self.client.force_authenticate(self.admin)
        category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=category, name="S1")
        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk, description="orig",
            likelihood=3, impact=3, weightage=1.0,
        )

    def test_score_edit_cannot_change_description(self):
        resp = self.client.patch(
            f"/api/risks/{self.risk.id}/",
            {"likelihood": 5, "description": "sneaky rewrite"},
            format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.likelihood, 5)
        self.assertEqual(self.risk.description, "orig")

    def test_master_data_can_still_change_description(self):
        resp = self.client.patch(
            f"/api/risks/{self.risk.id}/",
            {"description": "renamed", "apply_to_all_projects": True},
            format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.risk.refresh_from_db()
        self.assertEqual(self.risk.description, "renamed")
