# Success Africa Summit & LEC Masterclasses

A full-stack public event portal, paid/free registration system, admin dashboard, and gate pass scanner.

## Stack

- TypeScript, React 19, Vite, Tailwind CSS, Lucide, QRCode, html5-qrcode
- Node.js, TypeScript, Express, PostgreSQL / Neon
- MTN MoMo Collections, mNotify, Cloudflare R2

## Local setup

1. Install Node.js 20 or newer and PostgreSQL/Neon access.
2. Copy `.env.example` to `.env` and fill database, authentication, MoMo, SMS, and R2 values.
3. Install dependencies, check the TypeScript sources, and migrate/seed:

   ```powershell
   npm install
   npm run typecheck
   npm run db:migrate
   npm run db:seed
   ```

4. Start both applications:

   ```powershell
   npm run dev
   ```

The portal runs at `http://localhost:5173`; the API runs at `http://localhost:5000`.
The client and server sources are TypeScript (`.tsx`/`.ts`). `tsx` runs the API and database scripts during development; the production server is compiled to `server/dist` with `tsc`.

## Independent pages

- `/` — Public programs and registration portal
- `/programs/` — Independent campus summit and Other program listing, filters, and registration
- `/masterclasses/` — Independent masterclass listing and registration
- `/partner/` — Sponsorship and partnership registration
- `/program/?slug=...` — Independent program detail, agenda and waiting list
- `/{program-slug}/volunteer` — Dedicated volunteer application page for eligible programs
- `/privacy/` — Privacy policy
- `/terms/` — Terms of use
- `/cookies/` — Cookie preferences
- `/admin/` — KPI dashboard, attendees and waitlists, program management, configurable forms and page content, content publishing/order controls, launch readiness, payment settings, and opted-in SMS/email broadcasts
- `/scanner/` — Admin-authenticated gate check-in scanner

Set `ADMIN_EMAIL` and `ADMIN_DEFAULT_PASSWORD` before seeding. The seed script activates that email as a super admin with the shared admin password. Admins added through **Admin Roles** receive an email invitation to create an individual password; this also applies to newly invited super admins. Invitation links expire after 48 hours, and SMTP or Resend must be configured for delivery. If updating an existing deployment, set `ADMIN_EMAIL` and rerun `npm run db:seed`; an existing password is preserved. Change the default password after the initial setup. The scanner and `/api/admin/*` routes require the admin session cookie or bearer JWT.

The seed script does not add example programs or speakers. Create and publish those from the admin dashboard.

Create Other programs from **Program Management** by selecting **OTHER**. They use standard registration, may accept volunteer applications, and use the program's Category as the public badge label (or “Other” when Category is blank). The public program filters keep Other programs separate from Campus Summits and Masterclasses.

Use the admin dashboard's **Form Builder** to configure separate questions for summit registration, masterclass applications, partner inquiries, and volunteer applications. Existing form-specific questions are editable there, including labels, required status, and choice options; optional built-in questions can also be hidden. Essential contact and payment fields remain fixed. Questions support short answers, paragraphs, email, number, date, single choice, multiple choice, dropdown, and checkbox answers. Single-choice and checkbox questions can include an **Other** option with a free-text response.

Use **Page Content** to edit page copy, footer social links, and attendee message templates. Use **Speakers & Media** to manage speaker profiles and assignments, program agendas, FAQs, testimonials, impact statistics, gallery images, and sponsor logos, including public visibility and display order.

The registration form has an optional event-updates consent checkbox. Admin SMS and email broadcasts and scheduled event reminders only target delegates who opted in. Broadcasts can target all programs or one program; all-program sends deduplicate by phone/email and use the latest eligible registration for message variables. Click a variable token to insert `{name}`, `{ticket_code}`, `{program}`, `{date}`, `{venue}`, or `{city}` in an SMS message or email subject/body. Delivery attempts are recorded in the SMS and email status panels. Programs need start/end dates for calendar links and scheduled reminders.

New ticket codes use program initials, the registration year, and a unique five-character uppercase alphanumeric suffix. Previously issued codes remain valid. The check-in scanner marks the first successful check-in as admitted and flags repeated scans as already used.

