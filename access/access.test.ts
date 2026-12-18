import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/access/route";
import { proxy } from "@/proxy";
import { ACCESS_COOKIE, accessToken, hasAccess, isRightPassword, safeNext } from "./access";

const SITE = "https://viva.example";
const request = (path: string, cookie?: string) =>
  new NextRequest(`${SITE}${path}`, cookie ? { headers: { cookie: `${ACCESS_COOKIE}=${cookie}` } } : {});
const login = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return POST(new Request(`${SITE}/api/access`, { method: "POST", body: form }));
};

afterEach(() => vi.unstubAllEnvs());

describe("password", () => {
  it("accepts only the exact password", async () => {
    expect(await isRightPassword("secret", "secret")).toBe(true);
    expect(await isRightPassword("Secret", "secret")).toBe(false);
    expect(await isRightPassword("", "secret")).toBe(false);
  });

  it("keeps a signature in the cookie, never the password", async () => {
    const token = await accessToken("secret");
    expect(token).not.toContain("secret");
    expect(await hasAccess(token, "secret")).toBe(true);
    expect(await hasAccess(token, "another")).toBe(false);
    expect(await hasAccess(undefined, "secret")).toBe(false);
  });

  it("only sends people back to pages of this site", () => {
    expect(safeNext("/api/x?y=1")).toBe("/api/x?y=1");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});

describe("proxy", () => {
  it("leaves the demo open when there is no password, as on your own computer", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "");
    expect((await proxy(request("/"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a visitor without the cookie to the password page", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    const response = await proxy(request("/"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${SITE}/access`);
  });

  it("closes the API too, so nobody can spend the OpenAI credit without the password", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    const response = await proxy(request("/api/session"));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "locked" });
  });

  it("lets in whoever has the right cookie", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    const response = await proxy(request("/api/session", await accessToken("secret")));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not accept a cookie made with an old password", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    expect((await proxy(request("/", await accessToken("old")))).status).toBe(307);
  });
});

describe("login", () => {
  it("gives the cookie and goes back to the page with the right password", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    const response = await login({ password: "secret", next: "/?x=1" });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${SITE}/?x=1`);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${ACCESS_COOKIE}=${await accessToken("secret")}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
  });

  it("goes back to the form, without a cookie, with a wrong password", async () => {
    vi.stubEnv("ACCESS_PASSWORD", "secret");
    const response = await login({ password: "nope" });
    expect(response.headers.get("location")).toBe(`${SITE}/access?wrong=1`);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
