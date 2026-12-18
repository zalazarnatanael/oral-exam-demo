/**
 * A shared password in front of the whole demo, for when it runs on the internet.
 *
 * The password lives only in the ACCESS_PASSWORD environment variable: the repository is public.
 * The cookie keeps a signature of the password, never the password itself, so changing the
 * password logs everybody out.
 */
export const ACCESS_COOKIE = "viva_access";
export const ACCESS_DAYS = 30;

/** Without a password the demo is open, as on your own computer. */
export const accessPassword = () => process.env.ACCESS_PASSWORD || undefined;

const encoder = new TextEncoder();

export async function accessToken(password: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode("viva-access-v1"), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(password));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Takes the same time whatever the first wrong character is. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

export async function isRightPassword(attempt: string, password: string): Promise<boolean> {
  // Signing both sides first gives two texts of the same length, whatever was typed.
  return sameText(await accessToken(attempt), await accessToken(password));
}

export async function hasAccess(cookie: string | undefined, password: string): Promise<boolean> {
  return cookie !== undefined && sameText(cookie, await accessToken(password));
}

/** Only paths of this site, so the login cannot send anybody to another site. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/";
}
