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

export async function saveScript(s: Script): Promise<boolean> {
  try {
    const { error } = await createClient().from("scripts").upsert({ id: s.id, title: s.title, body: s.body, phrases: s.phrases });
    return !error;
  } catch {
    return false;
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
    if (res.status === 401) return { error: "You’re signed out. Sign in again to get it marked." };
    if (json?.status === "back tomorrow") return { error: "Marking is out of its free tries for now. Try again later, or add marks yourself." };
  } catch {
    return { error: "You seem to be offline. Try again, or add marks yourself." };
  }
  return { error: "Couldn’t mark it this time. Try again, or add marks yourself." };
}
