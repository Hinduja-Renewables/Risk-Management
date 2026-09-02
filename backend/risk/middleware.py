from .realtime import set_request


class SecurityHeadersMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response['Content-Security-Policy'] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            # Same-origin XHR and the /ws/live/ websocket.
            "connect-src 'self'; "
            # 'self' (not 'none') so the project-attachment PDF viewer can iframe a
            # same-origin file -- 'none' applied to every response including the
            # PDF's own, which blocked the iframe outright regardless of what
            # X_FRAME_OPTIONS said (that middleware is disabled anyway). Still
            # blocks any other site from framing this app -- only same-origin
            # framing is allowed, not a blanket allow. Note: if USE_S3 serves
            # attachments from a different origin, this alone won't unblock those.
            "frame-ancestors 'self';"
        )
        response['Permissions-Policy'] = "camera=(), microphone=(), geolocation=(), payment=()"
        response['Server'] = "Web Server"
        return response


class CurrentRequestMiddleware:
    """
    Stashes the in-flight request so realtime broadcasts fired from model signals
    can name who caused the change without threading a user through every layer.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        set_request(request)
        try:
            return self.get_response(request)
        finally:
            set_request(None)
