import re

from django.contrib import admin
from django.urls import path, re_path, include
from django.conf import settings
from django.views.static import serve as serve_static

urlpatterns = [
    path('hrepl-secure-portal-admin/', admin.site.urls),
    path('api/', include('risk.urls')),
]

# Uploaded project attachments have nowhere else to be served from in this
# deployment (no S3/CDN) -- nginx proxies /media/ here the same way it does
# /api/, so this needs to work regardless of DEBUG. django.conf.urls.static's
# static() helper no-ops unless DEBUG=True, so call the view directly instead.
urlpatterns += [
    re_path(
        r'^%s(?P<path>.*)$' % re.escape(settings.MEDIA_URL.lstrip('/')),
        serve_static,
        {'document_root': settings.MEDIA_ROOT},
    ),
]
