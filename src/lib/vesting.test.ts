import {test} from "node:test";
import assert from "node:assert/strict";
import {addMonths, exerciseDeadline, grantPosition, heldLongEnoughFrom, poolUse, vestedOn, vestingSchedule, vestingSeries} from "./vesting.ts";
import type {GrantTerms} from "./types.ts";

const grant = (more: Partial<GrantTerms> = {}): GrantTerms => ({
    id: "g", options: 480, exercise_price: 1, signed_on: "2026-01-20", vesting_start: "2026-01-15", vesting_months: 48, cliff_months: 12,
    interval_months: 1, exercise_window_days: 90, expires_on: null, ended_on: null, ended_vested: null, exercise_until: null, ...more,
});
const exercise = (shares: number, occurred_on: string, voided_at: string | null = null) => ({grant_id: "g", shares, occurred_on, voided_at});
const pause = (occurred_on: string, until_on: string) => ({grant_id: "g", kind: "pause" as const, occurred_on, until_on, options: null});
const accelerate = (occurred_on: string, options: number) => ({grant_id: "g", kind: "accelerate" as const, occurred_on, until_on: null, options});

test("addMonths keeps the day, or uses the month's last one", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2027-01-31", 13), "2028-02-29");
    assert.equal(addMonths("2026-01-31", 2), "2026-03-31");
    assert.equal(addMonths("2026-11-15", 14), "2028-01-15");
});

test("four years, monthly, one-year cliff", () => {
    const s = vestingSchedule(grant(), []);
    assert.equal(s.length, 37);
    assert.deepEqual(s[0], {on: "2027-01-15", kind: "cliff", options: 120, total: 120});
    assert.deepEqual(s[1], {on: "2027-02-15", kind: "vest", options: 10, total: 130});
    assert.deepEqual(s.at(-1), {on: "2030-01-15", kind: "vest", options: 10, total: 480});
    assert.equal(vestedOn(grant(), [], "2027-01-14"), 0);
    assert.equal(vestedOn(grant(), [], "2027-01-15"), 120);
});

test("rounding never adds or loses an option, for any size and terms", () => {
    for (const options of [1, 7, 47, 100, 2023]) for (const vesting_months of [1, 36, 48]) for (const interval_months of [1, 3, 12]) for (const cliff_months of [0, 1, 12]) {
        if (cliff_months > vesting_months) continue;
        const s = vestingSchedule(grant({options, vesting_months, interval_months, cliff_months}), []);
        assert.equal(s.reduce((a, e) => a + e.options, 0), options);
        assert.ok(s.every((e) => e.options > 0));
        assert.equal(s.at(-1)!.on, addMonths("2026-01-15", vesting_months));
    }
});

test("three years for an advisor: 90 options, 30 at the cliff", () => {
    const g = grant({options: 90, vesting_months: 36});
    assert.equal(vestedOn(g, [], "2027-01-15"), 30);
    assert.equal(vestedOn(g, [], "2027-02-15"), 32);
    assert.equal(vestedOn(g, [], "2029-01-15"), 90);
});

test("a pause moves later vesting back by its length, the cliff included", () => {
    const g = grant();
    assert.equal(vestingSchedule(g, [pause("2026-06-01", "2026-06-30")])[0].on, "2027-02-14");
    const s = vestingSchedule(g, [pause("2027-02-01", "2027-02-10")]);
    assert.equal(s[0].on, "2027-01-15");
    assert.equal(s[1].on, "2027-02-25");
    assert.equal(vestingSchedule(g, [pause("2027-02-01", "2027-02-10"), pause("2027-02-20", "2027-02-20")])[1].on, "2027-02-26");
});

test("accelerated options come on top and vesting finishes early", () => {
    const s = vestingSchedule(grant(), [accelerate("2026-06-01", 240)]);
    assert.deepEqual(s[0], {on: "2026-06-01", kind: "accelerate", options: 240, total: 240});
    assert.equal(s[1].total, 360);
    assert.equal(s.at(-1)!.total, 480);
    assert.equal(s.at(-1)!.on, "2028-01-15");
});

