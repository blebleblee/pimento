# 🌶️ Pimento — Sensitive Data Scrubber & De-AI Fluff

> A lightweight, self-hosted web application to sanitize sensitive customer data (IPs, hostnames, usernames, emails, API keys) from logs and reports, and humanize AI responses before sharing on Jira, AI portals, or public channels.

---

## ✨ Features

### 🛡️ 1. Multi-Entity Log Obfuscator
- **Dual Output Formats:**
  - **Explicit Tokens Mode (`[TAG_N]`):** Default mode. Ideal for Jira, Slack, AI portals, and human audits where reviewers need immediate visual confirmation that an entity was scrubbed.
  - **Format-Preserving Bidirectional Pseudonymization (FPE Mode):** Reallocates entities into syntactically valid synthetic formats ideal for strict parsers, Wireshark, SIEMs, and automation scripts:
    - **IP Addresses:** Reallocated into RFC 5737 documentation blocks (`192.0.2.x`, `198.51.100.x`, `203.0.113.x` for IPv4; RFC 3849 `2001:db8::x` for IPv6) preserving ports.
    - **Hostnames & Domains:** Mapped cleanly to `*.cluster.internal` (e.g. `edge-01.cluster.internal`).
    - **MAC Addresses:** Translated into valid IEEE 802 Locally Administered unicast MACs (`02:00:00:00:XX:YY`).
    - **Usernames:** Mapped cleanly to `operator-01`, `operator-02`, preserving `@` mentions.
    - **Emails:** Mapped into RFC 2606 reserved documentation addresses (`operator-01@example.com`).
- **True Secrets Scrubbing (Hard Redact):**
  - Toggle permanent one-way redaction for passwords, API keys, tokens, and private keys (`<REDACTED_SECRET>`, `<REDACTED_PRIVATE_KEY>`).
  - True data minimization: scrubbed secrets are permanently omitted from the reverse dictionary so they cannot be restored.
- **Financial & Identity Protection:** Redacts US SSNs and Payment Card Numbers (PAN) using Luhn algorithm verification.
- **Vendor API Key Detection:** Natively identifies structured API keys from GitHub (`ghp_...`, `github_pat_...`), OpenAI (`sk-...`), Stripe (`sk_live_...`, `rk_test_...`), Slack (`xoxb-...`), and Google Cloud (`AIza...`).
- **IP Addresses:** Consistent masking for IPv4 & IPv6 with optional port numbers (e.g. `192.168.1.50:9200` → `[IP_1]`).
- **Emails:** Mask email addresses consistently (e.g. `john.doe@company.com` → `[EMAIL_1]`).
- **Hostnames & FQDNs:** Masks internal domains (`*.internal`, `*.corp`, `*.local`, `*.cluster.local`, etc.) while preserving public reference domains (`github.com`, `google.com`).
- **Usernames & Paths:** Masks Linux paths (`/home/username`), macOS paths (`/Users/username`), Windows paths (`C:\Users\username`), `@username` mentions, and common log key-value pairs (`user="jdoe"`).
- **Secrets & Credentials:** Bearer tokens, JWTs, AWS Access Keys (`AKIA...`), private key PEM blocks, and password assignments (`password=...`, `apiKey:...`).
- **Database Connection Strings:** Database URLs (`postgres://`, `mysql://`, `mongodb://`, etc.) with embedded credentials.
- **UUIDs / GUIDs & MACs:** Entity detection preserving structural syntax.
- **Custom Terms:** Define company names, client names, or project codenames to always sanitize with optional custom replacement tokens.
- **Consistent Pseudonymization:** The same entity is always replaced with the identical synthetic token throughout the log, preserving log flow and debuggability.

### ↩️ 2. Reverse De-obfuscator
- When an AI model or Jira teammate replies using synthetic tokens (e.g. *"The issue is [USER_1] cannot reach [HOST_1]"*), paste the response here.
- Select your target session dictionary or supply a custom JSON mapping to translate everything back into the real confidential values.
- **Automatic Active Session Handoff:** Scrubbing on Obfuscator automatically hands off the live dictionary into De-obfuscator (`⚡ Current Scrub Session`) for instant one-click restoration without manual file export/import.
- **Unified Layout:** Fully mirrors the Obfuscator and deAI workspaces with synchronized pane dimensions, Dictionary selector controls, drag-and-drop file upload, and text export.

