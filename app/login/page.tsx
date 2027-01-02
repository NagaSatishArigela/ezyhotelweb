"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { useAppDispatch } from "@/store/hooks";
import { setUser, setLoading, clearUser } from "@/store/authSlice";
import { selectIsAuthenticated } from "@/store/selectors/authSelectors";
import { authApi, ApiError, type AuthTokens, type ServerUser } from "@/lib/api";
import { safeInternalRedirect } from "@/lib/navigation";
import { clearAuth, saveAuthImmediate } from "@/lib/persist";
import { formatPhone, guestDisplayName, normaliseCode, normalisePhone } from "@/lib/phone";
import { PARTNER_LINKS, ROUTES } from "@/lib/site";
import { EzField } from "@/components/ui/ez-field";
import { ezButton } from "@/components/ui/ez-button";
import { cn } from "@/lib/utils";

type Step = "phone" | "code" | "name";

const h1 = "text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-ink max-[640px]:text-[1.75rem]";
const lede = "mt-2 text-muted";

/** Plain words for the server's refusals, by step. */
function sendError(err: unknown): string {
  if (err instanceof ApiError && err.status === 429) return "You've asked for a few codes already. Please wait a minute, then try again.";
  if (err instanceof ApiError && err.status === 400) return "Enter a 10-digit Indian mobile number, like 98480 12345.";
  return "We couldn't send the code just now. Please try again.";
}

function verifyError(err: unknown): string {
  if (err instanceof ApiError && err.status === 429) return "Too many wrong codes. Please wait 15 minutes, then send a new code.";
  if (err instanceof ApiError && (err.status === 400 || err.status === 401)) return "That code isn't right or has expired. Check it, or send a new code.";
  if (err instanceof ApiError && err.status === 403) return "This account isn't active. Please call or email us for help.";
  return "We couldn't check the code just now. Please try again.";
}

function signUpError(err: unknown): string {
  if (err instanceof ApiError && err.status === 404) return "We can't create new accounts just now. Please try again later.";
  if (err instanceof ApiError && err.status === 409) return "This number already has an account. Send a new code to log in.";
  if (err instanceof ApiError && err.status === 400) return "This took too long, so the code has expired. Send a new code to start again.";
  if (err instanceof ApiError && err.status === 429) return "Too many tries. Please wait a minute, then try again.";
  return "We couldn't finish just now. Please try again.";
}

