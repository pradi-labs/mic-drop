"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoScreen } from "@/components/LogoScreen";
import { afterSignIn } from "@/lib/firstTake";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

// Sign-in by code: the email carries a code ({{ .Token }}) that's typed here, in the app that
// asked for it. The iPhone home screen app keeps its cookies apart from Safari, and email links
// always open in Safari, so a link alone can't sign the app in. A code also can't sign in anyone
// but the person reading the email. The email's button still works in the browser that asked
// (a laptop). The email address is kept in localStorage, so the code screen survives iPhone
// closing the app while you're in Mail.
const PENDING_KEY = "micdrop.signin";
const PENDING_MAX_MS = 60 * 60 * 1000; // Supabase's default code lifetime

type Pending = { email: string; at: number };

function readPending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
    return p && Date.now() - p.at < PENDING_MAX_MS ? p : null;
  } catch {
    return null;
  }
}

const button =
  "flex h-[52px] w-full items-center justify-center rounded-full border text-[15px] font-medium disabled:opacity-50";

const NOTICE: Record<string, string> = {
  // "expired" has its own screen above the form (SignInHero).
  // The email's button opened in a browser that didn't ask for it (Safari, from the home
  // screen app): the code in the same email is the way in.
  elsewhere: "That link only works in the browser that asked for it. Type the code from the email instead.",
};

export function SignInForm() {
  const notice = NOTICE[useSearchParams().get("error") ?? ""];
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");

  // Back from Mail after iPhone closed the app: still on the code screen.
  useEffect(() => {
    const p = readPending();
    if (p) {
      // localStorage only exists in the browser, so this can't be the initial state (it would
      // differ from the server render); restoring it once after mount is the intent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEmail(p.email);
      setState("sent");
    }
  }, []);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setState("error");
      setMessage("That doesn't look like an email address.");
      return;
    }
    if (state !== "sent") setState("sending"); // a resend stays on the code screen
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
    } else {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ email, at: Date.now() }));
      setState("sent");
    }
  }

  if (state === "sent") {
    return (
      <CodeForm
        email={email}
        onResend={() => send()}
        onOtherEmail={() => {
          localStorage.removeItem(PENDING_KEY);
          setState("idle");
        }}
      />
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-2.5" noValidate>
      {notice && state === "idle" && (
        <p role="alert" className="rounded-[14px] bg-error-tint px-4 py-3 text-[13px] text-error">
          {notice}
        </p>
      )}
      <label htmlFor="email" className="text-[13px] font-medium leading-none">
        Email
      </label>
      <input
        id="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={state === "error"}
        className="h-[52px] rounded-[14px] border border-line-strong bg-card px-4 text-base"
      />
      {state === "error" && (
        <p role="alert" className="text-[13px] text-error">
          {message}
        </p>
      )}
      <button type="submit" disabled={state === "sending"} className={`${button} border-ink bg-ink text-white`}>
        {state === "sending" ? "Sending..." : "Email me a code"}
      </button>
      <p className="text-[13px] leading-normal text-ink-2">No password. We email you a code that signs you in.</p>
    </form>
  );
}

function CodeForm({ email, onResend, onOtherEmail }: { email: string; onResend: () => void; onOtherEmail: () => void }) {
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  const [signedIn, setSignedIn] = useState(false); // the logo until the next page is in

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const token = code.replace(/\D/g, "");
    if (token.length < 6) {
      setError("Type the code from the email.");
      return;
    }
    setChecking(true);
    setError("");
    const supabase = createClient();
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      setChecking(false);
      setError("That code didn't work. Check it, or send a new one.");
      return;
    }
    localStorage.removeItem(PENDING_KEY);
    setSignedIn(true);
    window.location.replace(await afterSignIn(supabase, data.user?.id).catch(() => "/"));
  }

  if (signedIn) return <LogoScreen />;

  return (
    <form onSubmit={verify} className="flex flex-col gap-2.5" noValidate>
      <h2 className="font-display text-[22px] font-medium">Check your email</h2>
      <p className="text-[15px] leading-normal text-ink-2">
        We sent a code to <span className="font-medium text-ink">{email}</span>. Type it here.
      </p>
      <label htmlFor="code" className="mt-2 text-[13px] font-medium leading-none">
        Code
      </label>
      <input
        id="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        aria-invalid={!!error}
        aria-describedby={error ? "code-error" : undefined}
        className="h-[52px] rounded-[14px] border border-line-strong bg-card px-4 text-center font-display text-2xl tracking-[0.3em] tabular-nums"
      />
      {error && (
        <p id="code-error" role="alert" className="text-[13px] text-error">
          {error}
        </p>
      )}
      <button type="submit" disabled={checking} className={`${button} border-ink bg-ink text-white`}>
        {checking ? "Checking..." : "Sign in"}
      </button>
      <div className="flex gap-5 pt-1">
        <button
          type="button"
          onClick={() => {
            setResent(true);
            setCode("");
            onResend();
          }}
          className="text-[15px] underline"
        >
          {resent ? "Sent again" : "Resend"}
        </button>
        <button type="button" onClick={onOtherEmail} className="text-[15px] text-ink-2 underline">
          Use another email
        </button>
      </div>
    </form>
  );
}
