import json

from channels.generic.websocket import AsyncWebsocketConsumer

from .realtime import LIVE_GROUP


class LiveConsumer(AsyncWebsocketConsumer):
    """One socket per browser tab. Carries change notifications, nothing else."""

    async def connect(self):
        user = self.scope.get('user')
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return
        # Everyone hears about shared data; per-user groups carry personal ones.
        self.joined = [LIVE_GROUP, f'user.{user.id}']
        for group in self.joined:
            await self.channel_layer.group_add(group, self.channel_name)
        await self.accept()
        await self.send(json.dumps({'resource': '__connected__'}))

    async def disconnect(self, code):
        for group in getattr(self, 'joined', []):
            await self.channel_layer.group_discard(group, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        # Client heartbeat. Replying proves the socket is alive end to end, which
        # a silently-dropped TCP connection behind a proxy otherwise never reveals.
        if text_data == 'ping':
            await self.send('pong')

    async def live_event(self, message):
        await self.send(json.dumps(message['event']))
