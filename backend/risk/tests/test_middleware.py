from django.conf import settings
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APITestCase
from rest_framework import status


class SecurityHeadersMiddlewareTest(APITestCase):
    """BreachPaddingMiddleware was removed (didn't mitigate BREACH, just added
    random padding); Strict-Transport-Security now comes from Django's native
    SecurityMiddleware via SECURE_HSTS_SECONDS instead of being hand-set."""

    def setUp(self):
        self.user = User.objects.create_user(username="u", password="password")
        self.client.force_authenticate(user=self.user)

    def test_no_breach_padding_comment_appended(self):
        response = self.client.get('/api/dashboard/')
        content = response.content.decode('utf-8', errors='ignore') if response.content else ""
        self.assertNotIn("<!-- x", content)

    def test_security_headers_present(self):
        response = self.client.get('/api/dashboard/')
        self.assertIn('Content-Security-Policy', response)
        self.assertIn('Permissions-Policy', response)
        self.assertEqual(response['Server'], 'Web Server')
        # Hand-set HSTS header was removed from SecurityHeadersMiddleware;
        # the native SecurityMiddleware only emits it for secure requests,
        # so it's intentionally absent from this plain HTTP test response.
        self.assertNotIn('Strict-Transport-Security', response)


class HSTSSettingsTest(TestCase):
    """Native SecurityMiddleware emits Strict-Transport-Security itself when
    these settings are configured, so no hand-rolled header is needed."""

    def test_hsts_settings_configured(self):
        self.assertEqual(settings.SECURE_HSTS_SECONDS, 31536000)
        self.assertTrue(settings.SECURE_HSTS_INCLUDE_SUBDOMAINS)
