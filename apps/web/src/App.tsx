import { useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { format, subDays } from 'date-fns';
import type { TransactionFilters } from '@payflow/shared';
import TopNav from './components/TopNav';
import FilterBar from './components/FilterBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useLiveFeed } from './hooks/useLiveFeed';
import DashboardPage from './pages/DashboardPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';

function defaultFilters(): TransactionFilters {
  return {
    dateStart: format(subDays(new Date(), 7), 'yyyy-MM-dd'),
    dateEnd: format(new Date(), 'yyyy-MM-dd'),
    company: 'all',
    distributor: 'all',
    paymentMethod: 'all',
    status: 'all',
    errorCode: 'all',
    agent: 'all',
    region: 'all',
  };
}

export default function App() {
  const location = useLocation();
  const [filters, setFilters] = useState<TransactionFilters>(defaultFilters());
  const [liveCount, setLiveCount] = useState(0);

  const { connectionState } = useLiveFeed({
    paymentMethod: filters.paymentMethod,
    onTransaction: () => setLiveCount((c) => c + 1),
  });

  const activeTab = location.pathname.startsWith('/analytics')
    ? 'analytics'
    : location.pathname.startsWith('/settings')
      ? 'settings'
      : 'dashboard';

  return (
    <div className="app-layout">
      <TopNav liveState={connectionState} />
      <main className="main-content">
        <FilterBar activeTab={activeTab} filters={filters} setFilters={setFilters} />
        <div className="view-container">
          <ErrorBoundary>
            <Routes>
              <Route
                path="/dashboard"
                element={<DashboardPage filters={filters} setFilters={setFilters} liveNewCount={liveCount} onLiveConsumed={() => setLiveCount(0)} />}
              />
              <Route path="/analytics" element={<AnalyticsPage filters={filters} />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
