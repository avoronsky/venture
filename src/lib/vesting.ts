// Pure option vesting maths. No app imports so it can be unit-tested with plain Node.
// Dates are YYYY-MM-DD strings, which compare correctly as text.
import type {GrantTerms, ShareEntry, VestingAdjustment} from "./types";

type Adjustment = Pick<VestingAdjustment, "grant_id" | "kind" | "occurred_on" | "until_on" | "options">;
type Exercise = Pick<ShareEntry, "grant_id" | "shares" | "occurred_on" | "voided_at">;

export const INTERVALS: Record<number, string> = {1: "Monthly", 3: "Quarterly", 12: "Yearly"};

/** Usual terms by kind of holder; each grant can change them. */
export function defaultTerms(kind: string | undefined): {vesting_months: number; cliff_months: number} {
    return {vesting_months: kind === "advisor" ? 36 : 48, cliff_months: 12};
}

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
    return iso(parse(date) + days * DAY);
}

/** The same day n months on, or that month's last day: 31 January + 1 month = 28 or 29 February. */
export function addMonths(date: string, n: number): string {
    const [y, m, d] = date.split("-").map(Number);
    const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
    return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

export interface VestingEvent {
    on: string;
    /** Options that vest this day, and all vested up to and including it. */
    options: number;
    total: number;
    kind: "cliff" | "vest" | "accelerate";
}

/**
 * Every day on which options vest. After m months, floor(options × m ÷ vesting months) have vested, and
 * all of them at the end, so rounding never adds or loses an option. Nothing vests before the cliff,
 * which then vests all its months at once. A pause moves later dates back by its length. Accelerated
 * options come on top until everything has vested. Nothing vests after the grant has ended.
 */
export function vestingSchedule(g: GrantTerms, adjustments: Adjustment[]): VestingEvent[] {
    const mine = adjustments.filter((a) => a.grant_id === g.id);
    const pauses = mine.filter((a) => a.kind === "pause" && a.until_on).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
    const shift = (date: string) => pauses.reduce((d, p) => (d >= p.occurred_on ? addDays(d, (parse(p.until_on!) - parse(p.occurred_on)) / DAY + 1) : d), date);

    const months = new Set<number>([g.vesting_months]);
    if (g.cliff_months > 0) months.add(g.cliff_months);
    for (let m = g.interval_months; m < g.vesting_months; m += g.interval_months) if (m > g.cliff_months) months.add(m);

    const steps = [...months].map((m) => ({
        on: shift(addMonths(g.vesting_start, m)),
        kind: (m === g.cliff_months ? "cliff" : "vest") as VestingEvent["kind"],
        scheduled: m === g.vesting_months ? g.options : Math.floor((g.options * m) / g.vesting_months),
        extra: 0,
    }));
    for (const a of mine) if (a.kind === "accelerate") steps.push({on: a.occurred_on, kind: "accelerate", scheduled: 0, extra: a.options ?? 0});
    steps.sort((a, b) => a.on.localeCompare(b.on) || a.scheduled - b.scheduled);

    const events: VestingEvent[] = [];
    let scheduled = 0, extra = 0, total = 0;
    for (const s of steps) {
        if (g.ended_on && s.on > g.ended_on) break;
        scheduled = Math.max(scheduled, s.scheduled);
        extra += s.extra;
        const next = Math.min(g.options, scheduled + extra);
        if (next > total) events.push({on: s.on, kind: s.kind, options: next - total, total: next});
        total = next;
    }
    return events;
}

/** Vested by the end of a day. Once a grant has ended, it's what the person kept. */
export function vestedOn(g: GrantTerms, adjustments: Adjustment[], date: string): number {
    if (g.ended_on && g.ended_vested != null && date >= g.ended_on) return g.ended_vested;
    return vestingSchedule(g, adjustments).filter((e) => e.on <= date).at(-1)?.total ?? 0;
}

/** The last day to exercise, or null while there's none. */
export function exerciseDeadline(g: GrantTerms): string | null {
    return [g.exercise_until, g.expires_on].filter((d): d is string => Boolean(d)).sort()[0] ?? null;
}

/** From this day, the option was held for the pool's whole holding period. Null when there's no period, or for a draft. */
export function heldLongEnoughFrom(g: GrantTerms, holdingMonths: number): string | null {
    return holdingMonths > 0 && g.signed_on ? addMonths(g.signed_on, holdingMonths) : null;
}

export type GrantStatus = "draft" | "vesting" | "vested" | "ended" | "lapsed";
export const GRANT_STATUS: Record<GrantStatus, string> = {draft: "Draft", vesting: "Vesting", vested: "Fully vested", ended: "Ended", lapsed: "Closed"};

export interface GrantPosition {
    status: GrantStatus;
    vested: number;
    /** Still to vest. 0 once the grant has ended. */
    unvested: number;
    exercised: number;
    exercisable: number;
    /** Granted and neither exercised nor returned to the pool. 0 for a draft. */
    outstanding: number;
}

export function grantPosition(g: GrantTerms, adjustments: Adjustment[], entries: Exercise[], date: string): GrantPosition {
    const exercised = entries.filter((e) => e.grant_id === g.id && !e.voided_at && e.occurred_on <= date).reduce((a, e) => a + e.shares, 0);
    if (!g.signed_on || g.signed_on > date) return {status: "draft", vested: 0, unvested: g.options, exercised: 0, exercisable: 0, outstanding: 0};
    const vested = vestedOn(g, adjustments, date);
    const ended = Boolean(g.ended_on && g.ended_on <= date);
    const deadline = [ended ? g.exercise_until : null, g.expires_on].filter((d): d is string => Boolean(d)).sort()[0];
    const lapsed = Boolean(deadline && deadline < date);
    const left = Math.max(0, vested - exercised);
    return {
        status: lapsed || (ended && left === 0) ? "lapsed" : ended ? "ended" : vested >= g.options ? "vested" : "vesting",
        vested, exercised,
        unvested: ended || lapsed ? 0 : g.options - vested,
        exercisable: lapsed ? 0 : left,
        outstanding: lapsed ? 0 : ended ? left : g.options - exercised,
    };
}

export interface VestingPoint {
    on: string;
    exercised: number;
    /** Vested and not exercised, while it still can be. */
    vested: number;
    unvested: number;
}

/**
 * How all signed grants together stand on every day something changes, in order. Values hold until the
 * next point. Exercises count from their own date, and future ones aren't guessed.
 */
export function vestingSeries(grants: GrantTerms[], adjustments: Adjustment[], entries: Exercise[]): VestingPoint[] {
    const signed = grants.filter((g) => g.signed_on);
    const ids = new Set(signed.map((g) => g.id));
    const days = new Set<string>();
    for (const g of signed) {
        days.add(g.signed_on!);
        for (const e of vestingSchedule(g, adjustments)) if (e.on > g.signed_on!) days.add(e.on);
        if (g.ended_on) days.add(g.ended_on);
        const deadline = exerciseDeadline(g);
        if (deadline) days.add(addDays(deadline, 1));
    }
    for (const e of entries) if (e.grant_id && ids.has(e.grant_id) && !e.voided_at) days.add(e.occurred_on);

    const points: VestingPoint[] = [];
    for (const on of [...days].sort()) {
        const p = {on, exercised: 0, vested: 0, unvested: 0};
        for (const g of signed) {
            const at = grantPosition(g, adjustments, entries, on);
            if (at.status === "draft") continue;
            p.exercised += at.exercised;
            p.vested += at.exercisable;
            p.unvested += at.unvested;
        }
        const last = points.at(-1);
        if (!last || last.exercised !== p.exercised || last.vested !== p.vested || last.unvested !== p.unvested) points.push(p);
    }
    return points;
}

/** Options a grant takes from its pool, exercised ones included. Drafts reserve theirs. Mirrors equity_check_pool() in the database. */
export function poolUse(g: GrantTerms, entries: Exercise[], date: string): number {
    const p = grantPosition(g, [], entries, date);
    return p.status === "draft" ? g.options : p.exercised + p.outstanding;
}
