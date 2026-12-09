# Aesthetics by Kel

A responsive Next.js salon website for Aesthetics by Kel in Akure, Nigeria. The app uses Supabase Auth, PostgreSQL and Storage. Prices, service durations, contact details, and opening hours remain unset until the owner supplies them.

## Local setup

1. Install Node.js 20.9 or later and npm.
2. Create a Supabase account if needed, then create a project named `Aesthetics by Kel`. Choose a region near Nigeria. Save the database password in your password manager; it is not needed in the website environment.
3. In the Supabase SQL Editor, run the files in `supabase/migrations` in filename order. The initial migration creates the service catalog, booking tables, storage bucket, admin policies, and database-level overlap protection; later migrations apply schema updates such as the Tattoo category and service recovery window.
4. In Supabase Authentication > Users, create the owner's sign-in account. Then open the SQL Editor, replace `OWNER_EMAIL_HERE` in `supabase/setup-owner.sql` with the owner's account email, and run that script. It assigns the admin role in protected app metadata; never grant admin through user-editable metadata.
5. In Project Settings > API Keys (or the project's Connect dialog), copy the Project URL, **publishable key** (starts with `sb_publishable_`), and **secret key** (starts with `sb_secret_`) into `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY` in the root `.env.local`. That file is ignored by git. The secret key is server-only; never add a `NEXT_PUBLIC_` prefix to it or share it in chat. Legacy anon/service-role JWT keys are also accepted, but new projects should use publishable/secret keys.
6. Restart the development server so Next.js reads the credentials:

   ```bash
   npm run dev
   ```

   Visit `http://localhost:3000/admin/login` and sign in with the owner account.

## Prepare appointments

The database has the requested service names, but prices and durations are intentionally blank. In the admin dashboard:

1. Add each technician.
2. Set the technician's weekly opening hours and the studio's time zone/slot interval.
3. Enter service prices and durations. A service without a duration cannot be booked.
4. Optionally add blocked periods for holidays, leave, or unavailable hours.

No appointment slots are offered until active staff, service durations, and weekly availability are configured. Configure public WhatsApp, phone, and Instagram details through `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_CONTACT_PHONE`, and `NEXT_PUBLIC_INSTAGRAM_URL`; business details and hours are not fabricated.

Customers can browse the service catalog at `/services` and the categorized image gallery at `/gallery`. Upload studio photos from the admin dashboard's Gallery section; until photos are uploaded, the public gallery labels its sample inspiration images accordingly.

Services removed from the admin menu can be restored for 10 days. After that, the scheduled cleanup permanently removes services that have no appointment history; services referenced by appointments remain archived so historical records stay intact.

The local website can be previewed without Supabase, but booking and admin actions intentionally remain disabled until a real Supabase project is connected. A Docker/Supabase local stack is not configured in this workspace.

## Booking safety

Availability is calculated by PostgreSQL using service duration, the studio time zone, technician hours, blocked periods, and existing active appointments. Booking creation rechecks those rules in a database function immediately before insert. A PostgreSQL GiST exclusion constraint on technician and `[start, end)` time ranges is the final concurrency guard: overlapping bookings for one technician cannot both commit, including simultaneous requests. A conflict returns HTTP 409 and asks the customer to select another time. Cancellation changes the appointment status, removing it from the exclusion constraint and releasing the time.

The anonymous Supabase key can execute only the scoped booking, availability, cancellation, and rescheduling functions. Row-level security prevents direct public reads/writes of customers and appointments. Admin APIs verify the signed-in user's immutable `app_metadata.role` before using the server-only service key.

After applying the migration, the overlap constraint can be checked in the Supabase SQL Editor by running `supabase/tests/booking_conflict.sql`. It verifies that an overlapping appointment is rejected while a back-to-back appointment is accepted; the test rolls back its fixture data.

## Email, WhatsApp and reminders

- Set `RESEND_API_KEY`, `EMAIL_FROM`, and `OWNER_EMAIL` to deliver customer booking, confirmation, cancellation/rejection and rescheduling emails, and new-booking notifications to the owner. Email is required on every new booking. Without email delivery configuration, bookings are still saved, but email notifications cannot be delivered.
- Booking policies shown at checkout are: cancellation with at least 24 hours' notice, a 15-minute late-arrival grace period (later arrivals may need rescheduling), and one reschedule with at least 24 hours' notice. Customers must agree before submitting.
- Optional JPG, PNG or WebP tattoo reference images (up to 5 MB) are stored in the private `appointment-references` bucket and can be viewed from the admin dashboard. Apply all SQL migrations in filename order to create the bucket and required database column.
- Owner WhatsApp notifications are sent only when all WhatsApp Business credentials and an approved template name are configured: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_API_VERSION`, `OWNER_WHATSAPP_NUMBER`, and `WHATSAPP_TEMPLATE_NAME`. Set the Graph API version supported by the connected Meta app. The approved template must accept the service and appointment time as its first two body parameters.
- Appointment reminders are sent when a confirmed appointment is within the next 25 hours and email delivery is configured. Vercel cron calls `/api/cron/reminders` daily at 02:15 UTC and `/api/cron/purge-deleted-services` daily at 02:00 UTC to remove expired, unreferenced services; on Vercel Hobby, reminders may arrive earlier than exactly 24 hours before the visit. Set `CRON_SECRET` in deployment so both routes accept only authenticated cron requests. For non-Vercel hosting, schedule both authenticated endpoints.
- Cancellation and rescheduling links use a random 256-bit capability token; only its SHA-256 hash is stored in PostgreSQL.

## Deploy

1. Push this folder to a Git provider and import it into Vercel, or deploy it to another Node.js host that supports Next.js route handlers.
2. Set the environment variables from `.env.example` in the hosting provider. Required for booking/admin APIs: Supabase URL, publishable key, and server-only secret key. Configure `NEXT_PUBLIC_SITE_URL` with the production origin.
3. Apply all migration files to the production Supabase project in filename order, then create/assign the owner admin role as above.
4. Add Resend, approved WhatsApp Business credentials/template, and a cron secret as desired.
5. Configure the real phone, WhatsApp number, Instagram profile, service prices/durations, technician schedule, and hours with the business owner before launch.
6. Run `npm run build`, then deploy. Vercel enables the included reminder cron on plans that support scheduled functions.

## Validation

```bash
npm run lint
npx tsc --noEmit
npm run build
```
