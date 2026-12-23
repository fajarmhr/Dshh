import { appVersion } from "./api";

/** The site renders this page from the GitHub releases, newest first. */
export const CHANGELOG_URL = "https://dshh-1ud.pages.dev/changelog";

const LAST_VERSION_KEY = "dshh.lastVersion";

// Versions before 1.3.7 left no version mark, but every one of them saved
// something under "dshh." (the sidebar width at the very least). Read while the
// modules load, before this run has written anything of its own.
const ranBefore = Object.keys(localStorage).some((k) => k.startsWith("dshh."));

let pending: Promise<string | null> | null = null;

/**
 * The running version, if this is its first start after an upgrade; null on a
 * fresh install, a downgrade or any later start. Marks the version as seen, so
 * the answer is worked out once per run and shared by every caller.
 */
export function justUpgradedTo(): Promise<string | null> {
  return (pending ??= detect());
}

async function detect(): Promise<string | null> {
  const current = await appVersion();
  const last = localStorage.getItem(LAST_VERSION_KEY);
  localStorage.setItem(LAST_VERSION_KEY, current);
  const upgraded = last
    ? current.localeCompare(last, undefined, { numeric: true }) > 0
    : ranBefore;
  return upgraded ? current : null;
}
