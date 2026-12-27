// Pure: who holds what on a fully diluted basis. No app imports so it can be unit-tested with plain Node.
import type {CapTable} from "./equity";
import {fullyDiluted, type FullyDiluted} from "./safes.ts";
import type {OptionGrant, OptionPool, Safe, ShareEntry, Stakeholder, VestingAdjustment} from "./types";
import {grantPosition} from "./vesting.ts";

export interface HoldingsData {
    holders: Stakeholder[];
    entries: ShareEntry[];
    safes: Safe[];
    pools: OptionPool[];
    grants: OptionGrant[];
    adjustments: VestingAdjustment[];
}

export interface DilutedRow {
    holder: Stakeholder;
    issued: number;
    /** Estimated, from SAFEs. */
    safe: number;
    /** Granted and not exercised yet. */
    options: number;
    total: number;
}

export interface DilutedView extends FullyDiluted {
    rows: DilutedRow[];
    /** Each pool with what isn't granted yet; drafts count as not granted. */
    pools: {pool: OptionPool; left: number}[];
    safeTotal: number;
}

/** Null when the SAFEs add up to 100% or more at their caps. */
export function dilutedView(data: HoldingsData, table: CapTable, asOf: string): DilutedView | null {
    const fd = fullyDiluted(table, data.pools, data.safes, asOf, data.entries);
    if (!fd) return null;
    const issued = new Map(table.rows.map((r) => [r.holder.id, r.shares]));
    const safes = new Map<string, number>();
    for (const s of data.safes) if (fd.safeShares[s.id]) safes.set(s.stakeholder_id, (safes.get(s.stakeholder_id) ?? 0) + fd.safeShares[s.id]);
    const options = new Map<string, number>();
    const poolLeft = new Map(data.pools.map((p) => [p.id, p.reserved]));
    for (const g of data.grants) {
        const p = grantPosition(g, data.adjustments, data.entries, asOf);
        if (p.outstanding) options.set(g.stakeholder_id, (options.get(g.stakeholder_id) ?? 0) + p.outstanding);
        poolLeft.set(g.pool_id, (poolLeft.get(g.pool_id) ?? 0) - p.outstanding - p.exercised);
    }
    const rows = data.holders
        .map((holder) => ({holder, issued: issued.get(holder.id) ?? 0, safe: safes.get(holder.id) ?? 0, options: options.get(holder.id) ?? 0}))
        .map((r) => ({...r, total: r.issued + r.safe + r.options}))
        .filter((r) => r.total > 0)
        .sort((a, b) => b.total - a.total || a.holder.name.localeCompare(b.holder.name));
    return {
        ...fd, rows, safeTotal: rows.reduce((a, r) => a + r.safe, 0),
        pools: data.pools.filter((p) => p.approved_on <= asOf).map((p) => ({pool: p, left: poolLeft.get(p.id) ?? 0})),
    };
}
