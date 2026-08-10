import { Calendar } from 'lucide-react';
import { format } from 'date-fns';
import type { TransactionFilters } from '@payflow/shared';
import type { Dispatch, SetStateAction } from 'react';

interface FilterBarProps {
  activeTab: 'dashboard' | 'analytics' | 'settings';
  filters: TransactionFilters;
  setFilters: Dispatch<SetStateAction<TransactionFilters>>;
}

export default function FilterBar({ activeTab, filters, setFilters }: FilterBarProps) {
  const handleFilterChange = (key: keyof TransactionFilters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const today = format(new Date(), 'yyyy-MM-dd');

  if (activeTab === 'settings') return <div className="topbar" />;

  return (
    <div className="topbar">
      <div className="filters-row">
        <div className="filter-group">
          <Calendar size={16} className="text-muted" />
          <span className="text-muted">From:</span>
          <input
            type="date"
            className="filter-input date-input"
            value={filters.dateStart}
            max={filters.dateEnd}
            onChange={(e) => handleFilterChange('dateStart', e.target.value)}
          />
        </div>
        <div className="filter-group">
          <span className="text-muted">To:</span>
          <input
            type="date"
            className="filter-input date-input"
            value={filters.dateEnd}
            min={filters.dateStart}
            max={today}
            onChange={(e) => handleFilterChange('dateEnd', e.target.value)}
          />
        </div>

        {activeTab === 'dashboard' && (
          <div className="filter-group">
            <span className="text-muted">Distributor:</span>
            <select className="filter-input" value={filters.distributor} onChange={(e) => handleFilterChange('distributor', e.target.value)}>
              <option value="all">All Distributors</option>
              <option value="dist-001">Metro Distributors</option>
              <option value="dist-002">Premier Supply Co</option>
              <option value="dist-003">Regional Partners Ltd</option>
              <option value="dist-004">East Africa Wholesale</option>
              <option value="dist-005">Capital Trade Network</option>
            </select>
          </div>
        )}

        <div className="filter-group">
          <span className="text-muted">Mode of Payment:</span>
          <select className="filter-input" value={filters.paymentMethod} onChange={(e) => handleFilterChange('paymentMethod', e.target.value)}>
            <option value="all">All Modes</option>
            <option value="Airtel Pay">Airtel Pay</option>
            <option value="MTN Money">MTN Money</option>
            <option value="Flexi Pay">Flexi Pay</option>
            <option value="Cash">Cash</option>
          </select>
        </div>
      </div>
    </div>
  );
}
