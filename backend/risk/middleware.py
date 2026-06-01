import random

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
            "frame-ancestors 'none';"
        )
        response['Permissions-Policy'] = "camera=(), microphone=(), geolocation=(), payment=()"
        response['Strict-Transport-Security'] = "max-age=31536000; includeSubDomains"
        response['Server'] = "Web Server"
        return response

class BreachPaddingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        
        # Bypass streaming responses to prevent errors
        if getattr(response, 'streaming', False):
            return response
            
        content_type = response.get('Content-Type', '')
        if 'text/html' in content_type and hasattr(response, 'content'):
            padding_len = random.randint(16, 128)
            padding = f" <!-- {'x' * padding_len} -->".encode('utf-8')
            response.content += padding
            if 'Content-Length' in response:
                response['Content-Length'] = str(len(response.content))
        return response
