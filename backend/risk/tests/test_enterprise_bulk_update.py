from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from risk.models import EnterpriseRisk


class EnterpriseBulkUpdateTest(APITestCase):
    URL = '/api/enterprise-risks/bulk_update/'

    def setUp(self):
        self.user = User.objects.create_superuser(username='root', password='pw')
        self.client.force_authenticate(user=self.user)
        self.a = EnterpriseRisk.objects.create(risk_title='A', risk_owner='X', likelihood=3, impact=5)
        self.b = EnterpriseRisk.objects.create(risk_title='B', risk_owner='X', likelihood=4, impact=5)
        self.c = EnterpriseRisk.objects.create(risk_title='C', risk_owner='X')

    def test_updates_only_selected_rows_and_whitelisted_fields(self):
        res = self.client.post(self.URL, {
            'ids': [self.a.id, self.b.id],
            'changes': {'risk_owner': 'CFO', 'risk_score': 1.0},  # score is not bulk-editable
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['updated'], 2)
        for r in (self.a, self.b, self.c):
            r.refresh_from_db()
        self.assertEqual((self.a.risk_owner, self.b.risk_owner, self.c.risk_owner), ('CFO', 'CFO', 'X'))
        self.assertEqual((self.a.risk_score, self.b.risk_score), (3.0, 4.0))

    def test_score_is_likelihood_x_impact_over_5(self):
        self.assertEqual(EnterpriseRisk.compute_score(4, 5), 4.0)
        self.assertEqual(EnterpriseRisk.compute_score(2, 3), 1.2)
        self.assertIsNone(EnterpriseRisk.compute_score(None, 3))

    def test_rejects_empty_selection_or_changes(self):
        self.assertEqual(self.client.post(self.URL, {'ids': [], 'changes': {'risk_owner': 'Y'}}, format='json').status_code, 400)
        self.assertEqual(self.client.post(self.URL, {'ids': [self.a.id], 'changes': {'risk_score': 1}}, format='json').status_code, 400)
