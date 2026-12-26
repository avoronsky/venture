// Pure cap table maths. No app imports so it can be unit-tested with plain Node.
import type {ShareClass, ShareEntry, Stakeholder} from "./types";

export const HOLDER_KINDS = {
    founder: "Founder",
    investor: "Investor",
    employee: "Employee",
    advisor: "Advisor",
    other: "Other",
} as const;
export type HolderKind = keyof typeof HOLDER_KINDS;

export const ENTRY_KINDS = {
    issue: "Issue",
    transfer: "Transfer",
    cancel: "Cancel",
} as const;
export type EntryKind = keyof typeof ENTRY_KINDS;

export interface CapTableRow {
    holder: Stakeholder;
    /** Shares per class id; a class the holder has none of is absent. */
    byClass: Record<string, number>;
    shares: number;
    /** Part of all issued shares, 0 to 1. */
    ownership: number;
}

export interface CapTable {
    rows: CapTableRow[];
    totalByClass: Record<string, number>;
    total: number;
    /** Issued shares times each class's nominal value. */
    nominalCapital: number;
}

/** Issued shares per holder at the end of a day (YYYY-MM-DD). Voided and later entries don't count. */
export function capTable(entries: ShareEntry[], holders: Stakeholder[], classes: ShareClass[], asOf: string): CapTable {
    const held = new Map<string, Record<string, number>>();
    const add = (id: string | null, classId: string, n: number) => {
        if (!id) return;
        const h = held.get(id) ?? {};
        h[classId] = (h[classId] ?? 0) + n;
        held.set(id, h);
    };
    for (const e of entries) {
        if (e.voided_at || e.occurred_on > asOf) continue;
        add(e.to_id, e.class_id, e.shares);
        add(e.from_id, e.class_id, -e.shares);
    }

    const totalByClass: Record<string, number> = {};
    const rows: CapTableRow[] = [];
    for (const holder of holders) {
        const byClass = Object.fromEntries(Object.entries(held.get(holder.id) ?? {}).filter(([, n]) => n !== 0));
        const shares = Object.values(byClass).reduce((a, n) => a + n, 0);
        if (!shares) continue;
        for (const [id, n] of Object.entries(byClass)) totalByClass[id] = (totalByClass[id] ?? 0) + n;
        rows.push({holder, byClass, shares, ownership: 0});
    }
    const total = rows.reduce((a, r) => a + r.shares, 0);
    for (const r of rows) r.ownership = r.shares / total;
    rows.sort((a, b) => b.shares - a.shares || a.holder.name.localeCompare(b.holder.name));
    const nominalCapital = classes.reduce((a, c) => a + (totalByClass[c.id] ?? 0) * c.nominal_value, 0);
    return {rows, totalByClass, total, nominalCapital: Math.round(nominalCapital * 100) / 100};
}

/** "3,400", "1 000 000" or "3400" → 3400. Null unless it's a whole number above zero. */
export function parseShares(text: string): number | null {
    const s = text.trim();
    if (!/^\d+$|^\d{1,3}([,\s]\d{3})+$/.test(s)) return null;
    const n = Number(s.replace(/[,\s]/g, ""));
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function formatShares(n: number): string {
    return n.toLocaleString("en-US");
}

export function formatPercent(part: number): string {
    return `${(part * 100).toFixed(2)}%`;
}

export function capTableCSV(table: CapTable, classes: ShareClass[]): {header: string[]; rows: unknown[][]} {
    return {
        header: ["Holder", "Type", ...classes.map((c) => c.name), "Total shares", "% of issued"],
        rows: [
            ...table.rows.map((r) => [r.holder.name, HOLDER_KINDS[r.holder.kind], ...classes.map((c) => r.byClass[c.id] ?? 0), r.shares, formatPercent(r.ownership)]),
            ["Total", "", ...classes.map((c) => table.totalByClass[c.id] ?? 0), table.total, table.total ? "100.00%" : ""],
        ],
    };
}
