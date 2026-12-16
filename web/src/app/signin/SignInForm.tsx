"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

// Sign-in handoff (auth/handoff): the link carries a random key, and this screen collects the
// sign-in code under it when the link opens in another browser (on iPhone, Safari, when this is
// the home screen app). Kept in localStorage so it survives iPhone closing the app meanwhile.
const PENDING_KEY = "micdrop.signin";
const PENDING_MAX_MS = 15 * 60 * 1000; // as long as the server keeps a code
const POLL_MS = 2500;

type Pending = { nonce: string; email: string; at: number };

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function readPending(): Pending | null {
  try {
    const p = JSON.parse(
      localStorage.getItem(PENDING_KEY) ?? "null",
    ) as Pending | null;
    return p && Date.now() - p.at < PENDING_MAX_MS ? p : null;
  } catch {
    return null;
  }
}

const button =
  "flex h-[52px] w-full items-center justify-center rounded-full border text-[15px] font-medium disabled:opacity-50";

export function SignInForm() {
  const expired = useSearchParams().get("error") === "expired";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [nonce, setNonce] = useState<string | null>(null);

  // Back from Mail after iPhone closed the app: carry on waiting for the same link.
  useEffect(() => {
    const p = readPending();
    if (p) {
      // localStorage only exists in the browser, so this can't be the initial state (it would
      // differ from the server render); restoring it once after mount is the intent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEmail(p.email);
      setNonce(p.nonce);
      setState("sent");
    }
  }, []);

  useEffect(() => {
    if (state !== "sent" || !nonce) return;
    const supabase = createClient();
    let busy = false;
    let done = false;
    async function collect() {
      if (busy || done || document.visibilityState !== "visible") return;
      if (!readPending()) return; // waited too long: Resend asks again
      busy = true;
      try {
        const { data: code } = await supabase.rpc("handoff_take", {
          p_nonce: nonce,
        });
        if (typeof code === "string" && code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          done = true;
          localStorage.removeItem(PENDING_KEY);
          window.location.replace(error ? "/signin?error=expired" : "/");
        }
      } finally {
        busy = false;
      }
    }
    collect();
    const timer = window.setInterval(collect, POLL_MS);
    document.addEventListener("visibilitychange", collect);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", collect);
    };
  }, [state, nonce]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setState("error");
      setMessage("That doesn't look like an email address.");
      return;
    }
    setState("sending");
    const key = newNonce();
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/handoff/${key}`,
      },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
    } else {
      localStorage.setItem(
        PENDING_KEY,
        JSON.stringify({ nonce: key, email, at: Date.now() }),
      );
      setNonce(key);
      setState("sent");
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-[22px] font-medium">
          Check your email
        </h2>
        <p className="text-[15px] leading-normal text-ink-2">
          We sent a sign-in link to{" "}
          <span className="font-medium text-ink">{email}</span>. Open it on this
          device, then come back here: this screen signs you in.
        </p>
        <div className="flex gap-5">
          <button
            type="button"
            onClick={() => send()}
            className="text-[15px] underline"
          >
            Resend
          </button>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(PENDING_KEY);
              setNonce(null);
              setState("idle");
            }}
            className="text-[15px] text-ink-2 underline"
          >
            Use another email
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-2.5" noValidate>
      {expired && state === "idle" && (
        <p
          role="alert"
          className="rounded-[14px] bg-error-tint px-4 py-3 text-[13px] text-error"
        >
          That link has expired. Send a new one.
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
      <button
        type="submit"
        disabled={state === "sending"}
        className={`${button} border-ink bg-ink text-white`}
      >
        {state === "sending"
          ? "Sending..."
          : expired
            ? "Send a new link"
            : "Send me a link"}
      </button>
      <p className="text-[13px] leading-normal text-ink-2">
        No password. We email you a link that signs you in.
      </p>
    </form>
  );
}
