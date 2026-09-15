"""
Generates RiskManagement_DEV_QA_TestCases.xlsx: a DEV test-case sheet (API/unit/
integration level, keyed to exact status codes and edge cases) and a QA test-case
sheet (end-to-end UI/workflow level), plus a summary dashboard.

Source of truth: WORKFLOW.md (route-by-route reference, lifecycle, known-bugs list)
and the actual backend/frontend code as of this session's changes.

Usage: python generate_dev_qa_test_cases.py [output_path]
"""
import sys
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

# ---------------------------------------------------------------------------
# Styles
# ---------------------------------------------------------------------------
HEADER_FILL = PatternFill(start_color='0F766E', end_color='0F766E', fill_type='solid')
SUBHEADER_FILL = PatternFill(start_color='1E293B', end_color='1E293B', fill_type='solid')
ZEBRA_FILL = PatternFill(start_color='F8FAFC', end_color='F8FAFC', fill_type='solid')
WHITE_FILL = PatternFill(start_color='FFFFFF', end_color='FFFFFF', fill_type='solid')
MODULE_FILL = PatternFill(start_color='E0F2FE', end_color='E0F2FE', fill_type='solid')

P1_FILL = PatternFill(start_color='FEE2E2', end_color='FEE2E2', fill_type='solid')
P1_FONT = Font(name='Segoe UI', size=10, bold=True, color='991B1B')
P2_FILL = PatternFill(start_color='FEF3C7', end_color='FEF3C7', fill_type='solid')
P2_FONT = Font(name='Segoe UI', size=10, bold=True, color='92400E')
P3_FILL = PatternFill(start_color='E0F2FE', end_color='E0F2FE', fill_type='solid')
P3_FONT = Font(name='Segoe UI', size=10, bold=True, color='075985')
PRIORITY_STYLE = {'P1': (P1_FILL, P1_FONT), 'P2': (P2_FILL, P2_FONT), 'P3': (P3_FILL, P3_FONT)}

TYPE_COLORS = {
    'Positive': '15803D', 'Negative': 'B91C1C', 'Edge': 'B45309',
    'Security': '6D28D9', 'Regression': 'C026D3', 'Boundary': '0E7490',
}

HEADER_FONT = Font(name='Segoe UI', size=11, bold=True, color='FFFFFF')
TITLE_FONT = Font(name='Segoe UI', size=16, bold=True, color='0F766E')
SUBTITLE_FONT = Font(name='Segoe UI', size=11, italic=True, color='64748B')
MODULE_FONT = Font(name='Segoe UI', size=11, bold=True, color='0369A1')
BOLD_CELL_FONT = Font(name='Segoe UI', size=10, bold=True, color='0F172A')
REGULAR_FONT = Font(name='Segoe UI', size=10, color='1E293B')
WRAP = Alignment(horizontal='left', vertical='top', wrap_text=True)
CENTER = Alignment(horizontal='center', vertical='center', wrap_text=True)

THIN = Side(style='thin', color='CBD5E1')
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HEADER_BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=Side(style='medium', color='0F766E'))


def _style_header_row(ws, row, headers, start_col=1):
    for i, h in enumerate(headers, start=start_col):
        c = ws.cell(row=row, column=i, value=h)
        c.font = HEADER_FONT
        c.fill = HEADER_FILL
        c.alignment = CENTER
        c.border = HEADER_BORDER


def _write_test_sheet(ws, title, subtitle, columns, col_widths, module_groups):
    """module_groups: list of (module_name, [row_tuples]) where each row tuple
    matches `columns` minus the leading auto Test ID (added here) and Module
    (added here) -- i.e. row tuple = (title, precondition, steps, expected, type, priority)."""
    ws['B2'] = title
    ws['B2'].font = TITLE_FONT
    ws['B3'] = subtitle
    ws['B3'].font = SUBTITLE_FONT

    headers = ['Test ID', 'Module'] + columns
    header_row = 5
    _style_header_row(ws, header_row, headers, start_col=2)

    r = header_row + 1
    seq = 1
    prefix = 'DEV' if 'DEV' in title else 'QA'
    for module_name, rows in module_groups:
        # Module divider row
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=1 + len(headers))
        cell = ws.cell(row=r, column=2, value=f'  {module_name}')
        cell.font = MODULE_FONT
        cell.fill = MODULE_FILL
        cell.alignment = Alignment(horizontal='left', vertical='center')
        for cc in range(2, 2 + len(headers)):
            ws.cell(row=r, column=cc).fill = MODULE_FILL
            ws.cell(row=r, column=cc).border = BORDER
        r += 1

        for idx, row_data in enumerate(rows):
            title_, precond, steps, expected, ttype, priority = row_data
            test_id = f'{prefix}-{seq:03d}'
            seq += 1
            is_even = (idx % 2 == 0)
            row_fill = ZEBRA_FILL if is_even else WHITE_FILL

            values = [test_id, module_name, title_, precond, steps, expected, ttype, priority]
            for c_idx, val in enumerate(values, start=2):
                cell = ws.cell(row=r, column=c_idx, value=val)
                cell.border = BORDER
                cell.alignment = WRAP if c_idx in (4, 5, 6) else CENTER if c_idx in (2, 3, 8) else WRAP
                if c_idx == 2:
                    cell.font = BOLD_CELL_FONT
                    cell.fill = row_fill
                elif c_idx == 9:
                    pass
                else:
                    cell.font = REGULAR_FONT
                    cell.fill = row_fill

            # Priority column styling (col index 9 = 2 + 7)
            p_cell = ws.cell(row=r, column=9)
            fill, font = PRIORITY_STYLE.get(priority, (WHITE_FILL, REGULAR_FONT))
            p_cell.fill = fill
            p_cell.font = font
            p_cell.alignment = CENTER
            p_cell.border = BORDER

            # Type column color accent (col index 8 = 2 + 6)
            t_cell = ws.cell(row=r, column=8)
            t_cell.font = Font(name='Segoe UI', size=10, bold=True, color=TYPE_COLORS.get(ttype, '1E293B'))

            r += 1

    for i, w in enumerate(col_widths, start=2):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = f'B{header_row + 1}'
    return seq - 1  # total count


