const RichTooltip = ({ children, content, widthClass = 'w-72' }) => (
  <span className="group relative inline-flex">
    {children}
    <span
      role="tooltip"
      className={`pointer-events-none absolute right-0 top-full z-40 mt-1 hidden rounded-md border border-enterprise-line bg-white p-2 shadow-panel group-hover:block group-focus-within:block ${widthClass}`}
    >
      {content}
    </span>
  </span>
);

export default RichTooltip;
