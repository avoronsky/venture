// Pure calendar of vesting dates and deadlines. No app imports so it can be unit-tested with plain Node.
import {addDays, exerciseDeadline, grantPosition, heldLongEnoughFrom, vestingSchedule} from "./vesting.ts";
import type {OptionGrant, OptionPool, ShareEntry, VestingAdjustment} from "./types";

export type CalendarKind = "cliff" | "vest" | "full" | "accelerate" | "held" | "deadline" | "filing";

export const CALENDAR_KINDS: Record<CalendarKind, string> = {
    cliff: "Cliff",
    vest: "Vesting",
    full: "Fully vested",
    accelerate: "Accelerated",
    held: "Holding period ends",
    deadline: "Last day to exercise",
    filing: "File agreement",
};

export interface CalendarEvent {
    /** Stays the same when the date moves, so a calendar app can recognize the event. */
    id: string;
    on: string;
    kind: CalendarKind;
    grantId: string;
    stakeholderId: string;
    /** Options that vest, or that can still be exercised. 0 for a filing. */
    options: number;
}

/** Everything but regular vesting. */
export const isKeyDate = (e: CalendarEvent) => e.kind !== "vest";

/**
 * n working days after a day, counting Monday to Friday. Public holidays aren't known here; one in
 * between makes the real date later, so this is never too late.
 */
export function addWorkingDays(date: string, n: number): string {
    let d = date;
    for (let left = n; left > 0;) {
        d = addDays(d, 1);
        const day = new Date(`${d}T00:00:00Z`).getUTCDay();
        if (day !== 0 && day !== 6) left--;
    }
    return d;
}

/** When a signed agreement has to be filed. Null when it doesn't, or already was. */
export function filingDue(g: Pick<OptionGrant, "signed_on" | "signature" | "filed_on">, filingDays: number): string | null {
    if (!filingDays || !g.signed_on || g.filed_on || g.signature === "qualified" || g.signature === "notarized") return null;
    return addWorkingDays(g.signed_on, filingDays);
}

/** Every date of the signed grants, in order. A draft has none. */
export function calendarEvents(grants: OptionGrant[], adjustments: VestingAdjustment[], entries: ShareEntry[], pools: OptionPool[]): CalendarEvent[] {
    const events: CalendarEvent[] = [];
    for (const g of grants) {
        if (!g.signed_on) continue;
        const pool = pools.find((p) => p.id === g.pool_id);
        const add = (id: string, on: string, kind: CalendarKind, options: number) =>
            events.push({id: `${g.id}-${id}`, on, kind, grantId: g.id, stakeholderId: g.stakeholder_id, options});

        const schedule = vestingSchedule(g, adjustments).filter((e) => !g.expires_on || e.on <= g.expires_on);
        schedule.forEach((e, i) => add(`v${i}`, e.on, e.total === g.options ? "full" : e.kind, e.options));

        const held = heldLongEnoughFrom(g, pool?.holding_months ?? 0);
        if (held) {
            const left = grantPosition(g, adjustments, entries, held).outstanding;
            if (left > 0) add("held", held, "held", left);
        }
        const deadline = exerciseDeadline(g);
        if (deadline) {
            const left = grantPosition(g, adjustments, entries, deadline).exercisable;
            if (left > 0) add("deadline", deadline, "deadline", left);
        }
        const due = filingDue(g, pool?.filing_days ?? 0);
        if (due) add("filing", due, "filing", 0);
    }
    return events.sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
}

/** "15 options vest, end of cliff" */
export function describeEvent(e: CalendarEvent): string {
    const n = `${e.options.toLocaleString("en-US")} ${e.options === 1 ? "option" : "options"}`;
    const vest = `${n} ${e.options === 1 ? "vests" : "vest"}`;
    switch (e.kind) {
        case "cliff": return `${vest}, end of cliff`;
        case "vest": return vest;
        case "full": return `${vest}, fully vested`;
        case "accelerate": return `${vest} early`;
        case "held": return `Holding period ends for ${n}`;
        case "deadline": return `Last day to exercise ${n}`;
        case "filing": return "Option agreement due at the tax office";
    }
}

/** The weeks of a month (YYYY-MM), Monday first, filled up with days of the months around it. */
export function monthWeeks(month: string): string[][] {
    const first = `${month}-01`;
    let day = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
    const weeks: string[][] = [];
    do {
        weeks.push(Array.from({length: 7}, (_, i) => addDays(day, i)));
        day = addDays(day, 7);
    } while (day.startsWith(month));
    return weeks;
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines over 75 bytes continue on the next one after a space, never inside a character. */
function fold(line: string): string {
    const size = (s: string) => new TextEncoder().encode(s).length;
    const out: string[] = [];
    let cur = "";
    for (const ch of line) {
        if (size(cur + ch) > 75) {
            out.push(cur);
            cur = " ";
        }
        cur += ch;
    }
    return [...out, cur].join("\r\n");
}

/** An iCalendar file of all-day events. `stamp` is when it was made. */
export function toICS(calendarName: string, events: {id: string; on: string; title: string}[], stamp: Date): string {
    const compact = (iso: string) => iso.replace(/-/g, "");
    const dtstamp = stamp.toISOString().replace(/[-:]|\.\d+/g, "");
    return [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Venture//Vesting calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        `X-WR-CALNAME:${escapeText(calendarName)}`,
        ...events.flatMap((e) => [
            "BEGIN:VEVENT", `UID:${e.id}@venture`, `DTSTAMP:${dtstamp}`, `DTSTART;VALUE=DATE:${compact(e.on)}`, `DTEND;VALUE=DATE:${compact(addDays(e.on, 1))}`,
            `SUMMARY:${escapeText(e.title)}`, "TRANSP:TRANSPARENT", "END:VEVENT",
        ]),
        "END:VCALENDAR", "",
    ].map(fold).join("\r\n");
}
