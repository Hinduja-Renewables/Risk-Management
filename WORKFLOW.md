# Risk Management Application — Complete Workflow Reference

Django REST (`backend/`) + React SPA (`frontend/`) app for tracking project-level and
enterprise-level risk registers (likelihood × impact × weightage scoring, approval
workflow, snapshots/trends, escalation, notifications).

This document maps every route, the business logic behind it, and every edge case /
exception path found in the current code (`backend/risk/views.py`,
`serializers.py`, `models.py`, `permissions.py`, `email_utils.py`, `authenticate.py`,
`backends.py`, `middleware.py`, management commands, `merge_departments.py`,
`excel_export.py`, and the frontend auth/routing layer). Line numbers refer to
`backend/risk/views.py` unless another file is named.

---

## 1. Architecture

- **Backend**: Django + Django REST Framework, JWT auth (`rest_framework_simplejwt`),
  `django-axes` (lockout), `django-crontab` (scheduled jobs), `openpyxl` (Excel
  import/export), MSAL (Azure AD).
- **Frontend**: React + React Router, cookie-based session (no client-held JWT for the
  normal flow), Axios with `withCredentials: true`.
- **DB**: relational, via Django ORM (SQLite/Postgres depending on env).
- **Scheduling**: `django-crontab`, 4 jobs (see §8).
- **Email**: Office365 SMTP via `django.core.mail`.

### Core models (`risk/models.py`)

| Model | Purpose | Key computed/side-effect behavior |
|---|---|---|
| `Department` | Org unit, has a `head` (User) | — |
| `Role` | Belongs to a Department, holds `column_permissions` + `module_permissions` JSON | RBAC source of truth |
| `Project` | A solar/energy project | `save()` auto-computes `next_review_date` (13th of month, shifted off weekends) and `assessment_date` (5 weekdays before review date) whenever `next_review_date` is unset |
| `UserProfile` | 1:1 with `User` | `departments` M2M, `role` FK, `assigned_projects` M2M — this is the scoping backbone for almost every permission check |
| `RiskCategory` / `SubRisk` | Risk taxonomy | — |
| `RiskEntry` | The actual risk record for a project | `save()` computes `risk_score = likelihood*impact*weightage/5`, resets `is_justification_acknowledged=False` if justification text changed, auto-computes `trend` vs. **the risk's own previous `risk_score`** (real-time — see §7, this used to compare against the last `RiskSnapshot` instead). Owned by **either** a `Department` (`owner`) **or** a `Role` (`owner_role`), never both (serializer-enforced) |
| `RiskSnapshot` | Point-in-time capture of a `RiskEntry` | Created by cron, manual "snapshot now", or Excel import. Purely historical/month-over-month now — no longer drives `trend` |
| `RiskChangeRequest` | CREATE/UPDATE proposal queue | `payload`/`old_payload` JSON, PENDING/APPROVED/REJECTED |
| `RiskEscalation` | Record of an escalation email having been sent | Drives the 45-day re-escalation cooldown |
| `AuditLog` | Generic activity log | Written by most (not all) mutating actions |
| `EscalationSetting` | Extra escalation recipients (global or per-project) | — |
| `ProjectAttachment` | File uploads on a project | No type/size validation in the view |
| `InAppNotification` | Bell-icon notification | `group_key` dedup |
| `EmailLog` | `(user, key, sent_date)` unique — once-per-day throttle, plus a `content_hash` field | `content_hash` lets `content_unchanged_since_last_send()` skip a resend entirely (even on a later day) if the content is identical to what was last actually sent — used by the daily/weekly digest, the pending-action reminder, and the overdue-assessment notifier |
| `EnterpriseRisk` | Flat enterprise risk register row | Wiped and replaced wholesale on every Excel import |

---

## 2. RBAC model (`risk/permissions.py`)

Every role stores `module_permissions` as JSON. Shapes vary by module:

- **Wildcard**: `{"all": "edit"}` or `{"all": "view"}` — grants blanket access.
- **Standard module**: `{"dashboard": {"view": true, "edit": true}}`.
- **Risks module** (special, string-valued): `{"risks": "all" | "all_view" | "department" | "department_view" | "all_edit_own"}`.
  - `all` / `all_view` — every risk, write / read-only.
  - `department` / `department_view` — only risks owned by (or cross-tagged to) the
    user's own department(s), write / read-only.
  - `all_edit_own` — **view** every department's risks, but only **propose/edit**
    risks owned by the user's own department.
- **Approvals**: `{"system_approvals": true}` (global approver) and/or
  `{"risk_approvals": {"project": true}}` (project-scoped approver).

Helper semantics worth knowing before reading the route list:

- `is_admin_or_approver(user)` = superuser OR `system_approvals` OR project-level
  `risk_approvals`. Everyone else is a "regular user."
- `get_effective_risk_access_level(user)` **caps** `all`/`all_view` down to
  `department`/`department_view` for anyone who is *not* an admin/approver — so a
  regular user's `risks: all` role setting is silently downgraded to department scope
  at runtime; only admins/approvers actually get unrestricted risk access even if a
  role literally says `"all"`.
- A user with a department-scoped risk role but **zero departments assigned** sees an
  **empty** risk list (`qs.none()`), not an error and not full access.
- All permission lookups are wrapped in broad `except: pass` → default to
  safe-methods-only (or `False`), so a missing profile/role never 500s a permission
  check, it just silently denies write access.

---

## 3. Authentication & account lifecycle

### 3.1 Local login — `POST /api/auth/login/`

1. User looked up case-insensitively by **username OR email**.
2. Failure responses (all `400 {"error": "..."}`, via a custom exception handler —
   not DRF's default shape):
   - No matching user → `"No user found with that username or email."`
   - `is_active == False` → `"Account is disabled. Please contact administrator."`
   - `has_usable_password() == False` (Azure-only/DigiVerse-provisioned account) →
     `"Password is not set for this account."`
   - Wrong password → `"Incorrect password."`
3. On success: tokens are **not** returned in the JSON body — they're set as httpOnly
   cookies (`access_token` 1 day, `refresh_token` 7 days, `SameSite=Strict`,
   `Secure` when HTTPS). Response body contains only `user`.
4. **Known gap**: this view validates credentials manually (`user.check_password()`)
   instead of calling Django's `authenticate()`. `django-axes` (5 failed attempts →
   10 min lockout, keyed on username/IP) hooks the `user_login_failed` signal that
   `authenticate()` fires — since this path bypasses `authenticate()`, axes lockout
   **may not actually engage on the login API**, only on paths that do call
   `authenticate()` (e.g. Django admin).

### 3.2 Azure AD SSO — `GET`/`POST /api/auth/azure-login/`

Two entry points, and they diverge on failure behavior:

