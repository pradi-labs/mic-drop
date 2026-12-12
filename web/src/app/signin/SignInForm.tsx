"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

const button =
  "flex h-[52px] w-full items-center justify-center rounded-full border text-[15px] font-medium disabled:opacity-50";

export function SignInForm() {
  const expired = useSearchParams().get("error") === "expired";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setState("error");
      setMessage("That doesn't look like an email address.");
      return;
    }
    setState("sending");
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
    } else {
      setState("sent");
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-[22px] font-medium">Check your email</h2>
        <p className="text-[15px] leading-normal text-ink-2">
          We sent a sign-in link to <span className="font-medium text-ink">{email}</span>. Open it on
          this device.
        </p>
        <button type="button" onClick={() => send()} className="self-start text-[15px] underline">
          Resend
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-2.5" noValidate>
      {expired && state === "idle" && (
        <p role="alert" className="rounded-[14px] bg-error-tint px-4 py-3 text-[13px] text-error">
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
        {state === "sending" ? "Sending..." : expired ? "Send a new link" : "Send me a link"}
      </button>
      <p className="text-[13px] leading-normal text-ink-2">
        No password. We email you a link that signs you in.
      </p>
    </form>
  );
}
