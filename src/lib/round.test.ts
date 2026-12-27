import {test} from "node:test";
import assert from "node:assert/strict";
import {modelRound, type RoundInput, type RoundSafe} from "./round.ts";

const safe = (id: string, amount: number, cap: number | null, more: Partial<RoundSafe> = {}): RoundSafe => ({id, amount, cap, cap_type: "post", discount: 0, ...more});
const round = (more: Partial<RoundInput> = {}): RoundInput => ({issued: 1_000_000, options: 0, poolLeft: 0, safes: [], preMoney: 10_000_000, investment: 2_500_000, poolTarget: 0, ...more});
const near = (a: number, b: number, tolerance = 1e-4) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);

test("without SAFEs, investors get their money's part of post-money", () => {
    const r = modelRound(round())!;
    assert.equal(r.price, 10);
    assert.equal(r.newShares, 250_000);
    assert.equal(r.total, 1_250_000);
    assert.equal(r.postMoney, 12_500_000);
});

test("a post-money cap gives amount / cap before the new money, diluted only by it", () => {
    const r = modelRound(round({safes: [safe("a", 500_000, 5_000_000)]}))!;
    near(r.safes.a.shares / (r.total - r.newShares), 0.1);
    near(r.safes.a.shares / r.total, 0.08);
    near(r.newShares / r.total, 0.2);
    assert.equal(r.safes.a.by, "cap");
});

test("the discount wins when it gives the lower price", () => {
    const r = modelRound(round({preMoney: 5_000_000, safes: [safe("a", 500_000, 4_900_000, {discount: 20})]}))!;
    assert.equal(r.safes.a.by, "discount");
    near(r.safes.a.price, r.price * 0.8, 1e-9);
    // 500k at 20% off is worth 625k of the 5M pre-money.
    near(r.safes.a.shares / (r.total - r.newShares), 0.125);
});

test("without a cap or discount, a SAFE converts at the round's price", () => {
    const r = modelRound(round({safes: [safe("a", 1_000_000, null)]}))!;
    assert.equal(r.safes.a.by, "round");
    near(r.safes.a.price, r.price, 1e-9);
    near(r.safes.a.shares / (r.total - r.newShares), 0.1);
});

test("a pre-money cap is priced on the shares before any SAFE", () => {
    const r = modelRound(round({safes: [safe("a", 500_000, 5_000_000, {cap_type: "pre"})]}))!;
    assert.equal(r.safes.a.price, 5);
    assert.equal(r.safes.a.shares, 100_000);
});

test("the pool is topped up to its target after the round, at the cost of everyone before it", () => {
    const r = modelRound(round({poolLeft: 50_000, poolTarget: 0.1, safes: [safe("a", 500_000, 5_000_000)]}))!;
    near((50_000 + r.poolAdded) / r.total, 0.1);
    near(r.newShares / r.total, 0.2);
    // The cap doesn't count the top-up, so the SAFE is diluted by it too.
    near(r.safes.a.shares / (r.total - r.newShares - r.poolAdded), 0.1);
    assert.equal(modelRound(round({poolLeft: 500_000, poolTarget: 0.1}))!.poolAdded, 0);
});

test("everything is consistent for mixed terms", () => {
    const input = round({
        issued: 80_000, options: 3_000, poolLeft: 5_000, preMoney: 6_000_000, investment: 1_500_000, poolTarget: 0.12,
        safes: [safe("a", 200_000, 3_000_000, {discount: 5}), safe("b", 120_000, 7_000_000, {discount: 20}), safe("c", 30_000, null, {discount: 15}), safe("d", 70_000, 2_000_000, {cap_type: "pre"})],
    });
    const r = modelRound(input)!;
    const before = r.total - r.newShares;
    near((r.price * before) / 6_000_000, 1, 1e-3);
    near(r.newShares / r.total, 0.2, 1e-3);
    near((5_000 + r.poolAdded) / r.total, 0.12, 1e-3);
    assert.deepEqual(Object.values(r.safes).map((s) => s.by), ["cap", "discount", "discount", "cap"]);
    for (const s of input.safes) assert.ok(r.safes[s.id].price <= r.price * (1 - s.discount / 100) + 1e-9);
});

test("impossible rounds have no result", () => {
    assert.equal(modelRound(round({safes: [safe("a", 6_000_000, 10_000_000), safe("b", 5_000_000, 10_000_000)]})), null);
    assert.equal(modelRound(round({preMoney: 1_000_000, safes: [safe("a", 1_000_000, null)]})), null);
    assert.equal(modelRound(round({poolTarget: 0.85})), null);
    assert.equal(modelRound(round({preMoney: 0})), null);
    assert.equal(modelRound(round({issued: 0})), null);
});