test("a leaver keeps what was agreed until the deadline", () => {
    const g = grant({ended_on: "2027-02-20", ended_vested: 130, exercise_until: "2027-05-21"});
    assert.equal(vestingSchedule(g, []).at(-1)!.on, "2027-02-15");
    const ex = [exercise(30, "2027-03-01"), exercise(50, "2027-03-02", "2027-03-03T00:00:00Z")];
    assert.deepEqual(grantPosition(g, [], ex, "2027-05-21"), {status: "ended", vested: 130, unvested: 0, exercised: 30, exercisable: 100, outstanding: 100});
    assert.deepEqual(grantPosition(g, [], ex, "2027-05-22"), {status: "lapsed", vested: 130, unvested: 0, exercised: 30, exercisable: 0, outstanding: 0});
    assert.equal(grantPosition(g, [], ex, "2027-02-19").status, "vesting");
    assert.deepEqual(["2027-02-19", "2027-05-21", "2027-05-22"].map((d) => poolUse(g, ex, d)), [480, 130, 30]);
});

test("a draft reserves its options but has none vested", () => {
    const g = grant({signed_on: null});
    assert.deepEqual(grantPosition(g, [], [], "2030-01-01"), {status: "draft", vested: 0, unvested: 480, exercised: 0, exercisable: 0, outstanding: 0});
    assert.equal(poolUse(g, [], "2030-01-01"), 480);
});

test("deadlines and the holding period", () => {
    assert.equal(exerciseDeadline(grant()), null);
    assert.equal(exerciseDeadline(grant({expires_on: "2030-01-01", exercise_until: "2027-05-21"})), "2027-05-21");
    assert.equal(heldLongEnoughFrom(grant(), 36), "2029-01-20");
    assert.equal(heldLongEnoughFrom(grant(), 0), null);
    assert.equal(heldLongEnoughFrom(grant({signed_on: null}), 36), null);
    assert.equal(grantPosition(grant({expires_on: "2030-06-01"}), [], [], "2030-06-02").status, "lapsed");
});

test("vestingSeries adds up grants on every day something changes", () => {
    const g = grant({options: 48, signed_on: "2026-06-01", vesting_start: "2026-01-15"});
    const late = grant({id: "h", options: 10, signed_on: "2027-01-20", vesting_start: "2027-01-01", vesting_months: 12, cliff_months: 12});
    const s = vestingSeries([g, late, grant({id: "d", signed_on: null})], [], [exercise(5, "2027-01-25"), exercise(9, "2027-01-26", "x")]);
    assert.deepEqual(s.slice(0, 4), [
        {on: "2026-06-01", exercised: 0, vested: 0, unvested: 48},
        {on: "2027-01-15", exercised: 0, vested: 12, unvested: 36},
        {on: "2027-01-20", exercised: 0, vested: 12, unvested: 46},
        {on: "2027-01-25", exercised: 5, vested: 7, unvested: 46},
    ]);
    assert.deepEqual(s.at(-1), {on: "2030-01-15", exercised: 5, vested: 53, unvested: 0});
    assert.deepEqual(vestingSeries([], [], []), []);
});

test("vestingSeries drops what a leaver gives up, then what they don't exercise in time", () => {
    const g = grant({ended_on: "2027-02-20", ended_vested: 130, exercise_until: "2027-05-21"});
    assert.deepEqual(vestingSeries([g], [], [exercise(30, "2027-03-01")]).slice(-3), [
        {on: "2027-02-20", exercised: 0, vested: 130, unvested: 0},
        {on: "2027-03-01", exercised: 30, vested: 100, unvested: 0},
        {on: "2027-05-22", exercised: 30, vested: 0, unvested: 0},
    ]);
});
