from rest_framework import permissions


class HasModuleAccess(permissions.BasePermission):
    """
    Checks if a user's role has permission to access a specific module.
    Reads 'module_name' from the view.

    Permission formats in role.module_permissions:
      - Standard modules: { "dashboard": { "view": true, "edit": true } }
      - Wildcard:         { "all": "edit" }
      - Risks module:     { "risks": "all" } or { "risks": "all_view" } or { "risks": "department" } or { "risks": "department_view" }
                          or { "risks": "all_edit_own" } (view all departments, edit/propose only own department's risks)
      - Approvals:        { "system_approvals": true, "risk_approvals": { "project": true } }
    """
    def has_permission(self, request, view):
        if request.user.is_superuser:
            return True
            
        module_name = getattr(view, 'module_name', None)
        if not module_name:
            return True # If no module name specified, allow
            
        try:
            profile = request.user.profile
            role = profile.role
            
            # PSP approval-flow members can always reach the approvals endpoints.
            if module_name == 'risk_approvals' and request.user.psp_approval_stages.exists():
                return True

            # If no role is assigned, allow viewing (SAFE_METHODS) but deny editing
            if not role:
                return request.method in permissions.SAFE_METHODS
                
            # Permissions are stored in role.module_permissions as { "module": {"view": true, "edit": true} }
            # Or as a wildcard: { "all": "edit" } or { "all": "view" }
            permissions_map = role.module_permissions
            
            # Check for 'all' wildcard
            global_perms = permissions_map.get('all')
            if global_perms == 'edit':
                return True
            if global_perms == 'view' and request.method in permissions.SAFE_METHODS:
                return True

            system_approvals = bool(permissions_map.get('system_approvals'))
            if module_name.endswith('_approvals') and system_approvals:
                return True

            if module_name == 'projects' and request.method not in permissions.SAFE_METHODS:
                if getattr(view, 'action', None) == 'acknowledge_assessment':
                    return is_admin_or_approver(request.user)
                return system_approvals

            # If requesting read-only access to projects or risks, financial_exposure view permission also grants it
            if module_name in ('projects', 'risks') and request.method in permissions.SAFE_METHODS:
                fin_perms = permissions_map.get('financial_exposure', {})
                has_fin_view = (fin_perms.get('view', False) if isinstance(fin_perms, dict) else fin_perms in ('view', 'edit'))
                if has_fin_view:
                    return True

            perms = permissions_map.get(module_name, {})

            # Handle the risks module special format.
            if module_name == 'risks':
                if isinstance(perms, str):
                    # "all"/"department"/"all_edit_own" allow read+write; "*_view" variants are read-only.
                    # "department" and "all_edit_own" are further restricted at the object level in
                    # views.py (RiskEntryViewSet) to only allow editing risks owned by the user's own
                    # department(s) -- cross-functional risks are visible but view-only.
                    if perms in ('all', 'department', 'all_edit_own'):
                        return True
                    if perms in ('all_view', 'department_view'):
                        return request.method in permissions.SAFE_METHODS
                    return False
                # Fallback to standard view/edit dict format
                if isinstance(perms, dict):
                    if request.method in permissions.SAFE_METHODS:
                        return perms.get('view', False)
                    return perms.get('edit', False)
                return False

            if module_name == 'risk_approvals':
                if isinstance(perms, bool):
                    return perms
                if isinstance(perms, dict):
                    if request.method in permissions.SAFE_METHODS:
                        return bool(perms.get('view') or perms.get('edit') or perms.get('project') or perms.get('system'))
                    return bool(perms.get('edit') or perms.get('project') or perms.get('system'))
                if isinstance(perms, str):
                    return perms in ('view', 'edit')
                return False

            if request.method in permissions.SAFE_METHODS:
                return perms.get('view', False)
            return perms.get('edit', False)
        except Exception:
            # Fallback for users without profiles or other errors
            return request.method in permissions.SAFE_METHODS


