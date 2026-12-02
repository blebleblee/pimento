# 🌶️ Pimento — Sensitive Data Scrubber & De-AI Fluff

> A lightweight, self-hosted web application to sanitize sensitive customer data (IPs, hostnames, usernames, emails, API keys) from logs and reports, and humanize AI responses before sharing on Jira, AI portals, or public channels.

---

## ✨ Features

### 🛡️ 1. Multi-Entity Log Obfuscator
- **IP Addresses:** Consistent masking for IPv4 & IPv6 with optional port numbers (e.g. `192.168.1.50:9200` → `[IP_1]`).
- **Emails:** Mask email addresses consistently (e.g. `john.doe@company.com` → `[EMAIL_1]`).
- **Hostnames & FQDNs:** Masks internal domains (`*.internal`, `*.corp`, `*.local`, `*.cluster.local`, etc.) while preserving public reference domains (`github.com`, `google.com`).
- **Usernames & Paths:** Masks Linux paths (`/home/username`), macOS paths (`/Users/username`), Windows paths (`C:\Users\username`), and common log key-value pairs (`user="jdoe"`).
- **Secrets & Credentials:** Bearer tokens, JWTs, AWS Access Keys (`AKIA...`), private key PEM blocks, and password assignments (`password=...`, `apiKey:...`).
- **Database Connection Strings:** Database URLs (`postgres://`, `mysql://`, `mongodb://`, etc.) with embedded credentials.
- **UUIDs / GUIDs & MACs:** Entity detection preserving structural syntax.
- **Custom Terms:** Define company names, client names, or project codenames to always sanitize with optional custom replacement tokens.
- **Consistent Pseudonymization:** The same entity is always replaced with the identical synthetic token throughout the log, preserving log flow and debuggability.

### ↩️ 2. Reverse De-obfuscator
- When an AI model or Jira teammate replies using synthetic tokens (e.g. *"The issue is [USER_1] cannot reach [HOST_1]"*), paste the response here.
- Select your target session dictionary or supply a custom JSON mapping to translate everything back into the real confidential values.
- **Unified Layout:** Fully mirrors the Obfuscator and deAI workspaces with synchronized pane dimensions and real-time height controls.

### 🤖 3. De-AI Fluff & Response Humanizer
- **GFM Markdown Engine:** Uses standard GitHub-flavored Markdown (`marked`) to accurately render tables, blockquotes, indented code blocks, lists, and links in the formatted view.
- **Strips Conversational Chatter:** Removes chatty openings (*"Certainly! Here is...", "Based on the logs provided..."*) and closing sign-offs (*"Hope this helps! Let me know if you have questions..."*).
- **Cleans AI Typography:** Strips zero-width characters and replaces AI-favored em-dashes (`—`), en-dashes (`–`), smart quotes (`“”‘’`), and unicode ellipses (`…`) with standard clean ASCII.
- **Humanizes Robotic Phrasing:** Automatically swaps overly formal AI jargon (e.g., *"delve into"* → *"look into"*, *"utilize"* → *"use"*, *"in order to"* → *"to"*).
- **Markdown & Anchor Stripping:** Strips bold, italics, headers, and internal anchor IDs into clean plain text formatted for direct pasting into emails and support tickets while preserving clean table column structures (`|`).
- **Rich HTML-to-GFM Conversion:** Preserves formatted tables with headers and alignment separators when copying directly from browser views (Gitea, GitHub, ChatGPT, Claude, Gemini).
- **Integrated Token De-obfuscation:** Translate scrubbed tokens back into original values in the same step.

### 🖥️ 4. Workspace & Layout UX
- **Interactive Synchronized Resizing:**
  - Drag the central divider horizontally to resize the input vs. output columns (25% to 75% width).
  - Drag the bottom grip handle vertically to adjust workspace height from `380px` up to `1200px`.
  - **Live Sync Across All Tools:** Resizing in Obfuscator, deAI, or De-obfuscator automatically syncs dimensions across all workspaces in real time.
  - **Automatic Persistence:** Layout dimensions and user toggles (Incognito mode, scrubber checkboxes, word wrap) are saved to `localStorage` and remembered across browser sessions without hydration flicker.
  - Reset layout anytime with the `RotateCcw` button.
- **Streamlined Workflow & Dialog Drawers:**
  - Core tools (**Obfuscator**, **deAI**, **De-obfuscator**) are kept front-and-center with zero tab-switching layout jumps.
  - **History Records** and **Custom Terms** open as spacious, full-width modal overlays via top-right header action buttons, preserving your active workspace context.
- **Drag & Drop File Upload:** Drop `.log`, `.txt`, `.json`, `.csv`, or `.har` files directly into the input window.
- **Download & Export:**
  - Download sanitized text directly as `.txt`.
  - Export the synthetic token dictionary as `.json` for team sharing or archiving.
- **Large Log & Offline Reliability:**
  - Automatic browser-side fallback if server payload limits are exceeded.
  - **Incognito Mode:** Scrub massive dumps without saving records to the database.
  - DOM freeze protection: Diff view caps rendered badges at 1,500 elements for ultra-smooth scrolling on huge files.
- **Hotkeys & Fast Actions:**
  - Press <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> to scrub & copy immediately.
  - One-click copy with visual toast confirmation.

### 🔒 5. Authentication & Privacy
- Single password protection via `APP_PASSWORD`.
- Optional **"Remember me for 30 days"** session token.
- Fully self-hosted: zero external telemetry or API calls.

---

## 🚀 Quick Start with Docker Compose

Run Pimento on your home server in seconds:

1. Clone the repository:
   ```bash
   git clone https://github.com/blebleblee/pimento.git
   cd pimento
   ```

2. Create your `.env` file (or use defaults):
   ```bash
   cp .env.example .env
   ```
   Edit `.env` to set your desired password:
   ```env
   APP_PASSWORD="your-strong-password"
   AUTH_SECRET="random-string-used-to-sign-session-cookies"
   PORT=3000
   ```

3. Launch with Docker Compose:
   ```bash
   docker compose up -d
   ```

4. Open your browser at `http://<your-server-ip>:3000`:
   - Enter your `APP_PASSWORD` (default: `changeme`).
   - Check **"Remember me for 30 days"** to bypass login on future visits.

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|---|---|---|
| `APP_PASSWORD` | `changeme` | Admin password required to access the web interface. |
| `AUTH_SECRET` | `pimento-default-session-secret...` | Secret key used to sign JWT authentication cookies. |
| `DATABASE_URL` | `file:/app/data/pimento.db` (Docker) or `file:./dev.db` (local) | SQLite database connection string. |
| `PORT` | `3000` | Port exposed by the application server. |

---

## 🛠️ Local Development

```bash
# Install dependencies
npm install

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

---

## 📁 Data Persistence & Backups

All history records and custom terms are saved in a single SQLite database file:
- **In Docker:** Stored in the `pimento_data` volume at `/app/data/pimento.db`.
- **To Backup:** Simply copy `pimento.db` from your data volume:
  ```bash
  docker cp pimento:/app/data/pimento.db ./backup-pimento.db
  ```