function LoginForm() {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const safeRedirect = safeInternalRedirect(searchParams.get("redirect"));

  const [step, setStep] = useState<Step>("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [stagingCode, setStagingCode] = useState<string | null>(null);
  const [demoReady, setDemoReady] = useState(false);

  // Set while a sign-in on this page finishes. The check below is for a guest who
  // arrives already signed in; run during our own redirect, the page unload
  // aborts its request and the catch would sign the guest straight out again.
  const finishingSignIn = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Already signed in: go where they were headed. The persisted state can be
  // stale against the httpOnly session cookie, so check it first.
  useEffect(() => {
    if (!isAuthenticated || finishingSignIn.current) return;
    let cancelled = false;
    fetch("/api/session")
      .then((res) => res.json())
      .then((data: { valid: boolean }) => {
        if (cancelled) return;
        if (data.valid) {
          const target = safeRedirect ?? ROUTES.hotels;
          if (!window.location.href.startsWith(target)) window.location.href = target;
        } else {
          dispatch(clearUser());
          clearAuth();
        }
      })
      .catch(() => {
        if (!cancelled) {
          dispatch(clearUser());
          clearAuth();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, dispatch, safeRedirect]);

  // Staging servers offer a one-tap demo guest; elsewhere this stays hidden.
  useEffect(() => {
    let cancelled = false;
    authApi.demoAvailable().then((ok) => {
      if (!cancelled) setDemoReady(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // The "Send a new code" wait counts down once a second.
  useEffect(() => {
    if (step !== "code" || resendAt <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step, resendAt]);

  // Each step starts with its field ready to type in.
  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  async function finishSignIn(user: ServerUser, tokens: AuthTokens) {
    finishingSignIn.current = true;
    const sessionRes = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }),
    });
    if (!sessionRes.ok) {
      finishingSignIn.current = false;
      throw new Error("Failed to store session");
    }
    const authUser = {
      id: 0,
      name: guestDisplayName(user),
      username: guestDisplayName(user),
      email: user.email ?? "",
      phone: user.phone,
    };
    dispatch(setUser({ user: authUser, role: "guest", accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }));
    // Write now: the full-page move below would race the debounced store subscriber.
    saveAuthImmediate({ user: authUser, role: "guest", accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    const target = safeRedirect ?? ROUTES.hotels;
    if (window.location.href !== target) window.location.href = target;
  }

  async function sendCode(to: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.sendOtp(to);
      setPhone(to);
      setCode("");
      setStagingCode(res.otp ?? null);
      setResendAt(Date.now() + (res.resendAfter ?? 30) * 1000);
      setNow(Date.now());
      setStep("code");
    } catch (err) {
      setError(sendError(err));
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  async function onPhone(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = normalisePhone(phoneInput);
    if (!digits) {
      setError("Enter a 10-digit Indian mobile number, like 98480 12345.");
      inputRef.current?.focus();
      return;
    }
    await sendCode(digits);
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = normaliseCode(code);
    if (!digits) {
      setError("Enter the 6-digit code we texted you.");
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    dispatch(setLoading(true));
    try {
      const res = await authApi.verifyOtp(phone, digits);
      if (res.needsRegistration) {
        setVerificationToken(res.verificationToken);
        setStep("name");
        setBusy(false);
        dispatch(setLoading(false));
        return;
      }
      await finishSignIn(res.user, res.tokens);
    } catch (err) {
      setError(verifyError(err));
      setBusy(false);
      dispatch(setLoading(false));
      inputRef.current?.focus();
    }
  }

  async function finishSignUp(withName: boolean) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.registerGuest(verificationToken, withName ? name : undefined);
      await finishSignIn(res.user, res.tokens);
    } catch (err) {
      setError(signUpError(err));
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function onDemoGuest() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.demoGuestLogin();
      await finishSignIn(res.user, res.tokens);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The demo guest could not sign in. Try again in a minute.");
      setBusy(false);
    }
  }

  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <div className="max-w-[420px]">
      {step === "phone" && (
        <form noValidate onSubmit={onPhone}>
          <h1 className={h1}>Log in or sign up</h1>
          <p className={lede}>Enter your mobile number and we&apos;ll text you a code. New here? This also creates your account.</p>
          <div className="mt-6">
            <label htmlFor="login-phone" className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
              Mobile number
            </label>
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-ink" aria-hidden="true">
                +91
              </span>
              <input
                ref={inputRef}
                id="login-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-phone-err" : undefined}
                className="min-h-control w-full rounded-md border-[1.5px] border-control-edge bg-paper px-3.5 py-2.5 text-base text-ink aria-invalid:border-2 aria-invalid:border-danger"
              />
            </div>
            {error && (
              <p id="login-phone-err" className="mt-1.5 text-[0.9375rem] font-semibold text-danger">
                {error}
              </p>
            )}
          </div>
          <button type="submit" aria-disabled={busy} className={cn(ezButton({ variant: "primary", block: true }), "mt-6")}>
            {busy ? "Sending…" : "Send code"}
          </button>
          <p className="mt-4 text-sm text-muted">
            By continuing you agree to the{" "}
            <Link href={ROUTES.terms} className="underline underline-offset-2">
              Terms of service
            </Link>{" "}
            and{" "}
            <Link href={ROUTES.privacy} className="underline underline-offset-2">
              Privacy policy
            </Link>
            .
          </p>
        </form>
      )}

      {step === "code" && (
        <form noValidate onSubmit={onCode} className="motion-safe:animate-ez-in">
          <h1 className={h1}>Enter the code</h1>
          <p className={lede}>We texted 6 digits to {formatPhone(phone)}.</p>
          <button
            type="button"
            className={ezButton({ variant: "text" })}
            onClick={() => {
              setError(null);
              setStep("phone");
            }}
          >
            Change number
          </button>
          {stagingCode && (
            <p className="mt-4 rounded-md border border-dashed border-control-edge bg-sunk p-3 text-sm text-ink" data-testid="staging-code">
              Staging only, as no texts are sent here: your code is <b>{stagingCode}</b>.
            </p>
          )}
          <EzField
            ref={inputRef}
            className="mt-6"
            label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={error}
          />
          <button type="submit" aria-disabled={busy} className={cn(ezButton({ variant: "primary", block: true }), "mt-6")}>
            {busy ? "Checking…" : "Continue"}
          </button>
          <button
            type="button"
            className={cn(ezButton({ variant: "text" }), "mt-4")}
            aria-disabled={busy || waitSeconds > 0}
            onClick={() => {
              if (!busy && waitSeconds === 0) void sendCode(phone);
            }}
          >
            {waitSeconds > 0 ? `Send a new code in ${waitSeconds}s` : "Send a new code"}
          </button>
        </form>
      )}

      {step === "name" && (
        <form
          className="motion-safe:animate-ez-in"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void finishSignUp(true);
          }}
        >
          <h1 className={h1}>What&apos;s your name?</h1>
          <p className={lede}>Use the name on your photo ID. We&apos;ll fill it in when you book.</p>
          <EzField
            ref={inputRef}
            className="mt-6"
            label="Name on photo ID"
            autoComplete="name"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={error}
          />
          <button type="submit" aria-disabled={busy} className={cn(ezButton({ variant: "primary", block: true }), "mt-6")}>
            {busy ? "Finishing…" : "Finish"}
          </button>
          <button
            type="button"
            className={cn(ezButton({ variant: "text" }), "mt-4")}
            aria-disabled={busy}
            onClick={() => void finishSignUp(false)}
          >
            Skip for now
          </button>
        </form>
      )}

      {demoReady && step === "phone" && (
        <div className="mt-6 rounded-md border border-dashed border-control-edge bg-sunk p-4" data-testid="demo-guest">
          <p className="font-semibold text-ink">Try the website as a guest</p>
          <p className="mt-1 text-sm text-muted">Staging only. Payments here are test payments, and no money moves.</p>
          <button type="button" onClick={onDemoGuest} aria-disabled={busy} className={cn(ezButton({ variant: "secondary" }), "mt-3")}>
            Continue as demo guest
          </button>
        </div>
      )}

      <div className="mt-8 border-t border-line pt-6 text-ink">
        <p>
          Own or manage a hotel?{" "}
          <a href={PARTNER_LINKS.portalLogin} className="font-semibold underline underline-offset-4">
            Go to the partner portal
          </a>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-page px-8 pt-10 pb-16 max-[640px]:px-5 max-[640px]:pt-6">
      <div className="grid grid-cols-[minmax(0,420px)_minmax(0,1fr)] items-start gap-16 max-[999px]:grid-cols-1">
        <Suspense>
          <LoginForm />
        </Suspense>
        <div className="relative aspect-[6/5] overflow-hidden rounded-xl max-[999px]:hidden">
          <Image src="/images/home/hero.jpg" alt="" fill sizes="660px" className="object-cover" priority />
        </div>
      </div>
    </main>
  );
}
