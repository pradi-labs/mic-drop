// The tab screens' cache in the browser (#88).
// next.config.ts keeps a tab you've opened for TAB_CACHE_SECONDS, so going back to it shows at
// once. Anything the app saves (a take, an exercise, a Range session, a Profile edit, a vote)
// calls dataChanged(); the next tab you open then refreshes, which clears the whole cache.

export const TAB_CACHE_SECONDS = 300;

/**
 * cacheLife for a tab's data under "use cache: private" (#88): kept in this person's browser only,
 * never on the server. A stale time of 5 minutes or more puts the data in the tab's prefetch, so
 * the tab bar loads every tab before it's tapped. Saves clear it like the rest (dataChanged).
 */
export const TAB_DATA_LIFE = { stale: TAB_CACHE_SECONDS, revalidate: TAB_CACHE_SECONDS, expire: 3600 };

// An analysis the app stopped waiting for (Cancel, no connection, a timeout, an error) may still
// finish on the server. For this long after, every tab you open refreshes, so the take shows up.
export const UNSETTLED_MS = 2 * 60 * 1000;

let changed = false;
let unsettledUntil = 0;

/** Something was saved: tabs shown from the cache may be out of date. */
export function dataChanged() {
  changed = true;
}

/** An analysis ended without a result: its take may still change the tabs (see UNSETTLED_MS). */
export function dataUnsettled() {
  changed = true;
  unsettledUntil = Date.now() + UNSETTLED_MS;
}

/** Whether a tab opened now must refresh: something was saved since the last call, or is settling. */
export function takeChanged(): boolean {
  const was = changed || Date.now() < unsettledUntil;
  changed = false;
  return was;
}