- **GET** (browser redirect flow):
  - No `code` param → returns `{"auth_url": "..."}` (SPA redirects the browser here).
  - With `code` → exchanges via MSAL, calls Microsoft Graph `/v1.0/me`.
  - MSAL error → `400 {"error": <description>}`.
  - Graph non-200 → `400 {"error": "Failed to fetch user info from Microsoft"}`.
  - **User not found locally** (matched by email, then username; case-insensitive) →
    **302 redirect** to `{FRONTEND_URL}/login?error=User+is+not+registered...`.
    **Azure SSO never auto-provisions accounts** — the user must already exist.
  - Success → 302 redirect to `{FRONTEND_URL}/login?access=...&refresh=...`
    (tokens **in the URL query string**, in addition to cookies).
- **POST** (SPA-driven code exchange, e.g. MSAL popup):
  - No `code` → `400 {"error": "No code provided"}`.
  - Same MSAL/Graph error handling as GET.
  - **User not found locally → `401 JSON` `{"error": "User is not registered..."}`**
    (not a redirect — inconsistent with the GET path's behavior for the same
    condition).
  - Success → `200` JSON body with `refresh`/`access`/`user`, cookies also set.
- **Mock/dev bypass**: if `AZURE_CLIENT_ID` is `'mock-client-id'`/`'your-azure-client-id'`
  or `MOCK_AZURE=True`, both methods skip Azure entirely and log in as (or
  auto-create) a superuser. **Must be disabled in production** — the check is purely
  env-driven, no other guard.

### 3.3 DigiVerse check-user — `POST /api/digiverse/check-user/`

External-system lookup only (`AllowAny`), no auth issued. Both `email`/`username`
blank → `{'exists': False}`. Lookup order: exact email → username-or-email → `email`
starting with `"{username}@"`. Returns only `{'exists': bool}` — no other PII.

### 3.4 First-login "set password" flow

- `POST /api/auth/check-user/` (rate-limited **5/min** via `ScopedRateThrottle`):
  requires `identifier` (400 if blank). **Bug**: if no user matches, it still returns
  `200 {"exists": true, "has_password": true}` — this endpoint can *never* report
  `exists: false`, so the frontend cannot use it to detect an unknown identifier.
