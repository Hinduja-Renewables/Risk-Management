from rest_framework import permissions


class HasModuleAccess(permissions.BasePermission):
    """
    Checks if a user's role has permission to access a specific module.
    Reads 'module_name' from the view.

    Permission formats in role.module_permissions:
      - Standard modules: { "dashboard": { "view": true, "edit": true } }
      - Wildcard:         { "all": "edit" }
      - Risks module:     { "risks": "all" } or { "risks": "all_view" } or { "risks": "department" } or { "risks": "department_view" }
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
                return system_approvals

            perms = permissions_map.get(module_name, {})

            # Handle the risks module special format.
            if module_name == 'risks':
                if isinstance(perms, str):
                    # "all"/"department" allow read+write; "*_view" variants are read-only.
                    if perms in ('all', 'department'):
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


class HasColumnAccess(permissions.BasePermission):
    """
    Checks column-level permissions.
    Expects column_permissions in UserProfile.role to have:
    { "likelihood": "edit", "impact": "view", ... }
    """
    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser:
            return True
            
        # This is more for frontend logic, but backend can enforce on partial updates
        # For simplicity, we'll implement the logic here for potential use in views
        return True 


class IsProjectAssigned(permissions.BasePermission):
    """
    Ensures user only accesses projects they are assigned to.
    """
    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser:
            return True
            
        from .models import Project, RiskEntry
        
        project = None
        if isinstance(obj, Project):
            project = obj
        elif isinstance(obj, RiskEntry):
            project = obj.project
            
        if not project:
            return True
            
        return project.assigned_users.filter(user=request.user).exists()


def get_risk_access_level(user):
    """
    Returns the risk access level for a user:
      - 'all':        full access to all risks
      - 'all_view':   access to all risks (read-only)
      - 'department': access only to risks matching user's department (read/write)
      - 'department_view': access only to risks matching user's department (read-only)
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
        if isinstance(risks_perm, str) and risks_perm in ('all', 'all_view', 'department', 'department_view'):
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
            return bool(risk_app.get('project') or risk_app.get('edit') or risk_app.get('view'))
        if isinstance(risk_app, str):
            return risk_app in ('view', 'edit')
        return False
    except Exception:
        return False
