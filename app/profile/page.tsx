"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, accountApi, type AccountView } from "@/lib/api";
import { formatPhone, normaliseCode, normalisePhone } from "@/lib/phone";
import { PARTNER_LINKS } from "@/lib/site";
import { useHydrated } from "@/modules/auth/hooks/useHydrated";
import { useAuthState } from "@/modules/auth/hooks/useAuthState";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setUser } from "@/store/authSlice";
import { selectAccessToken, selectRefreshToken, selectUser } from "@/store/selectors/authSelectors";
import { EzField } from "@/components/ui/ez-field";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const h2 = "text-xl font-extrabold tracking-[-0.02em] text-ink";
const card = "rounded-lg border border-line bg-paper p-5";

function message(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 429) return "Too many tries. Please wait a minute, then try again.";
  if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.message) return err.message;
  return fallback;
}

/**
 * My profile (handoff step 7, no design: built from the design system).
 * Name, mobile number (changed by a code), an optional email for invoices,
 * and log out. Every change is the server's; the page shows what it saved.
 */
export default function ProfilePage() {
  const hydrated = useHydrated();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const accessToken = useAppSelector(selectAccessToken);
  const refreshToken = useAppSelector(selectRefreshToken);
  const { logout } = useAuthState();

  const [account, setAccount] = useState<AccountView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [name, setName] = useState<string | null>(null);
  const [nameNote, setNameNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [emailNote, setEmailNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [phoneStep, setPhoneStep] = useState<"view" | "number" | "code">("view");
  const [newPhone, setNewPhone] = useState("");
  const [code, setCode] = useState("");
  const [stagingCode, setStagingCode] = useState<string | null>(null);
  const [phoneNote, setPhoneNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && !user) window.location.href = `/login?redirect=${encodeURIComponent("/profile")}`;
  }, [hydrated, user]);

  useEffect(() => {
    if (!accessToken) return;
    let live = true;
    accountApi
      .get(accessToken)
      .then((a) => live && setAccount(a))
      .catch(() => live && setLoadFailed(true));
    return () => {
      live = false;
    };
  }, [accessToken]);

  /** Keep the header and the saved sign-in in step with what the server saved. */
  function saved(a: AccountView) {
    setAccount(a);
    if (user && accessToken) {
      dispatch(
        setUser({
          user: { ...user, name: a.name ?? "", email: a.email ?? "", phone: a.phone },
          role: "guest",
          accessToken,
          refreshToken: refreshToken ?? "",
        }),
      );
    }
  }

  if (!hydrated || !user) return null;

  const nameValue = name ?? account?.name ?? "";
  const emailValue = email ?? account?.email ?? "";

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setNameNote(null);
    if (nameValue.trim().length < 2) {
      setNameNote({ ok: false, text: "Enter your name as on your photo ID." });
      return;
    }
    setBusy("name");
    try {
      saved(await accountApi.updateName(accessToken, nameValue.trim()));
      setName(null);
      setNameNote({ ok: true, text: "Name saved." });
    } catch (err) {
      setNameNote({ ok: false, text: message(err, "We couldn't save your name just now. Please try again.") });
    } finally {
      setBusy(null);
    }
  }

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setEmailNote(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue.trim())) {
      setEmailNote({ ok: false, text: "Enter an email like name@example.com." });
      return;
    }
    setBusy("email");
    try {
      saved(await accountApi.changeEmail(accessToken, emailValue.trim(), needsPassword ? password : undefined));
      setEmail(null);
      setPassword("");
      setNeedsPassword(false);
      setEmailNote({ ok: true, text: "Email saved. Your GST invoices go here." });
    } catch (err) {
      // An account made with an email and password asks for the password first.
      if (err instanceof ApiError && err.status === 400 && /password/i.test(err.message) && !needsPassword) {
        setNeedsPassword(true);
        setEmailNote({ ok: false, text: "Enter your current password to change the email." });
      } else {
        setEmailNote({ ok: false, text: message(err, "We couldn't save the email just now. Please try again.") });
      }
    } finally {
      setBusy(null);
    }
  }

  async function sendPhoneCode(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setPhoneNote(null);
    const phone = normalisePhone(newPhone);
    if (!phone) {
      setPhoneNote({ ok: false, text: "Enter a 10-digit mobile number, like 98480 12345." });
      return;
    }
    setBusy("phone");
    try {
      const sent = await accountApi.sendPhoneCode(accessToken, phone);
      setStagingCode(sent.otp ?? null);
      setNewPhone(phone);
      setPhoneStep("code");
    } catch (err) {
      setPhoneNote({ ok: false, text: message(err, "We couldn't send the code just now. Please try again.") });
    } finally {
      setBusy(null);
    }
  }

  async function verifyPhone(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setPhoneNote(null);
    const otp = normaliseCode(code);
    if (!otp) {
      setPhoneNote({ ok: false, text: "Enter the 6-digit code." });
      return;
    }
    setBusy("phone");
    try {
      saved(await accountApi.verifyPhone(accessToken, newPhone, otp));
      setPhoneStep("view");
      setCode("");
      setNewPhone("");
      setStagingCode(null);
      setPhoneNote({ ok: true, text: "Mobile number changed." });
    } catch (err) {
      setPhoneNote({ ok: false, text: message(err, "That code isn't right or has expired. Check it, or send a new code.") });
    } finally {
      setBusy(null);
    }
  }

  const note = (n: { ok: boolean; text: string } | null) =>
    n && (
      <p key={n.text} role={n.ok ? "status" : "alert"} className={cn("mt-2 font-semibold motion-safe:animate-ez-in", n.ok ? "text-success" : "text-danger")}>
        {n.text}
      </p>
    );

  return (
    <main className="mx-auto w-full max-w-[720px] px-8 pt-10 pb-16 max-[640px]:px-5 max-[640px]:pt-6">
      <h1 className={h1}>Your profile</h1>
      <p className="mt-1 text-muted">You log in with a code sent to your mobile number.</p>
      {loadFailed && (
        <p role="alert" className="mt-4 font-semibold text-danger">
          We couldn&apos;t load your profile just now. Please reload the page.
        </p>
      )}

      <div className="mt-6 space-y-5">
        <form className={card} onSubmit={saveName} aria-labelledby="name-title">
          <h2 id="name-title" className={h2}>
            Name
          </h2>
          <p className="mt-1 text-sm text-muted">The hotel sees this with your booking. Use the name on your photo ID.</p>
          <EzField
            className="mt-3"
            label="Name on photo ID"
            autoComplete="name"
            value={nameValue}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
          />
          <button type="submit" aria-disabled={busy === "name" || undefined} className={cn(ezButton({ variant: "secondary" }), "mt-3")}>
            Save name
          </button>
          {note(nameNote)}
        </form>

        <section className={card} aria-labelledby="phone-title">
          <h2 id="phone-title" className={h2}>
            Mobile number
          </h2>
          {phoneStep === "view" && (
            <>
              <p className="mt-1 text-ink" data-testid="profile-phone">
                {account?.phone ? formatPhone(account.phone) : user.phone ? formatPhone(user.phone) : "—"}
              </p>
              <p className="mt-1 text-sm text-muted">You log in with this number, and website bookings made with it show in My bookings.</p>
              <button type="button" onClick={() => setPhoneStep("number")} className={cn(ezButton({ variant: "secondary" }), "mt-3")}>
                Change number
              </button>
            </>
          )}
          {phoneStep === "number" && (
            <form onSubmit={sendPhoneCode}>
              <EzField
                className="mt-3"
                label="New mobile number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                hint="We text a code to the new number to check it's yours."
              />
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="submit" aria-disabled={busy === "phone" || undefined} className={ezButton({ variant: "secondary" })}>
                  Send code
                </button>
                <button type="button" onClick={() => setPhoneStep("view")} className={ezButton({ variant: "text" })}>
                  Keep my number
                </button>
              </div>
            </form>
          )}
          {phoneStep === "code" && (
            <form onSubmit={verifyPhone}>
              <p className="mt-1 text-ink">We sent a code to {formatPhone(newPhone)}.</p>
              <EzField
                className="mt-3"
                label="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={8}
              />
              {stagingCode && (
                <p className="mt-3 rounded-md border border-dashed border-control-edge bg-sunk p-3 text-sm text-ink" data-testid="staging-code">
                  Staging only, as no texts are sent here: your code is <b>{stagingCode}</b>.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="submit" aria-disabled={busy === "phone" || undefined} className={ezButton({ variant: "secondary" })}>
                  Change number
                </button>
                <button type="button" onClick={() => setPhoneStep("view")} className={ezButton({ variant: "text" })}>
                  Keep my number
                </button>
              </div>
            </form>
          )}
          {note(phoneNote)}
        </section>

        <form className={card} onSubmit={saveEmail} aria-labelledby="email-title">
          <h2 id="email-title" className={h2}>
            Email for invoices
          </h2>
          <p className="mt-1 text-sm text-muted">Optional. We send GST invoices here. You still log in with your mobile number.</p>
          <EzField
            className="mt-3"
            label="Email"
            type="email"
            autoComplete="email"
            value={emailValue}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
          />
          {needsPassword && (
            <EzField
              className="mt-3"
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          <button type="submit" aria-disabled={busy === "email" || undefined} className={cn(ezButton({ variant: "secondary" }), "mt-3")}>
            {account?.email ? "Save email" : "Add email"}
          </button>
          {note(emailNote)}
        </form>

        <section className={card} aria-labelledby="more-title">
          <h2 id="more-title" className={h2}>
            More
          </h2>
          <ul className="mt-2 space-y-1">
            <li>
              <Link href="/my-bookings" className="inline-flex min-h-target-min items-center font-semibold text-ink underline underline-offset-4">
                My bookings
              </Link>
            </li>
            <li>
              <a href={PARTNER_LINKS.listProperty} className="inline-flex min-h-target-min items-center font-semibold text-ink underline underline-offset-4">
                List your property
              </a>
            </li>
          </ul>
          <button type="button" onClick={logout} className={cn(ezButton({ variant: "secondary" }), "mt-4")}>
            Log out
          </button>
        </section>
      </div>
    </main>
  );
}