### 🤖 3. De-AI Fluff & Response Humanizer
- **GFM Markdown Engine:** Uses standard GitHub-flavored Markdown (`marked`) to accurately render tables, blockquotes, indented code blocks, lists, and links in the formatted view.
- **Strips Conversational Chatter:** Removes chatty openings (*"Certainly! Here is...", "Based on the logs provided..."*) and closing sign-offs (*"Hope this helps! Let me know if you have questions..."*).
- **Cleans AI Typography:** Strips zero-width characters and replaces AI-favored em-dashes (`—`), en-dashes (`–`), smart quotes (`“”‘’`), and unicode ellipses (`…`) with standard clean ASCII.
- **Humanizes Robotic Phrasing:** Automatically swaps overly formal AI jargon (e.g., *"delve into"* → *"look into"*, *"utilize"* → *"use"*, *"in order to"* → *"to"*).
- **Ampersand Normalization:** Converts standalone ampersands and ampersands between words (`cats & dogs`, `metrics&logs`) into `'and'` while leaving acronyms (`R&D`, `AT&T`), query strings (`a=1&b=2`), HTML entities (`&amp;`), and code untouched.
- **Title-Cased Heading Lowercasing:** Automatically lowercases headings where all words start with a capital letter (e.g., `### Incident Analysis` → `incident analysis:`) across markdown and standalone bold headers.
- **Double Space & Spacing Normalization:** Collapses accidental double spaces throughout prose, especially around stripped inline code variables and rich text formatting.
- **Markdown & Anchor Stripping:** Strips bold, italics, headers, and internal anchor IDs into clean plain text formatted for direct pasting into emails and support tickets while preserving clean table column structures (`|`).
- **Rich HTML-to-GFM Conversion:** Preserves formatted tables with headers and alignment separators when copying directly from browser views (Gitea, GitHub, ChatGPT, Claude, Gemini).
- **Integrated Token De-obfuscation:** Translate scrubbed tokens back into original values in the same step.

### 🖥️ 4. Workspace & Layout UX
- **Rearrangeable Tabs:** Reorder primary workflow tabs (**Obfuscator**, **deAI**, **De-obfuscator**) by dragging and dropping them directly in the top navigation bar; your custom tab arrangement is remembered automatically across sessions.
- **Interactive Synchronized Resizing:**
  - Drag the central divider horizontally to resize the input vs. output columns (25% to 75% width).
  - Drag the bottom grip handle vertically to adjust workspace height from `380px` up to `1200px`.
  - **Live Sync Across All Tools:** Resizing in Obfuscator, deAI, or De-obfuscator automatically syncs dimensions across all workspaces in real time.
  - **Automatic Persistence:** Layout dimensions and user toggles (Incognito mode, scrubber checkboxes, word wrap, tab order) are saved to `localStorage` and remembered across browser sessions without hydration flicker.
  - Reset layout anytime with the `RotateCcw` button.
- **Streamlined Workflow & Dialog Drawers:**
  - Core tools (**Obfuscator**, **deAI**, **De-obfuscator**) are kept front-and-center with zero tab-switching layout jumps.
  - **History Records** and **Custom Terms** open as spacious, full-width modal overlays via top-right header action buttons, preserving your active workspace context.
- **Drag & Drop File Upload & Aligned Actions:**
  - Consistent **Upload** buttons and drag-and-drop file ingestion across all input panes (`.log`, `.txt`, `.json`, `.csv`, `.har`).
  - Consistent **Download** and **Copy** buttons in output pane footers across all workspaces.
- **Download & Export:**
  - Download sanitized or restored text directly as `.txt`.
  - Export the token dictionary as `.json` for authorized restoration. The dictionary contains the original sensitive values.
- **Large Log & Offline Reliability:**
  - Automatic browser-side fallback if server payload limits are exceeded.
  - **Incognito Mode:** Scrub in the browser by default. Prominent toggle at the top of the toolbar enables history saving on demand. Custom terms are fetched separately from the server.
  - DOM freeze protection: Diff view caps rendered badges at 1,500 elements for ultra-smooth scrolling on huge files.
- **Hotkeys & Fast Actions:**
  - Press <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> in Obfuscator to scrub & copy immediately.
  - Press <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> in De-obfuscator to restore original text.
  - Press <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> (or <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd>) in deAI to copy the cleaned email text.
  - Press <kbd>Alt</kbd> + <kbd>←</kbd> / <kbd>→</kbd> when focused on workflow tabs to reorder them via keyboard.
  - One-click copy with visual toast confirmation.
- **Bulk Terms & Dictionary Portability:**
  - Import custom terms in bulk from CSV or JSON format, or export all active terms to JSON.
  - Import exported `dictionary.json` files directly into De-obfuscator's JSON Map drawer.

