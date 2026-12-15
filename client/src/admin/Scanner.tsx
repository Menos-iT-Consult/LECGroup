import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CheckCircle2, LockKeyhole, LogOut, MonitorCheck, Search, Ticket, X } from 'lucide-react';
import { Footer, Header } from '../components/SiteChrome';
import { PasswordInput } from '../components/PasswordInput';
import { api, errorMessage, isApiError } from '../lib/api';
import type { Registration } from '../types';
import { AdminAuthLayout, AdminLoadingScreen } from './AdminChrome';

export function Scanner({ portal = 'admin' }: { portal?: 'admin' | 'usher' }) {
  const isUsherPortal = portal === 'usher';
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loginBusy, setLoginBusy] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [result, setResult] = useState<Registration | null>(null);
  const [checkInStatus, setCheckInStatus] = useState<'VALID' | 'USED' | null>(null);
  const [error, setError] = useState<string>('');
  const [cameraError, setCameraError] = useState<string>('');

  useEffect(() => {
    const sessionPath = isUsherPortal ? '/api/usher/session' : '/api/admin/session';
    api<{ authenticated: boolean }>(sessionPath)
      .then(() => setAuthenticated(true))
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingSession(false));
  }, [isUsherPortal]);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoginBusy(true);
    try {
      const loginPath = isUsherPortal ? '/api/usher/login' : '/api/admin/login';
      await api(loginPath, { method: 'POST', body: JSON.stringify({ email, password }) });
      setAuthenticated(true);
      setEmail('');
      setPassword('');
    } catch (err: unknown) { setError(errorMessage(err)); }
    finally { setLoginBusy(false); }
  };
  const check = async (value: string): Promise<void> => {
    setError('');
    setResult(null);
    setCheckInStatus(null);
    try {
      const payload = /^[A-Z0-9]+-\d{4}-[A-Z0-9]{5,6}$/i.test(value) ? { ticket_code: value } : { phone: value };
      const checkInPath = isUsherPortal ? '/api/usher/checkin' : '/api/admin/checkin';
      const registration = await api<Registration & { status?: string }>(checkInPath, { method: 'POST', body: JSON.stringify(payload) });
      setResult(registration);
      setCheckInStatus(registration.status === 'VALID' ? 'VALID' : registration.checked_in ? 'USED' : null);
    } catch (err: unknown) {
      setError(errorMessage(err));
      if (isApiError(err) && err.data?.registration) {
        setResult(err.data.registration);
        if ('status' in err.data && err.data.status === 'USED') setCheckInStatus('USED');
      }
    }
  };
  useEffect(() => {
    if (!authenticated) return;
    let scanner: Html5Qrcode | undefined;
    const start = async () => {
      const reader = document.getElementById('qr-reader');
      if (!reader) return;
      const activeScanner = new Html5Qrcode('qr-reader');
      scanner = activeScanner;
      try {
        await activeScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, text => {
          activeScanner.stop().catch(() => {});
          check(text);
        });
      } catch (cameraFailure) {
        console.error('Unable to start the ticket scanner camera.', cameraFailure);
        setCameraError('Camera access is unavailable. Check browser permissions or use manual ticket lookup.');
      }
    };
    start();
    return () => { if (scanner?.isScanning) scanner.stop().catch(() => {}); };
  }, [authenticated]);

  if (checkingSession) {
    return <AdminLoadingScreen message={isUsherPortal ? 'Checking usher access...' : 'Checking scanner access...'} />;
  }

  if (!authenticated) {
    return (
      <AdminAuthLayout
        eyebrow={isUsherPortal ? 'USHER ACCESS' : 'EVENT OPERATIONS'}
        headline={isUsherPortal ? 'Welcome every guest with confidence.' : 'Welcome your guests with confidence.'}
        description="Quickly verify a delegate's ticket and keep check-in moving smoothly on event day."
        formTitle={isUsherPortal ? 'Usher login' : 'Check-in access'}
        formDescription={isUsherPortal ? 'Sign in with your usher account to open the check-in scanner.' : 'Sign in with your authorized administrator account.'}
        icon={LockKeyhole}
      >
        <form onSubmit={login} className="admin-auth-form">
          {error && <div className="admin-form-error" role="alert">{error}</div>}
          <label>
            <span>Email address</span>
            <input className="input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="username" required />
          </label>
          <label>
            <span>Password</span>
            <PasswordInput className="input" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required />
          </label>
          <button disabled={loginBusy} className="btn btn-primary w-full">
            {loginBusy ? 'Signing in...' : isUsherPortal ? 'Sign in to usher check-in' : 'Open check-in scanner'}
          </button>
        </form>
      </AdminAuthLayout>
    );
  }
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); check(query.trim()); };
  const resultTone = checkInStatus === 'VALID'
    ? 'valid'
    : checkInStatus === 'USED' || result?.checked_in
      ? 'used'
      : result && ['FREE', 'PAID'].includes(result.payment_status)
        ? 'valid'
        : 'pending';
  const logout = async () => {
    await api(isUsherPortal ? '/api/usher/logout' : '/api/admin/logout', { method: 'POST' }).catch(console.error);
    window.location.href = isUsherPortal ? '/usher/' : '/scanner/';
  };
  return (
    <div className="admin-dashboard scanner-dashboard">
      <Header admin={!isUsherPortal} />
      <main className="scanner-main">
        <header className="scanner-heading">
          <div className="scanner-heading-icon"><MonitorCheck size={23} /></div>
          <div>
            <p className="admin-overline">LEC GROUP · {isUsherPortal ? 'USHER CHECK-IN' : 'EVENT OPERATIONS'}</p>
            <h1>Delegate check-in</h1>
            <p>Scan a ticket or look up a delegate by ticket code or phone.</p>
          </div>
          <span className="admin-session-badge"><span /> Ready to scan</span>
          {isUsherPortal && <button type="button" className="btn btn-outline" onClick={() => void logout()}><LogOut size={16} /> Sign out</button>}
        </header>
        <div className="scanner-layout">
          <section className="scanner-camera-card">
            <div className="scanner-card-heading">
              <div><h2>Scan ticket QR</h2><p>Position the code inside the frame.</p></div>
              <span><MonitorCheck size={17} /> Live scanner</span>
            </div>
            <div id="qr-reader" className="scanner-reader" />
            {cameraError && <p className="scanner-camera-error"><X size={17} />{cameraError}</p>}
            <p className="scanner-camera-hint"><LockKeyhole size={16} /> Delegate details are only shown to authorized event staff.</p>
          </section>
          <section className="scanner-lookup-card">
            <div className="scanner-card-heading">
              <div><h2>Manual lookup</h2><p>Use a ticket code or registered phone.</p></div>
              <Search size={19} />
            </div>
            <form onSubmit={submit} className="scanner-lookup-form">
              <label htmlFor="ticket-lookup">Ticket code or phone number</label>
              <div className="scanner-lookup-input">
                <input id="ticket-lookup" className="input" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. SAS-2026-A1B2C" required />
                <button aria-label="Look up delegate" className="btn btn-primary"><Search size={18} /></button>
              </div>
            </form>
            {error && <div className="scanner-feedback scanner-feedback-error" role="alert"><X size={18} />{error}</div>}
            {result && (
              <div className={`scanner-result ${resultTone}`}>
                <div className="scanner-result-icon">
                  {resultTone === 'valid' ? <CheckCircle2 size={22} /> : resultTone === 'used' ? <X size={22} /> : <Ticket size={22} />}
                </div>
                <div>
                  <p className="scanner-result-status">
                    {checkInStatus === 'VALID' ? 'Checked in successfully' : checkInStatus === 'USED' || result.checked_in ? 'Already checked in' : ['FREE', 'PAID'].includes(result.payment_status) ? 'Valid · admit' : 'Payment pending'}
                  </p>
                  <h3>{result.full_name}</h3>
                  <p>{result.title} · {result.ticket_code}</p>
                </div>
                <MonitorCheck size={20} />
              </div>
            )}
            {!error && !result && <div className="scanner-empty-state"><MonitorCheck size={22} /><p>Scan or search for a ticket to see its check-in status.</p></div>}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
