import clsx from 'clsx';
import { useId, useState } from 'react';

const placementClassMap = {
  bottom: 'left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap',
};

const Tooltip = ({ text, children, placement = 'bottom', maxWidthClass = 'max-w-[16rem]' }) => {
  const tooltipId = useId();
  const [fixedPosition, setFixedPosition] = useState(null);
  const isFixed = placement === 'right';

  const updatePosition = (event) => {
    if (!isFixed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setFixedPosition({
      left: rect.right + 12,
      top: rect.top + rect.height / 2,
    });
  };

  const showTooltip = (event) => {
    updatePosition(event);
  };

  const hideTooltip = () => {
    if (isFixed) {
      setFixedPosition(null);
    }
  };

  return (
    <span
      className="group relative inline-flex"
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
      aria-describedby={text ? tooltipId : undefined}
    >
      {children}
      <span
        id={tooltipId}
        role="tooltip"
        className={clsx(
          'pointer-events-none z-30 rounded-md bg-slate-900 px-2.5 py-1.5 text-[10px] font-medium leading-tight text-white shadow-lg ring-1 ring-black/10',
          maxWidthClass,
          isFixed
            ? fixedPosition
              ? 'fixed whitespace-normal break-words'
              : 'hidden'
            : clsx(
                'absolute hidden group-hover:block group-focus-within:block',
                placementClassMap[placement],
              ),
        )}
        style={
          isFixed && fixedPosition
            ? { left: `${fixedPosition.left}px`, top: `${fixedPosition.top}px`, transform: 'translateY(-50%)' }
            : undefined
        }
      >
        {text}
      </span>
    </span>
  );
};

export default Tooltip;
