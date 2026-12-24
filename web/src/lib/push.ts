// Notifications on this device, for the practice reminder. The time is saved on the profile; each
// browser says yes for itself, so a reminder can be on while this device doesn't get it.

import { createClient } from "@/lib/supabase/client";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/**
 * ready: this device gets reminders. ask: it could, after a yes. blocked: they said no in the
 * browser. install: iPhone and iPad only allow it from the Home Screen. unsupported: this browser
 * can't. off: the server has no key yet, so the setting stays hidden.
 */
export type PushState = "ready" | "ask" | "blocked" | "install" | "unsupported" | "off";

function isAppleTouch(): boolean {
  // An iPad says it's a Mac, but a Mac has no touch screen.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function installed(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export async function pushState(): Promise<PushState> {
  if (!KEY) return "off";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isAppleTouch() && !installed() ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "ask";
  return (await subscription()) ? "ready" : "ask";
}

async function subscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Call it straight from a tap: iPhone shows the question only then. Throws if it can't be set up. */
export async function turnOnHere(): Promise<PushState> {
  const answer = await Notification.requestPermission();
  if (answer !== "granted") return answer === "denied" ? "blocked" : "ask";
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: bytes(KEY) };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch (e) {
    // Signed up under an older key: drop that one and sign up again.
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  await save(sub);
  return "ready";
}

/** Tell the server about this device again: the browser may have changed its address, or the server dropped it. */
export async function refreshHere(): Promise<void> {
  const sub = await subscription();
  if (sub) await save(sub);
}

async function save(sub: PushSubscription): Promise<void> {
  const { endpoint, keys } = sub.toJSON();
  const { error } = await createClient().rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys?.p256dh,
    p_auth: keys?.auth,
  });
  if (error) throw error;
}

/** On sign-out, so the next person on this device doesn't get someone else's reminders. Never throws. */
export async function turnOffHere(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const sub = await subscription();
    if (!sub) return;
    await createClient().rpc("delete_push_subscription", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    // Signing out matters more. A dead address is dropped the next time the server uses it.
  }
}

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
