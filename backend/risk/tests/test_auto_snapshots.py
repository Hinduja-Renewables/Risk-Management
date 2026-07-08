from django.test import TestCase
from django.core.management import call_command
from django.utils import timezone
from django.contrib.auth.models import User
from risk.models import Project, RiskCategory, SubRisk, RiskEntry, RiskSnapshot
from unittest.mock import patch
from datetime import date, datetime, timezone as datetime_timezone
from decimal import Decimal

class AutoCreateSnapshotsTest(TestCase):
    def setUp(self):
        self.project = Project.objects.create(name="Snapshot Project", code="SNAP-001", stage="Pipeline")
        self.category = RiskCategory.objects.create(name="Strategic")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="Market Risk")
        self.entry = RiskEntry.objects.create(
            project=self.project,
            sub_risk=self.sub_risk,
            likelihood=4,
            impact=3,
            weightage=Decimal('1.0'),
            description="Test risk"
        )
        self.superuser = User.objects.create_superuser(username="admin", password="password")

    def test_run_non_snapshot_day(self):
        """On a non-snapshot day (e.g. June 2nd), command should not create snapshots unless --force is used."""
        # June 2nd, 2026 is a Tuesday (non-snapshot day: not a Friday, not the last day of the month)
        target_dt = datetime(2026, 6, 2, 13, 30, tzinfo=datetime_timezone.utc)

        with patch('django.utils.timezone.now', return_value=target_dt):
            call_command('auto_create_snapshots')
            self.assertEqual(RiskSnapshot.objects.count(), 0)

    def test_run_snapshot_day_friday(self):
        """On a Friday, command should create snapshots."""
        # June 5th, 2026 is a Friday
        target_dt = datetime(2026, 6, 5, 13, 30, tzinfo=datetime_timezone.utc)

        with patch('django.utils.timezone.now', return_value=target_dt):
            call_command('auto_create_snapshots')
            self.assertEqual(RiskSnapshot.objects.count(), 1)
            snap = RiskSnapshot.objects.first()
            self.assertEqual(snap.project, self.project)
            self.assertEqual(snap.snapshot_date, date(2026, 6, 5))

    def test_run_snapshot_day_last_day(self):
        """On the last day of the month (e.g. June 30th), command should create snapshots."""
        target_dt = datetime(2026, 6, 30, 13, 30, tzinfo=datetime_timezone.utc)
        
        with patch('django.utils.timezone.now', return_value=target_dt):
            call_command('auto_create_snapshots')
            self.assertEqual(RiskSnapshot.objects.count(), 1)
            snap = RiskSnapshot.objects.first()
            self.assertEqual(snap.snapshot_date, date(2026, 6, 30))

    def test_run_force(self):
        """Using --force should create snapshots regardless of the day."""
        target_dt = datetime(2026, 6, 2, 13, 30, tzinfo=datetime_timezone.utc)
        
        with patch('django.utils.timezone.now', return_value=target_dt):
            call_command('auto_create_snapshots', '--force')
            self.assertEqual(RiskSnapshot.objects.count(), 1)

    def test_history_latest_endpoint(self):
        """Test views history endpoint with latest=true."""
        # Create multiple snapshots in June 2026
        RiskSnapshot.objects.create(
            project=self.project,
            sub_risk=self.sub_risk,
            risk_score=Decimal('2.4'),
            snapshot_date=date(2026, 6, 1)
        )
        RiskSnapshot.objects.create(
            project=self.project,
            sub_risk=self.sub_risk,
            risk_score=Decimal('3.0'),
            snapshot_date=date(2026, 6, 7)
        )

        self.client.force_login(self.superuser)
        
        # Without latest=true, should return both
        res = self.client.get('/api/projects/history/?project={}&month=2026-06'.format(self.project.id))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()), 2)

        # With latest=true, should return only the latest (June 7th)
        res_latest = self.client.get('/api/projects/history/?project={}&month=2026-06&latest=true'.format(self.project.id))
        self.assertEqual(res_latest.status_code, 200)
        self.assertEqual(len(res_latest.json()), 1)
        self.assertEqual(float(res_latest.json()[0]['risk_score']), 3.0)
        self.assertEqual(res_latest.json()[0]['snapshot_date'], '2026-06-07')
