# Risk Management Portal

Enterprise risk register for tracking project-level and enterprise-level risks: likelihood/impact/weightage scoring, department-scoped ownership, a propose→approve/reject change-request workflow, escalations, notifications, and a full audit trail.

- **Backend:** Django 5 + Django REST Framework, JWT (cookie-based) auth, SQLite (dev) / PostgreSQL (prod)
- **Frontend:** React 18 + Vite, Tailwind CSS, React Router, Recharts
- **Deployment:** Docker Compose, nginx (frontend), Gunicorn (backend), GitHub Actions CI/CD

---

## Architecture

```
┌─────────────┐      HTTPS       ┌──────────────┐      psycopg2      ┌────────────┐
│   Browser   │ ───────────────▶ │    nginx     │                     │ PostgreSQL │
│  (React SPA)│ ◀─────────────── │  (frontend)  │                     │  (db)      │
└─────────────┘                  └──────┬───────┘                     └─────▲──────┘
                                         │ /api proxy                        │
                                         ▼                                   │
                                  ┌──────────────┐                           │
                                  │   Gunicorn   │───────────────────────────┘
                                  │  (Django +   │
                                  │     DRF)     │───▶ S3 / local media (attachments)
                                  └──────┬───────┘
                                         │
                                         ▼
                          Azure AD (SSO) · Office365 SMTP (email) · django-crontab (scheduled jobs)
```

### Repo layout

```
backend/            Django project
  core/              settings, urls, wsgi/asgi
  risk/              the single Django app: models, views, serializers, permissions, middleware
    management/commands/   reset_and_seed, auto_create_snapshots, escalate_stale_risks,
                            send_daily_digest, send_reminder_emails
    migrations/
    tests/            pytest/Django TestCase suite (see Testing below)
frontend/            React SPA (Vite)
  src/
    pages/            route-level views (Dashboard, ProjectRiskSheet, AuditLogsPage, ...)
    components/       shared UI (common/, layout/, risk/)
    contexts/          AuthContext, ToastContext, UiContext
    services/          thin API wrapper layer
    routes/            AppRouter, ProtectedRoute
    __tests__/         Vitest + React Testing Library suite
docker-compose.yml    db + backend + frontend for local/prod-like runs
.github/workflows/    CI/CD pipelines (deploy.yml → main, deploy-aws.yml → aws branch)
```

### Domain model (backend/risk/models.py)

