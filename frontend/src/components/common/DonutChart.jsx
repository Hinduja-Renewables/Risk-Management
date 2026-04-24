const DonutChart = ({ items }) => {
  const palette = ['#2563eb', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#0ea5e9'];
  const defaultColorByLabel = {
    Draft: '#2563eb',
    Approved: '#16a34a',
    Rejected: '#ef4444',
    Pending: '#f59e0b',
  };

  const normalizedItems = (Array.isArray(items) ? items : []).map((item, index) => ({
    ...item,
    color: item?.color || defaultColorByLabel[item?.label] || palette[index % palette.length],
    value: Number(item?.value || 0),
  }));

  const displayTotal = normalizedItems.reduce((acc, item) => acc + item.value, 0);
  const chartTotal = displayTotal > 0 ? displayTotal : 1;
  let offset = 0;

  return (
    <div className="flex items-center gap-4">
      <svg width="124" height="124" viewBox="0 0 42 42" role="img" aria-label="NFA status distribution donut chart">
        <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#ecf1f9" strokeWidth="4" />
        {normalizedItems.map((item) => {
          const dash = (item.value / chartTotal) * 100;
          const segment = (
            <circle
              key={item.label}
              cx="21"
              cy="21"
              r="15.915"
              fill="transparent"
              stroke={item.color}
              strokeWidth="4"
              strokeDasharray={`${dash} ${100 - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 21 21)"
            />
          );
          offset += dash;
          return segment;
        })}
        <text x="21" y="19" textAnchor="middle" className="fill-slate-500 text-[2.8px] font-semibold">
          Total
        </text>
        <text x="21" y="24" textAnchor="middle" className="fill-slate-700 text-[4px] font-bold">
          {displayTotal}
        </text>
      </svg>
      <ul className="space-y-1">
        {normalizedItems.map((item) => (
          <li key={item.label} className="flex items-center gap-2 text-[12px]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span className="text-enterprise-muted">{item.label}</span>
            <strong className="text-enterprise-text">{item.value}</strong>
          </li>
        ))}
        {!normalizedItems.length && <li className="text-[12px] text-enterprise-muted">No status data available</li>}
      </ul>
    </div>
  );
};

export default DonutChart;
