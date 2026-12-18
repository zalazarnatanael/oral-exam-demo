import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessPassword, hasAccess } from "@/access/access";

/**
 * Asks for the password before anything else, the API included: otherwise anybody could call
 * /api/session directly and spend the OpenAI credit.
 */
export async function proxy(request: NextRequest) {
  const password = accessPassword();
  if (!password) return NextResponse.next();
  if (await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value, password)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "locked" }, { status: 401 });

  const login = new URL("/access", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the login itself and the files the login page needs to look right.
  matcher: ["/((?!access$|api/access$|_next/static|_next/image|favicon.ico).*)"],
};
