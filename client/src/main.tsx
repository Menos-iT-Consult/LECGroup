import { useEffect } from 'react';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { CookieBanner, Footer, Header, PublicPortal } from './App';
import './styles.css';

const RegisterPage = lazy(async () => {
  const pages = await import('./public/ProgramFormPages');
  return { default: pages.RegisterPage };
});

const VolunteerPage = lazy(async () => {
  const pages = await import('./public/ProgramFormPages');
  return { default: pages.VolunteerPage };
});

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element was not found');
}

function NotFoundPage() {
  useEffect(() => {
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.append(robots);
    }
    robots.content = 'noindex, nofollow';
    document.title = 'Page Not Found | LEC Group';
  }, []);

  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[65vh] max-w-3xl items-center px-5 py-16 text-center">
        <section className="card w-full px-6 py-12 sm:px-12 sm:py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Error 404</p>
          <h1 className="section-title mt-4">We can't find that page</h1>
          <p className="mx-auto mt-4 max-w-lg leading-7 text-slate-600">
            The link may be out of date, or the page may have moved. Explore our programs or return to the homepage.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a className="btn btn-primary" href="/">Go to homepage</a>
            <a className="btn btn-outline" href="/programs/">Explore programs</a>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

const isHomePage = window.location.pathname === '/' || window.location.pathname === '/index.html';
const programFormRoute = window.location.pathname.match(/^\/[^/]+\/(register|volunteer)\/?$/);

createRoot(rootElement).render(
  programFormRoute
    ? (
      <Suspense fallback={<main className="mx-auto max-w-3xl px-5 py-20 text-center">Loading program form...</main>}>
        {programFormRoute[1] === 'register' ? <RegisterPage /> : <VolunteerPage />}
      </Suspense>
    )
    : isHomePage
    ? <>
        <PublicPortal />
        <CookieBanner />
      </>
    : <NotFoundPage />
);
