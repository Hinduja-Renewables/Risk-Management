from pathlib import Path
from decouple import config, UndefinedValueError
import os

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/5.0/howto/deployment/checklist/

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = config('DEBUG', default=True, cast=bool)

# SECURITY WARNING: keep the secret key used in production secret!
# The insecure fallback only covers local dev (DEBUG=True); a real deployment
# must set DJANGO_SECRET_KEY or fail to start rather than sign JWTs/sessions
# with a key anyone can read in source control.
if DEBUG:
    SECRET_KEY = config('DJANGO_SECRET_KEY', default='django-insecure-key')
else:
    try:
        SECRET_KEY = config('DJANGO_SECRET_KEY')
    except UndefinedValueError:
        raise UndefinedValueError(
            "DJANGO_SECRET_KEY must be set in the environment when DEBUG=False."
        )

ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='*').split(',')

# The forgot-password email tells recipients the reset link is valid for 30
# minutes; without this setting Django defaults to 3 days, so the email was
# lying to users about how urgent/short-lived the link actually was.
PASSWORD_RESET_TIMEOUT = 1800  # seconds = 30 minutes

# Application definition

INSTALLED_APPS = [
    # Must precede staticfiles so `runserver` serves ASGI (and therefore websockets).
    'daphne',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    # Third-party apps
    'rest_framework',
    'channels',
    'corsheaders',
    'django_filters',
    'rest_framework_simplejwt',
    # Makes BLACKLIST_AFTER_ROTATION (below) and LogoutView's explicit blacklist()
    # call actually do something -- without this app installed both were no-ops
    # and a still-unexpired token kept authenticating after "logout".
    'rest_framework_simplejwt.token_blacklist',
    'django_crontab',
    'axes',
    
    # Local apps
    'risk.apps.RiskConfig',
    'storages',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'risk.middleware.SecurityHeadersMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'risk.middleware.CurrentRequestMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'axes.middleware.AxesMiddleware',
    # 'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'core.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [os.path.join(BASE_DIR, 'risk', 'templates')],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'core.wsgi.application'
ASGI_APPLICATION = 'core.asgi.application'

# Realtime (Django Channels). Redis is what lets a broadcast from one gunicorn
# worker (or a cron job process) reach sockets held by another; the in-memory
# layer is a single-process dev convenience only.
REDIS_URL = config('REDIS_URL', default='')
# socket_timeout MUST stay above channels_redis' brpop_timeout (5s): a receiving
# consumer parks on a blocking BZPOPMIN for that long, and redis-py 8 changed
# socket_timeout's default from None to 5s -- so the read deadline expired on
# every parked call, killing the consumer and dropping the websocket.
# risk.tests.test_realtime pins this relationship.
REDIS_CHANNEL_HOSTS = [{'address': REDIS_URL, 'socket_timeout': 20, 'socket_connect_timeout': 5}]

CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {'hosts': REDIS_CHANNEL_HOSTS, 'capacity': 1000, 'expiry': 10},
    } if REDIS_URL else {
        'BACKEND': 'channels.layers.InMemoryChannelLayer',
    }
}

# Database
# https://docs.djangoproject.com/en/5.0/ref/settings/#databases

# Database
# https://docs.djangoproject.com/en/5.0/ref/settings/#databases

USE_SQLITE = config('USE_SQLITE', default=True, cast=bool)

if USE_SQLITE:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': config('DB_NAME', default='risk_db'),
            'USER': config('DB_USER', default='postgres'),
            'PASSWORD': config('DB_PASSWORD', default='postgres'),
            'HOST': config('DB_HOST', default='db'),
            'PORT': config('DB_PORT', default=5432),
        }
    }

# Without this every request pays a fresh connect (~3ms on sqlite, a TCP+auth
# round trip on postgres) before it runs a single query.
DATABASES['default']['CONN_MAX_AGE'] = config('CONN_MAX_AGE', default=60, cast=int)

# Password validation
# https://docs.djangoproject.com/en/5.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Internationalization
# https://docs.djangoproject.com/en/5.0/topics/i18n/

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.0/howto/static-files/

STATIC_URL = 'static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

# Default primary key field type
# https://docs.djangoproject.com/en/5.0/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework settings
REST_FRAMEWORK = {
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'risk.authenticate.JWTCookieAuthentication',
        'rest_framework.authentication.SessionAuthentication',
        'rest_framework.authentication.BasicAuthentication',
    ],
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'check_user': '5/min',
    }
}

if not DEBUG:
    REST_FRAMEWORK['DEFAULT_RENDERER_CLASSES'] = [
        'rest_framework.renderers.JSONRenderer',
    ]