- `POST /api/auth/set-password/` (`AllowAny`): requires `identifier` + `password`.
  - No matching user → `404 {"error": "No user found with that username or email."}`.
  - Password already set (`has_usable_password() == True`) → `400 {"error": "Password already set. Please login."}` — one-time use only.
  - Success → password set, tokens issued/cookied, `200`. **No password-strength
    validation applied here** (contrast with reset-password's 8-char minimum below).

### 3.5 Forgot / reset password

- `POST /api/auth/forgot-password/` (`AllowAny`): missing `email` → `400`. Otherwise
  **always** returns `200 {'detail': 'If the email matches an active account, a reset link has been sent.'}`
  regardless of whether the account exists (anti-enumeration) — **except** if the
  account *does* exist and the email send throws, which surfaces a distinguishing
  `500 {'detail': 'Failed to send reset email: ...'}` (minor enumeration side-channel).
  Uses Django's `default_token_generator` (expiry = `PASSWORD_RESET_TIMEOUT`, which is
  **not overridden** in settings → defaults to Django's built-in **3 days**).
  **Known bug**: the email body text claims the link *"is valid for 30 minutes only"* —
  that number is hardcoded copy, not derived from the real 3-day timeout.
- `POST /api/auth/reset-password/` (`AllowAny`):
  - Missing `uid`/`token`/`new_password` → `400`.
  - `len(new_password) < 8` → `400 "Password must be at least 8 characters."` (the
    only strength check enforced anywhere in the password-setting code paths).
  - Bad `uid` decode or unknown user → `400 "Invalid or expired password reset link."`
  - Bad/expired token → same generic `400` message (good — no enumeration).
  - Success → password reset, `200`, **no auto-login** (unlike set-password, this
    path does not issue tokens/cookies).

### 3.6 Logout — `POST /api/auth/logout/` (`AllowAny`)

Always `200`, deletes both cookies. **No server-side token revocation** — despite
`SIMPLE_JWT['BLACKLIST_AFTER_ROTATION']=True`, the `token_blacklist` app isn't
installed, so this setting is a no-op and `LogoutView` never calls
`RefreshToken.blacklist()`. A still-unexpired token presented directly via an
`Authorization: Bearer` header would continue to authenticate after "logout."

### 3.7 JWT refresh — `POST /api/auth/refresh/`

Stock `simplejwt` `TokenRefreshView` (no custom wrapper). Access token = 1 day,
refresh token = 7 days, rotation on. **The frontend never calls this endpoint** — no
axios interceptor retries on 401. Practical consequence: once the 1-day access-token
cookie expires, API calls start failing with 401 and nothing auto-recovers; the user
must log in again. The 7-day refresh cookie is set but effectively unused today.

### 3.8 Request-level auth mechanics

- `JWTCookieAuthentication` (`risk/authenticate.py`): tries the `Authorization`
  header first, then falls back to the `access_token` cookie. An expired/invalid
  cookie is treated as "no credentials" (falls through to anonymous → `401` from
  `IsAuthenticated`) rather than raising directly.
- `SecurityHeadersMiddleware` sets CSP/Permissions-Policy/`Server` headers on every
  response. **Known conflict**: `X_FRAME_OPTIONS='ALLOWALL'` (intended to allow PDF
  iframe embedding) is likely overridden by this middleware's
  `frame-ancestors 'none'` CSP directive, which wins in modern browsers.

---

## 4. Cross-cutting API mechanics (applies to every route below)

- **No pagination anywhere** — every list endpoint returns the full result set.
- **No search/ordering support anywhere**, except `GET /api/risks/?project=<id>` and
  `?sub_risk__category=<id>` (the only `filterset_fields` declared in the whole app).
- Every list/detail endpoint requires `IsAuthenticated` at minimum; most additionally
  require `HasModuleAccess` scoped to a `module_name`.
- `create_audit_log()` is the shared writer most mutating views call — **not every
  viewset uses it** (see gaps noted per-resource below).

---

## 5. Route-by-route reference

### 5.1 `departments/` — `DepartmentViewSet`

- GET/HEAD/OPTIONS: any authenticated user. Write: requires `system_approvals`.
- **Edge case**: no in-view guard against deleting a department still referenced by
  `RiskEntry.owner` / `UserProfile.departments` / `Role.department` — relies entirely
  on DB-level FK `on_delete` behavior.

### 5.2 `roles/` — `RoleViewSet`

- Same read-open/write-gated pattern as Departments.
- **Edge case**: `RoleSerializer.create()` silently auto-assigns
  `Department.objects.first()` (creating a `"Management"` department if none exist)
  when `department` is omitted — role creation can never fail on a missing
  department.
- No in-view guard for deleting a role still assigned to users.

### 5.3 `projects/` — `ProjectViewSet`

- Write requires `system_approvals`, except `acknowledge_assessment` which only
  requires `is_admin_or_approver`.
- **Scoping**: superuser → all projects; everyone else → only projects they're
  assigned to (`assigned_users__user=user`).
- `perform_create`: auto-assigns the project to the creator, audit-logs, notifies.
  **No duplicate-code guard in the view** — relies solely on the model's `unique=True`
  constraint on `Project.code` (a duplicate submit surfaces as a DB `IntegrityError`,
  not a friendly `400`, unless serializer-level validation catches it first).
- `perform_update`: **global side effect** — if `next_review_date` changes on this
  project, that new `next_review_date`/`assessment_date` is force-propagated to
  **every other project in the system**. This is intentional per the model but is a
  real surprise if undocumented: editing one project's review date silently rewrites
  every other project's dates.
- `get_queryset()` annotates `_has_pending_approvals` as **project-wide** (any
  `RiskChangeRequest` with `status='PENDING'` on the project, regardless of who
  requested it) — this drives `is_overdue`/`has_pending_approvals`-based UI (the
  card outline color on `ProjectListPage`). **Was previously scoped to
  `requested_by=<viewing user>`**, which meant the outline went green for one user
  as soon as *their own* pending request cleared, even while another department's
  request was still outstanding — fixed.
- `ProjectSerializer.department_scores`: per-department average `risk_score` on this
  project (same `likelihood > 2` rule as `risk_score`), for department-head
  performance tracking. Computed fresh on every serialize, not cached/annotated.
- `POST /projects/{id}/acknowledge_assessment/` — `403` if not admin/approver, `400`
  if the project has no `assessment_date` set. Clears the overdue-assessment
  notification state for that project.
- `POST /projects/{id}/snapshot/` — any user with `projects` write access (not
  admin-restricted, unlike most write actions). **No dedup**: calling twice same day
  creates two same-dated snapshots; comparison/history logic always picks the latest,
  so duplicates are silently superseded rather than rejected.
- `GET /projects/history/`, `/snapshot_dates/`, `/compare_snapshots/` — bad
  date/month format → `400`; `compare_snapshots` missing `project`/`date_a`/`date_b`
  → `400`; project outside caller's assigned set → **`404`** (queryset-based
  scoping doubles as access control, so it's a 404 not a 403).
- `GET /projects/export_portfolio/` — `403` unless admin/approver. **Broad
  `except Exception` → `500` with the raw exception string in the response body**
  (information-disclosure risk). Delegates to `excel_export.py`, which itself raises
  `FileNotFoundError` uncaught if the `.xlsm` template is missing.
- `POST /projects/import_snapshot/` (multipart) — re-implements the
  admin/system-approver check manually rather than reusing the shared helper (same
  effective logic, just duplicated). `400` for missing `month`/`file`, bad `%Y-%m`
  format. Any exception from the underlying `seed_data()` parser is caught and
  returned as a generic `400` with the raw message — **no row-level partial-success
  reporting**.

### 5.4 `project-attachments/` — `ProjectAttachmentViewSet`

- **Notably looser than everything else**: `permission_classes=[IsAuthenticated]`
  only — no `HasModuleAccess`. Any authenticated user can upload/delete attachments
  on **any** project regardless of role.
- No file-type/size validation in the view layer.
- No queryset scoping by project assignment — any authenticated user can `GET` any
  attachment record.

### 5.5 `risk-categories/` / `sub-risks/`

- Plain `ModelViewSet`s, `IsAuthenticated` only — no module gating, no audit
  logging at all (a real gap vs. every other CRUD resource).

### 5.6 `risks/` — `RiskEntryViewSet` (the core resource)

- **Ownership**: `owner` (Department) and `owner_role` (Role) are mutually
  exclusive — the serializer's `validate()` rejects a payload that sets both.
  `owner_name` reflects whichever is set (`"<Role name> (Role)"` for role
  ownership). `_maybe_ack_owner()` (the aging-clock reset — see §7) recognizes
  either: department membership, or holding the owning role.
- **Computed fields exposed per risk**: `aging_days` (days since
  `owner_last_acknowledged_at`, falling back to `updated_at`), `score_delta_pct`
  (% change of `risk_score` vs. `previous_risk_score`, `null` until the score has
  changed at least once), `previous_risk_score`, `score_changed_at`. All
  read-only, computed server-side.
- **Serializer selection**: PATCH/PUT for `department`/`all_edit_own` access uses a
  restricted serializer that marks core fields (`project, sub_risk, description,
  likelihood, impact, weightage, trend, owner`) read-only as defense-in-depth.
- **Queryset scoping**:
  - `department`/`department_view` → risks owned by **or cross-tagged to** the
    user's department(s). Zero departments assigned → **empty result**, not an error.
  - `all_edit_own` → sees **all** risks for read; write scoping is enforced
    separately (see below).
- **`POST /risks/{id}/acknowledge_justification/`** — any risk-writer can acknowledge
  any risk they can fetch. **No audit log entry** for this action.
- **`POST /risks/{id}/escalate/`** — `403` unless admin/approver. `400` if no
  department head *and* no configured extra escalation recipients exist. **The only
  action in the file where a notification-send failure produces a hard `500`**
  (`"Failed to send escalation email."`) rather than being logged and swallowed.
- **`GET /risks/master_list/`** — dedupes to one row per distinct `sub_risk_id`
  (whichever project sorts first "wins") — a taxonomy overview, not a true
  per-project list.
- **`create()` dynamic taxonomy creation**: posting `category_id` + `sub_risk_name`
  with no `sub_risk` id **silently creates a new `SubRisk` row** via
  `get_or_create` — available to any user who can create risks, not just admins. A
  nonexistent `category_id` is **not pre-validated** and will surface as an
  unhandled DB `IntegrityError` (raw `500`), not a clean `400`.
- **`perform_create()` routing** (branches on effective risk access):
  - `department` / `all_edit_own` / project-approver-only → goes through the
    **change-request queue**, never writes a `RiskEntry` directly. For
    `all_edit_own`, the payload's `owner` must be one of the user's own departments
    or `403`. **Important**: the `201` response the client receives is risk-shaped
    but nothing was actually persisted as a `RiskEntry` — it means "proposal
    queued," not "risk created."
  - Everyone else (admin/approver/superuser) → writes directly; if superuser, also
    mirrors the new risk into **every other project** via `sync_risk_across_projects`
    (asymmetric: new mirror rows get a full field copy, existing mirror rows only
    get taxonomy/ownership fields synced, not score inputs).
- **`perform_update()` routing** — three paths:
  1. **Project-approver-only**: `likelihood`/`impact`/`weightage` apply
     **immediately** (bypass the queue); any other fields go through a
     merge-into-existing-pending-request flow. If, after popping the three direct
     fields, nothing else is in the payload, the function returns early with no
     change request created at all.
  2. **Department/`all_edit_own`**: **hard `403`**
     `"You can only edit risks owned by your own department. Cross-functional risks are view-only."`
     if the risk's `owner` isn't one of the user's departments — this is the
     definitive answer for "department user edits a cross-functional risk." All
     fields (including L/I/W) go through the change-request queue for this tier.
  3. **Admin/approver/superuser**: direct write. **Auto-approves any collateral
     pending `UPDATE` change request** on that risk with comment
     `"Auto-approved: admin directly updated the risk entry."` — the admin's edit
     wins, the pending proposal's payload is discarded, and **the original requester
     is not notified** that this happened.
- **`perform_destroy()`**: superuser triggers cross-project delete-sync; no handling
  for change requests still pointing at the deleted risk at deletion time (see the
  approve-flow crash below).

### 5.7 `escalation-settings/`

- Standard `HasModuleAccess`-gated CRUD, logs `CREATE`/`UPDATE`/`DELETE`.
- The old `notification-triggers/`/`notification-settings/` endpoints (a
  subscriber-config UI with no working email path behind it) were removed —
  the daily/weekly digest and escalation emails below are the only email flow.

### 5.8 `in-app-notifications/` — `InAppNotificationViewSet`

- `IsAuthenticated` only (personal, not module-gated). Always scoped to the
  requesting user.
- **Side effect on GET**: listing notifications lazily triggers the daily
  overdue-assessment scan (`notify_overdue_assessments`) if it hasn't run for this
  user today — i.e. a plain `GET` can create notification rows and send an email,
  at most once per user per day (rate-limited via the `EmailLog` unique constraint,
  race-safe). See §9 for what "overdue" means here — it's no longer just
  `assessment_date` in the past.
- `POST .../{id}/mark_read/`, `POST .../mark_group_read/` (`400` if `group_key`
  missing).
- **`POST .../email_me_summary/`**: on-demand version of the scheduled digest —
  sends the requesting user their own "summary of undone work" immediately
  (reuses `send_daily_digest_for_user`, role-classified via
  `get_digest_role_type()`). `400` if the user has no email on file. Response
  `{'sent': false, ...}` (not an error) if there's nothing to report. **Shares
  the same `content_unchanged_since_last_send` throttle key
  (`digest_<role_type>`) as the scheduled digest** (see §9) — so if today's
  6 PM digest already went out with the same pending items, clicking this
  button afterward reports "nothing to send" even though the work is still
  genuinely undone; it only reflects content that's *new* since the last
  digest actually sent, scheduled or on-demand.

### 5.9 `risk-change-requests/` — `RiskChangeRequestViewSet` (approval workflow)

- **Scoping**: superusers/`system_approvals` see everything; everyone else sees
  only change requests on projects they're assigned to (project scoping, not
  department scoping — visibility isn't limited by which department owns the
  underlying risk).
