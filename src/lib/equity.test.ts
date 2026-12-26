import {test} from "node:test";
import assert from "node:assert/strict";
import {capTable, capTableCSV, parseShares} from "./equity.ts";
import type {ShareClass, ShareEntry, Stakeholder} from "./types.ts";

const common: ShareClass = {id: "c", org_id: "o", name: "Common", nominal_value: 0.01, created_at: ""};
const pref: ShareClass = {id: "p", org_id: "o", name: "Preferred", nominal_value: 0.1, created_at: ""};
const holder = (id: string, name: string): Stakeholder =>
    ({id, org_id: "o", name, kind: "founder", email: "", investor_id: null, created_at: "", updated_at: ""});
const holders = [holder("a", "Ada"), holder("b", "Ben"), holder("z", "Nobody")];
let id = 0;
const entry = (e: Partial<ShareEntry>): ShareEntry => ({
    id: ++id, org_id: "o", class_id: "c", kind: "issue", from_id: null, to_id: null, shares: 0, price_per_share: null,
    occurred_on: "2026-01-01", note: "", grant_id: null, author_email: null, created_at: "", voided_at: null, voided_by: null, ...e,
});
const ledger = [
    entry({to_id: "a", shares: 6000}),
    entry({to_id: "b", shares: 4000}),
    entry({kind: "transfer", from_id: "a", to_id: "b", shares: 1000, occurred_on: "2026-03-01"}),
    entry({to_id: "b", shares: 999, voided_at: "2026-03-02T00:00:00Z"}),
    entry({class_id: "p", to_id: "a", shares: 500, occurred_on: "2026-06-01"}),
    entry({kind: "cancel", from_id: "b", shares: 5000, occurred_on: "2026-07-01"}),
];
const shares = (asOf: string) => Object.fromEntries(capTable(ledger, holders, [common, pref], asOf).rows.map((r) => [r.holder.id, r.shares]));

test("capTable adds up the ledger as of a day, that day included", () => {
    assert.deepEqual(shares("2025-12-31"), {});
    assert.deepEqual(shares("2026-02-28"), {a: 6000, b: 4000});
    assert.deepEqual(shares("2026-03-01"), {a: 5000, b: 5000});
});

test("capTable splits by class and works out ownership and nominal capital", () => {
    const t = capTable(ledger, holders, [common, pref], "2026-06-30");
    assert.equal(t.total, 10500);
    assert.deepEqual(t.rows[0].byClass, {c: 5000, p: 500});
    assert.ok(Math.abs(t.rows[0].ownership - 5500 / 10500) < 1e-12);
    assert.equal(t.nominalCapital, 150);
});

test("a holder whose shares are all cancelled leaves the table", () => {
    assert.deepEqual(shares("2026-07-01"), {a: 5500});
});

test("parseShares takes whole numbers with thousands separators only", () => {
    assert.equal(parseShares("3,400"), 3400);
    assert.equal(parseShares(" 1 000 000 "), 1000000);
    for (const bad of ["", "0", "-5", "1.5", "3,40", "10k"]) assert.equal(parseShares(bad), null, bad);
});

test("capTableCSV has a column per class and a total", () => {
    const {header, rows} = capTableCSV(capTable(ledger, holders, [common, pref], "2026-06-30"), [common, pref]);
    assert.deepEqual(header, ["Holder", "Type", "Common", "Preferred", "Total shares", "% of issued"]);
    assert.deepEqual(rows.at(-1), ["Total", "", 10000, 500, 10500, "100.00%"]);
});
