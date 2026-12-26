// Pure SAFE maths. No app imports so it can be unit-tested with plain Node.
import type {CapTable} from "./equity";
import type {OptionPool, Safe, ShareEntry} from "./types";

export type SafeStatus = "draft" | "outstanding" | "converted" | "cancelled";

export const SAFE_STATUS: Record<SafeStatus, string> = {
    draft: "Draft",
    outstanding: "Outstanding",
    converted: "Converted",
    cancelled: "Cancelled",
};

/** A SAFE's state at the end of a day (YYYY-MM-DD). */
export function safeStatus(s: Pick<Safe, "signed_on" | "ended_on" | "ended_as">, asOf: string): SafeStatus {
    if (!s.signed_on || s.signed_on > asOf) return "draft";
    return s.ended_on && s.ended_as && s.ended_on <= asOf ? s.ended_as : "outstanding";
}

/** What a post-money SAFE converts to before new money comes in, 0 to 1. Null for pre-money or uncapped. */
export function postMoneyShare(s: Pick<Safe, "amount" | "cap" | "cap_type">): number | null {
    return s.cap && s.cap_type === "post" ? s.amount / s.cap : null;
}

export interface FullyDiluted {
    /** Estimated conversion shares by SAFE id, rounded down. */
    safeShares: Record<string, number>;
    /** Outstanding SAFEs without a cap. What they convert into depends on the next round's price. */
    uncapped: Safe[];
    /** The pools without options already exercised, which are issued shares by now. */
    pool: number;
    /** Issued shares + option pool + estimated SAFE shares. */
    total: number;
}

/**
 * Everyone's stake if all outstanding SAFEs converted at their caps that day, before any new money.
 *
 * Base = issued shares + the whole option pool, less options already exercised.
 *   pre-money cap:   price = cap / base
 *   post-money cap:  price = cap / everything, SAFE shares included, so the SAFE gets exactly amount / cap
 * so  everything = (base + pre-money shares) / (1 − sum of post-money stakes).
 *
 * Discounts aren't used: they apply to the next round's price, which isn't known yet.
 * Null when the post-money stakes add up to 100% or more.
 */
export function fullyDiluted(table: CapTable, pools: OptionPool[], safes: Safe[], asOf: string, entries: ShareEntry[] = []): FullyDiluted | null {
    const reserved = pools.filter((p) => p.approved_on <= asOf).reduce((a, p) => a + p.reserved, 0);
    const exercised = entries.filter((e) => e.grant_id && !e.voided_at && e.occurred_on <= asOf).reduce((a, e) => a + e.shares, 0);
    const pool = Math.max(0, reserved - exercised);
    const base = table.total + pool;
    const live = safes.filter((s) => safeStatus(s, asOf) === "outstanding");
    const capped = live.filter((s) => s.cap);
    const post = capped.reduce((a, s) => a + (postMoneyShare(s) ?? 0), 0);
    if (post >= 1) return null;
    const preShares = (s: Safe) => (s.cap_type === "pre" ? (s.amount * base) / s.cap! : 0);
    const everything = (base + capped.reduce((a, s) => a + preShares(s), 0)) / (1 - post);

    const safeShares: Record<string, number> = {};
    for (const s of capped) {
        const exact = s.cap_type === "pre" ? preShares(s) : (s.amount / s.cap!) * everything;
        // The tiny allowance keeps a whole number whole (99.9999999999 is 100).
        safeShares[s.id] = Math.floor(exact + 1e-6);
    }
    return {
        safeShares, pool, uncapped: live.filter((s) => !s.cap),
        total: base + Object.values(safeShares).reduce((a, n) => a + n, 0),
    };
}

/** Outstanding SAFE money per currency, largest first. */
export function safeTotals(safes: Safe[], asOf: string): {currency: string; amount: number}[] {
    const by = new Map<string, number>();
    for (const s of safes) if (safeStatus(s, asOf) === "outstanding") by.set(s.currency, (by.get(s.currency) ?? 0) + s.amount);
    return [...by].map(([currency, amount]) => ({currency, amount})).sort((a, b) => b.amount - a.amount);
}
