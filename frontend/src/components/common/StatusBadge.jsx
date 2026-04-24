import clsx from 'clsx';

const statusColorMap = {
  Approved: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Pending Approval': 'bg-blue-100 text-blue-700 border-blue-200',
  'Pending Review': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  Returned: 'bg-amber-100 text-amber-700 border-amber-200',
  Rejected: 'bg-rose-100 text-rose-700 border-rose-200',
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Active: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  Blocked: 'bg-amber-100 text-amber-700 border-amber-200',
  Locked: 'bg-rose-100 text-rose-700 border-rose-200',
};

const StatusBadge = ({ status }) => (
  <span
    className={clsx(
      'inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none tracking-wide',
      statusColorMap[status] || 'bg-slate-100 text-slate-700 border-slate-200',
    )}
  >
    {status}
  </span>
);

export default StatusBadge;
