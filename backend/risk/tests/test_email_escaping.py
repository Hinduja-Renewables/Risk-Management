from django.test import TestCase
from django.core import mail
from django.contrib.auth.models import User
from risk.models import Department, Project, RiskChangeRequest
from risk.email_utils import send_daily_digest_for_user

PAYLOAD_XSS = "<img src=x onerror=alert(1)>"


class DailyDigestEscapingTest(TestCase):
    """Guards against regressing the HTML-injection fix in _format_changes:
    RiskChangeRequest.payload is user-submitted and the digest template
    renders changes_summary with |safe, so values must be pre-escaped."""

    def setUp(self):
        self.dept = Department.objects.create(name="Finance")
        self.admin = User.objects.create_user(
            username="digest_admin", email="digest_admin@example.com", password="Password123"
        )
        self.project = Project.objects.create(name="Test Project", code="TP-1", stage="Pipeline")
        RiskChangeRequest.objects.create(
            project=self.project,
            request_type="CREATE",
            status="PENDING",
            payload={"sub_risk_name": "New Risk", "description": PAYLOAD_XSS},
        )

    def test_malicious_payload_value_is_escaped_in_digest_email(self):
        send_daily_digest_for_user(self.admin, "admin")

        self.assertEqual(len(mail.outbox), 1)
        html_body = mail.outbox[0].alternatives[0][0]
        self.assertNotIn(PAYLOAD_XSS, html_body)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", html_body)