# ---------------------------------------------------------------------------
# DEV test cases -- API contract / status codes / edge cases, grouped by module
# columns: title, precondition, steps, expected, type, priority
# ---------------------------------------------------------------------------
DEV_CASES = [
("1. Authentication & Session", [
    ("POST /api/auth/login/ with valid username+password", "Active user with usable password exists", "POST {username, password}", "200; user in body; access_token & refresh_token set as httpOnly cookies (Secure if HTTPS, SameSite=Strict); no tokens in JSON body", "Positive", "P1"),
    ("Login with valid email instead of username", "User exists", "POST {username: <email>, password}", "200 -- lookup is case-insensitive username OR email", "Positive", "P2"),
    ("Login with unknown identifier", "-", "POST {username: 'nouser', password: 'x'}", "400 {'error': 'No user found with that username or email.'}", "Negative", "P1"),
    ("Login with is_active=False account", "Deactivated user exists", "POST valid creds for that user", "400 {'error': 'Account is disabled. Please contact administrator.'}", "Negative", "P1"),
    ("Login for Azure-only account (no usable password)", "User provisioned via Azure/DigiVerse, never set a local password", "POST any password", "400 {'error': 'Password is not set for this account.'}", "Negative", "P2"),
    ("Login with wrong password", "User exists", "POST {username, password: 'wrong'}", "400 {'error': 'Incorrect password.'}", "Negative", "P1"),
    ("5 consecutive failed logins from same IP/username", "django-axes configured (5 attempts / 10 min lockout)", "POST wrong password x5", "Regression check: confirm whether axes lockout actually engages on this endpoint -- known gap, this view calls check_password() directly, not Django's authenticate(), so axes' signal hook may never fire", "Security", "P1"),
    ("GET /api/auth/azure-login/ with no code param", "-", "GET with no query params", "200 {'auth_url': '...'}", "Positive", "P2"),
    ("GET /api/auth/azure-login/ with valid code, user not registered locally", "Azure account exists, no matching local User", "GET ?code=<valid>", "302 redirect to {FRONTEND_URL}/login?error=User+is+not+registered...; account NOT auto-provisioned", "Negative", "P1"),
    ("POST /api/auth/azure-login/ with valid code, user not registered locally", "Same as above, SPA flow", "POST {code}", "401 JSON {'error': 'User is not registered...'} -- NOT a redirect (inconsistent with GET path for the same condition)", "Regression", "P2"),
    ("Azure login with MOCK_AZURE=True or placeholder AZURE_CLIENT_ID", "Env configured for mock", "GET/POST azure-login", "Bypasses Azure entirely, logs in as / auto-creates a superuser -- verify this path is disabled in the production environment", "Security", "P1"),
    ("POST /api/auth/check-user/ with unknown identifier", "-", "POST {identifier: 'ghost'}", "KNOWN BUG: always returns 200 {'exists': true, 'has_password': true} even for unknown users -- verify still true / flag if fixed", "Negative", "P2"),
    ("POST /api/auth/check-user/ throttling", "-", "Fire 6 requests in <1 min", "6th request 429 (ScopedRateThrottle, 5/min)", "Security", "P3"),
    ("POST /api/auth/set-password/ second time for same account", "Account already has a usable password (first-login flow completed)", "POST {identifier, password}", "400 {'error': 'Password already set. Please login.'}", "Negative", "P2"),
    ("POST /api/auth/set-password/ with weak password (e.g. '123')", "New account, no password set yet", "POST {identifier, password: '123'}", "Confirm: no password-strength validation is enforced here (contrast with reset-password's 8-char minimum) -- accepts weak password", "Edge", "P2"),
    ("POST /api/auth/forgot-password/ for nonexistent email", "-", "POST {email: 'ghost@x.com'}", "200 generic 'If the email matches...' message (anti-enumeration) -- same response as a real account", "Security", "P1"),
    ("POST /api/auth/reset-password/ with new_password < 8 chars", "Valid uid/token", "POST {uid, token, new_password: 'ab12'}", "400 'Password must be at least 8 characters.'", "Negative", "P2"),
    ("POST /api/auth/reset-password/ with expired/tampered token", "-", "POST bad token", "400 generic 'Invalid or expired password reset link.' (no enumeration of which part is wrong)", "Security", "P2"),
    ("POST /api/auth/logout/", "Logged in, valid cookies", "POST logout", "200; both cookies deleted. Verify: presenting the same still-unexpired token via Authorization header afterward still authenticates (no server-side blacklist -- BLACKLIST_AFTER_ROTATION is a no-op)", "Regression", "P2"),
    ("POST /api/auth/refresh/ with valid refresh cookie", "Logged in", "POST refresh", "200, new access token issued, rotation applied", "Positive", "P3"),
    ("Access-token cookie expires mid-session (>1 day)", "Logged in >24h with no refresh call", "Make any API call", "401 -- frontend has no interceptor to auto-refresh; user must re-login manually", "Edge", "P2"),
    ("Login with both username and password blank", "-", "POST {username: '', password: ''}", "400 'No user found with that username or email.' (empty string looked up like any other identifier, no separate blank-field validation message)", "Negative", "P2"),
    ("Login with username containing leading/trailing whitespace", "User 'jdoe' exists", "POST {username: '  jdoe  ', password}", "Confirm whether lookup trims whitespace or fails as 'no user found' -- untrimmed input is a common real-world case (copy-paste from email)", "Edge", "P2"),
    ("Login with SQL-injection-style username", "-", "POST {username: \"' OR '1'='1\", password: 'x'}", "Treated as a literal non-matching string via the ORM (parameterized queries) -- 400 'No user found...', no auth bypass, no 500", "Security", "P1"),
    ("POST /api/auth/login/ with malformed JSON body", "-", "POST with invalid JSON / wrong Content-Type", "400 with a parse error, not a 500", "Negative", "P2"),
    ("POST /api/auth/login/ missing the 'password' key entirely", "-", "POST {username: 'jdoe'}", "400, not a 500 (KeyError)", "Negative", "P2"),
    ("Same user logs in from two different browsers/devices", "-", "Log in on Browser A, then Browser B, without logging out of A", "Both sessions remain valid simultaneously -- no server-side single-session enforcement (JWT is stateless per cookie)", "Edge", "P2"),
    ("Tampered JWT access token (modified payload/signature)", "-", "Manually edit the access_token cookie value, make an API call", "401 -- signature validation rejects it, not a 500 or silent acceptance", "Security", "P1"),
    ("Refresh token reused after it has already been rotated", "Refresh call already made once, rotation issued a new refresh token", "Call /api/auth/refresh/ again with the OLD (pre-rotation) refresh token", "Confirm behavior: rejected as invalid (rotation should invalidate the prior token), or still accepted (token_blacklist app isn't installed -- possible gap)", "Security", "P1"),
    ("django-axes lockout window expires after 10 minutes", "Account locked out after 5 failed attempts", "Wait 10+ minutes, retry with correct password", "Login succeeds again -- lockout is time-boxed, not permanent", "Positive", "P3"),
    ("5 failed logins against 5 DIFFERENT usernames from the same IP", "-", "POST wrong creds for 5 distinct accounts from one IP", "Confirm whether axes locks by username, by IP, or both -- clarifies whether this is a per-account or per-source protection", "Security", "P2"),
    ("Forgot-password requested twice in quick succession for the same account", "-", "POST forgot-password twice within a minute", "Both tokens are valid until one is used (Django's default_token_generator doesn't invalidate prior tokens); using either resets the password, and the token becomes single-use only after that", "Edge", "P2"),
    ("Reset-password link opened and submitted a second time with the same token", "Token already used once successfully", "POST reset-password again with the same uid/token", "400 'Invalid or expired token' (token generator incorporates the password hash, so it naturally invalidates after the password changes)", "Security", "P2"),
    ("Azure login when MSAL/network call times out", "Azure endpoint unreachable", "GET/POST azure-login with a code", "Clean error response (400/500 handled), not an unhandled exception crashing the request", "Negative", "P2"),
    ("Login email lookup is case-insensitive", "User email is 'Jane.Doe@x.com'", "POST {username: 'jane.doe@x.com', password}", "200 -- matches regardless of case", "Positive", "P3"),
    ("Login with a password containing Unicode/emoji characters", "Account's real password includes non-ASCII chars", "POST correct Unicode password", "200 -- Django's password hashing handles Unicode correctly", "Edge", "P3"),
    ("Login with an extremely long password string (10,000+ chars)", "-", "POST an oversized password value", "Rejected cleanly (400/413) or handled without crashing/hanging the request -- not a DoS vector via hashing cost", "Security", "P2"),
    ("Azure AD redirect callback arrives as a cross-site POST", "-", "Complete Azure login flow, inspect whether SameSite=Strict blocks the cookie from being set on the redirect", "Confirm cookies still get set correctly despite SameSite=Strict on a cross-site redirect flow (common gotcha with strict SameSite + SSO redirects)", "Edge", "P1"),
]),
("2. RBAC & Permissions", [
    ("Role with risks: 'all' assigned to a non-admin regular user", "Role.module_permissions = {'risks': 'all'}, user has no system/project approver flag", "Fetch /api/risks/?project=X as this user", "Access is capped to department scope at runtime (get_effective_risk_access_level downgrades non-admin 'all' to 'department') -- NOT full access despite the role literally saying 'all'", "Edge", "P1"),
    ("Department-scoped user with zero departments assigned to their profile", "UserProfile.departments is empty, role risks='department'", "GET /api/risks/?project=X", "Empty result set (qs.none()), not an error", "Edge", "P2"),
    ("all_edit_own user views a cross-functional risk", "Risk owned by dept A, cross-tagged to dept B; user belongs to dept B only, role=all_edit_own", "GET risk detail", "Visible (read access is 'all' for this tier)", "Positive", "P2"),
    ("all_edit_own user edits a cross-functional risk not owned by their dept", "Same setup", "PATCH the risk directly", "403 'You can only edit risks owned by your own department...'", "Negative", "P1"),
    ("Project-approver-only user edits L/I/W directly", "Role has risk_approvals: {project: true} but not system_approvals", "PATCH {likelihood: 5}", "Applies immediately, bypassing the change-request queue", "Positive", "P2"),
    ("Project-approver-only user edits a non-L/I/W field only", "Same role", "PATCH {justification: 'text'}", "Goes through change-request merge flow (not immediate)", "Positive", "P2"),
    ("User profile/role lookup throws (missing profile)", "Malformed/incomplete UserProfile", "Any permission-gated request", "Falls back to safe-methods-only / deny -- never a 500 (broad except: pass by design)", "Edge", "P2"),
]),
("3. Departments & Roles", [
    ("Create a Role with owner_role usable in RiskEntry.owner_role", "-", "POST /api/roles/ {name, department}", "201; role usable as an alternative risk owner", "Positive", "P2"),
    ("Create a Role with no department in payload", "-", "POST /api/roles/ {name: 'X'}", "201 -- Department auto-assigned (Department.objects.first(), creating 'Management' dept if none exist) -- creation never fails on missing department", "Edge", "P3"),
    ("Delete a Department still referenced by RiskEntry.owner", "Dept owns >=1 risk", "DELETE /api/departments/{id}/", "No in-view guard -- confirm actual DB on_delete behavior (SET_NULL) fires correctly and doesn't 500", "Edge", "P2"),
    ("Delete a Role still assigned to a UserProfile or RiskEntry.owner_role", "Role in use", "DELETE /api/roles/{id}/", "No in-view guard -- confirm FK on_delete=SET_NULL behavior on both UserProfile.role and RiskEntry.owner_role", "Edge", "P2"),
    ("Non-system_approvals user attempts to create/edit a Department or Role", "Regular user", "POST/PATCH departments or roles", "403", "Negative", "P1"),
]),
("4. Projects", [
    ("Create a new Project with no next_review_date", "-", "POST {name, code, stage}", "201; next_review_date auto-set to the 13th of this/next month (shifted off weekends); assessment_date auto-set to 5 weekdays before that -- may already be in the past", "Positive", "P2"),
    ("Create Project with duplicate code", "Project with code 'P1' exists", "POST {code: 'P1', ...}", "Confirm whether this surfaces as a clean 400 or an unhandled IntegrityError 500 (no view-level duplicate guard, relies on model unique=True)", "Negative", "P1"),
    ("PATCH next_review_date on one project", "2+ projects exist", "PATCH {next_review_date: <new date>}", "GLOBAL SIDE EFFECT: new next_review_date/assessment_date force-propagated to every other project in the system -- verify all other projects' dates changed too", "Regression", "P1"),
    ("POST /projects/{id}/acknowledge_assessment/ as non-admin/approver", "Regular user", "POST acknowledge_assessment", "403", "Negative", "P1"),
    ("Acknowledge assessment on a project with no assessment_date", "-", "POST acknowledge_assessment", "400 'This project has no assessment date set.'", "Negative", "P2"),
    ("Acknowledge an overdue project that ALSO has a genuine pending risk-change-request", "Project overdue + unrelated PENDING RiskChangeRequest exists", "GET project detail before and after acknowledging", "is_overdue: true->false; has_pending_approvals stays TRUE both before and after (project-wide, not viewer-scoped) -- outline should go red->amber, not green", "Regression", "P1"),
    ("POST /projects/{id}/snapshot/ called twice same day", "Any risk-writer", "POST snapshot x2", "No dedup -- two same-dated RiskSnapshot rows created; latest silently wins in comparisons", "Edge", "P3"),
    ("GET /projects/compare_snapshots/ for a project outside caller's assigned set", "Non-superuser, unassigned project", "GET with that project id", "404 (queryset scoping doubles as access control, not 403)", "Security", "P2"),
    ("GET /projects/export_portfolio/ when .xlsm template missing", "Template file removed from BASE_DIR", "GET export_portfolio", "Confirm: raises FileNotFoundError uncaught -- should be a clean error, not a raw 500 stack leak", "Negative", "P2"),
    ("GET /projects/export_portfolio/ as non-admin", "Regular user", "GET export_portfolio", "403", "Negative", "P1"),
    ("GET /api/projects/{id}/ response shape", "Project with risks across 2+ departments", "GET project detail", "department_scores present: array of {department_id, department_name, avg_score, risk_count}, sorted desc by avg_score, only likelihood>2 risks counted, only departments with >=1 counted risk included", "Positive", "P2"),
    ("Project with all risks likelihood<=2 in every department", "-", "GET project detail", "department_scores is an empty array (no department has a countable risk)", "Edge", "P3"),
]),
("5. Risk Entries -- CRUD & Scoring", [
    ("Create a risk with L=5, I=5, W=1.25", "-", "POST /api/risks/", "risk_score = (5*5*1.25)/5 = 6.25 -> capped/displayed per UI rules; trend='new' (first save)", "Positive", "P1"),
    ("Edit an existing risk's likelihood only, no other field", "Risk exists, risk_score=2.0", "PATCH {likelihood: 5}", "risk_score recomputed; trend set relative to the PRIOR risk_score (real-time, not the weekly snapshot); previous_risk_score & score_changed_at stamped with the old score/now", "Positive", "P1"),
    ("Edit a risk's justification only (score unchanged)", "-", "PATCH {justification: 'new text'}", "trend stays whatever it already was; previous_risk_score/score_changed_at UNCHANGED (score didn't move); is_justification_acknowledged reset to False", "Positive", "P2"),
    ("GET risk detail: score_delta_pct when risk has never had a score change", "Freshly created risk, never edited", "GET risk", "score_delta_pct: null; previous_risk_score: null; aging_days computed from updated_at", "Edge", "P2"),
    ("GET risk detail: score_delta_pct after one score change", "Risk edited from score 2.0 to 3.0", "GET risk", "score_delta_pct = +50.0", "Positive", "P1"),
    ("Set both owner (Department) and owner_role (Role) in the same payload", "-", "PATCH {owner: 1, owner_role: 2}", "400 validation error: 'A risk can be owned by a department or a role, not both...'", "Negative", "P1"),
    ("Set owner_role only, leave owner unset", "-", "PATCH {owner_role: 2, owner: null}", "200; owner_name = '<Role name> (Role)'", "Positive", "P2"),
    ("User belonging to a risk's owner_role edits the risk", "Risk owner_role = Role R, user.profile.role = R", "PATCH via direct edit or approval", "owner_last_acknowledged_at stamped (aging clock resets) -- same as department-owner behavior", "Positive", "P2"),
    ("Admin edits a risk on behalf of its owning department (not a member)", "-", "PATCH as admin", "owner_last_acknowledged_at NOT reset -- aging still reflects the actual owner's inactivity", "Positive", "P2"),
    ("POST /risks/ with category_id + new sub_risk_name (no sub_risk id)", "category_id valid", "POST {category_id, sub_risk_name: 'New Sub Risk', ...}", "New SubRisk silently created via get_or_create -- available to any risk-creating user, not admin-gated", "Edge", "P2"),
    ("POST /risks/ with a nonexistent category_id", "-", "POST {category_id: 99999, sub_risk_name: 'X'}", "Confirm: not pre-validated, surfaces as unhandled DB IntegrityError (raw 500) rather than clean 400", "Negative", "P1"),
    ("Department-scoped user POSTs a new risk", "role risks='department'", "POST /risks/", "201 response is risk-shaped, but nothing is actually persisted as a RiskEntry -- it's a queued RiskChangeRequest (CREATE, PENDING)", "Regression", "P1"),
    ("all_edit_own user proposes a risk with owner != their own department", "-", "POST /risks/ {owner: <other dept>}", "403", "Negative", "P1"),
    ("Superuser creates a risk in Project A", "Multiple projects share the same sub_risk taxonomy", "POST /risks/ as superuser", "Mirrored into every other project via sync_risk_across_projects (new mirror rows get full field copy; existing mirrors only sync taxonomy/ownership, not score inputs)", "Positive", "P2"),
    ("Admin directly updates a risk that has a pending UPDATE change request", "PENDING RiskChangeRequest exists on the risk", "PATCH the risk as admin", "Direct write applies immediately; the pending request is auto-approved with comment 'Auto-approved: admin directly updated the risk entry.' -- payload discarded, ORIGINAL REQUESTER IS NOT NOTIFIED", "Regression", "P1"),
    ("POST /risks/{id}/acknowledge_justification/", "Any risk-writer", "POST", "200; is_justification_acknowledged=True. Confirm NO audit log entry is created for this action (known gap)", "Edge", "P3"),
    ("POST /risks/{id}/escalate/ with no department head and no EscalationSetting", "Risk's owner dept has head=null, no escalation settings configured", "POST escalate", "400 (no recipients to send to)", "Negative", "P2"),
    ("POST /risks/{id}/escalate/ when email send fails", "SMTP misconfigured", "POST escalate", "500 'Failed to send escalation email.' -- the ONLY action in the app where a send failure is a hard 500 instead of being logged/swallowed", "Negative", "P2"),
    ("GET /risks/master_list/", "Same sub_risk used across multiple projects", "GET master_list", "One row per distinct sub_risk_id (whichever project sorts first wins) -- taxonomy overview, not a true per-project list", "Edge", "P3"),
]),
("6. Change Request / Approval Workflow", [
    ("Approve a PENDING UPDATE request twice concurrently (double-click)", "-", "Fire two approve requests near-simultaneously", "Second request: 400 {'status': 'Already reviewed.'} -- plain read-then-branch, note theoretical TOCTOU race under true concurrency", "Edge", "P2"),
    ("Approve a CREATE request as a user without admin/approver rights", "Role has risk_approvals but not system/project admin", "POST approve on a CREATE-type request", "403", "Negative", "P1"),
    ("Approve an UPDATE request as a user with only risk_approvals (no admin flag)", "-", "POST approve on an UPDATE-type request", "Confirm: succeeds (no is_admin_or_approver gate on UPDATE approval, asymmetric vs CREATE) -- verify against product intent", "Regression", "P2"),
    ("Approve with a payload override in the request body", "PENDING request with payload {likelihood: 3}", "POST approve {payload: {likelihood: 5}}", "The override value (5) is applied, not the originally proposed value (3)", "Edge", "P2"),
    ("Approve a CREATE request whose payload references a deleted project/sub_risk", "FK deleted after proposal, before approval", "POST approve", "Confirm: unhandled IntegrityError/TypeError, raw 500 (no validation wrapper around RiskEntry.objects.create(**payload))", "Negative", "P1"),
    ("Approve an UPDATE request whose underlying RiskEntry was deleted", "RiskEntry deleted after change request filed", "POST approve", "CONFIRMED CRASH: AttributeError 'NoneType' object has no attribute 'sub_risk_id' -- raw 500, no friendly message", "Negative", "P1"),
    ("Reject with an empty/whitespace-only review_comment", "PENDING request", "POST reject {review_comment: '   '}", "400 {'error': 'A rejection reason is required.'}", "Negative", "P1"),
    ("Reject a PENDING request", "-", "POST reject {review_comment: 'reason'}", "Status -> REJECTED; RiskEntry completely untouched (for CREATE, the proposed risk never comes into existence); requester notified", "Positive", "P1"),
    ("Direct PATCH/DELETE on /risk-change-requests/{id}/ (bypassing approve/reject)", "User has risk_approvals write access", "PATCH the payload field directly, or DELETE", "SECURITY GAP: generic ModelViewSet routes are NOT disabled -- this succeeds, bypassing every approve/reject side effect (no RiskEntry mutation, no notification, no audit-log-with-comment) and leaves no trail for a direct delete", "Security", "P1"),
    ("Superuser approves a CREATE request", "-", "POST approve as superuser", "Cross-project sync runs (mirrors to all other projects) since the APPROVER is a superuser, regardless of who the original requester was", "Positive", "P2"),
    ("Non-superuser approver (system_approvals only) approves a request", "-", "POST approve", "Cross-project sync also runs (has_system_approvals check covers this too)", "Positive", "P3"),
]),
("7. Snapshots, Trend, Aging, Escalation", [
    ("Edit a risk's score twice in the same week (between two Friday snapshots)", "-", "PATCH score up, then PATCH score down (still net up vs original)", "Both edits show correct up/down trend relative to the risk's OWN prior score each time -- NOT tied to the weekly snapshot baseline (regression test for the trend redesign)", "Regression", "P1"),
    ("First-ever save of a new risk", "-", "POST new risk", "trend = 'new'; previous_risk_score = null; score_changed_at = null", "Positive", "P2"),
    ("Owner's department member edits the risk", "-", "PATCH as a user in the owning department", "owner_last_acknowledged_at = now(); aging_days resets to 0", "Positive", "P1"),
    ("Approval of a change request originally filed by a department user", "Department user filed the request; admin approves", "Approve flow", "Aging reset credits the ORIGINAL REQUESTER, not the approving admin", "Edge", "P2"),
    ("Risk untouched by its owner for 44 vs 45+ days", "risk_score > 2", "Wait/backdate updated_at", "escalate_stale_risks: not escalated at 44 days, escalated at 45+ days (Coalesce(owner_last_acknowledged_at, updated_at) >= 45d threshold)", "Boundary", "P1"),
    ("Risk already escalated 20 days ago, still stale", "RiskEscalation exists, escalated_at = 20 days ago", "Run escalate_stale_risks", "NOT re-escalated (cooldown -- last_escalation.escalated_at > threshold i.e. within 45 days)", "Positive", "P2"),
    ("Escalation email send fails mid-run", "SMTP down", "Run escalate_stale_risks", "RiskEscalation record NOT created for that failed send -- cooldown doesn't start on a send that never went out", "Negative", "P2"),
    ("Manual snapshot vs cron snapshot on the same day", "-", "POST /projects/{id}/snapshot/ then let cron run same day", "update_or_create keyed on (project, sub_risk, snapshot_date) -- cron overwrites the manual snapshot's values with the then-current live score", "Edge", "P3"),
]),
("8. Dashboard Analytics", [
    ("GET /api/dashboard/ with no min_score param", "-", "GET", "All projects included; portfolio_summary/category_intensity/etc computed over likelihood>2 risks only", "Positive", "P2"),
    ("GET /api/dashboard/?min_score=999", "-", "GET", "Empty filtered_project_ids; downstream aggregates (category_intensity, dept_stats) effectively empty; heatmap_data NOT scoped by min_score (known inconsistency -- still shows unfiltered data)", "Edge", "P2"),
    ("GET /api/dashboard/?min_score=abc (invalid)", "-", "GET", "Invalid value silently ignored, filter disabled rather than erroring", "Negative", "P3"),
    ("Portfolio with <2 distinct months of RiskSnapshot history", "-", "GET dashboard, inspect portfolio_trend", "KNOWN BUG: fabricates a synthetic 2-point series with HARDCODED literal labels 'Apr 2026'/'May 2026' (not date-relative) -- verify still present / flag if fixed", "Regression", "P2"),
    ("category_stage_exposure for a stage with zero UC-stage High+ risks", "No UC project has any risk >=2.8 in category X", "GET dashboard", "Category X is OMITTED from category_stage_exposure rows for stage='Under Construction' (0-count rows dropped, not shown as 0%)", "Edge", "P2"),
    ("category_stage_exposure denominator sanity check", "10 Under Construction projects exist, 3 have a High+ risk in category Y", "GET dashboard, find category Y / UC row", "high_risk_projects=3, total_projects=10, pct=30.0 -- total_projects is EVERY UC project, not just ones with category Y populated", "Positive", "P1"),
    ("active_users_count vs requester's visible-project scope", "Non-superuser with limited assigned projects", "GET dashboard", "active_users_count is GLOBAL (not scoped to caller's visible projects) -- inconsistent with the rest of the payload", "Edge", "P3"),
    ("Risk's owning department changed after historical snapshots exist", "Risk moved from Dept A to Dept B; old snapshots predate the move", "GET dashboard, inspect department_historical", "Old snapshot points reattributed to the CURRENT owner (Dept B), not what it was at snapshot time -- historical chart retroactively shifts", "Regression", "P2"),
]),
("9. Notifications & Digest Emails", [
    ("GET /api/in-app-notifications/ -- first call of the day for this user", "-", "GET", "Lazily triggers notify_overdue_assessments for this user if not already run today", "Positive", "P2"),
    ("GET /api/in-app-notifications/ -- second call same day", "Already triggered once today", "GET again", "Does NOT re-run the overdue scan (per-user per-day guard)", "Positive", "P3"),
    ("Overdue project whose risks were all updated by their owner within 45 days", "assessment_date passed, but every risk's owner touched it recently", "Trigger notify_overdue_assessments", "NOT flagged overdue -- no email, no in-app alert (lapsed date alone isn't enough; needs 45-day owner staleness too)", "Regression", "P1"),
    ("Project with a lapsed assessment_date and NO risk entries yet", "Brand-new project, auto-computed assessment_date already in the past", "Trigger notify_overdue_assessments", "NOT flagged overdue (no risks = nothing can be stale)", "Regression", "P1"),
    ("User relevant to 3 simultaneously-overdue-and-stale projects", "-", "Trigger notify_overdue_assessments", "Exactly ONE consolidated email listing all 3 projects, NOT three separate emails", "Regression", "P1"),
    ("Same user, same overdue project set, function triggered again next day unchanged", "-", "Run notify_overdue_assessments on day 2 with identical overdue project set", "No email sent on day 2 (content_unchanged_since_last_send skips a repeat of the identical list)", "Regression", "P1"),
    ("One of the previously-overdue projects gets acknowledged", "-", "Acknowledge it, then re-run the scan", "That project's set changes -> fingerprint differs -> a new email IS sent listing the remaining overdue projects", "Positive", "P2"),
    ("Assessment-overdue in-app notification link", "-", "Click the notification", "Navigates to /projects/{id}/risks for the SPECIFIC project, not a generic /projects list", "Regression", "P2"),
    ("POST /in-app-notifications/email_me_summary/ for a user with no email on file", "-", "POST", "400 'Your account has no email address on file.'", "Negative", "P2"),
    ("email_me_summary when there's genuinely nothing pending", "-", "POST", "200 {'sent': false, 'detail': \"You're all caught up...\"}", "Positive", "P2"),
    ("email_me_summary right after today's scheduled digest already covered the same items", "Scheduled digest already sent today with identical pending list", "POST email_me_summary", "{'sent': false, ...} even though work is still undone -- shares the digest's content-fingerprint throttle key", "Regression", "P2"),
    ("email_me_summary when there IS new content since the last digest", "-", "POST", "{'sent': true, 'detail': 'Summary emailed to <email>.'}", "Positive", "P1"),
    ("send_daily_digest run twice same day, identical pending/approved/rejected/direct-activity set", "-", "Run command twice", "Second run sends nothing new (content-hash dedup) -- was previously a straight double-send bug", "Regression", "P1"),
    ("send_weekly_digest on a Thursday with identical content to today's daily digest", "-", "Run send_weekly_digest", "Shares the SAME dedup key (digest_<role_type>) as the daily job -- if daily already sent today with this content, weekly is a no-op too", "Edge", "P2"),
    ("send_pending_action_reminders, same stale request set on consecutive days", "-", "Run on day 1 and day 2 with no resolution", "Day 1 sends; Day 2 is a no-op (dedup) until the set changes", "Regression", "P1"),
    ("send_assessment_reminders / send_confirmatory_review_emails re-triggered manually same day", "-", "Run twice manually", "NOT deduped (exact target_date match only) -- confirms these two specifically CAN double-send if manually re-run, unlike the three above", "Edge", "P2"),
    ("send_auto_email() when the SMTP server is unreachable", "EMAIL_HOST misconfigured or network down", "Trigger any email-sending action", "Exception is caught and swallowed, function returns False -- caller must check the return value; confirm no unhandled 500 propagates to the end user for a background/cron trigger", "Negative", "P1"),
    ("send_auto_email() with wrong EMAIL_HOST_PASSWORD", "-", "Trigger any email send with bad SMTP auth", "SMTPAuthenticationError caught, returns False, logged -- not raised", "Negative", "P2"),
    ("Digest/escalation email content with HTML special characters in a risk/project name", "Risk or project name contains <, >, &, or a literal <script> tag", "Trigger any email containing that name (digest, escalation, overdue notice)", "Rendered HTML-escaped in the email body -- no raw markup/script reaches the recipient's inbox (verify across ALL templates, not just justification -- fixed for justification this session, confirm project/risk names and comments are equally escaped)", "Security", "P1"),
    ("Daily digest with 100+ pending/approved/rejected items for one user", "-", "Trigger digest for a user with a very large backlog", "Email renders fully without truncation/corruption; reasonable load time; verify total_pending/etc counts match the actual list length", "Edge", "P2"),
    ("Escalation email respects EscalationSetting CC recipients", "cc_recipients configured (global or project-scoped)", "Trigger risk escalation", "Configured CC addresses actually appear on the sent email's Cc header, not just the To", "Positive", "P2"),
    ("Both a global EscalationSetting and a project-scoped one exist", "-", "Trigger escalation for that specific project", "Confirm which setting wins / whether they merge (resolve_escalation_extra_recipients) -- project-scoped alone, global alone, or union", "Edge", "P2"),
    ("Escalation/digest recipient has a malformed or empty email on their User record", "User.email = '' or an invalid format", "Trigger a send that would target this user", "Skipped gracefully (checked via `if u.email` before sending) -- not passed to Django's send_mail to fail there", "Edge", "P2"),
    ("Unicode/emoji in a risk's justification or mitigation_action rendered in an email", "-", "Set justification = 'Delay due to ☀️ weather — café site' or similar", "Renders correctly in both HTML and plaintext email bodies, no mangled encoding", "Edge", "P3"),
    ("Digest email date/time display when server runs in UTC but content is IST-labeled", "-", "Trigger digest, inspect 'report_time'/date strings in the email", "Displays '6:00 PM IST' / IST-relative dates regardless of the server's actual system timezone", "Positive", "P3"),
    ("New-user welcome email and send-welcome-email resend both contain the temp password in plaintext", "-", "Trigger either flow, inspect the email body (HTML and plaintext)", "CONFIRMED: temp password appears in plaintext in both parts -- security-sensitive, verify this is accepted risk / flag for 2FA or forced-change-on-first-login as a mitigation", "Security", "P1"),
    ("A user qualifies as both a project admin AND a super admin criterion simultaneously", "e.g. is_superuser=True and also explicitly assigned as a project admin", "Trigger send_daily_digest", "Confirm no duplicate email is sent to the same address for the same run (get_super_admins/get_project_admins/get_regular_users should be mutually exclusive tiers)", "Edge", "P2"),
    ("EmailLog table grows unbounded over time (no purge/retention job)", "Long-running production instance", "Inspect EmailLog row count after months of operation", "Operational note: no cleanup job exists for old EmailLog rows -- flag for a future retention/archival task, not a functional bug today", "Edge", "P3"),
    ("in-app notification created for a user with an email that later bounces", "-", "N/A -- no bounce webhook integrated", "Confirm there is no bounce-handling mechanism; a permanently failing address will keep 'succeeding' (no exception) from send_auto_email's perspective every time", "Edge", "P3"),
]),
("10. Excel Import/Export & Audit Logs", [
    ("GET /projects/export_portfolio/?month=live", "-", "GET", "Live formulas in the exported .xlsm; Dashboard sheet stripped (unevaluable array formulas); only requested project-code sheets kept", "Positive", "P2"),
    ("Import a snapshot Excel for an invalid month format", "-", "POST import_snapshot {month: '2026/05'}", "400 (expects YYYY-MM)", "Negative", "P2"),
    ("Enterprise risk import_excel with an unrecognized template (no keyword match in rows 1-6)", "-", "POST a non-standard workbook", "Silently defaults to header row 3 -- no error, but likely a bad/empty column mapping", "Negative", "P2"),
    ("Enterprise risk import_excel success", "Valid file with >=1 data row", "POST import_excel", "DESTRUCTIVE: entire existing EnterpriseRisk table deleted and replaced with the new rows, inside one atomic transaction", "Regression", "P1"),
    ("Enterprise risk import_excel with an all-blank file", "-", "POST", "Safe no-op -- delete only happens if there's something to create", "Edge", "P2"),
    ("Enterprise risk import_excel fails mid bulk_create", "Malformed row causes an exception during create", "POST a file that triggers this", "Atomic rollback -- old table NOT deleted, failed import never leaves the table half-wiped", "Positive", "P2"),
    ("GET /audit-logs/export/ as a scoped (non-superuser) user", "-", "GET export", "Only respects the caller's own scoped queryset/filters -- doesn't leak other users' audit entries", "Security", "P2"),
    ("Audit log diff reconstruction when the referenced entry/FK is stale/deleted", "-", "View an audit log entry whose change_request/risk_entry was later deleted", "Degrades gracefully to showing the raw ID (bare except around the lookup), not a 500", "Edge", "P3"),
]),
("11. User Management & Profiles", [
    ("Create a UserProfile with only username in payload", "-", "POST /api/profiles/ {username: 'newuser'}", "201; random 12-char temp password generated and emailed; failure to send is only logged, profile still created", "Positive", "P2"),
    ("Create a UserProfile matching an existing user's email", "User with that email already exists", "POST profiles with same email", "Existing user is matched/reused rather than creating a duplicate", "Edge", "P2"),
    ("POST /profiles/change-password/ with old_password omitted", "-", "POST {new_password: 'newpass123'}", "SECURITY GAP: password changes with ZERO verification of the current password when old_password is simply omitted from the body", "Security", "P1"),
    ("POST /profiles/{id}/send-welcome-email/ when SMTP fails", "-", "POST send-welcome-email, SMTP down", "Password already overwritten with a new temp value BEFORE the send attempt; 500 returned; account now locked to a temp password the recipient never received", "Negative", "P1"),
    ("DELETE /profiles/{id}/ on your own account", "-", "DELETE self", "400 (not 403) 'You cannot delete your own account.'", "Negative", "P2"),
    ("PATCH /profiles/{id}/ updating email/first_name/last_name", "-", "PATCH", "Pushed straight onto the linked User object -- no email-uniqueness/format validation at this layer", "Edge", "P2"),
    ("GET /profiles/me/ for a user with no UserProfile row yet", "-", "GET me", "Auto-creates a UserProfile rather than 404ing; response includes computed risk_access field", "Positive", "P3"),
]),
("12. Attachments & Cross-Cutting Security", [
    ("Upload an attachment to a project you're not assigned to", "Regular authenticated user, unrelated project", "POST /project-attachments/", "SECURITY GAP: succeeds -- IsAuthenticated only, no HasModuleAccess, no project-assignment scoping", "Security", "P1"),
    ("Upload a file with an executable/oversized payload", "-", "POST a large or .exe-type file", "No file-type/size validation in the view layer -- confirm actual behavior (accepted or storage-layer limited)", "Security", "P2"),
    ("Any authenticated user reads risk-categories/sub-risks", "-", "GET risk-categories, sub-risks", "No module gating at all -- confirm this is intentional (taxonomy is meant to be globally readable)", "Edge", "P3"),
    ("XSS payload in a risk justification/mitigation_action field, surfaced in a digest email", "-", "Set justification = '<script>alert(1)</script>'", "HTML-escaped in the rendered digest email (fixed this session) -- confirm no raw script tag reaches the email HTML", "Security", "P1"),
    ("Secure cookie flag behind a reverse proxy / load balancer", "App deployed behind a proxy terminating TLS", "Inspect Set-Cookie headers on login", "Secure flag set correctly even though Django sees the request as HTTP internally (fixed this session) -- confirm proxy header trust is configured", "Security", "P1"),
]),
("13. Environment & Deployment Config", [
    ("Fresh deploy: run all migrations against an empty database", "New/empty DB", "python manage.py migrate", "All migrations (through 0038_riskentry_owner_role) apply cleanly in order, no conflicts", "Positive", "P1"),
    ("docker-entrypoint.sh env export after the allow-list -> deny-list fix", "Container env has USE_SQLITE, DB_*, SECRET_KEY, EMAIL_* set", "Start the container, inspect /etc/environment inside it", "USE_SQLITE and every other app var present (only shell noise like PATH/HOME excluded) -- confirms the fix that let cron connect to Postgres instead of a throwaway SQLite file", "Regression", "P1"),
    ("Cron jobs registered correctly after a container restart", "-", "Restart the container, then `crontab -l` inside it", "All 5 jobs present (send_daily_digest, send_weekly_digest, send_reminder_emails, auto_create_snapshots, escalate_stale_risks) -- entrypoint's `crontab remove` then `crontab add` is idempotent, no duplicates", "Positive", "P2"),
    ("Manually force a snapshot run against the real database post-fix", "Deployed with the USE_SQLITE fix", "docker exec ... python manage.py auto_create_snapshots --force", "New rows actually appear in the Postgres risk_risksnapshot table (not a local sqlite file)", "Regression", "P1"),
    ("Environment variable missing entirely (e.g. EMAIL_HOST_PASSWORD unset in prod)", "-", "Deploy without that var, trigger an email send", "Falls back to config()'s default (empty string) -- SMTP auth fails gracefully (caught, logged, returns False), doesn't crash the app on startup", "Edge", "P2"),
    ("DEBUG=True accidentally left on in a production-like environment", "-", "Trigger a 500 error", "Confirm whether Django's debug error page (which can leak stack traces/settings) is exposed -- should be False in production", "Security", "P1"),
]),
("14. Data Validation & Boundary Values", [
    ("Create a risk with likelihood=0", "-", "POST {likelihood: 0, ...}", "Rejected -- MinValueValidator(1) -- 400, not silently clamped or a 500", "Boundary", "P1"),
    ("Create a risk with likelihood=6", "-", "POST {likelihood: 6, ...}", "Rejected -- MaxValueValidator(5) -- 400", "Boundary", "P1"),
    ("Create a risk with likelihood/impact=1 and =5 (exact boundaries)", "-", "POST at both extremes", "Accepted; risk_score computed correctly at both ends of the valid range", "Boundary", "P2"),
    ("Set weightage to a value outside the UI's offered set (e.g. 2.0) via direct API call", "-", "PATCH {weightage: 2.0}", "Confirm whether the API accepts any decimal (only the frontend restricts to 0.75/1/1.25) or whether there's server-side enforcement -- likely accepted, a validation gap worth confirming", "Edge", "P2"),
    ("financial_impact with excessive decimal precision", "-", "PATCH {financial_impact: 12.999999}", "Rounded/truncated to the field's 2 decimal places (max_digits=10, decimal_places=2), not rejected", "Boundary", "P3"),
    ("mitigation_timeline with an invalid date string", "-", "PATCH {mitigation_timeline: 'not-a-date'}", "400 clean validation error, not a 500", "Negative", "P2"),
    ("Extremely long text in justification/mitigation_action (10,000+ characters)", "-", "PATCH with a very large text blob", "Accepted (TextField has no length cap at the DB/serializer level) -- confirm no frontend truncation silently loses data, and email rendering doesn't break with very long content", "Boundary", "P2"),
    ("Project code containing special characters or exceeding typical length", "-", "POST {code: 'P!@#$%^&*()_+'*5}", "Confirm behavior against the CharField max_length -- clean 400 on overflow, not a DB-level truncation or 500", "Edge", "P3"),
    ("Duplicate sub_risk_name under the same category via dynamic creation", "Category X already has a sub-risk named 'Foo'", "POST a risk with category_id=X, sub_risk_name='Foo' (no sub_risk id)", "get_or_create matches the existing SubRisk rather than creating a duplicate row", "Positive", "P2"),
]),
]

