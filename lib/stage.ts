import { calcWeekFromDueDate } from "@/lib/utils";

// Single source of truth for every time-relative profile fact.
//
// The stored integers (`week`, `baby_age_months`, `months_trying`) are
// snapshots taken at onboarding — they never advance on their own. Anything
// that shows or states one of these numbers must derive it from an anchor
// date instead, or a user who onboards at "2 month old baby" is still being
// told "2 mo" a year later.
//
// Anchors, in priority order:
//   week          <- due_date
//   baby age      <- birth_date
//   months trying <- trying_since
//
// When an anchor is null we fall back to the stored integer, but we advance
// it by the time elapsed since `createdAt` (when the user told us) rather
// than repeating it verbatim. Both the home tracker and Myla's system prompt
// call these functions, so the card and the prompt cannot disagree.

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 30.44; // average, good enough for an age snapshot

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function parseDate(v: string | null | undefined): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
}

// Days elapsed since `from`, floored at 0 — a future anchor means bad data,
// not a negative age.
function daysSince(from: number, now: number): number {
  return Math.max(0, Math.floor((now - from) / DAY_MS));
}

export type StageAnchors = {
  stage?: "pregnant" | "postpartum" | "ttc" | null;
  dueDate?: string | null;
  week?: number | null; // stored fallback
  birthDate?: string | null;
  babyAgeMonths?: number | null; // stored fallback
  tryingSince?: string | null;
  monthsTrying?: number | null; // stored fallback
  createdAt?: string | null; // anchors the stored-integer fallbacks
};

// `past-due` still carries a week so the UI can render a progress bar, but
// callers that *assert* the number to the user (the system prompt) must not
// state it — see buildUserContextLine.
export type DerivedWeek =
  | { kind: "week"; week: number }
  | { kind: "past-due"; week: number }
  | { kind: "unknown" };

// Past the due date with no birth on file, we genuinely don't know whether
// the user is still pregnant. Asserting "week 41" at someone who delivered
// last week is the failure this guards against.
function isPastDue(p: StageAnchors, rawWeek: number): boolean {
  return p.stage === "pregnant" && !p.birthDate && rawWeek > 40;
}

export function deriveWeek(
  p: StageAnchors,
  now: number = Date.now(),
): DerivedWeek {
  const due = parseDate(p.dueDate);
  if (due != null) {
    const week = calcWeekFromDueDate(p.dueDate!, now);
    // calcWeekFromDueDate clamps to 1..42, so ask the due date directly
    // rather than reading past-due off the clamped value.
    if (p.stage === "pregnant" && !p.birthDate && now > due) {
      return { kind: "past-due", week };
    }
    return { kind: "week", week };
  }

  if (p.week != null) {
    const anchor = parseDate(p.createdAt) ?? now;
    const elapsedWeeks = Math.floor((now - anchor) / (7 * DAY_MS));
    const raw = p.week + Math.max(0, elapsedWeeks);
    const week = clamp(raw, 1, 42);
    if (isPastDue(p, raw)) return { kind: "past-due", week };
    return { kind: "week", week };
  }

  return { kind: "unknown" };
}

export type BabyAge = { months: number; weeks: number };

// Months and weeks both, so the UI can show weeks for a very young baby.
export function deriveBabyAge(
  p: StageAnchors,
  now: number = Date.now(),
): BabyAge | null {
  const birth = parseDate(p.birthDate);
  let totalDays: number | null = null;

  if (birth != null) {
    totalDays = daysSince(birth, now);
  } else if (p.babyAgeMonths != null) {
    const anchor = parseDate(p.createdAt);
    const elapsed = anchor != null ? daysSince(anchor, now) : 0;
    totalDays = p.babyAgeMonths * DAYS_PER_MONTH + elapsed;
  }

  if (totalDays == null) return null;
  return {
    months: clamp(Math.floor(totalDays / DAYS_PER_MONTH), 0, 60),
    weeks: clamp(Math.floor(totalDays / 7), 0, 320),
  };
}

export function deriveMonthsTrying(
  p: StageAnchors,
  now: number = Date.now(),
): number | null {
  const since = parseDate(p.tryingSince);
  if (since != null) {
    return clamp(Math.floor(daysSince(since, now) / DAYS_PER_MONTH), 0, 600);
  }
  if (p.monthsTrying != null) {
    const anchor = parseDate(p.createdAt);
    const elapsed = anchor != null ? daysSince(anchor, now) : 0;
    return clamp(
      Math.floor(p.monthsTrying + elapsed / DAYS_PER_MONTH),
      0,
      600,
    );
  }
  return null;
}

// Turn "they told us N months" into the anchor date that implies, so the
// value starts advancing from here on. Used when onboarding collects the
// integer without an explicit date.
export function anchorFromMonthsAgo(
  months: number,
  now: number = Date.now(),
): string {
  return new Date(now - months * DAYS_PER_MONTH * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
