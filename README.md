# RapNet Pretty Output (Cloudflare Pages + D1)

## Where to put your logo
Put your logo at: `public/company-logo.png` (PNG format) — the filename must be exactly `company-logo.png`.

## Local dev
```bash
npm install
npm run dev
```

Vite serves the frontend only. For local Pages functions and D1, use Node.js 24
and run the following from the repository root:

```bash
npm install --package-lock=false
npm run build
npx wrangler@4.148.0 d1 execute DB --config wrangler.local.jsonc --local --file migrations/0001_init.sql
npx wrangler@4.148.0 d1 execute DB --config wrangler.local.jsonc --local --file migrations/0002_media_chunks.sql
npx wrangler@4.148.0 d1 execute DB --config wrangler.local.jsonc --local --file migrations/0003_proposal_requests.sql
npx wrangler@4.148.0 pages dev dist --d1 DB=00000000-0000-0000-0000-000000000001 --compatibility-date 2026-10-07
```

The local configuration uses a local-only database ID. Do not use it for remote
database commands or deployment. Migrations are idempotent. Local database state
is stored under `.wrangler/`.

Run the request endpoint tests with `npm test`. They use an in-memory SQLite
database and simulated Resend responses; no emails are sent.

## Customer Memo, Hold and Buy requests

Customers can select stones in the first **Memo/Hold** column, click **Submit
request**, and review a popup. Each selected stone defaults to Memo and has a
Memo/Hold choice and optional comments. General notes are optional. Submission
requests fulfillment; it does not automatically reserve inventory.

The server reads the customer name from the proposal's **Prepared For** field
and resolves style number, $/ct, and total price from the saved proposal rows.
New proposals retain the original request-column keys even when display columns
are hidden or renamed. Older proposals use their existing column keys and row
headers. Missing values are shown as **Not provided**, rather than guessed.
Currency ranges are preserved.

Email configuration:

- Resend template: `proposal_submissions`
- Template ID: `9660a6c0-2521-4da5-b062-fef3c55f5cd3`
- Template subject: `Memo/Hold request — {{CUSTOMER_NAME}}`
- Variables: `CUSTOMER_NAME`, `PROPOSAL_URL`, `STONES_TABLE`, `GENERAL_NOTES`
- The template must render `{{{STONES_TABLE}}}` as HTML. The server generates
  one bordered table row per selected stone and escapes all cell values.
- From: `Saunak <saunak@shivanigems.com>`
- Reply-To: `saunak@shivanigems.com`
- To: `saunak@shivanigems.com`, `atit@shivanigems.com`

Publish the template in Resend and verify the `shivanigems.com` sending domain.
Set `RESEND_API_KEY` as a **server-side secret** on the Cloudflare Pages project
(in each Production/Preview environment where requests should work), then
redeploy. Do not name it `VITE_RESEND_API_KEY`; it must never be bundled into the
frontend. For local email sending, place `RESEND_API_KEY` in a local `.dev.vars`
file; that file is ignored by Git. Never commit or paste API keys into source.
Local sending uses the same real recipients, so leave the key unset for UI-only
development or run the simulated tests instead.

The request table and index from `migrations/0003_proposal_requests.sql` are created automatically if absent. The table stores submission IDs to prevent duplicate emails on retry. Each request supports up to 100 stones, 2,000 characters of comments per
stone, and 4,000 characters of general notes. New submissions are limited to ten
per proposal per ten minutes. Unchanged retries reuse the same submission ID and
Resend idempotency key. Requests whose delivery is ambiguous for more than 23
hours require contacting the team, rather than risking duplicate delivery after
Resend's 24-hour idempotency window.

The staff Requests page at /requests shows saved submissions and whether Resend accepted the notification. Acceptance does not guarantee delivery. When a template is explicitly rejected, the server tries a formatted HTML email. Missing credentials or unconfirmed email delivery return HTTP 202 after the request is saved. Customers see that their request was recorded. If storage fails, the form retains their selections for retry.

## Stone images and videos
Upload `.png`, `.jpg`, `.jpeg`, or `.mp4` files along with the RapNet export. The part of each
media filename before its extension must match a Style Number, Stock ID, Lot ID, or Vendor Stock
Number in the spreadsheet. Matching is case-insensitive and supports uppercase file extensions.

Currency ranges entered in a price field (for example, `$10,545 - $11,995`) are preserved as
entered in both the shareable output and downloaded PDF.

Uploaded media is kept in the browser's IndexedDB while an output is being prepared, rather than
in the much smaller session storage quota.

## Deploy (Cloudflare Pages)
- Connect this GitHub repo to Cloudflare Pages
- Build command: `npm run build`
- Build output directory: `dist`
- Add a D1 binding named `DB` to your Pages project
- Create a D1 database and run the migration in `migrations/0001_init.sql`
- Apply `migrations/0002_media_chunks.sql` to existing databases before deploying media uploads
- The request table from `migrations/0003_proposal_requests.sql` is also created on first use.

## Proposal dashboard and gallery

Set a fresh, long random **APP_PASSWORD** secret on the Cloudflare Pages project in Production and redeploy. Use a separate secret and test D1 binding for previews. Do not reuse a previously bundled password. Staff sessions use Secure HttpOnly cookies for 12 hours. For local testing add APP_PASSWORD to .dev.vars and run Pages dev with --local-protocol https. The original VITE_APP_PASSWORD, if provided to Functions, only permits creating proposals while APP_PASSWORD is absent. Remove it after the switch.

The staff and customer views default to dark mode. Each browser remembers the light or dark preference. Lowercase `app_password` and `resend_api_key` are also recognized when the uppercase secrets are absent.

Existing databases with migrations 0001 through 0003 need no new manual migration. A small login rate-limit table is created at first sign-in. History reads existing proposals in batches directly from the DB binding. The customer directory groups saved names after case and whitespace normalization. Deleting a proposal permanently removes the record, uploaded media and associated request records, and invalidates its link. Duplicate copies rows and media into an editable draft. Generate creates a new link. Quoted values count repeat quotes and exclude missing and range prices. No sales or memo outcomes are inferred.

The gallery opens at the same /r/:slug URL. Only visible columns go to customers. Use Video Link or Video in Excel for HTTPS links or embedded hyperlinks. Direct media plays muted while visible. Supported external viewers control their own playback and framing. Open video links are always available for valid URLs. The PDF remains a table. Buy goes through the same review, notification and retry flow as Memo and Hold. No payments are taken. The Resend template may still have a Memo/Hold heading. Use “Proposal request” in the template for a neutral heading.

### Lab artwork

Upload files in src/lab-logos on the production branch. Use the lab abbreviation as the filename stem. The extension is unrestricted. The image needs to display in the customer's browser (PNG, JPG, WebP, SVG, AVIF and GIF are common choices). Keep one file per lab. A new build picks it up automatically. GCAL 8X uses the GCAL mark and an 8X label until a dedicated gcal8x image is supplied.

- gia.svg from https://www.gia.edu/dam/cards/gia-logo.svg
- igi.png from https://shivanicolorlab.pages.dev/assets/igilogo.png
- ags.svg from https://www.americangemsociety.org/wp-content/uploads/2026/08/ags-logo.svg
- gcal.png from https://sarine.com/wp-content/uploads/2025/03/Logo-GCAL-by-Sarine-BLUE_2-300x122.png
