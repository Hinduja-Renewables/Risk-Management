from http.cookies import SimpleCookie

from channels.db import database_sync_to_async
from channels.security.websocket import AllowedHostsOriginValidator
from django.contrib.auth.models import AnonymousUser

from .authenticate import JWTCookieAuthentication


@database_sync_to_async
def _user_from_token(raw_token):
    auth = JWTCookieAuthentication()
    try:
        return auth.get_user(auth.get_validated_token(raw_token))
    except Exception:
        return AnonymousUser()


class JWTCookieAuthMiddleware:
    """Resolves scope['user'] from the same access_token cookie the REST API uses."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        raw_token = None
        for name, value in scope.get('headers', []):
            if name == b'cookie':
                morsel = SimpleCookie(value.decode('latin-1')).get('access_token')
                raw_token = morsel.value if morsel else None
                break
        scope['user'] = await _user_from_token(raw_token) if raw_token else AnonymousUser()
        return await self.inner(scope, receive, send)


class OriginCheck:
    """
    Rejects websocket handshakes whose Origin isn't one of ALLOWED_HOSTS.

    Channels' AllowedHostsOriginValidator is a factory that reads ALLOWED_HOSTS
    once, when core.asgi is imported. Building it per connection instead means
    the check reflects the settings actually in force -- which is what makes it
    verifiable, and what stops a settings change from silently not applying.
    """

    def __init__(self, application):
        self.application = application

    async def __call__(self, scope, receive, send):
        return await AllowedHostsOriginValidator(self.application)(scope, receive, send)