AUTHENTICATION_BACKENDS = [
    'axes.backends.AxesBackend',
    'risk.backends.EmailOrUsernameModelBackend',
    'django.contrib.auth.backends.ModelBackend',
]

from datetime import timedelta
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(days=1),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# CORS settings
CORS_ALLOW_ALL_ORIGINS = config('CORS_ALLOW_ALL_ORIGINS', default=False, cast=bool)
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', default='http://localhost:3000,http://localhost:5173').split(',')

# Azure AD settings
AZURE_CLIENT_ID = config('AZURE_CLIENT_ID', default='')
AZURE_TENANT_ID = config('AZURE_TENANT_ID', default='common')
AZURE_CLIENT_SECRET = config('AZURE_CLIENT_SECRET', default='')
AZURE_REDIRECT_URI = config('AZURE_REDIRECT_URI', default='')

# Email settings (Office365 SMTP)
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = config('EMAIL_HOST', default='smtp.office365.com')
EMAIL_PORT = config('EMAIL_PORT', default=587, cast=int)
EMAIL_USE_TLS = config('EMAIL_USE_TLS', default=True, cast=bool)
EMAIL_HOST_USER = config('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = config('EMAIL_HOST_PASSWORD', default='')
# Emails are sent inside the request; without this a stalled SMTP server hangs the save forever.
EMAIL_TIMEOUT = 10  # seconds, per SMTP operation
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default='')
CONTROL_GROUP_EMAIL = config('CONTROL_GROUP_EMAIL', default='')

# Frontend URL for email links
FRONTEND_URL = config('FRONTEND_URL', default='http://localhost:3000')

# Cron jobs (django-crontab)
# Daily digest at 6:00 PM IST (12:30 UTC), weekdays only
# Weekly digest at 2:00 PM IST (8:30 UTC) every Thursday, alongside the daily one
# Reminder check at 9:00 AM IST (3:30 UTC), weekdays only
# Risk escalation sweep at 8:00 AM IST (2:30 UTC), every day (staleness isn't weekday-bound)
CRONJOBS = [
    ('30 12 * * 1-5', 'django.core.management.call_command', ['send_daily_digest']),
    ('30 8 * * 4', 'django.core.management.call_command', ['send_weekly_digest']),
    ('30 3 * * 1-5', 'django.core.management.call_command', ['send_reminder_emails']),
    ('30 13 * * *', 'django.core.management.call_command', ['auto_create_snapshots']),
    ('30 2 * * *', 'django.core.management.call_command', ['escalate_stale_risks']),
]

# Media & Storage Settings
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

USE_S3 = config('USE_S3', default=False, cast=bool)

if USE_S3:
    AWS_STORAGE_BUCKET_NAME = config('AWS_STORAGE_BUCKET_NAME')
    AWS_S3_REGION_NAME = config('AWS_SES_REGION_NAME', default='ap-south-1')
    AWS_S3_CUSTOM_DOMAIN = f'{AWS_STORAGE_BUCKET_NAME}.s3.amazonaws.com'
    
    STORAGES = {
        'default': {
            'BACKEND': 'storages.backends.s3boto3.S3Boto3Storage',
            'OPTIONS': {
                'bucket_name': AWS_STORAGE_BUCKET_NAME,
                'region_name': AWS_S3_REGION_NAME,
            },
        },
        'staticfiles': {
            'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
        },
    }
else:
    STORAGES = {
        'default': {
            'BACKEND': 'django.core.files.storage.FileSystemStorage',
        },
        'staticfiles': {
            'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
        },
    }

# Allow iframes for PDF viewing.
# Note: django.middleware.clickjacking.XFrameOptionsMiddleware is disabled (see
# MIDDLEWARE above), so this setting currently has no effect either way -- the
# actual framing control is SecurityHeadersMiddleware's CSP frame-ancestors
# directive (risk/middleware.py), which was fixed this session to allow 'self'.
X_FRAME_OPTIONS = 'ALLOWALL'

# Hardened Cookie and Session Security Settings for VAPT
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SAMESITE = 'Strict'
SESSION_COOKIE_SAMESITE = 'Strict'

# nginx is the only thing that can reach this app (backend has no published
# port) and it always sets this header, so it's a trustworthy signal. Without
# it, request.is_secure() is always False behind the proxy, which silently
# drops the Secure flag on the JWT cookies set in views._set_auth_cookies.
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# HSTS (native SecurityMiddleware emits the header from these settings)
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True

# axes configuration
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = timedelta(minutes=10)
AXES_RESET_ON_SUCCESS = True
AXES_HANDLER = 'axes.handlers.database.AxesDatabaseHandler'