- **`POST .../{id}/approve/`**:
  - Already-reviewed request → `400 {'status': 'Already reviewed.'}` — this is the
    concurrent-double-approval guard. It's a plain read-then-branch, not a row
    lock, so there's a narrow theoretical TOCTOU race under true concurrency, though
    low-probability in practice.
  - `CREATE` requests require `is_admin_or_approver` → `403` otherwise. **`UPDATE`
    requests do not have this same gate** — any user who can reach the
    `risk_approvals` module at all can approve an update, an asymmetry worth
    confirming against product intent.
  - Approver can pass an optional `payload` override in the request body which is
    merged into the stored payload **before** being applied — i.e. an approver can
    edit the proposed numbers at approval time.
  - **CREATE application**: `RiskEntry.objects.create(**payload)` has **no
    validation wrapper** — a stale/invalid FK (e.g. the project or sub-risk was
    deleted between proposal and approval) raises an unhandled `IntegrityError`/
    `TypeError` → **uncaught `500`**.
  - **UPDATE application — confirmed crash**: if the underlying `RiskEntry` was
    deleted after the change request was filed, `change.risk_entry` is `None` and
    the very next line accessing `risk.sub_risk_id` raises
    `AttributeError: 'NoneType' object has no attribute 'sub_risk_id'` —
    **unhandled, surfaces as a raw `500`** with no friendly message. **This is the
    concrete answer to "what happens if a risk change request references a deleted
    risk" — it crashes, it does not degrade gracefully.**
  - Cross-project sync on approval only runs if the **approver** (not the original
    requester) is a superuser or has `system_approvals`.
  - `review_comment` is optional on approve (contrast with reject, below).
- **`POST .../{id}/reject/`**:
  - Same already-reviewed guard.
  - **`review_comment` is mandatory** — empty/whitespace → `400 {'error': 'A rejection reason is required.'}`.
  - No `RiskEntry` mutation at all — for CREATE, the proposed risk simply never
    comes into existence; for UPDATE, the original entry is untouched.
- **Bypass gap**: the base `ModelViewSet`'s generic `PUT`/`PATCH`/`DELETE` routes on
  this resource are **not disabled**. A user with `risk_approvals` write access can
  directly edit or delete a pending change request's `payload`/`project`/etc.
  without going through `approve`/`reject` — skipping every side effect (no
  `RiskEntry` mutation, no notification, no audit-log-with-comment) and leaving no
  audit trail for a direct delete. The workflow's integrity currently depends on
  clients only ever using the dedicated sub-actions.

### 5.10 `users/` — `UserViewSet` (read-only)

- `IsAuthenticated` only, **no scoping at all** — any authenticated user can list
  every user account (`id, username, email, first_name, last_name, is_superuser`).

### 5.11 `profiles/` — `UserProfileViewSet`

- `me`/`change_password` actions bypass module gating (self-service); everything
  else requires `system_settings` access.
- `perform_destroy`: `400` (not 403) if the target is the requester's own account
  (`"You cannot delete your own account."`).
- `perform_update`: `UserProfileSerializer.update()` also pushes `email`/
  `first_name`/`last_name` straight onto the linked `User` object, bypassing normal
  `User`-level validation (no email-uniqueness/format check here).
- `UserProfileSerializer.create()`: requires `username` in the raw payload (`400`
  if missing). Looks up an existing user by email first, else `get_or_create`s by
  username. **New user**: generates a random 12-char temp password, emails it
  (failure only logged — a profile can be created successfully even if the welcome
  email never sends, leaving the user unaware of their password unless someone
  later triggers "resend welcome email"). The whole method wraps a broad
  `try/except` → re-raised as a `400` with the raw exception text embedded
  (intentional-looking, but can mask real bugs as client errors).
- `GET/PATCH /profiles/me/`: auto-creates a `UserProfile` if missing (never 404s).
  Injects a computed `risk_access` field (not a DB column) into every response.
- **`POST /profiles/change-password/`**: `old_password` is **optional in the API
  contract** — if omitted, the password changes with **zero verification** of the
  current password. No new-password strength check either (contrast: reset-password
  enforces 8 chars).
- **`POST /profiles/{id}/send-welcome-email/`** (admin-only): generates a new temp
  password and **unconditionally overwrites** the target's current password (no
  "only if unset" guard — this resets an already-active account every time it's
  called). If the email send then fails → `500`, but **the password was already
  changed** before the send attempt — the account is left locked to a temp password
  the recipient never received; the action must be retried, the old password is
  unrecoverable.

### 5.12 `dashboard/` — `DashboardViewSet` (`GET` only)

- `IsAuthenticated` only, scoped to the user's assigned projects (superusers see
  everything).
- Only query param: `min_score` (invalid value silently ignored, filter disabled
  rather than erroring). No date-range filtering on this endpoint (that only exists
  on `projects/history/`).
