import { LogOut } from 'lucide-react';

const roleLabels = {
  requester: 'Requester',
  approver: 'Approver',
  procurement: 'Procurement',
  admin: 'Administrator',
};

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const SidebarProfile = ({ user, collapsed, onLogoutClick }) => {
  if (!user) {
    return null;
  }

  if (collapsed) {
    return (
      <div className="flex justify-center py-2">
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-enterprise-line bg-slate-50 text-[11px] font-semibold text-enterprise-text"
          onClick={onLogoutClick}
          aria-label="Logout"
        >
          <LogOut size={13} />
        </button>
      </div>
    );
  }

  const roleDisplay = Array.isArray(user.role) 
    ? user.role.map(r => roleLabels[r.toLowerCase()] || r).join(', ')
    : roleLabels[user.role?.toLowerCase()] || user.role;

  return (
    <div className="flex items-center gap-2 py-1">
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={user.name}
          className="h-8 w-8 shrink-0 rounded-full border border-enterprise-line object-cover"
        />
      ) : (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900">
          {initialsFromName(user.name)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-semibold text-enterprise-text">{user.name}</p>
        <p className="truncate text-[11px] text-enterprise-muted">{roleDisplay}</p>
      </div>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-md border border-enterprise-line px-2 py-1 text-[11px] font-semibold text-enterprise-muted transition hover:bg-slate-50"
        onClick={onLogoutClick}
      >
        <LogOut size={12} />
        Logout
      </button>
    </div>
  );
};

export default SidebarProfile;
