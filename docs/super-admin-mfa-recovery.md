# Super Admin MFA & Key Recovery Procedure

Super Admin access (`/admin` on the primary platform domain) requires:
1. Valid credentials (`users.is_platform_admin = 1`),
2. Host-bound session on the primary platform domain (`host_kind = 'platform_admin'`), and
3. Verified RFC 6238 TOTP MFA (`users.mfa_enabled = 1` AND `sessions.mfa_verified = 1`).

## Managed Secrets (Cloudflare Workers Secrets)

Never place encryption or signing secrets inside `wrangler.jsonc` or `NEXT_PUBLIC_*`. Provision them via `wrangler secret put`:

- `AUTH_MFA_ENCRYPTION_KEY`: Minimum 32-character secret used to AES-256-GCM encrypt `users.mfa_secret_encrypted`.
- `AUTH_MEDIA_SIGNING_KEY`: Minimum 32-character HMAC-SHA256 key used to sign short-lived R2 tenant upload tokens.
- `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile secret for anti-bot protection on `/api/auth/login` and `/api/auth/forgot-password`.

## Lost Authenticator / Emergency Recovery Procedure

If a Super Admin loses their authenticator device:

1. **Secondary Platform Super Admin (Preferred)**:
   - A second authorized Super Admin resets MFA status or provisions a recovery account (never via public endpoints).
2. **Database Operator Recovery (Break-Glass via Wrangler D1 CLI)**:
   - Verify operator identity out-of-band.
   - Revoke all active sessions for the locked account:
     ```sql
     UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = '<super_admin_user_id>';
     ```
   - Reset `mfa_enabled` and `mfa_secret_encrypted`:
     ```sql
     UPDATE users SET mfa_enabled = 0, mfa_secret_encrypted = NULL WHERE id = '<super_admin_user_id>' AND is_platform_admin = 1;
     ```
   - Record a manual operator incident note in `audit_logs`.
   - On next login, `/api/auth/login` returns `mfaRequired: true, mfaEnrolled: false`, forcing immediate re-enrollment through `POST /api/auth/mfa/enroll` + `POST /api/auth/mfa/verify` before accessing privileged `/admin` operations.
3. **Rotating `AUTH_MFA_ENCRYPTION_KEY`**:
   - Decrypt existing secrets with old key and re-encrypt with new key in an offline migration batch, or schedule MFA re-enrollment and revoke active `platform_admin` sessions.
