import type { LocalProfile } from "@/lib/profile";
import {
  deriveBabyAge,
  deriveMonthsTrying,
  deriveWeek,
  type BabyAge,
} from "@/lib/stage";
import pregnancyWeeks from "./pregnancy-weeks.json";
import postpartumMonths from "./postpartum-months.json";

export type PregnancyWeek = {
  size: string;
  developing: string;
  symptoms: string;
};

export type PostpartumMonth = {
  milestone: string;
  expect: string;
};

const WEEKS = pregnancyWeeks as Record<string, PregnancyWeek>;
const MONTHS = postpartumMonths as Record<string, PostpartumMonth>;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

// Current pregnancy week for DISPLAY. The derivation lives in lib/stage.ts and
// is shared with Myla's system prompt, so the card and the prompt can never
// disagree. Past the due date the prompt refuses to assert a week; the card
// still renders one (clamped, "any day now") because a user who is overdue
// should not have her tracker vanish.
export function currentPregnancyWeek(
  p: LocalProfile,
  now: number = Date.now(),
): number | null {
  const derived = deriveWeek(p, now);
  return derived.kind === "unknown" ? null : derived.week;
}

export function getPregnancyWeek(week: number): PregnancyWeek | null {
  return WEEKS[String(clamp(Math.round(week), 1, 42))] ?? null;
}

export function trimesterLabel(week: number): string {
  if (week <= 13) return "first trimester";
  if (week <= 27) return "second trimester";
  return "third trimester";
}

export type { BabyAge };

// Postpartum age for DISPLAY — derived from birth_date, falling back to the
// onboarding integer advanced from createdAt. Same shared derivation as above.
export function currentBabyAge(
  p: LocalProfile,
  now: number = Date.now(),
): BabyAge | null {
  return deriveBabyAge(p, now);
}

// The developmental window to surface: the data is keyed by month-of-age
// 1..12. A newborn (0 months) maps to month 1; anything past a year maps
// to month 12 (the data tapers off there).
export function getPostpartumMonth(months: number): PostpartumMonth | null {
  return MONTHS[String(clamp(months === 0 ? 1 : months, 1, 12))] ?? null;
}

// Show weeks while the baby is tiny (under ~3 months), months after that.
export function formatBabyAge(age: BabyAge): string {
  if (age.months < 3) {
    if (age.weeks <= 0) return "newborn";
    return `${age.weeks} ${age.weeks === 1 ? "week" : "weeks"} old`;
  }
  return `${age.months} ${age.months === 1 ? "month" : "months"} old`;
}

export type TtcSnapshot = { label: string; body: string };

// Warm, non-clinical encouragement keyed to how long they've been trying.
// The "you're not behind" framing holds through 12 months, then gently
// bridges toward professional support without alarm.
//
// Takes the profile, not a bare integer: gating on the stored `monthsTrying`
// meant a user who onboarded at 8 months never crossed the 12-month threshold
// where we suggest talking to a doctor, no matter how long she kept using the
// app. It must gate on the DERIVED value.
export function ttcEncouragement(
  p: LocalProfile,
  now: number = Date.now(),
): TtcSnapshot {
  const m = deriveMonthsTrying(p, now) ?? 0;
  if (m < 6) {
    return {
      label: "one cycle at a time",
      body: "you're right on track. most couples take a few months — it's completely normal for it not to happen right away. 🌱",
    };
  }
  if (m < 12) {
    return {
      label: "still in the window",
      body: "you've been at this a bit, and that's still squarely in the normal range — about 85% of couples conceive within a year. hang in there. 💛",
    };
  }
  if (m < 18) {
    return {
      label: "you're not alone in this",
      body: "a year is a really reasonable moment to talk to your doctor about next steps — not because anything's wrong, but because they may have tools that help. you're being smart about this. 💛",
    };
  }
  return {
    label: "your journey, your pace",
    body: "you've been on this road a while, and that takes real strength. a fertility specialist could open up options you might not know about. whatever you're feeling right now is valid. 💛",
  };
}