def get_risk_access_level(user):
    """
    Returns the risk access level for a user:
      - 'all':        full access to all risks
      - 'all_view':   access to all risks (read-only)
      - 'department': access only to risks matching user's department (read/write)
      - 'department_view': access only to risks matching user's department (read-only)
      - 'all_edit_own': view risks across all departments, but only propose/edit risks
                        owned by the user's own department(s)
      - 'none':       no risk access
    Superusers always get 'all'.
    """
    if user.is_superuser:
        return 'all'

    try:
        profile = user.profile
        role = profile.role
        if not role:
            return 'none'

        perms_map = role.module_permissions

        # Wildcard
        global_perms = perms_map.get('all')
        if global_perms in ('edit', 'view'):
            return 'all'

        risks_perm = perms_map.get('risks', {})
        if isinstance(risks_perm, str) and risks_perm in ('all', 'all_view', 'department', 'department_view', 'all_edit_own'):
            return risks_perm

        # Legacy dict format fallback
        if isinstance(risks_perm, dict) and (risks_perm.get('view') or risks_perm.get('edit')):
            return 'all'

        return 'none'
    except Exception:
        return 'none'


def is_project_approver_only(user):
    """
    Returns True if the user has project-level risk approvals but NOT system-level approvals.
    """
    if user.is_superuser:
        return False
    try:
        perms = user.profile.role.module_permissions
        if perms.get('system_approvals'):
            return False
        
        risk_app = perms.get('risk_approvals')
        if isinstance(risk_app, bool):
            return risk_app
        if isinstance(risk_app, dict):
            return bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
        if isinstance(risk_app, str):
            return risk_app in ('view', 'edit')
        return False
    except Exception:
        return False


def is_admin_or_approver(user):
    """
    Returns True if the user has elevated risk authority: superuser, system-level
    approvals, or project-level risk approvals. Everyone else is a "regular user".
    """
    if user.is_superuser:
        return True
    try:
        perms = user.profile.role.module_permissions if user.profile.role else {}
    except Exception:
        return False
    if perms.get('system_approvals'):
        return True
    return is_project_approver_only(user)


def get_effective_risk_access_level(user):
    """
    Like get_risk_access_level, but caps 'all'/'all_view' down to 'department'/'department_view'
    for regular users (i.e. anyone who is not an admin/approver per is_admin_or_approver, and
    not Leadership -- a portfolio-wide role that by design sees every department, same as it
    already does for department scores; see is_leadership). This ensures a regular user can
    only ever view/edit risks belonging to their own department(s) -- "their own assigned work"
    -- regardless of how their role's 'risks' permission happens to be configured. 'department',
    'department_view', and 'all_edit_own' are already department-scoped for editing, so they
    pass through unchanged.
    """
    level = get_risk_access_level(user)
    exempt = is_admin_or_approver(user) or is_leadership(user)
    if level == 'all' and not exempt:
        return 'department'
    if level == 'all_view' and not exempt:
        return 'department_view'
    return level


def is_leadership(user):
    """
    Returns True if the user's role is named 'Leadership' (case-insensitive).
    Leadership is a portfolio-wide role by default: it sees every project and
    every department's data, unless an admin has attached a department to
    their profile -- see leadership_assigned_department_ids, which is the
    actual on/off switch for scoping a Leadership user down.
    """
    if user.is_superuser:
        return False
    try:
        return (user.profile.role.name or '').strip().lower() == 'leadership'
    except Exception:
        return False


def leadership_assigned_department_ids(user):
    """A Leadership user's explicit department subset, set via UserProfile.departments
    in the user admin. None means no department is attached, so Leadership keeps its
    default portfolio-wide access -- see is_leadership. This (not the project list) is
    the deliberate on/off switch: the user admin form requires picking at least one
    project for every account, Leadership included, so an empty assigned_projects list
    is never actually reachable and can't itself mean "no subset"."""
    try:
        ids = list(user.profile.departments.values_list('id', flat=True))
        return ids or None
    except Exception:
        return None