# ---------------------------------------------------------------------------
# QA test cases -- end-to-end UI/workflow level, grouped by module
# ---------------------------------------------------------------------------
QA_CASES = [
("1. Login & Access", [
    ("Log in with valid credentials", "Registered active user", "1. Open login page 2. Enter username/password 3. Submit", "Redirected to Dashboard; user's name visible in header; menu shows only modules the user's role grants", "Positive", "P1"),
    ("Log in with wrong password", "-", "Enter wrong password, submit", "Inline error 'Incorrect password.'; stays on login page", "Negative", "P1"),
    ("Log in via 'Sign in with Microsoft' (Azure SSO)", "Azure account pre-registered in the system", "Click Microsoft sign-in, complete Azure login", "Redirected back and logged in automatically", "Positive", "P1"),
    ("Azure SSO with an account not registered in the system", "Valid Azure account, no matching local user", "Complete Azure login", "Redirected to login page with a clear 'not registered' error, not a blank/broken screen", "Negative", "P2"),
    ("First-time login: set password flow", "New user, temp password never used", "Follow 'set password' link/flow, choose a new password", "Password set; automatically logged in afterward", "Positive", "P2"),
    ("Forgot password end-to-end", "-", "Request reset -> open email link -> set new password -> log in", "Reset email received; link works; new password logs in successfully; old password no longer works", "Positive", "P1"),
    ("Session expiry mid-work", "Logged in >24h without activity triggering a refresh", "Try to save a change after the access token has expired", "Clear indication the session ended (not a silent failure) -- verify what the user actually sees today", "Edge", "P2"),
    ("Log out, then use browser back button", "Logged in", "Log out, press Back", "Cannot see protected pages/data; redirected to login", "Security", "P2"),
    ("Password field masking and show/hide toggle", "-", "Type a password, click the eye/show icon if present", "Characters mask by default; toggle reveals plaintext and back again correctly", "Positive", "P3"),
    ("Submit the login form with Caps Lock on", "-", "Enable Caps Lock, type password, submit", "Login fails with the normal 'Incorrect password' message; ideally a Caps Lock warning is shown near the password field (verify if implemented)", "Edge", "P3"),
    ("Repeated rapid submit-clicks on the login button", "-", "Click Login multiple times fast before the response returns", "Only one login request actually processes (button disables/shows a spinner while pending) -- no duplicate session weirdness or double error toasts", "Edge", "P2"),
    ("Error message clears when the user edits the form after a failed attempt", "Just saw 'Incorrect password'", "Start typing in the password field again", "Stale error message clears or the field visibly resets to a non-error state, not left showing a contradictory error next to fresh input", "Positive", "P3"),
    ("Two browser tabs open, log out in one", "Logged in, two tabs on protected pages", "Log out in Tab A, then interact with Tab B", "Tab B's next API call 401s and it redirects to login too -- doesn't keep silently 'working' with a dead session", "Edge", "P2"),
    ("Login page keyboard-only navigation", "-", "Tab through username -> password -> submit using only the keyboard, press Enter to submit", "Logical tab order, visible focus outlines, Enter submits the form from either field", "Positive", "P3"),
    ("Autofill / password manager compatibility", "Browser has saved credentials for this site", "Let the browser autofill the login form", "Fields populate correctly and the form submits normally with autofilled values", "Positive", "P3"),
]),
("2. Project Management (UI)", [
    ("Create a new project", "System Approver role", "Projects page -> Add Project -> fill form -> Save", "New project appears in list/grid immediately; card shows green outline (no overdue, no pending approvals)", "Positive", "P1"),
    ("View project card colors on the Projects list", "Mix of overdue / pending-approval / clean projects", "Open Projects page, grid and list view", "Red outline = overdue, Amber = has a pending approval, Green = neither -- verify both grid card border and list row's left border agree", "Positive", "P1"),
    ("Acknowledge an overdue assessment that also has an unrelated pending approval", "One project: overdue AND has a genuine pending risk change request", "Open project -> Assessment Date tile -> Acknowledge", "Tile switches from red 'Overdue -- action needed' back to normal; project card elsewhere in the app goes from RED to AMBER (not green, since the pending approval is unrelated and still outstanding)", "Regression", "P1"),
    ("View the Assessment Date tile when overdue", "Project's assessment date has passed and isn't acknowledged", "Open project risk sheet", "Tile is rose/red colored, subtitle reads 'Overdue -- action needed'", "Positive", "P1"),
    ("View Department Scores section on a project", "Project has risks owned by 2+ departments", "Open project risk sheet, scroll to Department Scores", "One tile per department showing its average score (color-coded) and risk count -- excludes departments with only low-likelihood risks", "Positive", "P2"),
    ("Filter/toggle Category Exposure by Stage on the Dashboard", "-", "Dashboard -> Category Exposure by Stage widget", "Switching Pipeline / Under Construction / Operational tabs updates the table to 'X of Y projects' for that stage only; Excel download matches the visible tab", "Positive", "P2"),
    ("Export portfolio to Excel", "Admin/approver", "Projects -> Export -> select month/projects -> Download", "Downloaded .xlsm opens correctly, contains only the selected projects' sheets", "Positive", "P2"),
]),
("3. Risk Register (Cards & Detail Popup)", [
    ("View the risk cards on a project's risk sheet", "Project has several risks of varying severity", "Open project -> Risk sheet", "Each risk shows as a card: category, sub-risk name, description, owner, L/I/W, score badge, intensity bar, aging pill -- consistent styling, readable in both light and dark mode", "Positive", "P1"),
    ("Click a risk card to open its detail popup", "-", "Click any card", "Popup opens with full detail: category/score/trend/aging/delta pills up top, owner/dept/L-I-W/impact grid, justification/control/mitigation sections, footer with Escalate/Edit/Close buttons (all same height/shape)", "Positive", "P1"),
    ("View a risk with no category assigned", "sub_risk_details.category is empty for this risk", "Open its card and popup", "No broken/empty pill shown (category badge simply omitted, not a stray dash-only circle)", "Regression", "P2"),
    ("View a risk that was just created (no score history)", "Brand-new risk", "Open detail popup", "No delta (Δ%) badge shown (score_delta_pct is null); 'Last score change' reads 'No change yet'", "Positive", "P2"),
    ("View a risk whose score changed recently", "Risk edited from 2.0 to 3.5 yesterday", "Open detail popup", "Δ% badge shows '+75% Δ' in red (increase); 'Last score change' shows yesterday's date and '(+75%)'", "Positive", "P1"),
    ("View aging on a risk untouched by its owner for 50+ days", "-", "Open card and popup", "Aging pill/badge shown in RED ('50d since owner update'), both on the card and in the popup's info grid", "Positive", "P2"),
    ("Update a risk's L/I/W and check Trend immediately after saving", "-", "Edit a risk, increase likelihood, save", "Trend updates to 'Increasing' immediately (real time) -- does NOT wait for a weekly snapshot to reflect the change", "Regression", "P1"),
    ("Click 'Escalate' in the risk detail popup", "User has escalation rights", "Open popup -> Escalate -> confirm", "Confirmation dialog, then success toast; escalation email sent to the department head", "Positive", "P2"),
    ("Click 'Edit' in the risk detail popup", "User can edit this risk", "Open popup -> Edit", "Detail popup closes, the full Update Risk Entry form opens pre-filled with this risk's data", "Positive", "P2"),
    ("Set a risk's owner to a Role instead of a Department", "Editing a risk, admin/approver", "Edit form -> Owner toggle -> switch to 'Role' -> pick a role -> Save", "Saved risk shows owner as '<Role name> (Role)' everywhere (card, popup, table); Department field is cleared", "Positive", "P2"),
    ("Switch owner type back from Role to Department mid-edit", "-", "In the edit form, toggle Role -> Department", "Role selection is cleared, Department dropdown becomes active and required again", "Positive", "P3"),
]),
("4. Approval Workflow (UI)", [
    ("Department user proposes a new risk", "role risks='department'", "Add Risk Entry -> fill form -> Submit", "Toast: 'Risk entry sent for admin approval.' Card appears with a 'Pending Approval' badge, editable fields shown in amber (proposed) vs current", "Positive", "P1"),
    ("Admin approves a pending risk change from the Pending Approvals panel", "PENDING request visible to admin", "Open Pending Approvals -> review -> Approve", "Request disappears from the pending list; risk card updates to the new values (no more amber/proposed styling); requester notified", "Positive", "P1"),
    ("Admin rejects a pending request without a comment", "-", "Reject -> leave comment blank -> Submit", "Blocked with 'A rejection reason is required.' until a comment is entered", "Negative", "P1"),
    ("Verify the Pending Approvals summary card's Score matches its L/I/W", "A pending UPDATE proposes new L/I/W", "Open Pending Risk Approvals section (before opening the detail popup)", "The Score shown reflects the PROPOSED L/I/W, not the risk's old score (regression test for the score/LIW mismatch fix)", "Regression", "P1"),
    ("Cross-functional department user views (but cannot edit) another department's risk", "role='department', risk owned by a different dept, cross-tagged to this user's dept", "Open the risk card", "Visible with full detail, but editing is blocked / routes through the request queue", "Positive", "P2"),
]),
("5. Notifications & Emails (UI + inbox)", [
    ("Open the Notifications page", "User has unread notifications", "Click bell icon / Notifications", "Unread count matches the badge; 'Unread' and 'All' tabs filter correctly; grouped by project where applicable", "Positive", "P1"),
    ("Click 'Email me my summary' with nothing pending", "-", "Notifications page -> Email me my summary", "Toast: \"You're all caught up -- nothing pending to summarize.\" (info style, not an error)", "Positive", "P2"),
    ("Click 'Email me my summary' with genuine pending work", "-", "Click the button", "Toast: 'Summary emailed to <email>.'; email arrives shortly after with an accurate list", "Positive", "P1"),
    ("Click an 'Assessment overdue' notification", "-", "Click the notification in the bell dropdown or Notifications page", "Navigates directly to that specific project's risk sheet, not a generic project list", "Regression", "P1"),
    ("Receive the daily 6 PM digest email", "Pending items exist", "Wait for / trigger the scheduled job", "One email, correctly formatted, lists this user's relevant pending/approved/rejected items and today's direct activity", "Positive", "P2"),
    ("Receive the Thursday 2 PM weekly digest", "-", "Wait for / trigger send_weekly_digest", "Arrives Thursday ~2 PM IST with the same content shape as the daily digest", "Positive", "P2"),
    ("Multiple overdue projects relevant to the same person", "-", "Check inbox after the overdue scan runs", "Exactly ONE 'Assessment overdue' email listing every overdue project, not one email per project", "Regression", "P1"),
    ("Same overdue project set, checked again the next day", "No acknowledgement or change in between", "Check inbox on day 2", "No duplicate 'Assessment overdue' email -- already reported yesterday with the same content", "Regression", "P1"),
    ("Open a digest/escalation/overdue email in Outlook desktop", "-", "Receive and open the email in Outlook", "Layout, logo, and buttons render correctly (Outlook's rendering engine is notoriously stricter than webmail) -- no broken tables/colors", "Positive", "P2"),
    ("Open the same email in Gmail web and on a mobile mail app", "-", "Open in Gmail (desktop) and a phone's mail app", "Renders correctly and remains readable/tappable at mobile width", "Positive", "P2"),
    ("Company logo displays inline in received emails", "-", "Open any system email", "Logo image renders (not a broken-image icon) across at least Outlook and Gmail", "Positive", "P3"),
    ("Click a project/risk link inside an email while logged out", "Session expired or on a different device", "Click the deep link from the email", "Redirected to login first, then lands on the intended project/risk page after authenticating (not a dead end or blank page)", "Positive", "P2"),
    ("Escalation email arrives after manually escalating a risk from the UI", "-", "Open a risk -> Escalate -> confirm", "Department head (and any configured CC) receives the escalation email promptly with the correct risk/project details", "Positive", "P1"),
    ("New user account creation triggers the welcome email with temp password", "Admin creates a new user via User Management", "Create user -> check the new user's inbox", "Welcome email arrives with a working temporary password that logs the user in and forces/prompts a password change on first use", "Positive", "P1"),
    ("Digest email with a very long list of pending items", "User has 50+ pending items", "Trigger/receive the digest", "Email remains readable, doesn't visually break or get clipped by the mail client", "Edge", "P3"),
]),
("6. Dashboard & Reporting (UI)", [
    ("Open the main Dashboard", "-", "Navigate to Dashboard", "Portfolio summary, category intensity, department stats, heatmap, aging/delta widgets all load without error", "Positive", "P1"),
    ("Apply the min-score filter on the Dashboard", "-", "Set a min score, e.g. 3.0", "Portfolio summary/category/department widgets narrow to matching projects; note the heatmap does NOT apply this filter (verify this is still the case)", "Edge", "P2"),
    ("View 'Category Exposure by Stage' for Under Construction", "10 UC projects exist, some with High+ risks in various categories", "Dashboard -> Category Exposure widget -> UC tab", "Table shows 'X of 10' per category with a progress bar and %, sorted by exposure descending; Download Excel produces a matching file", "Positive", "P1"),
    ("Download any dashboard widget to Excel", "-", "Click each Download button in turn", "Each downloads a correctly named, correctly formatted .xlsx matching the on-screen data/tab", "Positive", "P3"),
]),
("7. Cross-cutting / Exploratory", [
    ("Resize browser window / test on tablet width", "-", "Open Projects, Dashboard, Risk Sheet at ~768px width", "Layouts reflow without horizontal scroll or overlapping elements; cards stack sensibly", "Positive", "P3"),
    ("Toggle system dark mode", "-", "Switch OS/browser to dark mode", "All pages (cards, popups, badges, KPI tiles) render with correct dark-mode colors/contrast, no invisible text", "Positive", "P2"),
    ("Attempt to access an admin-only page as a regular user via direct URL", "Regular user, not logged out", "Navigate directly to /admin/settings", "Either redirected/blocked, or the page loads but every underlying action 403s -- confirm actual behavior and that no sensitive data renders", "Security", "P1"),
    ("Two admins approve the same pending request within the same second", "-", "Two browser sessions, click Approve simultaneously", "One succeeds; the other sees 'Already reviewed' rather than a duplicate application / error page", "Edge", "P2"),
]),
("8. Accessibility & Browser/Device Compatibility", [
    ("Keyboard-only navigation through a risk card and its detail popup", "-", "Tab to a risk card, press Enter to open it, Tab through its fields/buttons, Esc or Tab to close", "Every interactive element is reachable and operable without a mouse; focus is trapped sensibly inside the open modal; Esc closes it", "Positive", "P2"),
    ("Screen reader announces page/modal changes", "Screen reader enabled (NVDA/VoiceOver)", "Navigate the app, open the risk detail popup", "Meaningful announcements for page title, form labels, and modal open/close -- not silent or generic 'button' announcements only", "Positive", "P3"),
    ("Color-only status indicators (risk score badges, project outline colors)", "-", "Inspect score/intensity/overdue indicators", "Status is also conveyed by text/label, not color alone (color-blind accessibility) -- e.g. 'Critical'/'Overdue' text alongside the color", "Edge", "P3"),
    ("Cross-browser check: Chrome, Edge, Firefox, Safari", "-", "Run core flows (login, create risk, approve, dashboard) in each", "Consistent layout and functionality across all four; no browser-specific console errors", "Positive", "P2"),
    ("Mobile viewport (phone-sized, ~375px width)", "-", "Open the app on/emulating a phone screen", "Navigation collapses to a usable mobile pattern; cards/tables don't overflow or require horizontal scrolling of the whole page", "Positive", "P2"),
]),
("9. Performance & Scale", [
    ("Open the risk sheet for a project with 200+ risk entries", "Project seeded with a large number of risks", "Navigate to that project's risk sheet", "Page loads and remains responsive (no pagination exists anywhere in this app -- confirm the full list rendering doesn't freeze the UI or take an unreasonable time)", "Edge", "P2"),
    ("Load the Dashboard with 100+ projects in the portfolio", "Large seeded dataset", "Open Dashboard", "All widgets (portfolio summary, category intensity, heatmap, exposure-by-stage) load within an acceptable time (a few seconds), no browser tab freeze", "Edge", "P2"),
    ("Export the full portfolio (all projects) to Excel", "Large project count", "Projects -> Export -> select all -> Download", "Completes without a request timeout; resulting file opens correctly in Excel", "Edge", "P2"),
    ("Rapid repeated API polling from live-refresh (WebSocket/realtime layer) under many open tabs", "Several tabs/users active simultaneously", "Leave multiple sessions open across risks/projects/notifications", "No noticeable server strain or duplicate-refresh storms; UI updates stay in sync across tabs without excessive re-fetching", "Edge", "P3"),
]),
]


