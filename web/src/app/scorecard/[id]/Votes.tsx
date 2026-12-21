"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { dataChanged } from "@/lib/tabCache";

// Agree / disagree taps (ui-spec: "Does this match how it sounded?"). They feed calibration,
// so they stay quiet. Writes only scores.user_agrees, the one column the table lets us change.
// Tapping the pressed one again clears it.
export function Votes({
  scoreId,
  metricLabel,
  initial,
  readOnly = false,
}: {
  scoreId: string;
  metricLabel: string;
  initial: boolean | null;
  readOnly?: boolean;
}) {
  const [agrees, setAgrees] = useState<boolean | null>(initial);
  const [failed, setFailed] = useState(false);

  async function vote(next: boolean) {
    const value = agrees === next ? null : next;
    const before = agrees;
    setAgrees(value);
    setFailed(false);
    if (readOnly) return;
    const { error, count } = await createClient()
      .from("scores")
      .update({ user_agrees: value }, { count: "exact" })
      .eq("id", scoreId);
    if (error || count === 0) {
      setAgrees(before);
      setFailed(true);
    } else dataChanged();
  }

  return (
    <div className="-mr-2.5 flex items-center justify-end">
      {failed && (
        <span role="status" className="mr-1 text-xs text-error">
          Didn’t save. Tap again.
        </span>
      )}
      <VoteButton
        label={`${metricLabel}: sounds right`}
        pressed={agrees === true}
        onClick={() => vote(true)}
        path="M7 11v9H4v-9zM7 11l4-8c1.7 0 2.5 1 2.3 2.6L12.8 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"
      />
      <VoteButton
        label={`${metricLabel}: sounds off`}
        pressed={agrees === false}
        onClick={() => vote(false)}
        path="M17 13V4h3v9zM17 13l-4 8c-1.7 0-2.5-1-2.3-2.6l.5-3.4H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 4H17"
      />
    </div>
  );
}

function VoteButton({
  label,
  pressed,
  onClick,
  path,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  path: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex size-11 items-center justify-center rounded-full transition-colors duration-200 ${
        pressed ? "bg-muted text-ink" : "text-ink-2"
      }`}
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    </button>
  );
}
