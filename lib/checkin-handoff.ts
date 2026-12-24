"use client";

// "Tap to reply" on Home opens a new chat that starts with the check-in she was
// just shown. The check-in can quote what she told Myla, so it must not travel in
// the address: addresses end up in analytics and logs, and anyone could write a
// link that puts words in Myla's mouth. Home leaves the text in this tab's
// storage, and the address only says that something was left.
//
// Tested in tests/checkin-handoff.test.ts.

export const CHECKIN_KEY = "2am:checkin";
const FROM = "checkin";

/** Home: leave the check-in for chat. Returns the address to open. */
export function handOffCheckIn(text: string): string {
  try {
    sessionStorage.setItem(CHECKIN_KEY, text);
  } catch {
    // Storage unavailable: she gets an ordinary new chat.
  }
  return `/app/chat?new=1&from=${FROM}`;
}

/**
 * Chat: the check-in Home left, once. Null when there is none, and always null
 * for an old `?checkin=<text>` link, which then simply opens a new chat.
 */
export function takeCheckIn(address: URLSearchParams): string | null {
  if (address.get("from") !== FROM) return null;
  try {
    const text = sessionStorage.getItem(CHECKIN_KEY);
    sessionStorage.removeItem(CHECKIN_KEY);
    return text;
  } catch {
    return null;
  }
}
