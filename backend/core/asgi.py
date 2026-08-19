import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')

from django.core.asgi import get_asgi_application

# Must be built before importing anything that touches models.
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import AllowedHostsOriginValidator  # noqa: E402
from django.urls import path  # noqa: E402

from risk.consumers import LiveConsumer  # noqa: E402
from risk.wsauth import JWTCookieAuthMiddleware  # noqa: E402

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    # Origin check first: the socket authenticates from a cookie, so without it a
    # third-party page could open an authenticated socket against this host.
    'websocket': AllowedHostsOriginValidator(
        JWTCookieAuthMiddleware(URLRouter([
            path('ws/live/', LiveConsumer.as_asgi()),
        ]))
    ),
})
