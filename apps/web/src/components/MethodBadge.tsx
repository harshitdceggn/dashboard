import { useRef, useState } from 'react';

interface MethodBadgeProps {
  method: string;
  color: string;
  amount: string;
  transactionCount: number;
}

/**
 * A payment-method pill that reveals amount collected + transaction count
 * for that method on hover/focus. Position is computed from the badge's
 * actual screen location and rendered `position: fixed` rather than via a
 * CSS :hover popover - the badge lives inside a horizontally-scrollable
 * table wrapper, and a CSS-positioned popover would get clipped by that
 * container's overflow instead of floating above the whole page.
 */
export default function MethodBadge({ method, color, amount, transactionCount }: MethodBadgeProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const show = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setPos({ top: rect.bottom + 6, left: rect.left + rect.width / 2 });
  };
  const hide = () => setPos(null);

  return (
    <>
      <span
        ref={ref}
        className="method-badge"
        style={{ color }}
        tabIndex={0}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {method}
      </span>
      {pos && (
        <div
          className="kpi-info-popover"
          role="tooltip"
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            transform: 'translateX(-50%)',
            minWidth: '180px',
            textAlign: 'left',
            visibility: 'visible',
            opacity: 1,
            pointerEvents: 'none',
          }}
        >
          <div className="kpi-info-popover-title">{method}</div>
          <div className="method-badge-popover-row">
            <span>Collected</span>
            <span style={{ fontWeight: 600 }}>{amount}</span>
          </div>
          <div className="method-badge-popover-row">
            <span>Transactions</span>
            <span style={{ fontWeight: 600 }}>{transactionCount.toLocaleString()}</span>
          </div>
        </div>
      )}
    </>
  );
}
