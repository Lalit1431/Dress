# Gmail OAuth 2.0 Setup for Cloudflare Workers Email Delivery

WebBharari sends automated password reset links and Store Owner reset security notifications using the Gmail REST API (`https://gmail.googleapis.com/gmail/v1/users/me/messages/send`) with OAuth 2.0 refresh tokens.

## 1. Google Cloud Console Setup
1. Open Google Cloud Console and select/create the WebBharari project.
2. Enable the **Gmail API**.
3. Configure the **OAuth Consent Screen** (External or Internal) and add `webbharari@gmail.com` as a Test User if the app is in Testing status.
4. Create an **OAuth 2.0 Client ID** (Web application).
5. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI (or use your own OAuth callback).

## 2. Generate `GMAIL_REFRESH_TOKEN`
1. Open Google OAuth 2.0 Playground (`https://developers.google.com/oauthplayground`).
2. Click Settings (gear icon) → check **Use your own OAuth credentials** → enter `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`.
3. Select scope: `https://www.googleapis.com/auth/gmail.send`.
4. Authorize with `webbharari@gmail.com`, exchange the authorization code for tokens, and copy the **Refresh token**.

## 3. Configure Worker Secrets
- **Local Development (`backend/.dev.vars`, gitignored):**
  ```env
  GMAIL_CLIENT_ID=...
  GMAIL_CLIENT_SECRET=...
  GMAIL_REFRESH_TOKEN=...
  EMAIL_FROM=webbharari@gmail.com
  ADMIN_NOTIFICATION_EMAIL=webbharari@gmail.com
  SUPER_ADMIN_ORIGIN=http://localhost:3001
  STORE_ADMIN_ORIGIN=http://localhost:3002
  ```
- **Production (`wrangler secret put` in `backend/`):**
  ```powershell
  npx wrangler secret put GMAIL_CLIENT_ID
  npx wrangler secret put GMAIL_CLIENT_SECRET
  npx wrangler secret put GMAIL_REFRESH_TOKEN
  ```
  Set non-secret vars (`EMAIL_FROM`, `ADMIN_NOTIFICATION_EMAIL`, `SUPER_ADMIN_ORIGIN`, `STORE_ADMIN_ORIGIN`) in `backend/wrangler.jsonc` or Cloudflare Worker environment variables.

## 4. Behavior When Unconfigured
If `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, or `GMAIL_REFRESH_TOKEN` is missing, `sendGmailMessage()` returns `pending_configuration` and records an audit event (`auth.password_reset.email_pending_config`) without simulating delivery or leaking tokens.