- Only `RiskEntry`s with `likelihood > 2` count toward every score/rating shown here
  (matches `ProjectSerializer.get_risk_score`).
- Rating buckets: Critical ≥3.5, High ≥2.8, Medium ≥2.0, Low <2.0 — **Low-rated
  items are dropped from most aggregates** (categories, `all_risks`,
  `risk_distribution` all only surface Medium+).
- **`portfolio_trend` bug**: when fewer than 2 distinct months of snapshot history
  exist, the endpoint **fabricates** a synthetic two-point series using **hardcoded
  literal labels `'Apr 2026'` / `'May 2026'`** (not computed relative to "today") and
  arbitrary offsets from the current totals as a fake prior period. Any environment
  with <2 months of real history gets misleading, non-date-relative chart labels
  until enough real data accumulates.
- `heatmap_data` is **not** scoped by `min_score` (unlike the rest of the payload) —
  it can show risks the rest of the dashboard has filtered out, a real
  inconsistency between widgets on the same page.
- `active_users_count` is **global**, not scoped to the requester's visible
  projects, unlike everything else in the response.
- `top_aging_risks` uses a hardcoded 30-day threshold; aging reference date is
  `owner_last_acknowledged_at or updated_at`.
- `department_historical`/`category_historical` reattribute old snapshots to a
  risk's **current** owner/category, not what it was at snapshot time — if a risk's
  owning department changes later, historical chart points retroactively move to the
  new department.
- `category_stage_exposure`: for each `(RiskCategory, Project.stage)` pair, "how
  many projects at this stage have a High+ risk (`risk_score >= 2.8`) in this
  category, out of every visible project at that stage" — e.g. "3 of 10 Under
  Construction projects." Denominator is **every** visible project at that stage
  (not filtered by `min_score` or the `likelihood > 2` rule the rest of this
  endpoint uses); rows where the count is 0 are omitted.

### 5.13 `enterprise-risks/` — `EnterpriseRiskViewSet`

- Standard CRUD, no audit logging on plain create/update/delete (gap).
- **`POST /enterprise-risks/import_excel/`** (multipart):
  - `400` if no file; write failure to temp file → `500`.
  - Header row auto-detected by scanning rows 1–6 for keywords
    (category/description/mitigation/"sub risks"/cause); **if none match, silently
    defaults to row 3** with no error — an unrecognized template just produces a
    bad/empty column mapping rather than failing loudly.
  - Column mapping is **heuristic substring matching** on header text, not exact
    names — ordering-dependent and can silently map an unusual header to the wrong
    field.
  - `criticality` auto-derivation from a `risk_score` column is **dead code** — that
    column is never populated in the mapping table, so this fallback always falls
    through to a bare `except` and defaults to `'Medium'`.
  - `risk_code` auto-generation (`ER-01`, `ER-02`, …) has **no idempotency key** —
    re-importing the same file, or a reordered file, produces different codes.
  - **Destructive replace-all**: a successful import (`rows_to_create` non-empty)
    **deletes the entire existing `EnterpriseRisk` table and bulk-creates the new
    rows inside one transaction** — this is a full replace, not a merge/upsert. An
    all-blank file is a safe no-op (delete only happens if there's something to
    create). A failure mid-`bulk_create` rolls the delete back too (atomic), so a
    failed import never leaves the table half-wiped — only a fully successful
    import replaces the dataset.
  - No row-level error reporting — it's whole-file success or whole-file `400`.

---

## 6. Risk lifecycle workflow (end to end)

```
Regular/department user proposes a risk (create or edit)
        │
        ▼
 RiskChangeRequest (PENDING) created, payload snapshotted
        │  (in-app + email notifications to relevant admins/approvers)
        ▼
 Admin/Approver reviews ─── approve ──► payload applied to RiskEntry
        │                              (or new RiskEntry created for CREATE type)
        │                              cross-project sync IF approver is
        │                              superuser/system-approver
        │                              requester notified
        │
        └────────────── reject (comment REQUIRED) ──► request marked REJECTED,
                                                        RiskEntry untouched,
                                                        requester notified

Admin/Approver/Superuser edits a risk directly (bypasses queue):
        │
        ▼
 RiskEntry updated immediately; any pending UPDATE request on that
 risk is auto-approved with a system comment (payload discarded,
 requester NOT notified of the auto-resolution); superuser edits also
 mirror to every other project's matching sub-risk.
```

Key nuances already covered above but worth restating as a checklist:

- A `201` from `POST /risks/` for a department-scoped user means "queued," not
  "created."
- Deleting a risk with a pending `UPDATE` request against it, then approving that
  request, currently **crashes** (`500`) rather than failing cleanly.
- Cross-functional risks are visible to department users but never directly
  editable by them (`403`) — always routed through the queue and gated by ownership.
- `all_edit_own` users can propose against any project but only for their own
  department's `owner`, enforced with a `403` if violated.

---

## 7. Snapshots, trends, aging, escalation

- **Snapshot creation** happens three ways: (1) cron (`auto_create_snapshots`, see
  §8), (2) `POST /projects/{id}/snapshot/` (any risk-writer, no admin gate, no
  dedup), (3) `POST /projects/import_snapshot/` (admin-only, bulk from Excel).
- **Trend** (`RiskEntry.trend`) is computed on every `save()` by comparing the new
  `risk_score` to **the risk's own previous `risk_score`** (the row's prior DB
  state, fetched inside `save()`) — `up` / `down` / `stable`, or `new` on the
  risk's very first save. This is **real-time**, relative to the risk's own last
  edit, not tied to any snapshot cadence. (Previously compared against the most
  recent `RiskSnapshot` instead, which only moves weekly/month-end — multiple
  edits between two snapshots could all show "No Change" relative to each other
  even though the score had genuinely moved; fixed.)
- **Score delta**: `previous_risk_score` and `score_changed_at` are stamped
  *only* when `risk_score` actually changes (not on every save — an edit to an
  unrelated field like `justification` leaves them untouched). `score_delta_pct`
  (API-only, computed) = `(risk_score - previous_risk_score) / previous_risk_score * 100`,
  `null` until the score has changed at least once. `RiskSnapshot` history is
  unaffected by any of this — it remains the source for the Historical
  Repository's month-over-month comparison, entirely separate from live trend.
- **Aging** = time since `owner_last_acknowledged_at` (or `updated_at` if never
  acknowledged). An edit by a user belonging to the risk's owning department **or**
  holding its owning role resets this clock (`_maybe_ack_owner`) — an admin editing
  on someone's behalf does **not** reset aging. On approval of a change request,
  the aging reset credits the **original requester**, not the approving admin.
  Exposed on the API as `aging_days`; the risk detail UI colors it green (<30d),
  amber (30–44d), red (≥45d — matching the escalation threshold below).
