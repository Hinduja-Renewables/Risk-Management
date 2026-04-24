from django.test import TestCase
from django.contrib.auth.models import User
from risk.models import Department, Role, Project, RiskCategory, SubRisk, RiskEntry
from decimal import Decimal

class RiskModelTest(TestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.role = Role.objects.create(
            name="Admin", 
            department=self.dept,
            column_permissions={"impact": "edit"},
            module_permissions={"dashboard": "view"}
        )
        self.user = User.objects.create_user(username="testuser", password="password")
        self.project = Project.objects.create(
            name="Test Project", 
            code="TEST-001", 
            stage="Pipeline"
        )
        self.category = RiskCategory.objects.create(name="Strategic")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="Market Risk")

    def test_risk_score_calculation(self):
        """Test that risk score is correctly calculated as (L*I*W)/5"""
        entry = RiskEntry.objects.create(
            project=self.project,
            sub_risk=self.sub_risk,
            likelihood=4,
            impact=3,
            weightage=Decimal('1.25'),
            description="Test risk"
        )
        # (4 * 3 * 1.25) / 5 = 15 / 5 = 3.0
        self.assertEqual(float(entry.risk_score), 3.0)

    def test_risk_score_update(self):
        """Test that risk score updates when fields change"""
        entry = RiskEntry.objects.create(
            project=self.project,
            sub_risk=self.sub_risk,
            likelihood=2,
            impact=2,
            weightage=Decimal('1.0'),
            description="Test risk"
        )
        self.assertEqual(float(entry.risk_score), 0.8)
        
        entry.likelihood = 5
        entry.impact = 5
        entry.save()
        # (5 * 5 * 1.0) / 5 = 5.0
        self.assertEqual(float(entry.risk_score), 5.0)

    def test_project_code_uniqueness(self):
        """Test that project codes must be unique"""
        with self.assertRaises(Exception):
            Project.objects.create(name="Another", code="TEST-001")
