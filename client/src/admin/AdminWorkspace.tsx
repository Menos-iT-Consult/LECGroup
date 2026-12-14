import type { ReactNode } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { AdminNavigation, type AdminRole, type AdminTab } from './AdminNavigation';

type AdminWorkspaceProps = {
  tab: AdminTab;
  role: AdminRole;
  open: boolean;
  activeTab: { label: string; detail: string };
  resultCount?: number;
  onToggle: () => void;
  onClose: () => void;
  onChange: (tab: AdminTab) => void;
  onLogout: () => void;
  children: ReactNode;
};

const roleLabels: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super admin',
  PROGRAM_ADMIN: 'Program admin',
  USHER: 'Usher',
  FINANCE: 'Finance'
};

export function AdminWorkspace({
  tab,
  role,
  open,
  activeTab,
  resultCount,
  onToggle,
  onClose,
  onChange,
  onLogout,
  children
}: AdminWorkspaceProps) {
  return (
    <div className="admin-dashboard">
      <header className="admin-topbar">
        <a className="admin-topbar-brand" href="/admin/" aria-label="LEC Group admin home">
          <img src="/images/LEC-logo.svg" alt="" />
          <span><b>LEC Group</b><small>ADMIN WORKSPACE</small></span>
        </a>
        <div className="admin-topbar-actions">
          <span className="admin-role-pill">{roleLabels[role]}</span>
          <button
            type="button"
            className="admin-header-toggle"
            aria-label={open ? 'Close admin navigation' : 'Open admin navigation'}
            aria-expanded={open}
            onClick={onToggle}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <button type="button" className="admin-topbar-logout" onClick={onLogout}>
            <LogOut size={16} /><span>Sign out</span>
          </button>
        </div>
      </header>
      <main className="admin-dashboard-main">
        <div className="admin-workspace">
          <AdminNavigation
            tab={tab}
            role={role}
            open={open}
            onClose={onClose}
            onChange={onChange}
          />
          <section className="admin-content" aria-labelledby="admin-page-title">
            <div className="admin-content-heading">
              <div>
                <p className="admin-overline">{activeTab.detail}</p>
                <h1 id="admin-page-title">{activeTab.label}</h1>
              </div>
              {resultCount !== undefined && <span className="admin-result-count">{resultCount} delegates</span>}
            </div>
            {children}
          </section>
        </div>
      </main>
      <footer className="admin-workspace-footer">LEC Group · Secure administration</footer>
    </div>
  );
}
