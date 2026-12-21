import {
  Briefcase, GraduationCap, Landmark, LockKeyhole, MessageSquareText, MonitorCheck, Send,
  Settings, Ticket, UserCheck, Users
} from 'lucide-react';
import { useEffect } from 'react';

export const adminTabs = [
  { id: 'overview', label: 'Overview', detail: 'Dashboard summary', Icon: MonitorCheck },
  { id: 'inbox', label: 'Needs attention', detail: 'Pending operational work', Icon: Ticket },
  { id: 'attendees', label: 'Attendees', detail: 'Registrations & verification', Icon: Users },
  { id: 'masterclass-applications', label: 'Masterclass applications', detail: 'Review masterclass applicants', Icon: GraduationCap },
  { id: 'waitlist', label: 'Waitlist', detail: 'Waiting list entries', Icon: Users },
  { id: 'volunteers', label: 'Volunteer applications', detail: 'Review volunteer applicants', Icon: UserCheck },
  { id: 'programs', label: 'Programs', detail: 'Programs & masterclasses', Icon: GraduationCap },
  { id: 'careers', label: 'Careers', detail: 'Jobs & internships', Icon: Briefcase },
  { id: 'pages', label: 'Pages', detail: 'Page content & calls to action', Icon: MonitorCheck },
  { id: 'content', label: 'Speakers & media', detail: 'Site content and media', Icon: MonitorCheck },
  { id: 'partners', label: 'Partner inquiries', detail: 'Sponsorship requests', Icon: Landmark },
  { id: 'forms', label: 'Form builder', detail: 'Registration & application forms', Icon: MessageSquareText },
  { id: 'refunds', label: 'Refund requests', detail: 'Review refund requests', Icon: Ticket },
  { id: 'promo', label: 'Promo codes', detail: 'Manage discounts', Icon: Ticket },
  { id: 'sms', label: 'SMS broadcast', detail: 'Message delegates', Icon: MessageSquareText },
  { id: 'email-broadcast', label: 'Email broadcast', detail: 'Email delegates', Icon: Send },
  { id: 'notifications', label: 'Notifications', detail: 'Email and SMS delivery', Icon: MessageSquareText },
  { id: 'reports', label: 'Reports', detail: 'Metrics and exports', Icon: MonitorCheck },
  { id: 'readiness', label: 'Launch readiness', detail: 'Deployment and service checks', Icon: Settings },
  { id: 'roles', label: 'Admin roles', detail: 'Manage team access', Icon: Users },
  { id: 'audit', label: 'Audit log', detail: 'Recent admin activity', Icon: Settings },
  { id: 'metadata', label: 'SEO & policies', detail: 'Search and legal content', Icon: MonitorCheck },
  { id: 'settings', label: 'MoMo settings', detail: 'Payment configuration', Icon: Settings },
  { id: 'password', label: 'Change password', detail: 'Update account password', Icon: LockKeyhole }
] as const;

export type AdminTab = typeof adminTabs[number]['id'];
export type AdminRole = 'SUPER_ADMIN' | 'PROGRAM_ADMIN' | 'USHER' | 'FINANCE';

const roleTabs: Record<AdminRole, AdminTab[]> = {
  SUPER_ADMIN: adminTabs.map(tab => tab.id),
  PROGRAM_ADMIN: ['overview','inbox','attendees','masterclass-applications','waitlist','volunteers','programs','careers','pages','content','partners','forms','sms','email-broadcast','notifications','reports','password'],
  USHER: [],
  FINANCE: ['overview','inbox','attendees','refunds','promo','settings','notifications','reports','password']
};

export const adminGroups = [
  { label: 'Operations', ids: ['overview','inbox','attendees','masterclass-applications','waitlist','volunteers'] as AdminTab[] },
  { label: 'Programs & content', ids: ['programs','careers','pages','content','partners','forms'] as AdminTab[] },
  { label: 'Support & finance', ids: ['refunds','promo','sms','email-broadcast','notifications','reports'] as AdminTab[] },
  { label: 'System', ids: ['readiness','roles','audit','metadata','settings','password'] as AdminTab[] }
] as const;

export function AdminNavigation({
  tab,
  role,
  open,
  onClose,
  onChange
}: {
  tab: AdminTab;
  role: AdminRole;
  open: boolean;
  onClose: () => void;
  onChange: (tab: AdminTab) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);
  const navigate = (id: AdminTab) => {
    onChange(id);
    onClose();
  };
  return (
    <>
      {open && <button type="button" className="admin-sidebar-overlay" aria-label="Close admin menu" onClick={onClose} />}
      <aside className={`admin-sidebar ${open ? 'open' : ''}`}>
      <div className="admin-sidebar-brand">
        <img src="/images/LEC-logo.svg" alt="" />
        <div><b>LEC Group</b><small>Admin workspace</small></div>
      </div>
      <nav aria-label="Admin sections">
        {adminGroups.map(group => (
          <div className="admin-sidebar-group" key={group.label}>
            <p className="admin-sidebar-label">{group.label}</p>
            {group.ids.filter(id => roleTabs[role].includes(id)).map(id => {
              const item = adminTabs.find(tabItem => tabItem.id === id)!;
              const Icon = item.Icon;
              return (
                <button
                  type="button"
                  key={id}
                  onClick={() => navigate(id)}
                  aria-current={tab === id ? 'page' : undefined}
                  className={`admin-nav-item ${tab === id ? 'active' : ''}`}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="admin-sidebar-session">
        <span />
        <div><b>Secure session</b><small>Role-restricted access</small></div>
      </div>
      </aside>
    </>
  );
}
