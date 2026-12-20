import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateSecureToken, hashPassword } from "../backend/src/auth/crypto";

function getArg(prefix: string): string | undefined {
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : undefined;
}

function sqlQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main() {
  const emailRaw = getArg("--email=") ?? "superadmin@webbharari.in";
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(`Invalid email address: ${email}`);
    process.exit(1);
  }

  const fullName = getArg("--name=") ?? "Platform Super Admin";
  const password = getArg("--password=") ?? `Sup_${generateSecureToken(12)}!9`;
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const isRemote = process.argv.includes("--remote");
  const userId = `usr_${generateSecureToken(10)}`;
  const passwordHash = await hashPassword(password);
  const nowIso = new Date().toISOString();

  const sql = `INSERT INTO users (
  id, email, password_hash, full_name, phone, is_platform_admin, mfa_enabled, mfa_secret_encrypted, status, created_at, updated_at
) VALUES (
  ${sqlQuote(userId)},
  ${sqlQuote(email)},
  ${sqlQuote(passwordHash)},
  ${sqlQuote(fullName)},
  '',
  1,
  0,
  NULL,
  'active',
  ${sqlQuote(nowIso)},
  ${sqlQuote(nowIso)}
);`;

  const tmpFile = path.join(os.tmpdir(), `create-super-admin-${Date.now()}.sql`);
  fs.writeFileSync(tmpFile, sql, "utf8");

  try {
    const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
    const targetFlag = isRemote ? "--remote" : "--local";
    execFileSync(
      npxCmd,
      ["wrangler", "d1", "execute", "dress-saas-db", targetFlag, "--file", tmpFile],
      { stdio: "inherit", shell: process.platform === "win32" }
    );
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }

  console.log("\n=== Super Admin Account Created ===");
  console.log(`Target DB: ${isRemote ? "remote" : "local"} (dress-saas-db)`);
  console.log(`User ID:   ${userId}`);
  console.log(`Email:     ${email}`);
  console.log(`Password:  ${password}`);
  console.log("MFA:       Required at first sign-in (/admin/login -> Generate Authenticator Secret)");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
