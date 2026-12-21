import { useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { api } from '../lib/api';
import type { PageSettings } from '../types';

const socialPlatforms = [
  { key: 'social_facebook', label: 'Facebook' },
  { key: 'social_instagram', label: 'Instagram' },
  { key: 'social_linkedin', label: 'LinkedIn' },
  { key: 'social_youtube', label: 'YouTube' },
  { key: 'social_twitter', label: 'X / Twitter' }
] as const;

type SocialPlatformKey = typeof socialPlatforms[number]['key'];

function safeSocialUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function SocialIcon({ platform }: { platform: SocialPlatformKey }) {
  const common = { fill: 'currentColor', 'aria-hidden': true as const };
  switch (platform) {
    case 'social_facebook':
      return <svg viewBox="0 0 24 24" className="h-5 w-5" {...common}><path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.6 1.6-1.6h1.7V3.8c-.3 0-1.4-.1-2.7-.1-2.7 0-4.5 1.6-4.5 4.6V10H6.7v3h2.9v8h3.9z" /></svg>;
    case 'social_instagram':
      return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>;
    case 'social_linkedin':
      return <svg viewBox="0 0 24 24" className="h-5 w-5" {...common}><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.13 1.44-2.13 2.94v5.67H9.37V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.35-1.85 3.58 0 4.24 2.35 4.24 5.41v6.33zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.55V9h3.57v11.45z" /></svg>;
    case 'social_youtube':
      return <svg viewBox="0 0 24 24" className="h-5 w-5" {...common}><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" /></svg>;
    case 'social_twitter':
      return <svg viewBox="0 0 24 24" className="h-5 w-5" {...common}><path d="M18.9 1.15h3.68l-8.04 9.19L24 22.84h-7.4l-5.8-7.58-6.64 7.58H.48l8.6-9.83L0 1.15h7.59l5.24 6.93 6.07-6.93Zm-1.29 19.49h2.04L6.48 3.24H4.29l13.32 17.4Z" /></svg>;
  }
}

export function Header({
  admin = false,
  menuOpen = false,
  onMenuToggle
}: {
  admin?: boolean;
  menuOpen?: boolean;
  onMenuToggle?: () => void;
}) {
  const [open, setOpen] = useState<boolean>(false);
  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  const isProgramsPage = currentPath === '/programs' || currentPath === '/program';
  const isGalleryPage = currentPath === '/gallery';
  const navClass = (active: boolean) => `${active ? 'nav-link-active' : 'header-link'} text-sm font-bold`;
  return (
    <header className="site-header text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
        <a href="/" aria-label="LEC Group home" className="flex items-center">
          <img
            src="/images/LEC-logo.svg"
            alt="LEC Group"
            className="h-12 w-auto rounded bg-white px-2 py-1"
          />
        </a>
        <button
          aria-label={admin ? 'Toggle admin sidebar' : 'Toggle navigation'}
          aria-expanded={admin ? menuOpen : open}
          className={`grid h-10 w-10 place-items-center rounded-full border border-white/20 ${admin ? 'admin-header-toggle' : 'md:hidden'}`}
          onClick={admin && onMenuToggle ? onMenuToggle : () => setOpen(!open)}
        >
          {admin ? menuOpen ? <X size={20}/> : <Menu size={20}/> : open ? <X size={20}/> : <Menu size={20}/>}
        </button>
        <nav className={`${open ? 'flex' : 'hidden'} absolute left-0 top-[72px] z-40 w-full flex-col gap-5 px-5 py-5 md:static md:flex md:w-auto md:flex-row md:items-center md:p-0`}>
          {!admin && <>
            <a href="/" className={navClass(currentPath === '/')} aria-current={currentPath === '/' ? 'page' : undefined}>Home</a>
            <a href="/programs/" className={navClass(isProgramsPage)} aria-current={isProgramsPage ? 'page' : undefined}>Programs</a>
            <a href="/gallery/" className={navClass(isGalleryPage)} aria-current={isGalleryPage ? 'page' : undefined}>Gallery</a>
            <a href="/masterclasses/" className={navClass(currentPath === '/masterclasses')} aria-current={currentPath === '/masterclasses' ? 'page' : undefined}>Masterclasses</a>
            <a href="/careers/" className={navClass(currentPath === '/careers')} aria-current={currentPath === '/careers' ? 'page' : undefined}>Careers</a>
            <a href="/partner/" className={navClass(currentPath === '/partner')} aria-current={currentPath === '/partner' ? 'page' : undefined}>Partner With Us</a>
          </>}
          {admin && (
            <button onClick={async () => { await api('/api/admin/logout', { method: 'POST' }).catch(console.error); window.location.href = '/'; }} className="btn border border-[#f2c94c] px-4 py-2 text-[#f2c94c]">
              <LogOut size={16}/> Exit Admin
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  useEffect(() => {
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
  }, []);
  const socialLinks = socialPlatforms.flatMap(({ key, ...platform }) => {
    const url = safeSocialUrl(pageSettings[key]);
    return url ? [{ key, ...platform, url }] : [];
  });

  return (
    <footer className="bg-[#0b2a20] text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_.6fr_.6fr]">
        <div>
          <div>
            <img
              src="/images/LEC-logo.svg"
              alt="LEC Group"
              className="h-12 w-auto rounded bg-white px-2 py-1"
            />
          </div>
          <p className="mt-5 max-w-md text-sm leading-7 text-white/65">
            LEC Group inspires greatness through mentorship, conferences and practical coaching across Africa.
          </p>
        </div>
        <div>
          <h3 className="text-lg text-[#f2c94c]">Explore</h3>
          <div className="mt-4 grid gap-3 text-sm text-white/75">
            <a className="hover:text-[#f2c94c]" href="/">Home</a>
            <a className="hover:text-[#f2c94c]" href="/programs/">Programs</a>
            <a className="hover:text-[#f2c94c]" href="/gallery/">Gallery</a>
            <a className="hover:text-[#f2c94c]" href="/masterclasses/">Masterclasses</a>
            <a className="hover:text-[#f2c94c]" href="/careers/">Careers</a>
            <a className="hover:text-[#f2c94c]" href="/partner/">Partner With Us</a>
          </div>
        </div>
        <div>
          <h3 className="text-lg text-[#f2c94c]">Connect</h3>
          <div className="mt-4 grid gap-3 text-sm text-white/75">
            <a className="hover:text-[#f2c94c]" href="mailto:info@successafricasummit.com">Email Us</a>
          </div>
          {socialLinks.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-bold uppercase tracking-[.16em] text-white/55">Follow us</p>
              <div className="mt-3 flex flex-wrap gap-3">
                {socialLinks.map(({ key, label, url }) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Follow LEC Group on ${label}`}
                    title={label}
                    className="grid h-11 w-11 place-items-center rounded-full border border-[#f2c94c]/30 bg-white/5 text-[#f2c94c] transition hover:-translate-y-0.5 hover:border-[#f2c94c] hover:bg-[#f2c94c] hover:text-[#0b2a20] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c94c]"
                  >
                    <SocialIcon platform={key} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs text-white/50 md:flex-row md:items-center md:justify-between">
          <p>&copy; {new Date().getFullYear()} LEC Group. Home of Success Africa Summit &amp; LEC Masterclasses.</p>
          <div className="flex gap-4"><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/cookies/">Cookie Settings</a></div>
          <p>Empowering African youth to achieve greatness.</p>
        </div>
        <p className="px-5 pb-5 text-center text-xs text-white/50">
          Powered By: <a className="font-semibold underline decoration-white/30 underline-offset-2" style={{ color: 'rgba(242,201,76,.85)' }} href="https://www.menositconsult.com/" target="_blank" rel="noopener noreferrer">Menos iT Consult</a>
        </p>
      </div>
    </footer>
  );
}
