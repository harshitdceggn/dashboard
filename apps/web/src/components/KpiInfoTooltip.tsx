import { Info } from 'lucide-react';

export interface KpiInfoRow {
  method: string;
  value: string;
  highlight?: boolean;
}

interface KpiInfoTooltipProps {
  title: string;
  rows: KpiInfoRow[];
  valueLabel?: string;
}

/**
 * Small (i) icon that reveals a per-payment-method breakdown table on
 * hover/focus. Every headline KPI on the dashboard is an aggregate across
 * Cash + all digital providers - this lets a user trace that number back
 * to which methods actually drove it without leaving the card.
 */
export default function KpiInfoTooltip({ title, rows, valueLabel = 'Value' }: KpiInfoTooltipProps) {
  return (
    <span className="kpi-info-wrap">
      <span className="kpi-info-btn" tabIndex={0} role="button" aria-label={`${title} breakdown by payment method`}>
        <Info size={13} />
      </span>
      <div className="kpi-info-popover" role="tooltip">
        <div className="kpi-info-popover-title">{title}</div>
        <table>
          <thead>
            <tr>
              <th>Mode of Payment</th>
              <th>{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.method}>
                <td>{row.method}</td>
                <td style={row.highlight ? { fontWeight: 600 } : undefined}>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </span>
  );
}
