import openpyxl
from io import BytesIO
from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework.test import APITestCase
from rest_framework import status

from risk.models import (
    Department, Role, Project, RiskCategory, SubRisk, RiskEntry,
    RiskChangeRequest, AuditLog,
)
from risk.views import create_audit_log


class CreateAuditLogFKTest(APITestCase):
    """create_audit_log now stores the risk_entry/change_request FK directly
    instead of the export view having to regex-guess them back out of the
    free-text details string."""

    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.user = User.objects.create_user(username="auditor", password="password")
        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")
        self.risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            likelihood=3, impact=3, weightage=Decimal('1.0'), description="d"
        )
        self.change = RiskChangeRequest.objects.create(
            project=self.project, risk_entry=self.risk, request_type='UPDATE',
            payload={'description': 'new'}, old_payload={'description': 'd'},
            requested_by=self.user,
        )

    def test_risk_entry_fk_is_stored(self):
        create_audit_log(self.user, "UPDATE", "Risk", "Updated risk for project P1: S1", risk_entry=self.risk)
        log = AuditLog.objects.latest('id')
        self.assertEqual(log.risk_entry_id, self.risk.id)
        self.assertIsNone(log.change_request_id)

    def test_change_request_fk_is_stored(self):
        create_audit_log(self.user, "REQUEST_UPDATE", "Risk", "Requested update", change_request=self.change)
        log = AuditLog.objects.latest('id')
        self.assertEqual(log.change_request_id, self.change.id)

    def test_no_fk_when_not_supplied(self):
        create_audit_log(self.user, "DELETE", "Risk", "Deleted risk for project P1: S1")
        log = AuditLog.objects.latest('id')
        self.assertIsNone(log.risk_entry_id)
        self.assertIsNone(log.change_request_id)

    def test_risk_entry_deletion_nulls_the_fk(self):
        """on_delete=SET_NULL: deleting the risk must not cascade-delete the audit trail."""
        create_audit_log(self.user, "UPDATE", "Risk", "Updated risk for project P1: S1", risk_entry=self.risk)
        log = AuditLog.objects.latest('id')
        self.risk.delete()
        log.refresh_from_db()
        self.assertIsNone(log.risk_entry_id)
        self.assertTrue(AuditLog.objects.filter(pk=log.pk).exists())


class AuditLogExportTest(APITestCase):
    """Exercises AuditLogViewSet.export end-to-end via the real Risk workflow
    (perform_create/perform_update/approve) so the FK-based reconstruction of
    'Target Risk' / 'Proposed Changes' columns is verified against real data,
    not just unit-level create_audit_log calls."""

    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.admin_role = Role.objects.create(
            name="Admin", department=self.dept,
            module_permissions={"risks": "all", "audit_logs": {"view": True}},
        )
        self.admin = User.objects.create_superuser(username="admin", password="password", email="a@a.com")
        self.client.force_authenticate(user=self.admin)

        self.project = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")

    def _export_rows(self):
        response = self.client.get('/api/audit-logs/export/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        wb = openpyxl.load_workbook(BytesIO(response.content))
        ws = wb.active
        return list(ws.iter_rows(min_row=2, values_only=True))

    def test_direct_create_shows_target_risk_and_current_values(self):
        response = self.client.post('/api/risks/', {
            'project': self.project.id, 'sub_risk': self.sub_risk.id,
            'likelihood': 4, 'impact': 3, 'weightage': '1.0', 'description': 'Risk desc',
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        rows = self._export_rows()
        create_rows = [r for r in rows if r[2] == 'CREATE']
        self.assertEqual(len(create_rows), 1)
        target_risk, proposed_changes = create_rows[0][5], create_rows[0][6]
        self.assertEqual(target_risk, "[P1] S1")
        self.assertIn("Current Values", proposed_changes)
        self.assertIn("Description: Risk desc", proposed_changes)

    def test_update_request_shows_old_to_new_diff(self):
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            likelihood=2, impact=2, weightage=Decimal('1.0'), description="Old desc",
        )
        # Superuser update goes straight through (no pending request); the diff
        # is only produced for change-request-backed flows, so use a
        # department-scoped user instead to exercise that path.
        dept_user = User.objects.create_user(username="dept", password="password")
        dept_user.profile.role = Role.objects.create(
            name="DeptEditor", department=self.dept,
            module_permissions={"risks": "department", "audit_logs": {"view": True}},
        )
        dept_user.profile.departments.set([self.dept])
        dept_user.profile.save()
        risk.owner = self.dept
        risk.save()

        self.client.force_authenticate(user=dept_user)
        # description is Master-Data-only, so use a score field to exercise the
        # old -> new diff rendering this test is actually about.
        response = self.client.patch(f'/api/risks/{risk.id}/', {'likelihood': 3})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.admin)
        rows = self._export_rows()
        request_rows = [r for r in rows if r[2] == 'REQUEST_UPDATE']
        self.assertEqual(len(request_rows), 1)
        target_risk, proposed_changes = request_rows[0][5], request_rows[0][6]
        self.assertEqual(target_risk, "[P1] S1")
        self.assertIn("Likelihood: 2 ➔ 3", proposed_changes)

    def test_delete_has_no_target_risk_but_details_preserved(self):
        risk = RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            likelihood=2, impact=2, weightage=Decimal('1.0'), description="Gone",
        )
        response = self.client.delete(f'/api/risks/{risk.id}/')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        rows = self._export_rows()
        delete_rows = [r for r in rows if r[2] == 'DELETE']
        self.assertEqual(len(delete_rows), 1)
        # Superuser deletes cascade across mirrored projects, so the message differs
        # from a plain single-project delete, but the target risk is still in the text.
        self.assertIn("Deleted risk", delete_rows[0][4])
        self.assertIn("S1", delete_rows[0][4])
        # No FK survives a delete, so target_risk/proposed_changes stay blank —
        # the human-readable details column is the only record for this row.
        self.assertFalse(delete_rows[0][5])
        self.assertFalse(delete_rows[0][6])
