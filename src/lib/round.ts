// Pure: models a priced round in which every SAFE converts. No app imports so it can be unit-tested with plain Node.

/** A SAFE's terms, with its money already in the round's currency. */
export interface RoundSafe {
    id: string;
    amount: number;
    cap: number | null;
    cap_type: "post" | "pre";
    /** Percent. */
    discount: number;
}

export interface RoundInput {
    /** Issued shares, options granted and not exercised, and the pool not granted yet. */
    issued: number;
    options: number;
    poolLeft: number;
    safes: RoundSafe[];
    preMoney: number;
    investment: number;
    /** Ungranted pool wanted after the round, as a part of the whole company (0 to 1). 0 = no top-up. */
    poolTarget: number;
}

export interface RoundResult {
    /** What new investors pay per share. */
    price: number;
    postMoney: number;
    safes: Record<string, {shares: number; price: number; by: "cap" | "discount" | "round"}>;
    poolAdded: number;
    newShares: number;
    total: number;
}

/**
 * The usual mechanics of a priced round:
 *
 *   everyone before    C = issued + options + pool + SAFE shares
 *   round price        P = pre-money ÷ (C + pool top-up), so the top-up dilutes everyone but the new investors
 *   a SAFE's price     the lowest of  P × (1 − discount)
 *                      and            post-money cap ÷ C   or   pre-money cap ÷ (C − SAFE shares)
 *   new shares         investment ÷ P
 *
 * These depend on each other. Starting from no SAFE shares and no top-up, every pass can only raise
 * them, so repeating it ends at the smallest solution, or grows without end when there is none.
 *
 * Null when there is none: the SAFEs and the pool would take up the whole pre-money valuation.
 */
export function modelRound(r: RoundInput): RoundResult | null {
    const base = r.issued + r.options + r.poolLeft;
    if (!(base > 0 && r.preMoney > 0 && r.investment >= 0 && r.poolTarget >= 0 && r.poolTarget < 1)) return null;
    const postMoney = r.preMoney + r.investment;
    // The pool target is a part of the whole post-round total, which is (C + top-up) × post ÷ pre.
    const k = (r.poolTarget * postMoney) / r.preMoney;
    if (k >= 1) return null;

    const topUp = (c: number) => Math.max(0, (k * c - r.poolLeft) / (1 - k));
    const convert = (s: RoundSafe, c: number, price: number) => {
        const discounted = price * (1 - s.discount / 100);
        const capped = s.cap ? s.cap / (s.cap_type === "post" ? c : base) : Infinity;
        return capped < discounted ? {price: capped, by: "cap" as const} : {price: discounted, by: s.discount > 0 ? "discount" as const : "round" as const};
    };

    let c = base, price = 0, settled = false;
    for (let i = 0; i < 100_000 && !settled; i++) {
        price = r.preMoney / (c + topUp(c));
        const next = base + r.safes.reduce((a, s) => a + s.amount / convert(s, c, price).price, 0);
        if (!(next < base * 1e9)) return null;
        settled = Math.abs(next - c) <= c * 1e-13;
        c = next;
    }
    if (!settled) return null;
    price = r.preMoney / (c + topUp(c));

    // Whole shares: rounded down for investors, up for the pool. The allowance keeps whole numbers whole.
    const floor = (n: number) => Math.floor(n + 1e-6);
    const safes: RoundResult["safes"] = {};
    for (const s of r.safes) {
        const p = convert(s, c, price);
        safes[s.id] = {...p, shares: floor(s.amount / p.price)};
    }
    const poolAdded = Math.max(0, Math.ceil(topUp(c) - 1e-6));
    const newShares = floor(r.investment / price);
    return {
        price, postMoney, safes, poolAdded, newShares,
        total: base + poolAdded + newShares + Object.values(safes).reduce((a, s) => a + s.shares, 0),
    };
}