- **Escalation**:
  - Manual: `POST /risks/{id}/escalate/` (admin/approver only). `400` if no
    department head *and* no configured `EscalationSetting` recipients exist. The
    **only** action where a notification-send failure is a hard `500`.
  - Automatic: `escalate_stale_risks` cron — `risk_score > 2` AND no owner
    activity/acknowledgement in 45+ days, and not already re-escalated within the
    last 45 days (self-throttling). Groups risks per `(project, dept_head)` into one
    email. Only creates the `RiskEscalation` record **after** a successful send, so
    a failed send doesn't start the 45-day cooldown on nothing having actually gone
    out.

---

## 8. Scheduled jobs (`django-crontab`, defined in `core/settings.py` `CRONJOBS`)

| Command | Cron (UTC) | Effective IST | What it does | Idempotency |
|---|---|---|---|---|
| `auto_create_snapshots` | `30 13 * * *` | 7:00 PM daily | Fires **every day**, but only actually snapshots if today is a Friday or the last day of the month (internal day-gating — this is intentional design, not a scheduling bug, even though the docstring's "every Friday and month-end" claim only makes sense once you know the cron itself runs daily) | Yes — `update_or_create` keyed on `(project, sub_risk, snapshot_date)` |
| `send_weekly_digest` | `30 8 * * 4` | 2:00 PM Thursday | Same content/role-classification as `send_daily_digest`, weekly cadence, runs alongside it | Yes — shares the digest's `content_unchanged_since_last_send` dedup (see §9) |
| `escalate_stale_risks` | `30 2 * * *` | 8:00 AM daily | Escalates stale risks per §7 | Yes — 45-day cooldown per risk |
| `send_daily_digest` | `30 12 * * 1-5` | 6:00 PM weekdays | Per-role digest email (super admin / project admin / regular user) of that day's pending/approved/rejected requests; skips users with nothing to report | Yes — `content_unchanged_since_last_send` (see §9); double-firing the same day, or re-firing later with an unchanged pending list, is now a no-op |
| `send_reminder_emails` | `30 3 * * 1-5` | 9:00 AM weekdays | Three independent reminders: assessment due in 2 days, pending requests >2 days old, review due in 3 days | **Pending-action reminder**: yes, same dedup as above. **Assessment-due / review-confirmatory**: no explicit throttle, but both fire on an exact `target_date` match (today+2 / today+3), so they can't naturally repeat within one cycle — only a manual re-trigger the same day would double-send |

- `reset_and_seed` is a **manual/destructive dev tool**, not scheduled — wipes
  `RiskChangeRequest`, `RiskEntry`, `RiskSnapshot`, `InAppNotification`,
  `ProjectAttachment`, `Project`, then reseeds from three
  bundled Excel workbooks. Should never be run against production data casually.
- **Production incident, fixed**: `docker-entrypoint.sh` exported cron's
  environment (`/etc/environment`) via an *allow-list* of var-name prefixes
  (`DB_|POSTGRES_|REDIS_|SECRET_|DJANGO_|EMAIL_|FRONTEND_|AWS_|ADMIN_|SEED_`).
  `USE_SQLITE` matched none of them, so every cron-triggered command — including
  `auto_create_snapshots` — silently ran with `USE_SQLITE` defaulting to `True`,
  writing into a throwaway local SQLite file instead of the real Postgres database
  the web process uses. The command reported success in its own log with nothing
  showing up anywhere real. Switched to a deny-list (blocks only shell noise like
  `PATH`/`HOME`) so this class of bug can't silently recur as new settings are
  added. **Requires a redeploy to take effect** — verify with `crontab -l` and
  `cat /etc/environment | grep USE_SQLITE` inside the container after deploying.

---

## 9. Notification & email system (`risk/email_utils.py`)

- **Delivery**: `send_auto_email()` — HTML+plaintext, inlines the company logo,
  swallows all SMTP exceptions (logs, returns `False`, never raises) — every caller
  must check the boolean return to know if a send failed.
- **Content-fingerprint dedup** (`content_unchanged_since_last_send(user, key, *parts)`,
  `risk/email_utils.py`): hashes `parts` (e.g. sorted ids of whatever the email
  would list) and compares against the last hash actually sent for `(user, key)`.
  Skips the send — even on a later day — if unchanged, so a persistently unresolved
  backlog (stale pending approvals, an overdue project nobody's touched) doesn't
  re-email the identical list every single day; still throttles to at most one send
  per `(user, key)` per day via the same `EmailLog` unique constraint as before
  (atomic, race-safe). Wired into: `send_daily_digest_for_user` (key
  `digest_<role_type>`), `send_pending_action_reminders` (key
  `pending_action_reminder`), and `notify_overdue_assessments` (key
  `assessment_overdue`). **Not** wired into `send_assessment_reminders` /
  `send_confirmatory_review_emails` — both already fire on an exact `target_date`
  match, so they structurally can't repeat within one assessment cycle.
- **Overdue-assessment notice** (`notify_overdue_assessments`, `risk/views.py`,
  triggered per §5.8): `assessment_date` is auto-computed on every `Project.save()`
  (from `next_review_date`, itself defaulted to "the 13th of this/next month"), so
  it can already be in the past the moment a project is created — before anyone
  consciously assigned it. **A lapsed date alone no longer counts as overdue**: the
  project must *also* have at least one risk whose owner has gone quiet for 45+
  days (`Coalesce(owner_last_acknowledged_at, updated_at)`, same threshold
  `escalate_stale_risks` uses). Consolidated to **one email per person per day**
  listing every overdue project they're relevant to (previously sent one separate
  email per `(project, person)` pair). The in-app notification's `link` now points
  at the specific project (`/projects/<id>/risks`), not a generic `/projects` list.
- **On-demand digest**: `POST /in-app-notifications/email_me_summary/` (§5.8) lets a
  user trigger their own digest immediately instead of waiting for the scheduled
  run.
- **Weekly digest**: `send_weekly_digest` management command (Thursday 2 PM IST,
  see §8) sends the exact same role-classified content as `send_daily_digest`, on
  a weekly cadence, to all three role tiers — runs alongside the daily job, not
  instead of it.
- **In-app vs. email**: routine per-item events (new risk request, field-change
  request) are **in-app only** by design (`email=False`) to avoid inbox noise; they
  surface to admins via the daily digest instead. Approvals, rejections, escalations,
  and account/user-management events *do* send individual emails.
- **Recipient resolution** generally follows the RBAC helpers: `get_super_admins()`,
  `get_project_admins(project)` (with a fallback to *all* project admins if none are
  scoped to that specific project), `get_regular_users()`.
- **Security-sensitive detail**: `notify_new_user()` and the welcome-email resend
  action both email the **temporary password in plaintext**, in both the plaintext
  body and HTML template context.
- **Hardcoded escape hatch**: `notify_overdue_assessments()` always includes
  usernames `Raj`/`Swatantra` (and lowercase variants) as recipients regardless of
  department/project, in addition to superusers — not config-driven.
- `notify_risk_creation()` / `notify_project_change()` are both no-op stubs
  (`return False`) — individual create/update emails are disabled by design,
  consolidated into the 6PM daily digest instead. The `NotificationTrigger`/
  `NotificationSetting` subscriber model they used to call into had no other
  caller either, so both the models and the admin UI to configure them were
  removed; the only email flow is the daily/weekly digest and escalation
  emails described elsewhere in this section.

---

## 10. Excel import/export

- **Project portfolio export** (`GET /projects/export_portfolio/`): fills a
  `.xlsm` template (`HREPL_RiskRegister_Live.xlsm`), live formulas or snapshot values
  depending on `month` param, computes a trend arrow per project, strips the
  `Dashboard` sheet (its array formulas can't be evaluated by `openpyxl`) and any
  sheet not in the requested project-code list. Raises `FileNotFoundError` uncaught
  if the template is missing from `BASE_DIR`.
- **Monthly snapshot import** (`POST /projects/import_snapshot/`, admin-only):
  parses an uploaded workbook via `seed_risk_data.seed_data(...)`, writing
  `RiskSnapshot` rows dated to the last day of the given month. Any parse error
  returns a generic `400` with the raw exception text — no row-level detail.
- **Enterprise risk import** (`POST /enterprise-risks/import_excel/`): see §5.13 —
  heuristic column mapping, whole-table destructive replace on success, atomic
  rollback on failure.
- **Audit-log export** (`GET /audit-logs/export/`): in-memory `.xlsx` built via a
  temp file, respects the caller's own scoped queryset/filters, reconstructs
  human-readable diffs for change-request-linked entries (bare `except:` around
  stale-FK lookups degrades gracefully to showing the raw ID).

---

## 11. Department merge (`backend/merge_departments.py`)

Standalone one-off script (`python merge_departments.py`, not a management command,
not scheduled). Purpose: clean up duplicate `Department` rows sharing the same
`name`. For each duplicate group, keeps the lowest-id row, reassigns
`UserProfile.department`, `RiskEntry.owner`, and `Role.department` from duplicates
to the primary, then deletes the duplicates.

**Operational risks**:
- **Not wrapped in `transaction.atomic()`** — an interruption mid-run can leave the
  DB partially merged (e.g. `RiskEntry` reassigned but `Role` not yet, then the
  process dies before the delete).
- **No dry-run mode.**
- Known, unaddressed edge case per the code's own comment: `Role.name` collisions
  between the primary and duplicate department are not resolved, which can produce
  duplicate/conflicting roles under the merged department.

Treat this as a manual cleanup tool to run ad hoc after a data-import mistake, with
a DB backup taken first — never as a routine or automated operation.

---

## 12. Frontend routes (`frontend/src/constants/routes.js`, `AppRouter.jsx`)

| Route | Page | Menu module gate |
|---|---|---|
| `/login` | `LoginPage` | public |
| `/forgot-password` | `ForgotPasswordPage` | public |
| `/reset-password` | `ResetPasswordPage` | public |
| `/dashboard` | `RiskDashboard` | `dashboard` |
| `/projects` | `ProjectListPage` | `projects` |
| `/enterprise-risks` | `EnterpriseRisksPage` | `enterprise_risk` |
| `/admin/project-config` | `ProjectConfigurationPage` | `system_settings` |
| `/projects/:id/risks` | `ProjectRiskSheet` | (reached via `/projects`, not menu-listed) |
| `/historical-repository` | `HistoricalRepositoryPage` | `projects` |
| `/notifications` | `NotificationsPage` | (always reachable once authenticated) |
| `/admin/settings` | `AdminSettingsPage` | `system_settings` |
| `/admin/master-data` | `MasterDataPage` | `system_approvals` |
| `/audit-logs` | `AuditLogsPage` | `audit_logs` |
| `/` | redirect → `/dashboard` if authenticated, else `/login` | — |
| `*` | `NotFoundPage` | — |

- All authenticated routes are wrapped by `ProtectedRoute`, which checks only
  `!!user` from `AuthContext` — **not** a live token-expiry check. If the access
  cookie expires mid-session, the UI still appears "logged in" until the next API
  call 401s; there's no proactive re-check on route change.
- Menu visibility (`APP_MENU`/`ADMIN_MENU` in `routes.js`) is driven by the same
  `module_permissions` JSON as the backend `HasModuleAccess` checks, but **route
  access itself is not independently enforced client-side beyond menu hiding** — a
  user who navigates directly to a URL for a module they lack menu access to would
  still hit the page component, which then depends on the underlying API calls'
  `403`s to actually block them from doing anything. (Not verified page-by-page in
  this pass — flagged as worth spot-checking if defense-in-depth on the frontend
  matters for this deployment.)
- `authService.js` contains a `loginWithPassword` mock and a `localStorage`-based
  `logout()` that both appear to be **dead code** — `AuthContext` performs the real
  cookie-based login/logout directly via axios, superseding these.

---

## 13. Consolidated list of known bugs / inconsistencies

### Still open

1. **Temp passwords are emailed in plaintext** (new-user and welcome-email-resend
   flows). Not fixed this pass -- switching to a set-password-link (reusing the
   forgot-password token flow) instead of a plaintext temp password would close
   this, but it's a real UX flow change, not a safe drop-in edit, so it's flagged
   rather than silently redesigned.
2. **`import_excel` on Enterprise Risks is a full destructive table replace**, not
   a merge/upsert, on every successful import. Believed intentional (it's a
   source-of-truth re-import, not an incremental update), left as-is -- flagging
   in case that's not actually the desired behavior.
3. **No frontend refresh-token usage** — sessions silently die after 1 day with no
   auto-recovery, despite a working refresh endpoint and a 7-day refresh cookie.
4. If `USE_S3` serves attachments from a different origin than the app, the
   `frame-ancestors 'self'` CSP fix below (item marked fixed) won't unblock the
   PDF viewer for those -- same-origin only.

### Fixed this pass

- **Deleted risk + pending UPDATE approval → unhandled `500`**: added a
  defensive guard, though empirically not reachable today --
  `RiskChangeRequest.risk_entry` is `on_delete=CASCADE`, so deleting the risk
  deletes the pending request with it rather than orphaning it (verified by
  direct reproduction; the original claim was stale/inaccurate).
- **CREATE/UPDATE approval with a stale/invalid FK payload (`sub_risk`/`owner`/
  `project`) → unhandled `500`**: now validated upfront in `approve()` and
  rejected with a clean `400` before touching the DB. Relying on the DB to raise
  at INSERT time turned out to be unreliable (SQLite can defer the FK check past
  where a `try/except` around the write would catch it, silently corrupting a
  `RiskEntry` with a dangling reference) -- confirmed by reproduction, hence the
  upfront check instead.
- ~~`CheckUserView` can never return `exists: false`~~ -- **not a bug**: this is
  a deliberate anti-enumeration control (`test_check_email_uniformity` in
  `test_vapt.py` explicitly asserts the uniform response). Initially
  miscategorized as a bug in an earlier pass of this doc; corrected.
- **`change-password` skipped old-password verification** if the field was
  omitted from the request body -- now required, plus a new-password length
  check. The frontend form also silently never sent `old_password` at all (no
  input field existed for it despite the field being in component state) --
  added the missing input.
- **`portfolio_trend` fabricated hardcoded "Apr 2026"/"May 2026" data** -- now
  computed relative to today (this month / last month).
- **Forgot-password email claimed a 30-minute link expiry; the real token
  timeout was Django's default 3 days** -- set `PASSWORD_RESET_TIMEOUT = 1800`
  so the copy is now true, rather than loosening the copy to match a 3-day
  window.
- **Logout didn't revoke tokens** -- installed
  `rest_framework_simplejwt.token_blacklist` and `LogoutView` now blacklists the
  refresh token. Doesn't revoke the *current* access token itself (stateless
  JWTs stay valid until their own expiry -- that's inherent to the design, not
  something this closes), but a logged-out session can no longer refresh itself
  back to life.
- **`X_FRAME_OPTIONS='ALLOWALL'` overridden by CSP `frame-ancestors 'none'`** --
  changed to `frame-ancestors 'self'` so the same-origin PDF attachment viewer
  iframe works, while still blocking any other site from framing this app.
- ~~`send_daily_digest` / `send_reminder_emails` have no dedup~~ -- fixed (see
  §9's `content_unchanged_since_last_send`). Trade-off: `email_me_summary`
  shares the digest's dedup key, so it can report "nothing to send" if the
  scheduled digest already covered the same content today.
- **`RiskChangeRequestViewSet`'s generic PUT/PATCH/DELETE routes bypassed the
  approve/reject workflow** entirely -- DELETE and PUT are now disabled
  (`http_method_names`), and PATCH is restricted to the `payload` field only
  (every other field is `read_only`) and rejected once the request is no longer
  PENDING. The review UI's "edit proposed values before approving" feature
  (`PATCH {payload: {...}}`) still works -- that's the one legitimate direct-PATCH
  use case found.
- **`send-welcome-email` changed the password before attempting the email send,
  and reported success even when the send silently failed** -- worse than
  originally documented: `notify_new_user`/`send_auto_email` swallow SMTP
  errors internally and return `False` rather than raising, so the old
  `except Exception` here never actually caught a real send failure. Both
  helpers now propagate a real success/failure boolean, and the view checks it.
- **Local login bypassed django-axes lockout** (`check_password()` directly
  instead of `authenticate()`) -- switched to `django.contrib.auth.authenticate()`,
  confirmed by direct reproduction that lockout now genuinely engages after 5
  failed attempts (it never did before).
- **`ProjectAttachmentViewSet` had no project-assignment scoping** -- any
  authenticated user could list every attachment record across every project
  and upload to any project. Now scoped to the uploader's assigned projects
  (superusers unrestricted); kept `IsAuthenticated`-only (no `HasModuleAccess`)
  deliberately, since attaching a file is meant to be available to anyone who
  can see the project, not gated to system approvers.
- **`risk-categories`/`sub-risks` viewsets had no write gate** -- any
  authenticated user could rename/delete taxonomy shared by every project
  (reads stay open). Writes now require `system_settings` access, matching
  `DepartmentViewSet`/`RoleViewSet`'s existing pattern. No frontend code wrote
  to these endpoints at all, so this closes a real but previously-unused gap.
- **`merge_departments.py` referenced a field that no longer exists**
  (`UserProfile.department`, singular -- replaced by the `departments` M2M in
  migrations 0023/0024) and was neither transactional nor dry-run capable.
  Rewritten to use `departments`, wrapped in `transaction.atomic()`, and given a
  `--dry-run` flag. Also newly discovered: `Department.name` now has a DB-level
  `unique=True` constraint, so the duplicate-name scenario this script cleans up
  can no longer occur at all -- it's currently a no-op on this schema, kept for
  historical/emergency use only.
- Dead code removed: `EnterpriseRiskViewSet.import_excel`'s `risk_score`-based
  criticality fallback (the source column was never populated in the mapping
  table, so it always landed on the same default -- made that default explicit
  instead of pretending to calculate it); `authService.js`'s `loginWithPassword`
  (a hardcoded mock accepting any password) and `logout` (cleared an unused
  `localStorage` key) -- both unreachable from any real page, only their own
  test exercised them.
- **`ProjectViewSet._has_pending_approvals` was scoped to `requested_by=<viewer>`**
  instead of the whole project — a project's card outline could go green for one
  user as soon as *their own* pending request cleared, while another department's
  request was still genuinely outstanding. Now project-wide (§5.3).
- **`docker-entrypoint.sh`'s cron env export dropped `USE_SQLITE`** (allow-list
  didn't cover it) — every cron job silently ran against a throwaway SQLite file
  instead of the real Postgres database. Switched to a deny-list (§8).
- **`notify_overdue_assessments` sent one email per `(project, person)` pair**
  instead of one consolidated email per person — fixed, and additionally gated on
  45-day owner staleness so an auto-computed `assessment_date` lapsing on day one
  (before anyone touched it) no longer counts as "overdue" by itself (§9).
- **Pending Risk Approvals summary card showed the proposed L/I/W but the risk's
  stale old score** — the raw `RiskChangeRequest.payload` never carried a
  precomputed score, so `approval.payload.risk_score` was always `undefined` and
  silently fell back to the current (pre-change) value. Frontend now recomputes it
  from the proposed L/I/W, matching what the backend's `proposed_metrics.risk_score`
  already does for the main risk list (`ProjectRiskSheet.jsx`).
- **`trend` compared against the weekly/month-end `RiskSnapshot` instead of the
  risk's own last score** — multiple edits between two snapshots could all show
  "No Change" relative to each other. Now real-time (§7).
- **Dashboard's per-project trend arrow (`portfolio_summary[].trend`) was an
  independent month-over-month `RiskSnapshot` comparison**, disconnected from
  the real-time per-risk `trend` field above it -- a risk could show
  "Increasing" on its own card while the dashboard still said the project was
  "stable". Now aggregated (majority vote) from the same risks' own `trend`
  values, so the two stay consistent (§5.12).

---

*Generated from a full read of `backend/risk/views.py`, `serializers.py`,
`models.py`, `permissions.py`, `authenticate.py`, `backends.py`, `middleware.py`,
`email_utils.py`, `excel_export.py`, all management commands,
`merge_departments.py`, `core/settings.py`, `docker-entrypoint.sh`, and the
frontend auth/routing layer. Last substantially updated to cover: a full
codebase bug-fix pass (§13) -- the approve() stale-FK crash, login/axes lockout,
change-password verification, logout token blacklisting, the CSP frame-ancestors
fix, RiskChangeRequestViewSet lockdown, welcome-email failure reporting,
taxonomy/attachment RBAC scoping, merge_departments.py, and dead-code removal --
plus real-time trend/score-delta, `owner_role` (Department-or-Role risk
ownership), per-department score rollups, `category_stage_exposure`, the
digest/reminder content-fingerprint dedup, the `USE_SQLITE` cron env-export fix,
the consolidated overdue-assessment email, and the dashboard project-trend
consistency fix. Reflects the code as of this repository's current `UAT` branch
state.*
