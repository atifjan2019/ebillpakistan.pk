// The admin session check, shared by the dashboard and its server actions.
import crypto from "crypto";
import { cookies } from "next/headers";

// Passcode lives in an env var; the literal is only a local-dev fallback.
// SET ADMIN_PASSCODE in production so the code is not relied on from the repo.
export const PASSCODE = process.env.ADMIN_PASSCODE || "524862";
export const COOKIE = "ebp_admin";
export const sessionToken = () =>
  crypto.createHash("sha256").update(`ebp-admin:${PASSCODE}`).digest("hex");

export async function isAuthed() {
  const c = await cookies();
  return c.get(COOKIE)?.value === sessionToken();
}
