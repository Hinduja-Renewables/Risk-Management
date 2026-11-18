from datetime import date
from decimal import Decimal
from rest_framework.test import APITestCase
from rest_framework import status
from django.contrib.auth.models import User
from risk.models import Department, Role, Project, RiskCategory, SubRisk, RiskEntry, RiskSnapshot


class WatchlistAndCompareTestBase(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.role = Role.objects.create(
            name="Admin", department=self.dept,
            module_permissions={"dashboard": "view", "projects": "edit"},
            column_permissions={"likelihood": "edit", "impact": "edit"},
        )
        self.user = User.objects.create_user(username="admin", password="password")
        profile = self.user.profile
        profile.departments.set([self.dept])
        profile.role = self.role
        profile.save()

        self.p1 = Project.objects.create(name="P1", code="P1", stage="Pipeline")
        self.p2 = Project.objects.create(name="P2", code="P2", stage="Pipeline")
        profile.assigned_projects.add(self.p1)  # p2 deliberately not visible

        self.category = RiskCategory.objects.create(name="C1")
        self.sub_risk = SubRisk.objects.create(category=self.category, name="S1")
        self.client.force_authenticate(user=self.user)

    def snap(self, project, snap_date, score):
        return RiskSnapshot.objects.create(
            project=project, sub_risk=self.sub_risk, snapshot_date=snap_date,
            risk_score=Decimal(str(score)), likelihood=3, impact=3, weightage=Decimal('1.0'),
        )


class CompareSnapshotsAllProjectsTest(WatchlistAndCompareTestBase):
    URL = '/api/projects/compare_snapshots/'

    def test_project_param_is_optional_and_defaults_to_all(self):
        self.snap(self.p1, date(2026, 1, 1), 2.0)
        self.snap(self.p1, date(2026, 6, 1), 3.0)
        res = self.client.get(self.URL, {'date_a': '2026-01-01', 'date_b': '2026-06-01'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['project'], 'all')
        self.assertEqual(res.data['project_name'], 'All Projects')
        self.assertEqual(len(res.data['results']), 1)
        row = res.data['results'][0]
        self.assertEqual(row['project_code'], 'P1')
        self.assertEqual(row['status'], 'changed')
        self.assertIn('risk_score', row['changed_fields'])

    def test_all_only_includes_visible_projects(self):
        self.snap(self.p1, date(2026, 1, 1), 2.0)
        self.snap(self.p2, date(2026, 1, 1), 2.0)
        self.snap(self.p2, date(2026, 6, 1), 4.0)
        res = self.client.get(self.URL, {'project': 'all', 'date_a': '2026-01-01', 'date_b': '2026-06-01'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual({r['project_code'] for r in res.data['results']}, {'P1'})
        self.assertEqual(res.data['results'][0]['status'], 'removed')

    def test_same_sub_risk_across_projects_is_not_merged(self):
        # Rows are keyed by (project, sub_risk); keying by sub_risk alone would collapse these.
        self.user.is_superuser = True
        self.user.save()
        for p in (self.p1, self.p2):
            self.snap(p, date(2026, 1, 1), 2.0)
            self.snap(p, date(2026, 6, 1), 3.0)
        res = self.client.get(self.URL, {'date_a': '2026-01-01', 'date_b': '2026-06-01'})
        self.assertEqual([r['project_code'] for r in res.data['results']], ['P1', 'P2'])

    def test_single_project_still_supported(self):
        self.snap(self.p1, date(2026, 1, 1), 2.0)
        res = self.client.get(self.URL, {'project': self.p1.id, 'date_a': '2026-01-01', 'date_b': '2026-06-01'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['project'], self.p1.id)
        self.assertEqual(res.data['project_name'], 'P1')

    def test_invisible_project_returns_404(self):
        res = self.client.get(self.URL, {'project': self.p2.id, 'date_a': '2026-01-01', 'date_b': '2026-06-01'})
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_dates_still_required(self):
        res = self.client.get(self.URL, {'date_a': '2026-01-01'})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class HighestScoreToDateTest(WatchlistAndCompareTestBase):
    def setUp(self):
        super().setUp()
        self.entry = RiskEntry.objects.create(
            project=self.p1, sub_risk=self.sub_risk,
            likelihood=4, impact=5, weightage=1.0, description="H",
        )  # score 4.0

    def highest(self):
        res = self.client.get('/api/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return res.data['top_highest_ever_risks']

    def test_shows_last_snapshot_score_date_and_delta(self):
        self.snap(self.p1, date(2026, 1, 1), 3.5)
        self.snap(self.p1, date(2026, 6, 1), 3.0)
        [row] = self.highest()
        self.assertEqual(row['risk_id'], self.entry.id)
        self.assertEqual(row['score'], 4.0)
        self.assertEqual(row['last_snapshot_score'], 3.0)
        self.assertEqual(row['last_snapshot_date'], '2026-06-01')
        self.assertEqual(row['delta_vs_last_snapshot'], 1.0)
        self.assertEqual(row['previous_high'], 3.5)

    def test_excludes_risks_that_have_not_crossed_their_historical_high(self):
        self.snap(self.p1, date(2026, 1, 1), 5.0)
        self.assertEqual(self.highest(), [])

    def test_excludes_risks_with_no_snapshot_history(self):
        self.assertEqual(self.highest(), [])

    def test_watchlist_rows_carry_risk_id_for_highlight_links(self):
        self.snap(self.p1, date(2026, 1, 1), 2.0)
        res = self.client.get('/api/dashboard/')
        for row in res.data['top_score_deltas']:
            self.assertEqual(row['risk_id'], self.entry.id)
        for risk in res.data['all_risks']:
            self.assertEqual(risk['category_name'], 'C1')
            self.assertEqual(risk['category_id'], self.category.id)
