# 🌶️ Pimento — Sensitive Data Scrubber

> A lightweight, self-hosted web application to sanitize sensitive customer data (IPs, hostnames, usernames, emails, API keys) from logs and reports before sharing on Jira, AI portals, or public channels.

---

## ✨ Features

- **🛡️ Multi-Entity Obfuscation:**
  - **IP Addresses:** Consistent masking for IPv4 & IPv6 with optional port numbers (e.g. `192.168.1.50:8080` → `[IP_1]`).
  - **Emails:** Mask addresses consistently (e.g. `john@acme.com` → `[EMAIL_1]`).
  - **Hostnames & FQDNs:** Masks internal domains (`*.internal`, `*.corp`, `*.local`, etc.) while preserving public reference domains.
  - **Usernames & Paths:** Masks Linux paths (`/home/username`), macOS paths (`/Users/username`), Windows paths (`C:\Users\username`), and common log key-value pairs (`user="jdoe"`).
  - **Secrets & Credentials:** Bearer tokens, JWTs, AWS Access Keys, private key PEM blocks, and password assignments.
  - **Custom Terms:** Easily define company names, client names, or project codenames to always sanitize.
- **🔄 Consistent Pseudonymization:** The same entity is always replaced with the identical token throughout the entire log, preserving log flow and debuggability.
- **↩️ Reverse De-obfuscator:** When AI or teammates reply using synthetic tokens (e.g. *"The issue is [USER_1] cannot reach [HOST_1]"*), paste it back to restore the original confidential values instantly.
- **📋 Instant Clipboard Integration & Hotkeys:**
  - Automatic copy to clipboard with clear feedback toasts.
  - Quick hotkey: <kbd>Cmd</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> to scrub & copy immediately.
- **🔍 Searchable Persistent History:**
  - Automatically records previous scrub sessions with date, time, and entity counts.
  - Search by snippet text, title, or token.
  - Inspect side-by-side original vs. scrubbed text with full dictionary review.
- **🔒 Password Protected with "Remember Me":**
  - Simple server-side password access via `APP_PASSWORD`.
  - Check "Remember me for 30 days" to jump straight into the paste window on every visit.
- **⚡ Lightweight & Self-Contained:** Zero external API calls, runs on SQLite embedded in Docker Compose with low resource usage (~40MB RAM).

---

## 🚀 Quick Start with Docker Compose

Run Pimento on your home server in seconds:

1. Clone or copy the repo to your server:
   ```bash
   git clone <repo-url> pimento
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
   - Enter your `APP_PASSWORD`.
   - Check **"Remember me for 30 days"** to bypass login on future visits.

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

# Build for production
npm run build
```

---

## 📁 Data Persistence & Backups

All history records and custom terms are saved in a single SQLite database file:
- In Docker: Stored in the `pimento_data` volume at `/app/data/pimento.db`.
- To backup: Simply copy `pimento.db` from your data volume.