- **Department / Role** — org units; a `Role` carries JSON `module_permissions` (per-module view/edit, or the `risks` module's own `all` / `department` / `all_edit_own` / `*_view` vocabulary) and `column_permissions`.
- **UserProfile** — 1:1 with `User`; holds `role`, `departments` (M2M), `assigned_projects` (M2M) — the two axes that scope what a user can see.
- **Project** — a plant/site; `stage`, `next_review_date`/`assessment_date` are auto-derived on save (assessment = 5 working days before the next review date).
- **RiskCategory / SubRisk** — the fixed taxonomy risks are classified against.
- **RiskEntry** — one risk instance for a `(project, sub_risk)` pair. `risk_score = (likelihood × impact × weightage) / 5`, recomputed on every save; `trend` is auto-derived against the last `RiskSnapshot`.
- **RiskChangeRequest** — a pending CREATE/UPDATE proposal (`payload`/`old_payload` as JSON) awaiting approval. Department-scoped users write through this queue instead of `RiskEntry` directly.
- **RiskSnapshot** — point-in-time archive of a `RiskEntry`, produced monthly by `auto_create_snapshots`.
- **RiskEscalation** — record of a manual or automatic escalation email.
- **AuditLog** — every mutating action, with `risk_entry`/`change_request` FKs (nullable, `SET_NULL`) set at write time so exports don't have to reverse-engineer context from free text.
- **InAppNotification / NotificationSetting / NotificationTrigger / EscalationSetting / EmailLog** — in-app + email notification plumbing, with `EmailLog` throttling repeat sends to once/user/day.
- **EnterpriseRisk** — separate top-level (non-project) enterprise risk register, same portal.

### Access control

`risk/permissions.py` is the single source of truth for authorization:

- `HasModuleAccess` (DRF permission class) reads `view.module_name` and checks the requesting user's `role.module_permissions`.
- The `risks` module has its own access-level vocabulary — `all` / `all_view` / `department` / `department_view` / `all_edit_own` — resolved via `get_effective_risk_access_level()`, which caps a non-admin's `all`/`all_view` down to `department`/`department_view` so "view all" roles can't edit outside their own department.
- `RiskEntryViewSet` additionally filters its queryset by the user's departments for department-scoped access levels, and routes department-scoped writes through `RiskChangeRequest` (via `DepartmentRiskEntrySerializer`, which makes the scored fields read-only) instead of writing `RiskEntry` directly.
- Approval authority: `is_admin_or_approver()` = superuser, or `system_approvals` (global), or `risk_approvals` (project-scoped).

### Request flow: proposing and approving a risk change

1. A department-scoped user `PATCH`es `/api/risks/{id}/`. `RiskEntryViewSet.perform_update` finds or creates a `RiskChangeRequest` (status `PENDING`) instead of writing the `RiskEntry`, and calls `create_audit_log(..., risk_entry=risk, change_request=change)`.
2. An approver calls `/api/risk-change-requests/{id}/approve/` (or `/reject/`). Approval applies `payload` onto the `RiskEntry` (or creates one, for `CREATE` requests), auto-approves any other pending requests on the same entry, and emails the requester.
3. `AuditLogViewSet.export` (Excel) reads the `risk_entry`/`change_request` FKs stored at write time directly — no regex/time-window guessing against the audit log's free-text `details` field.

### Scheduled jobs (`django-crontab`, see `core/settings.py: CRONJOBS`)

| Job | Schedule (IST) | Purpose |
|---|---|---|
| `send_daily_digest` | 18:00, weekdays | Digest email of pending items |
| `send_reminder_emails` | 09:00, weekdays | Assessment/review reminders |
| `auto_create_snapshots` | 18:30, daily | Archives risk state to `RiskSnapshot` |
| `escalate_stale_risks` | 08:00, daily | Auto-escalates risks stuck without review |

---

## Local development

### Backend

```bash
cd backend
python -m venv .venv && .venv/Scripts/activate   # or source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser                  # or: python manage.py reset_and_seed
python manage.py runserver
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Full stack via Docker Compose

```bash
cp .env.example .env   # fill in Azure AD / SMTP / S3 as needed — sane dev defaults otherwise
docker compose up --build
```

See `.env.example` for the full list of configurable variables (Azure AD SSO, S3 storage, SMTP, database, `ALLOWED_HOSTS`/CORS).

---

## Testing

Both suites are designed to run standalone (SQLite for backend, jsdom for frontend) — no external services required.

### Backend — `backend/risk/tests/` (Django `TestCase` / DRF `APITestCase`, 57 tests)

| File | Covers |
|---|---|
| `test_models.py` | Risk score calculation, project code uniqueness |
| `test_api.py` | JWT login, project visibility scoping, dashboard aggregation, Azure AD login, assessment acknowledgement |
| `test_permissions.py` | Module-level RBAC enforcement, project-assignment visibility |
| `test_risk_workflow.py` | Propose→approve/reject change-request flow, department-scoped restrictions, `risks` module permission matrix (`none`/`all_view`/no-role) |
| `test_audit_log.py` | `create_audit_log` FK persistence (`risk_entry`/`change_request`), `SET_NULL` on delete, and the Excel export endpoint end-to-end |
| `test_serializers.py` | `UserProfileSerializer` create/update via JSON body |
| `test_middleware.py` | Security headers present, no BREACH-padding artifact, HSTS via native `SecurityMiddleware` settings |
| `test_auto_snapshots.py`, `test_user_notifications.py`, `test_vapt.py` | Snapshot cron job, notification delivery, auth/cookie security (VAPT-style) checks |

Run:

```bash
cd backend
python manage.py test            # all tests
python manage.py test risk.tests.test_risk_workflow   # a single module
```

### Frontend — `frontend/src/__tests__/` (Vitest + React Testing Library, 50 tests)

| File | Covers |
|---|---|
| `formatters.test.js` | `formatCurrency` / `formatDate` / `formatDateTime` / `titleCase` edge cases |
| `authService.test.js` | Login stub, Azure OAuth exchange (success + error), forgot/reset password |
| `AuthContext.test.jsx` | `canView`/`canEdit`/`canProjectApprove`/`canEditColumn` across every `module_permissions` shape (string, dict, wildcard, `*_approvals`, superuser) |
| `ToastContext.test.jsx` | Push/auto-dismiss lifecycle, hook-outside-provider guard |
| `ProtectedRoute.test.jsx` | Redirect vs. render based on auth state |
| `ConfirmDialog.test.jsx`, `EmptyState.test.jsx` | Presentational component behavior |
| `RiskDashboard.test.jsx` | Dashboard data + error rendering against a mocked API |

Run:

```bash
cd frontend
npm run test -- --run   # CI mode, no watch
npm run test             # watch mode
```

### Combined local run

`run_tests.ps1` at the repo root runs both suites back-to-back (PowerShell).

---

## CI/CD

`.github/workflows/deploy.yml` (branch `main`) and `deploy-aws.yml` (branch `aws`) share the same shape:

1. **`test` job** — installs backend deps (`pip`, cached by `requirements.txt` hash) and frontend deps (`npm ci`, cached by `package-lock.json` hash via `actions/setup-node`'s built-in npm cache), then runs `python manage.py test` and `npm run test -- --run`. Either failing fails the job — nothing here is swallowed, so a red test suite blocks deployment.
2. **`deploy` job** (`needs: test`, only on `push` to the tracked branch) — SSHes into the target server, re-authenticates git with an ephemeral token, pulls, rebuilds via `docker compose up --build -d`, then runs migrations and `collectstatic` inside the running backend container.

Both dependency installs are cached (`setup-python` `cache: pip`, `setup-node` `cache: npm`) so re-runs against an unchanged lockfile skip the download/build step entirely.

---

## Security posture

- JWT access/refresh tokens delivered as `HttpOnly`, `Secure`, `SameSite=Strict` cookies (`risk/authenticate.py`, `_set_auth_cookies`).
- `django-axes` locks out an account after 5 failed logins (10-minute cooloff).
- `SecurityHeadersMiddleware` sets CSP, Permissions-Policy, and a generic `Server` header; HSTS is emitted natively by Django's `SecurityMiddleware` via `SECURE_HSTS_SECONDS`/`SECURE_HSTS_INCLUDE_SUBDOMAINS`.
- CSRF/session cookies are `Secure` + `SameSite=Strict`.
- Every mutating action is recorded in `AuditLog` (actor, IP, action, module, and — since the FK refactor — a direct reference to the affected `RiskEntry`/`RiskChangeRequest`), exportable to Excel from the Audit Logs page.
- See `PONYTAIL_AUDIT.md` for the most recent complexity/dead-code audit and what was cut as a result.