### 🔒 5. Authentication & Privacy
- Single password protection via `APP_PASSWORD`.
- Optional **"Remember me for 30 days"** session token. Changing either the password or signing key invalidates existing sessions.
- **Brute-Force Protection:** Failed login attempts are rate limited. By default all attempts share one limit, because forwarding headers can be forged. Set `TRUST_PROXY=true` behind a reverse proxy you control to limit each client separately.
- **Defense-in-Depth HTTP Headers:** Out-of-the-box protection including `X-Frame-Options: DENY`, `Strict-Transport-Security` (HSTS), `X-Content-Type-Options: nosniff`, and `Permissions-Policy`.
- Fully self-hosted: zero external telemetry or API calls.

---

## What changed

- **Authentication.** Set an application password and a random signing key before startup. The API validates sessions independently, throttles failed login attempts, and limits request sizes. Upgrading from an older local build or changing either credential requires users to sign in again.
- **Scrubbing and restoration.** The scrubber covers more credential formats, IPv6 endpoints, and truncated private keys. Browser-local scrubbing is the default. It fetches custom terms separately, and sends the input to the server only when history saving is enabled. Restoration uses the selected dictionary in the browser. De-AI cleanup preserves code blocks and URL paths.
- **History and deployment.** History is paginated and fetches full text only for the selected record. The container runs as a non-root user and initializes SQLite with restrictive file permissions. The same SQLite schema is used, and a startup smoke test verifies that legacy records and custom terms remain usable.

Pimento has been tested locally, including a container build and HTTP verification in Podman and browser checks at desktop and mobile widths. This repository does not have a production deployment.

---

## 🚀 Quick Start with Docker Compose

Start Pimento locally with Docker Compose:

1. Clone the repository:
   ```bash
   git clone https://github.com/blebleblee/pimento.git
   cd pimento
   ```

2. Create your `.env` file:
   ```bash
   cp .env.example .env
   ```
   Set a strong password and generate a signing key with `openssl rand -hex 32`:
   ```env
   APP_PASSWORD="your-strong-password"
   AUTH_SECRET="<paste the generated signing key>"
   PORT=3000
   ```

3. Launch with Docker Compose:
   ```bash
   docker compose up -d --build
   ```

4. Open `http://localhost:3000` (or use the port you set in `.env`):
   - Enter your `APP_PASSWORD`.
   - Check **"Remember me for 30 days"** to bypass login on future visits.

---

## First production deployment

Put Pimento behind an HTTPS reverse proxy and restrict direct access to the app port. Set deployment-specific credentials through your environment or a protected `.env` file. If you reuse a local SQLite volume, back it up before starting the updated container. After startup, verify login, redaction, and one saved record through the HTTPS URL.

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|---|---|---|
| `APP_PASSWORD` | Required | Admin password required to access the web interface. |
| `AUTH_SECRET` | Required | Random session signing key of at least 32 bytes. |
| `COOKIE_SECURE` | Auto (`true` in prod) | Set to `false` if deploying in production over plain HTTP without an SSL reverse proxy. |
| `DATABASE_URL` | `file:/app/data/pimento.db` (Compose). Local setup uses the value in `.env`. | SQLite database connection string. |
| `PORT` | `3000` | Port exposed by the application server. |
| `TRUST_PROXY` | `false` | Set to `true` only when a reverse proxy you control appends the client address to `X-Forwarded-For`. Login rate limiting then applies per client instead of to all clients together. Never enable it when the app port is reachable directly. |

---

## 🛠️ Local Development

```bash
# Install dependencies
npm install

# Copy .env.example to .env and set APP_PASSWORD and AUTH_SECRET

# Initialize local SQLite database
npx prisma db push

# Run development server
npm run dev

# Run unit tests
npm test

# Type check
npx tsc --noEmit

# Build for production
npm run build
```

Run the production smoke checks with Node.js 22 after building:

```bash
npm exec -- playwright install chromium
npm run test:smoke
```

The smoke checks start a loopback server and populate a temporary SQLite database from a legacy fixture. The GitHub Actions workflow runs these checks alongside lint, unit tests, and the production build.

---

## 📁 Data Persistence & Backups

Saved history contains original text and restoration dictionaries. Pimento stores these records and custom terms in a single SQLite database file:
- **In Docker:** Stored in the `pimento_data` volume at `/app/data/pimento.db`.
- **To back up:** Stop Pimento so SQLite can finish pending writes, copy the database, then restart the service. Store the copy with the same access restrictions as the live database.
  ```bash
  docker compose stop pimento
  docker cp pimento:/app/data/pimento.db ./backup-pimento.db
  docker compose start pimento
  ```

---

## License

Pimento is released under the [MIT License](LICENSE).
