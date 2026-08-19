"""
Websocket fan-out for live UI updates.

An event says only *what kind of thing changed* -- never the record itself -- so
the REST API stays the single place that decides what a given user may read.
Clients react by silently refetching whatever they already have permission to see.
"""
import logging
import threading
import time

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

logger = logging.getLogger(__name__)

LIVE_GROUP = 'live'

_state = threading.local()


def set_request(request):
    """Called by CurrentRequestMiddleware; None clears it at the end of the request."""
    _state.request = request


def current_actor():
    """(id, display name) of whoever is driving the current request, if anyone.

    Read lazily rather than at middleware time because DRF authenticates the JWT
    cookie inside the view, long after the middleware chain has run.
    """
    user = getattr(getattr(_state, 'request', None), 'user', None)
    if user is None or not getattr(user, 'is_authenticated', False):
        return None, None
    return user.id, (user.get_full_name() or user.username)


def broadcast(resource, project=None, group=LIVE_GROUP, **extra):
    """Tell connected clients that `resource` changed, once the DB agrees it did.

    Deferred to commit so a client that refetches immediately cannot read
    pre-change data, and dropped silently on rollback.
    """
    actor_id, actor = current_actor()
    event = {
        'resource': resource,
        'project': project,
        'actor': actor,
        'actor_id': actor_id,
        'ts': int(time.time() * 1000),
        **extra,
    }
    transaction.on_commit(lambda: _send(group, event))


# Identical invalidation events fired back-to-back (a queryset delete, a bulk
# import, an audit-log write riding along with its own change) say the same thing
# to the client, so collapsing them inside this window costs nothing: the client
# refetches once and sees every change either way.
COALESCE_SECONDS = 0.1


def _send(group, event):
    key = (group, event['resource'], event.get('project'))
    now = time.monotonic()
    seen = getattr(_state, 'seen', None)
    if seen is None:
        seen = _state.seen = {}
    if now - seen.get(key, 0.0) < COALESCE_SECONDS:
        return
    if len(seen) > 200:
        seen = _state.seen = {k: t for k, t in seen.items() if now - t < 1.0}
    seen[key] = now

    layer = get_channel_layer()
    if layer is None:
        return
    try:
        async_to_sync(layer.group_send)(group, {'type': 'live.event', 'event': event})
    except Exception:
        # A dead channel layer degrades the UI to polling; it must never break
        # the request that triggered the change.
        logger.warning('realtime broadcast failed for %s', event.get('resource'), exc_info=True)
