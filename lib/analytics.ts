// Lightweight PostHog wrapper. Safe to import anywhere — every function
// no-ops on the server, in Capacitor builds without a key, or when the
// NEXT_PUBLIC_POSTHOG_KEY env var is missing. Never throws.
//
// Privacy posture (this audience asks sensitive questions):
// - we identify users by their Supabase UUID only — never email or name
// - no session recording
// - message CONTENT is never sent to analytics, only counts/flags
// - nothing on the page is collected by itself: a recent conversation's title is
//   the start of what she wrote, so a recorded tap would carry her words
// - addresses are sent without their query or hash: /app/chat?q=... holds a
//   question, and PostHog adds the page address to every event
// Tested in tests/analytics.test.ts.
import posthog, { type CaptureResult } from "posthog-js";

let initialized = false;

/** An address without its query and hash. Any other text is returned as it is. */
function cleanAddress(text: string): string {
  return /^([a-z][a-z0-9+.-]*:|\/)/i.test(text) ? text.replace(/[?#][^]*$/, "") : text;
}

function clean(value: unknown): unknown {
  if (typeof value === "string") return cleanAddress(value);
  if (Array.isArray(value)) return value.map(clean);
  // Plain objects only: a Date or similar has to stay what it is.
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value)
        // What she typed into a search engine before arriving.
        .filter(([key]) => !/^(\$initial_)?ph_keyword$/.test(key))
        .map(([key, v]) => [key, clean(v)]),
    );
  }
  return value;
}

/**
 * Runs on every event just before it leaves. Goes through all of it rather than a
 * list of property names, because PostHog keeps the address under many of them
 * ($current_url, $referrer, $session_entry_url, $initial_current_url, ...). If it
 * ever throws, PostHog drops the event.
 */
export function removeHerWords(event: CaptureResult | null): CaptureResult | null {
  return event && (clean(event) as CaptureResult);
}

export function initAnalytics(): void {
  if (initialized || typeof window === "undefined") return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  posthog.init(key, {
    api_host:
      process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    capture_pageview: false, // we capture manually on route change
    disable_session_recording: true,
    // Each of these reads text or addresses off the page, and all but the first
    // can otherwise be switched on from the PostHog project settings.
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_exceptions: false,
    before_send: removeHerWords,
    person_profiles: "identified_only",
    respect_dnt: true,
  });
  initialized = true;
}

export function trackPageview(path: string): void {
  if (!initialized) return;
  posthog.capture("$pageview", { $current_url: window.location.origin + path });
}

export function track(
  event: string,
  props?: Record<string, string | number | boolean>,
): void {
  if (!initialized) return;
  posthog.capture(event, props);
}

export function identify(userId: string): void {
  if (!initialized) return;
  posthog.identify(userId);
}
