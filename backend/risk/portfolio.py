"""Utility / PSP portfolio scoping and the PSP multi-level (L1/L2) approval routing."""
from django.contrib.auth.models import User
from django.db.models import Min, Q


# ---------------------------------------------------------------------------
# Portfolio scoping (top-bar Utility / PSP switcher)
# ---------------------------------------------------------------------------

def portfolio_access(user):
    """Which portfolios the user may see. Superusers always get both."""
    if user.is_superuser:
        return {'utility', 'psp'}
    profile = getattr(user, 'profile', None)
    if profile is None:
        return {'utility'}
    access = set()
    if profile.utility_access:
        access.add('utility')
    if profile.psp_access:
        access.add('psp')
    return access


def selected_portfolios(request):
    """The switcher selection (X-Portfolio header), clamped to the user's real access."""
    allowed = portfolio_access(request.user)
    raw = request.META.get('HTTP_X_PORTFOLIO', '')
    chosen = {p.strip().lower() for p in raw.split(',')} & allowed
    return chosen or allowed


def scope_projects(qs, request, prefix=''):
    """Filter a Project queryset -- or any queryset reaching a project via `prefix`
    (e.g. prefix='project__') -- down to the selected portfolio(s)."""
    selected = selected_portfolios(request)
    if selected == {'utility', 'psp'}:
        return qs
    if selected == {'psp'}:
        return qs.filter(**{f'{prefix}is_psp': True})
    if selected == {'utility'}:
        return qs.filter(**{f'{prefix}is_psp': False})
    return qs.none()


# ---------------------------------------------------------------------------
# PSP approval flow routing
# ---------------------------------------------------------------------------

def psp_route(change):
    """None when the change follows the normal approval path: Utility project, no flow
    assigned, or a flow with no stage that has an approver (falls back to the current
    approvers). Otherwise {'flow': flow, 'stages': {order: stage}, 'last': last order}."""
    project = change.project
    if not project.is_psp or not project.psp_flow_id:
        return None
    stages = {st.order: st for st in project.psp_flow.stages.prefetch_related('approvers')
              if st.approvers.all()}
    if not stages:
        return None
    return {'flow': project.psp_flow, 'stages': stages, 'last': max(stages)}


def effective_level(route, change):
    """The stage a request is waiting at, clamped to the flow's stages (a flow can be
    edited while requests are in flight)."""
    return min(max(change.current_level, min(route['stages'])), route['last'])


def next_level(route, change):
    """The next stage after the current one, or None when the current one is the last."""
    later = [o for o in route['stages'] if o > effective_level(route, change)]
    return min(later) if later else None


def stage_label(route, level):
    stage = route['stages'].get(level)
    return (stage.label if stage and stage.label else f'Stage {level}')


def flow_users(flow, level):
    return User.objects.filter(psp_approval_stages__flow=flow,
                               psp_approval_stages__order=level, is_active=True)


def can_act_on(user, change, route):
    """Superusers can act at any stage; otherwise only the current stage's approvers."""
    if user.is_superuser:
        return True
    return route['stages'][effective_level(route, change)].approvers.filter(pk=user.pk).exists()


def is_risk_analyst(user):
    """Risk Analyst is a data-entry role; it is never an approver."""
    role = getattr(getattr(user, 'profile', None), 'role', None)
    return bool(role and (role.name or '').strip().lower() == 'risk analyst')


def is_flow_member(user):
    return user.is_authenticated and user.psp_approval_stages.exists()


def not_yet_at_my_stage(user):
    """Q matching requests that haven't reached this user's first approval stage in a
    flow, so a later-stage approver doesn't see (or get digests of) them until passed on."""
    from .models import PspApprovalStage
    hidden = Q()
    for row in PspApprovalStage.objects.filter(approvers=user).values('flow').annotate(first=Min('order')):
        if row['first'] > 1:
            hidden |= Q(project__psp_flow_id=row['flow'], current_level__lt=row['first'])
    return hidden
