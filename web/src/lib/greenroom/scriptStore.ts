import { createClient } from "@/lib/supabase/client";
import { type Mark, parseMarks, parsePhrases, type Script } from "./script";

// Reading and saving scripts. Row security keeps everyone to their own.

export type ScriptRow = { id: string; title: string };

export async function listScripts(): Promise<ScriptRow[] | null> {
  const { data, error } = await createClient().from("scripts").select("id, title").order("updated_at", { ascending: false }).limit(50);
  return error ? null : (data as ScriptRow[]);
}

/** The script, null when there's none with this id yet, or "error". */
export async function loadScript(id: string): Promise<Script | null | "error"> {
  const { data, error } = await createClient().from("scripts").select("id, title, body, phrases").eq("id", id).maybeSingle();
  if (error) return "error";
  return data ? { id, title: data.title as string, body: data.body as string, phrases: parsePhrases(data.phrases) } : null;
}

export type Saved = "saved" | "failed" | "gone"; // gone: it was deleted, here or on another device

/** `isNew`: nothing is saved with this id yet. Only then can a save add one, so a late save never
 * brings a deleted script back. */
export async function saveScript(s: Script, isNew: boolean): Promise<Saved> {
  const words = { title: s.title, body: s.body, phrases: s.phrases };
  try {
    const table = createClient().from("scripts");
    // Upsert, so trying again is safe when the first try got there but its answer didn't.
    if (isNew) return (await table.upsert({ id: s.id, ...words })).error ? "failed" : "saved";
    const { data, error } = await table.update(words).eq("id", s.id).select("id");
    if (error) return "failed";
    return data.length ? "saved" : "gone";
  } catch {
    return "failed";
  }
}

export async function deleteScript(id: string): Promise<boolean> {
  const { error } = await createClient().from("scripts").delete().eq("id", id);
  return !error;
}

/** The AI's marks for one part, or what to tell the person. */
export async function askForMarks(phrases: string[]): Promise<{ marks: Mark[] } | { error: string }> {
  try {
    const res = await fetch("/api/script/mark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phrases }),
    });
    const json = await res.json().catch(() => null);
    const marks = res.ok ? parseMarks(json) : null;
    if (marks) return { marks };
    if (res.status === 429) return { error: "You’ve used all your markings for now. Try again tomorrow, or add marks yourself." };
    if (res.status === 401) return { error: "You’re signed out. Sign in again to get it marked." };
    if (json?.status === "back tomorrow") return { error: "Marking is out of its free tries for now. Try again later, or add marks yourself." };
  } catch {
    return { error: "You seem to be offline. Try again, or add marks yourself." };
  }
  return { error: "Couldn’t mark it this time. Try again, or add marks yourself." };
}

// A new script's words before it's saved, kept in this browser so Back doesn't lose them. One per
// account, since a phone can be shared.
export type Draft = { title: string; body: string };

export async function draftKey(): Promise<string | null> {
  const { data } = await createClient().auth.getSession();
  return data.session ? `micdrop-script-draft:${data.session.user.id}` : null;
}

export function readDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null");
    return typeof d?.title === "string" && typeof d?.body === "string" ? { title: d.title, body: d.body } : null;
  } catch {
    return null; // storage switched off, or not a draft
  }
}

export function writeDraft(key: string, d: Draft | null) {
  try {
    if (d && (d.title.trim() || d.body.trim())) localStorage.setItem(key, JSON.stringify(d));
    else localStorage.removeItem(key);
  } catch {
    // Storage switched off or full: the words are still on screen.
  }
}
