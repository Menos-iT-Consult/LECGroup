import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, LockKeyhole } from 'lucide-react';

interface AdminAuthLayoutProps {
  eyebrow: string;
  headline: string;
  description: string;
  formTitle: string;
  formDescription: string;
  icon: LucideIcon;
  children: ReactNode;
}

export function AdminAuthLayout({
  eyebrow,
  headline,
  description,
  formTitle,
  formDescription,
  icon: Icon,
  children
}: AdminAuthLayoutProps) {
  return (
    <div className="admin-auth-page">
      <header className="admin-auth-header">
        <a href="/" aria-label="LEC Group home"><img src="/images/LEC-logo.svg" alt="LEC Group" /></a>
        <a className="admin-auth-site-link" href="/">Visit public website</a>
      </header>
      <main className="admin-auth-main">
        <div className="admin-auth-card">
          <section className="admin-auth-story">
            <div className="admin-auth-brand">
              <span className="admin-auth-mark">LEC</span>
              <span>LEC GROUP<br /><small>PROGRAMS &amp; EVENTS</small></span>
            </div>
            <div className="admin-auth-copy">
              <p className="admin-auth-eyebrow">{eyebrow}</p>
              <h1>{headline}</h1>
              <p className="admin-auth-description">{description}</p>
            </div>
            <div className="admin-auth-secure">
              <LockKeyhole size={19} />
              <span>Authorized team access</span>
              <span className="admin-auth-secure-line" />
            </div>
            <div className="admin-auth-orbit admin-auth-orbit-one" />
            <div className="admin-auth-orbit admin-auth-orbit-two" />
          </section>
          <section className="admin-auth-panel">
            <div className="admin-auth-panel-heading">
              <div className="admin-auth-icon"><Icon size={22} /></div>
              <div>
                <p className="admin-auth-panel-eyebrow">STAFF PORTAL</p>
                <h2>{formTitle}</h2>
                <p>{formDescription}</p>
              </div>
            </div>
            {children}
            <a className="admin-auth-back" href="/">
              Return to the public site <ArrowRight size={15} />
            </a>
          </section>
        </div>
      </main>
      <footer className="admin-auth-footer">LEC Group · Secure staff access</footer>
    </div>
  );
}

export function AdminLoadingScreen({ message }: { message: string }) {
  return (
    <div className="admin-loading-screen">
      <div className="admin-loading-mark">LEC</div>
      <div className="admin-loading-spinner" />
      <p>{message}</p>
    </div>
  );
}