def leadership_assigned_project_ids(user):
    """A Leadership user's explicit project subset, set via UserProfile.assigned_projects.
    Only meaningful once leadership_assigned_department_ids(user) is not None -- see there
    for why department, not this field, gates whether Leadership is scoped at all."""
    try:
        ids = list(user.profile.assigned_projects.values_list('id', flat=True))
        return ids or None
    except Exception:
        return None


def get_super_admins():
    """
    Return all users who have system-level approval permissions.
    Super Admin = is_superuser OR role.module_permissions.system_approvals is truthy.
    """
    from django.contrib.auth.models import User
    from django.db.models import Q

    superusers = set(User.objects.filter(is_superuser=True, is_active=True).values_list('id', flat=True))

    all_profiles = User.objects.filter(is_active=True).select_related('profile__role').exclude(id__in=superusers)
    for user in all_profiles:
        try:
            perms = user.profile.role.module_permissions
            if perms.get('system_approvals'):
                superusers.add(user.id)
        except Exception:
            pass

    return User.objects.filter(id__in=superusers)


def get_project_admins(project=None):
    """
    Return users who have project-level risk_approvals but NOT system_approvals.
    Admin = has risk_approvals permission without system_approvals.
    Optionally filtered to users assigned to a specific project.
    """
    from django.contrib.auth.models import User

    admin_ids = set()
    super_admin_ids = set(get_super_admins().values_list('id', flat=True))

    all_users = User.objects.filter(is_active=True).select_related('profile__role').exclude(id__in=super_admin_ids)
    for user in all_users:
        try:
            perms = user.profile.role.module_permissions
            if perms.get('system_approvals'):
                continue
            risk_app = perms.get('risk_approvals')
            has_risk_app = False
            if isinstance(risk_app, bool):
                has_risk_app = risk_app
            elif isinstance(risk_app, dict):
                has_risk_app = bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view') or risk_app.get('system'))
            elif isinstance(risk_app, str):
                has_risk_app = risk_app in ('view', 'edit')
            if has_risk_app:
                admin_ids.add(user.id)
        except Exception:
            pass

    qs = User.objects.filter(id__in=admin_ids)
    if project:
        qs = qs.filter(profile__assigned_projects=project)
    return qs


def get_regular_users(project=None):
    """
    Return users who are neither Super Admin nor Admin.
    Optionally filtered to users assigned to a specific project.
    """
    from django.contrib.auth.models import User

    super_admin_ids = set(get_super_admins().values_list('id', flat=True))
    admin_ids = set(get_project_admins().values_list('id', flat=True))
    excluded = super_admin_ids | admin_ids

    qs = User.objects.filter(is_active=True).exclude(id__in=excluded)
    if project:
        qs = qs.filter(profile__assigned_projects=project)
    return qs


def get_digest_role_type(user):
    """Classify a single user into the same super_admin/admin/user tiers the
    daily/weekly digest commands group users into, for on-demand sends."""
    if get_super_admins().filter(id=user.id).exists():
        return 'super_admin'
    if get_project_admins().filter(id=user.id).exists():
        return 'admin'
    return 'user'


def get_system_edit_admins():
    """
    Return all active users who have system-level edit access (e.g. system_settings edit permission).
    This includes active superusers and active users whose role has edit permission for 'system_settings' or 'all' = 'edit'.
    """
    from django.contrib.auth.models import User
    
    admins = set(User.objects.filter(is_superuser=True, is_active=True))
    
    active_users = User.objects.filter(is_active=True).exclude(id__in=[u.id for u in admins])
    for user in active_users:
        try:
            profile = user.profile
            role = profile.role
            if role:
                perms = role.module_permissions
                # Check wildcard
                if perms.get('all') == 'edit':
                    admins.add(user)
                    continue
                # Check system_settings edit
                sys_perms = perms.get('system_settings', {})
                if isinstance(sys_perms, dict) and sys_perms.get('edit'):
                    admins.add(user)
        except Exception:
            pass
            
    return User.objects.filter(id__in=[u.id for u in admins])


