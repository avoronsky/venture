import {test} from "node:test";
import assert from "node:assert/strict";
import {fullyDiluted, safeStatus, safeTotals} from "./safes.ts";
import type {CapTable} from "./equity.ts";
import type {OptionPool, Safe, ShareEntry} from "./types.ts";

const issued = (total: number): CapTable => ({rows: [], totalByClass: {}, total, nominalCapital: 0});
const pool = (reserved: number): OptionPool => ({id: "p", org_id: "o", name: "Pool", reserved, approved_on: "2026-01-01", holding_months: 0, filing_days: 0, created_at: "", updated_at: ""});
const safe = (id: string, amount: number, cap: number | null, more: Partial<Safe> = {}): Safe => ({
    id, org_id: "o", stakeholder_id: "s", amount, currency: "EUR", cap_type: "post", cap, discount: 0, mfn: false, pro_rata: false,
    signed_on: "2026-02-01", ended_on: null, ended_as: null, note: "", created_at: "", updated_at: "", ...more,
});
const day = "2026-12-01";

test("a post-money SAFE gets amount / cap of everything, pool included", () => {
    const fd = fullyDiluted(issued(1_000_000), [pool(100_000)], [safe("a", 300_000, 6_000_000)], day)!;
    assert.equal(fd.safeShares.a, 57_894); // 57,894.7 rounded down
    assert.equal(fd.total, 1_157_894);
    assert.ok(Math.abs(fd.safeShares.a / fd.total - 0.05) < 1e-6);
});

test("several post-money SAFEs keep their own stakes and dilute only the others", () => {
    const fd = fullyDiluted(issued(750), [], [safe("a", 10, 100), safe("b", 30, 200)], day)!;
    assert.deepEqual(fd.safeShares, {a: 100, b: 150});
    assert.equal(fd.total, 1000);
});

test("a pre-money SAFE is priced on the shares before any SAFE", () => {
    const fd = fullyDiluted(issued(900), [pool(100)], [safe("a", 25, 100, {cap_type: "pre"})], day)!;
    assert.equal(fd.safeShares.a, 250);
    assert.equal(fd.total, 1250);
});

test("a post-money cap also counts pre-money SAFE shares", () => {
    const fd = fullyDiluted(issued(1000), [], [safe("pre", 20, 100, {cap_type: "pre"}), safe("post", 20, 100)], day)!;
    assert.deepEqual(fd.safeShares, {pre: 200, post: 300});
});

test("drafts, ended SAFEs and later pools don't count; uncapped ones are listed", () => {
    const list = [
        safe("draft", 1, 10, {signed_on: null}), safe("later", 1, 10, {signed_on: "2027-01-01"}),
        safe("gone", 1, 10, {ended_on: day, ended_as: "cancelled"}), safe("uncapped", 1, null),
    ];
    const fd = fullyDiluted(issued(100), [{...pool(50), approved_on: "2027-01-01"}], list, day)!;
    assert.equal(fd.total, 100);
    assert.deepEqual(fd.safeShares, {});
    assert.deepEqual(fd.uncapped.map((s) => s.id), ["uncapped"]);
    assert.equal(safeStatus(list[2], "2026-11-30"), "outstanding");
    assert.equal(safeStatus(list[2], day), "cancelled");
});

test("exercised options move from the pool to issued shares without changing the total", () => {
    const ex = (more: object) => ({grant_id: "g", shares: 40, occurred_on: "2026-06-01", voided_at: null, ...more}) as ShareEntry;
    const list = [safe("a", 10, 100)];
    const before = fullyDiluted(issued(800), [pool(100)], list, day)!;
    const after = fullyDiluted(issued(840), [pool(100)], list, day, [ex({}), ex({voided_at: "x"}), ex({grant_id: null})])!;
    assert.equal(after.pool, 60);
    assert.equal(after.total, before.total);
    assert.deepEqual(after.safeShares, before.safeShares);
});

test("stakes of 100% or more can't be worked out", () => {
    assert.equal(fullyDiluted(issued(100), [], [safe("a", 60, 100), safe("b", 40, 100)], day), null);
});

test("safeTotals keeps currencies apart", () => {
    assert.deepEqual(safeTotals([safe("a", 5, 100), safe("b", 7, 100, {currency: "USD"}), safe("c", 5, 100)], day),
        [{currency: "EUR", amount: 10}, {currency: "USD", amount: 7}]);
});
