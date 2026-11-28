# MAATRAM Volunteering Portal

A responsive portal starter built around the uploaded design reference. The landing page keeps the reference's embedded logo artwork, font files, visual palette, layout styling and original CSS animation classes. The portal pages reuse its gold/black/white visual language and add the Maatram-specific navigation and account flows.

## Included

- `index.html` — Maatram public landing page based on the supplied HTML design.
- `auth.html` — Student, Alumni and Office Team account entry. Student/alumni sign-up and login; Office Team is login-only/invite-only.
- `portal.html` — Student dashboard (Volunteer / College / Zone), Alumni dashboard (Volunteer / Top Volunteers), editable profile fields and avatar upload, and reserved Office Team workspace.
- `assets/design-reference-original.html` — untouched copy of the original uploaded HTML reference.
- `assets/maatram-logo.png` — image extracted directly from the reference's embedded logo.
- `supabase/schema.sql` — database schema, authentication trigger, row-level security and verified-contribution views.
- `js/config.js` — Supabase project configuration.

## Run the UI preview

1. Extract the ZIP.
2. Open the `maatram-portal` folder in VS Code.
3. Install the **Live Server** extension if you do not already have it.
4. Right-click `index.html` and choose **Open with Live Server**.
5. Select **Get Started** → Student or Alumni. In demo mode, use any email and a password of at least 8 characters. Demo accounts are stored only in this browser's local storage; this is a UI preview, not secure production authentication.

## Connect Supabase for real authentication and database

1. Create a Supabase project.
2. Open **SQL Editor** and run the complete `supabase/schema.sql` file.
3. In Supabase project settings, copy the Project URL and anon/public key.
4. Paste them into `js/config.js`:

```js
window.MAATRAM_CONFIG = {
  SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY',
  DEMO_MODE: false
};
```

5. Configure Supabase Auth email settings and your deployed site's redirect URLs.
6. Student and Alumni accounts can self-register. Office Team accounts must be provisioned by a trusted administrator using a secure server-side process; do not create office accounts from the public sign-up form.

Never put a Supabase `service_role` key in this frontend project. The SQL policies restrict users to their own profile updates and pending contribution submissions; only Office Team accounts can review contributions. Approved contributions are the source for verified totals.

## Important implementation notes

- Demo mode includes sample leaderboard and activity data. With Supabase configured, the dashboard reads approved contribution totals and activity participants from the database. The contribution-submission interface and Office Team approval workspace still need to be implemented before production use.
- Points are deliberately left unset (`NULL`) until Maatram provides the official scoring rules. The current demo ordering uses activity count only and is not an official points ranking.
- Office Team's internal tools are intentionally not invented; add them when those requirements are provided.
- Profile photo storage and password recovery are included. Configure Supabase email verification and test the full recovery redirect. Contribution submission and the Office Team approval workspace need to be implemented and tested before launch.
- The supplied reference is a landing-page template. The additional portal screens are new pages styled to match its design language; they are not present in the original HTML itself.

## Folder structure

```text
maatram-portal/
├── index.html
├── auth.html
├── portal.html
├── reset-password.html
├── assets/
│   ├── design-reference-original.html
│   └── maatram-logo.png
├── css/
│   ├── portal.css
│   ├── reference-fonts.css
│   └── reference-animations.css
├── js/
│   ├── config.js
│   ├── landing.js
│   ├── auth.js
│   └── portal.js
└── supabase/
    └── schema.sql
```
