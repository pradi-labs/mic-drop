// The tab screens' cache in the browser (#88).
// next.config.ts keeps a tab you've opened for TAB_CACHE_SECONDS, so going back to it shows at
// once. Anything the app saves (a take, an exercise, a Range session, a Profile edit, a vote)
// calls dataChanged(); the next tab you open then refreshes, which clears the whole cache.

export const TAB_CACHE_SECONDS = 300;

let changed = false;

/** Something was saved: tabs shown from the cache may be out of date. */
export function dataChanged() {
  changed = true;
}

/** Whether anything was saved since the last call. */
export function takeChanged(): boolean {
  const was = changed;
  changed = false;
  return was;
}
