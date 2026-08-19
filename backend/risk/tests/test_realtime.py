import asyncio

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.conf import settings
from django.contrib.auth.models import User
from django.test import SimpleTestCase, TestCase, TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import AccessToken

from core.asgi import application
from risk.models import Project, RiskCategory, RiskEntry, SubRisk
from risk.realtime import LIVE_GROUP

IN_MEMORY = {'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}


def receive(layer, channel, timeout=2):
    async def go():
        return await asyncio.wait_for(layer.receive(channel), timeout)
    return async_to_sync(go)()


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class BroadcastTest(TestCase):
    def setUp(self):
        self.project = Project.objects.create(name='Solar One', code='S1')
        category = RiskCategory.objects.create(name='Land')
        self.sub_risk = SubRisk.objects.create(category=category, name='Title dispute')

    def test_saving_a_risk_announces_it_once_the_transaction_commits(self):
        layer = get_channel_layer()
        async_to_sync(layer.group_add)(LIVE_GROUP, 'probe')

        with self.captureOnCommitCallbacks(execute=True):
            RiskEntry.objects.create(
                project=self.project, sub_risk=self.sub_risk,
                description='x', likelihood=3, impact=3,
            )

        event = receive(layer, 'probe')['event']
        self.assertEqual(event['resource'], 'risks')
        self.assertEqual(event['project'], self.project.id)

    def test_nothing_is_announced_before_commit(self):
        layer = get_channel_layer()
        async_to_sync(layer.group_add)(LIVE_GROUP, 'probe')

        RiskEntry.objects.create(
            project=self.project, sub_risk=self.sub_risk,
            description='x', likelihood=3, impact=3,
        )

        with self.assertRaises(asyncio.TimeoutError):
            receive(layer, 'probe', timeout=0.3)


@override_settings(CHANNEL_LAYERS=IN_MEMORY, ALLOWED_HOSTS=['localhost'])
class WebsocketAuthTest(TransactionTestCase):
    """The socket is authenticated purely by the access_token cookie and guarded
    by an origin check, so every branch of that gate is pinned down here."""

    def _connect(self, cookie=None, origin=b'http://localhost'):
        # The whole handshake has to happen in one event loop, so connect and
        # disconnect share a single coroutine rather than two async_to_sync calls.
        async def go():
            headers = [(b'origin', origin)] if origin else []
            if cookie:
                headers.append((b'cookie', cookie.encode()))
            communicator = WebsocketCommunicator(application, '/ws/live/', headers=headers)
            connected, _ = await communicator.connect()
            try:
                await communicator.disconnect()
            except Exception:
                pass  # a rejected socket has nothing left to close
            return connected

        return async_to_sync(go)()

    def test_socket_without_a_token_is_rejected(self):
        self.assertFalse(self._connect())

    def test_socket_with_a_garbage_token_is_rejected(self):
        self.assertFalse(self._connect('access_token=not-a-jwt'))

    def test_socket_with_a_valid_token_cookie_connects(self):
        self.assertTrue(self._connect(self._token()))

    def test_socket_from_a_foreign_origin_is_rejected(self):
        self.assertFalse(self._connect(self._token(), origin=b'https://evil.example'))

    def test_socket_without_an_origin_header_is_rejected(self):
        self.assertFalse(self._connect(self._token(), origin=None))

    @override_settings(ALLOWED_HOSTS=['*'])
    def test_wildcard_allowed_hosts_disables_the_origin_check(self):
        """Documents a real footgun rather than asserting it is fine: with
        ALLOWED_HOSTS='*' (the settings default when the env var is unset) any
        origin gets through, and SameSite=Strict on the cookie is the only thing
        left standing between a third-party page and an authenticated socket.
        Deployments must set ALLOWED_HOSTS."""
        self.assertTrue(self._connect(self._token(), origin=b'https://evil.example'))

    def _token(self):
        user = User.objects.create_user(username='live', password='pw')
        return f'access_token={AccessToken.for_user(user)}'


class ChannelLayerConfigTest(SimpleTestCase):
    def test_socket_timeout_outlasts_the_blocking_read(self):
        """
        A receiving consumer parks on BZPOPMIN for `brpop_timeout` seconds. If the
        socket read deadline is not comfortably longer, that deadline fires first
        and takes the websocket down with it -- which is exactly what redis-py 8
        caused by changing socket_timeout's default from None to 5s, matching
        channels_redis' brpop_timeout precisely.

        Pinned here so a dependency bump fails the build rather than production.
        """
        from channels_redis.core import RedisChannelLayer

        socket_timeout = settings.REDIS_CHANNEL_HOSTS[0]['socket_timeout']
        self.assertGreater(
            socket_timeout, RedisChannelLayer.brpop_timeout * 2,
            'CHANNEL_LAYERS socket_timeout must leave room for the blocking read',
        )