## Gmail SMTP

Enable 2-Step Verification on the Google account, then create an App Password for mail. Set `SMTP_USER` to the full Gmail address and `SMTP_PASSWORD` to that App Password (without spaces). Gmail SMTP uses `smtp.gmail.com` on port `465` with SSL; port `587` with `SMTP_SECURE=false` is also supported. SMTP takes precedence over Resend when `SMTP_USER` or `SMTP_PASSWORD` is set. Set `EMAIL_FROM` to the authenticated Gmail address or a sender alias configured in that Google account. For Vercel, add these values to Project Settings → Environment Variables and redeploy. The Launch readiness check confirms configuration presence but does not test SMTP connectivity.

## MTN MoMo

Set `MOMO_API_USER`, `MOMO_API_KEY`, `MOMO_SUBSCRIPTION_KEY`, `MOMO_TARGET_ENV`, and `MOMO_CALLBACK_URL`. The implementation requests an access token, creates an `X-Reference-Id`, and polls or processes webhook notifications. Replace sandbox currency/environment values with production credentials before launch. Manual fallback remains available for transfers to the configured official merchant number.

## Cloudflare R2

Connect the R2 bucket to the custom domain `media.lecgroup.org` in Cloudflare R2's public access settings, then set `R2_PUBLIC_URL=https://media.lecgroup.org` in the server environment. Follow Cloudflare's DNS and activation steps for the custom domain. The upload flow applies a one-year immutable cache policy to uniquely named uploads; replacing an image creates a new object URL.

Use `POST /api/admin/uploads/presign` to obtain a signed upload URL and public object URL for banners and speaker portraits.

## Deployment

### Vercel

- Import the repository root as a Vercel project. `vercel.json` defines two services: the Vite client (`client`) and Express API (`server`). Public page and asset paths go to the client, `/api/*` and `/sitemap.xml` go to the server, and unknown paths return the branded 404. Add a client rewrite when introducing another top-level page.
- The client keeps matching Linux x64 optional native packages for Rollup, Tailwind CSS and Lightning CSS in its dependency manifest. Keep these versions aligned with their parent packages when upgrading; this avoids npm's platform-specific optional-dependency lockfile issue on Vercel.
- Set the environment variables from `.env.example` in Vercel Project Settings. `NODE_ENV=production` is managed by Vercel.
- Add `www.lecgroup.org` to the Vercel project's Domains settings and make it the primary domain. Configure `lecgroup.org` to redirect to `www.lecgroup.org`. Follow the DNS records Vercel displays at the domain registrar and wait for its TLS certificate to become active.
- Set `CLIENT_URL=https://www.lecgroup.org` in Vercel Project Settings. This is used for email links, social previews and CORS.
- Set `R2_PUBLIC_URL=https://media.lecgroup.org` and configure `media.lecgroup.org` as the bucket's R2 custom domain before using it.
- `DATABASE_URL` should point to a hosted PostgreSQL database such as Neon.
- Set a unique `CRON_SECRET` in Vercel to authorize the daily event reminder/follow-up job. Scheduled texts require an opted-in attendee, program start/end dates, and an active mNotify key.
- Run `vercel dev` from the repository root to test both services and their routing locally.
- Run migrations and initialize the admin role against the production database before the first release:

  ```powershell
  npm run db:migrate
  npm run db:seed
  ```
- Set `MOMO_CALLBACK_URL=https://www.lecgroup.org/api/momo/webhook`.
- After setting production environment variables, run `npm run r2:cors --workspace=server` to update the Cloudflare R2 bucket's allowed origins for the new domain.
- The client provides a custom `404.html` and `robots.txt`; `/sitemap.xml` is generated from public pages and open programs. After deployment, submit `https://www.lecgroup.org/sitemap.xml` in Google Search Console.
- Use **Launch readiness** in the admin dashboard to review required configuration presence. It does not send provider test messages; test payment, email, SMS, and scheduled jobs with production test accounts before launch.
- Cookie controls currently cover essential cookies only; no optional analytics tracking is enabled.
