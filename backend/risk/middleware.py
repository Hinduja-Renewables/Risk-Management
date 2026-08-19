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
            "frame-ancestors 'none';"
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
