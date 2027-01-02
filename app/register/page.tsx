import { redirect } from "next/navigation";

/**
 * Sign-up and sign-in are one page now: a mobile number and a code, and
 * "New here? This also creates your account." Old links keep working.
 */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = (await searchParams).redirect;
  const next = Array.isArray(raw) ? raw[0] : raw;
  redirect(next ? `/login?redirect=${encodeURIComponent(next)}` : "/login");
}
