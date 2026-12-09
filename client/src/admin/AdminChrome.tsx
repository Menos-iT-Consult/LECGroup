import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Footer, Header } from '../components/SiteChrome';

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
      <Header />
      <main className="admin-auth-main">
        <div className="admin-auth-card">
          <section className="admin-auth-story">
            <div className="admin-auth-brand">
              <span className="admin-auth-mark">SA</span>
              <span>SUCCESS AFRICA<br /><small>SUMMIT &amp; LEC MASTERCLASSES</small></span>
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
      <Footer />
    </div>
  );
}

export function AdminLoadingScreen({ message }: { message: string }) {
  return (
    <div className="admin-loading-screen">
      <div className="admin-loading-mark">SA</div>
      <div className="admin-loading-spinner" />
      <p>{message}</p>
    </div>
  );
}
