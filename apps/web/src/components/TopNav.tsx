import { NavLink } from 'react-router-dom';
import { LayoutDashboard, BarChart3, Settings } from 'lucide-react';
import type { ConnectionState } from '../hooks/useLiveFeed';
import { LiveIndicator } from './LiveIndicator';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings & Alerts', icon: Settings },
];

export default function TopNav({ liveState }: { liveState: ConnectionState }) {
  return (
    <header className="app-header">
      <nav className="top-tabs" role="tablist">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            role="tab"
            className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="header-actions">
        <LiveIndicator state={liveState} />
      </div>
    </header>
  );
}