def build_workbook(output_path):
    wb = openpyxl.Workbook()

    # ---------------- Sheet 1: Summary ----------------
    ws = wb.active
    ws.title = 'Summary'
    ws['B2'] = 'Hinduja Renewables -- Risk Management System'
    ws['B2'].font = TITLE_FONT
    ws['B3'] = 'DEV & QA Test Case Matrix'
    ws['B3'].font = SUBTITLE_FONT

    dev_total = sum(len(rows) for _, rows in DEV_CASES)
    qa_total = sum(len(rows) for _, rows in QA_CASES)

    def count_by(cases, key_idx, key_val):
        return sum(1 for _, rows in cases for r in rows if r[key_idx] == key_val)

    kpis = [
        ('B5', 'C6', 'Total Test Cases', str(dev_total + qa_total), '0F766E', 'F0FDFA'),
        ('D5', 'E6', 'DEV (API/Technical)', str(dev_total), '1E40AF', 'EFF6FF'),
        ('F5', 'G6', 'QA (UI/Workflow)', str(qa_total), '7C3AED', 'F5F3FF'),
        ('H5', 'I6', 'P1 (Critical)', str(count_by(DEV_CASES, 5, 'P1') + count_by(QA_CASES, 5, 'P1')), 'B91C1C', 'FEF2F2'),
        ('J5', 'K6', 'Regression (this session)', str(count_by(DEV_CASES, 4, 'Regression') + count_by(QA_CASES, 4, 'Regression')), 'C026D3', 'FDF4FF'),
    ]
    for start_c, end_c, title, val, text_c, bg_c in kpis:
        ws.merge_cells(f'{start_c}:{end_c}')
        cell = ws[start_c]
        cell.value = f'{title}\n{val}'
        cell.font = Font(name='Segoe UI', size=13, bold=True, color=text_c)
        cell.fill = PatternFill(start_color=bg_c, end_color=bg_c, fill_type='solid')
        cell.alignment = CENTER
        for row in ws[f'{start_c}:{end_c}']:
            for c in row:
                c.border = BORDER

    ws['B9'] = 'Module Coverage'
    ws['B9'].font = Font(name='Segoe UI', size=12, bold=True, color='0F172A')
    _style_header_row(ws, 10, ['Module', 'DEV Cases', 'QA Cases', 'Total'], start_col=2)

    all_modules = []
    dev_by_name = {name: len(rows) for name, rows in DEV_CASES}
    qa_by_name = {name: len(rows) for name, rows in QA_CASES}
    for name in dict.fromkeys(list(dev_by_name) + list(qa_by_name)):
        all_modules.append((name, dev_by_name.get(name, 0), qa_by_name.get(name, 0)))

    r = 11
    for i, (name, d, q) in enumerate(all_modules):
        fill = ZEBRA_FILL if i % 2 == 0 else WHITE_FILL
        vals = [name, d, q, d + q]
        for c_idx, v in enumerate(vals, start=2):
            cell = ws.cell(row=r, column=c_idx, value=v)
            cell.font = BOLD_CELL_FONT if c_idx == 2 else REGULAR_FONT
            cell.fill = fill
            cell.border = BORDER
            cell.alignment = WRAP if c_idx == 2 else CENTER
        r += 1

    ws.column_dimensions['B'].width = 42
    for col in ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']:
        ws.column_dimensions[col].width = 14
    ws.sheet_view.showGridLines = False

    # ---------------- Sheet 2: DEV cases ----------------
    ws_dev = wb.create_sheet('DEV Test Cases')
    ws_dev.sheet_view.showGridLines = False
    _write_test_sheet(
        ws_dev,
        'DEV Test Cases -- API / Technical',
        'Status codes, edge cases, and known-behavior regressions. One row per case, grouped by module.',
        ['Test Case', 'Precondition', 'Steps', 'Expected Result', 'Type', 'Priority'],
        col_widths=[12, 26, 34, 24, 42, 44, 12, 10],
        module_groups=DEV_CASES,
    )

    # ---------------- Sheet 3: QA cases ----------------
    ws_qa = wb.create_sheet('QA Test Cases')
    ws_qa.sheet_view.showGridLines = False
    _write_test_sheet(
        ws_qa,
        'QA Test Cases -- UI / Workflow',
        'End-to-end scenarios from the user\'s perspective. One row per case, grouped by module.',
        ['Test Case', 'Precondition', 'Steps', 'Expected Result', 'Type', 'Priority'],
        col_widths=[11, 24, 32, 22, 40, 44, 12, 10],
        module_groups=QA_CASES,
    )

    wb.save(output_path)
    print(f'Saved {output_path} -- {dev_total} DEV cases, {qa_total} QA cases, {dev_total + qa_total} total.')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'RiskManagement_DEV_QA_TestCases.xlsx'
    build_workbook(out)
