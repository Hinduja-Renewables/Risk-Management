from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from risk.models import Project, RiskCategory, SubRisk, RiskEntry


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
        resp = self.client.patch(
            f"/api/risks/{self.r1.id}/", {"description": "changed"}, format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.r1.refresh_from_db()
        self.r2.refresh_from_db()
        self.assertEqual(self.r1.description, "changed")
        self.assertEqual(self.r2.description, "orig")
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

    def test_create_stays_on_its_project(self):
        other = SubRisk.objects.create(category=self.category, name="S2")
        resp = self.client.post(
            "/api/risks/",
            {"project": self.p1.id, "sub_risk": other.id, "description": "new",
             "likelihood": 2, "impact": 2, "weightage": 1.0},
            format="json",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(RiskEntry.objects.filter(sub_risk=other).count(), 1)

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
