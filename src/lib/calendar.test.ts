import {test} from "node:test";
import assert from "node:assert/strict";
import {addWorkingDays, calendarEvents, describeEvent, filingDue, isKeyDate, monthWeeks, toICS} from "./calendar.ts";
import type {OptionGrant, OptionPool, ShareEntry} from "./types.ts";

const pool: OptionPool = {id: "p", org_id: "o", name: "Pool", reserved: 1000, approved_on: "2026-01-01", holding_months: 36, filing_days: 5, created_at: "", updated_at: ""};
const grant = (more: Partial<OptionGrant> = {}): OptionGrant => ({
    id: "g", org_id: "o", pool_id: "p", stakeholder_id: "s", class_id: "c", options: 48, exercise_price: 1, signed_on: "2026-01-16", vesting_start: "2026-01-01",
    vesting_months: 48, cliff_months: 12, interval_months: 1, exercise_window_days: 90, expires_on: null, ended_on: null, ended_vested: null, exercise_until: null,
    signature: "qualified", filed_on: null, note: "", created_at: "", updated_at: "", ...more,
});
const events = (g: OptionGrant, entries: ShareEntry[] = []) => calendarEvents([g], [], entries, [pool]);
const key = (g: OptionGrant, entries: ShareEntry[] = []) => events(g, entries).filter(isKeyDate).map((e) => [e.on, e.kind, e.options]);
const exercise = (shares: number, on: string) => ({grant_id: "g", shares, occurred_on: on, voided_at: null}) as ShareEntry;

test("a grant has its cliff, vesting dates, end and holding period", () => {
    assert.equal(events(grant()).length, 38);
    assert.deepEqual(key(grant()), [["2027-01-01", "cliff", 12], ["2029-01-16", "held", 48], ["2030-01-01", "full", 1]]);
    assert.deepEqual(events(grant({signed_on: null})), []);
});

test("a leaver has a last day to exercise, unless nothing is left", () => {
    const left = grant({ended_on: "2027-02-10", ended_vested: 13, exercise_until: "2027-05-11"});
    assert.deepEqual(key(left, [exercise(3, "2027-03-01")]), [["2027-01-01", "cliff", 12], ["2027-05-11", "deadline", 10]]);
    assert.deepEqual(key(left, [exercise(13, "2027-03-01")]), [["2027-01-01", "cliff", 12]]);
});

test("nothing is listed after the options expire", () => {
    assert.deepEqual(key(grant({expires_on: "2027-06-15"})), [["2027-01-01", "cliff", 12], ["2027-06-15", "deadline", 17]]);
});

test("working days skip weekends", () => {
    assert.equal(addWorkingDays("2026-01-16", 5), "2026-01-23"); // Friday to Friday
    assert.equal(addWorkingDays("2026-01-17", 1), "2026-01-19"); // Saturday to Monday
    assert.equal(addWorkingDays("2026-01-14", 5), "2026-01-21");
});

test("only agreements that need it have a filing date, until they're filed", () => {
    assert.equal(filingDue(grant({signature: "other"}), 5), "2026-01-23");
    assert.equal(filingDue(grant({signature: null}), 5), "2026-01-23");
    for (const g of [grant(), grant({signature: "notarized"}), grant({signature: "other", filed_on: "2026-01-20"}), grant({signature: "other", signed_on: null})]) assert.equal(filingDue(g, 5), null);
    assert.equal(filingDue(grant({signature: "other"}), 0), null);
    assert.deepEqual(key(grant({signature: "other"}))[0], ["2026-01-23", "filing", 0]);
});

test("descriptions use the right number", () => {
    const [one, two] = [1, 2].map((options) => describeEvent({id: "", on: "", kind: "vest", grantId: "", stakeholderId: "", options}));
    assert.deepEqual([one, two], ["1 option vests", "2 options vest"]);
});

test("monthWeeks starts on Monday and covers the month", () => {
    const feb = monthWeeks("2027-02"); // 1 February 2027 is a Monday
    assert.equal(feb.length, 4);
    assert.equal(feb[0][0], "2027-02-01");
    const aug = monthWeeks("2026-08");
    assert.equal(aug.length, 6);
    assert.equal(aug[0][0], "2026-07-27");
    assert.ok(aug.flat().includes("2026-08-31"));
});

test("toICS makes all-day events, escapes text and folds long lines", () => {
    const ics = toICS("A, B", [{id: "x", on: "2026-12-31", title: `Zoë; Ünal, ${"é".repeat(60)}`}], new Date("2026-12-26T20:16:00.123Z"));
    assert.ok(ics.includes("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n"));
    assert.ok(ics.includes("DTSTAMP:20261226T201600Z\r\n") && ics.includes("X-WR-CALNAME:A\\, B") && ics.endsWith("END:VCALENDAR\r\n"));
    assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
    assert.ok(ics.replace(/\r\n /g, "").includes(`SUMMARY:Zoë\\; Ünal\\, ${"é".repeat(60)}\r\n`));
});
