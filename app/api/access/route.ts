import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_DAYS, accessPassword, accessToken, isRightPassword, safeNext } from "@/access/access";

/** The form of /access posts here. A wrong password goes back to the form, with a message. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const next = safeNext(form?.get("next"));
  const password = accessPassword();
  if (!password) return NextResponse.redirect(new URL(next, request.url), 303);

  const attempt = form?.get("password");
  if (typeof attempt !== "string" || !(await isRightPassword(attempt, password))) {
    const back = new URL("/access", request.url);
    back.searchParams.set("wrong", "1");
    if (next !== "/") back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(ACCESS_COOKIE, await accessToken(password), {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_DAYS * 24 * 60 * 60,
  });
  return response;
}
