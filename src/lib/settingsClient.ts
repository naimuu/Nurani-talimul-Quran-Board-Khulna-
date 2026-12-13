/**
 * Client-side deduplicated & cached fetcher for `/api/settings`.
 * Prevents Navbar, HeroSlider, CoverBanner, and modals from firing 5-7 parallel
 * identical `/api/settings` requests on every page load.
 */

let cachedSettings: any = null;
let cachedAt = 0;
let inFlightPromise: Promise<any> | null = null;
const TTL_MS = 60_000;

if (typeof window !== "undefined") {
  window.addEventListener("settingsUpdated", (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (detail) {
      cachedSettings = { ...(cachedSettings || {}), ...detail };
      cachedAt = Date.now();
    } else {
      cachedSettings = null;
      cachedAt = 0;
    }
  });
}

export async function fetchBoardSettings(forceRefresh = false): Promise<any> {
  const now = Date.now();
  if (!forceRefresh && cachedSettings && now - cachedAt < TTL_MS) {
    return cachedSettings;
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch("/api/settings")
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data && !data.error) {
        cachedSettings = data;
        cachedAt = Date.now();
        return data;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}
