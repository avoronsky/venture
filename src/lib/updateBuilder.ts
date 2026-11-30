// The step-by-step investor update builder: what each step collects, how the answers become the email,
// and what carries over to next month's update. The same pre-seed monthly structure as the
// Claude skill in .claude/skills/investor-update. No app imports, so it can be unit-tested with plain Node.

export type ProductStatus = "done" | "on_track" | "slipped";
export type CommitmentStatus = "done" | "slipped" | "dropped" | "";

export interface Metric {
    id: string;
    label: string;
    /** As written: "$1.24M", "14 months", "12". */
    now: string;
    /** Last update's value, carried over. */
    previous: string;
    /** Written by hand; empty means work it out from now and previous. */
    change: string;
}

export interface Builder {
    version: 1;
    month: string;
    headline: string;
    oneLiner: string;
    highlights: {id: string; text: string}[];
    metrics: Metric[];
    product: {id: string; status: ProductStatus; text: string}[];
    market: {id: string; status: string; text: string}[];
    /** Last update's "Next month", to check off. */
    commitments: {id: string; text: string; status: CommitmentStatus; note: string}[];
    challenges: {id: string; what: string; action: string}[];
    next: {id: string; text: string}[];
    /** carried: still open from last update. resolved: leave it out; thanks, if any, is printed. */
    asks: {id: string; text: string; carried: boolean; resolved: boolean; thanks: string}[];
    signer: string;
    links: {id: string; label: string; url: string}[];
    /** The email was edited by hand in Review & polish; changing a step asks before rebuilding. */
    polished: boolean;
}

let seq = 0;
/** Short ids for list rows (React keys); not globally unique, only within one update. */
export const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

export const STANDARD_METRICS = ["Cash in bank", "Monthly net burn", "Runway", "Team (full-time)", "Round committed / target"];

export function monthLabel(d = new Date()): string {
    return d.toLocaleString("en-US", {month: "long", year: "numeric"});
}

export function emptyBuilder(today = new Date()): Builder {
    return {
        version: 1,
        month: monthLabel(today),
        headline: "",
        oneLiner: "",
        highlights: [],
        metrics: STANDARD_METRICS.map((label) => ({id: newId(), label, now: "", previous: "", change: ""})),
        product: [],
        market: [],
        commitments: [],
        challenges: [],
        next: [],
        asks: [],
        signer: "",
        links: [],
        polished: false,
    };
}

/** Next month's builder from this one: what's still true carries over, what was about this month starts empty. */
export function carryOver(prev: Builder, today = new Date()): Builder {
    return {
        ...emptyBuilder(today),
        oneLiner: prev.oneLiner,
        metrics: prev.metrics.map((m) => ({id: newId(), label: m.label, now: "", previous: m.now || m.previous, change: ""})),
        market: prev.market.map((m) => ({...m, id: newId()})),
        commitments: prev.next.filter((n) => n.text.trim()).map((n) => ({id: newId(), text: n.text, status: "", note: ""})),
        asks: prev.asks.filter((a) => !a.resolved && a.text.trim()).map((a) => ({id: newId(), text: a.text, carried: true, resolved: false, thanks: ""})),
        signer: prev.signer,
        links: prev.links.map((l) => ({...l, id: newId()})),
    };
}

/** Accepts what a stored builder might hold, filling anything missing; null if it isn't a builder. */
export function readBuilder(value: unknown): Builder | null {
    if (!value || typeof value !== "object" || (value as {version?: unknown}).version !== 1) return null;
    const v = value as Partial<Builder>;
    const base = emptyBuilder();
    const arr = <T, >(x: unknown, fallback: T[]): T[] => (Array.isArray(x) ? (x as T[]) : fallback);
    return {
        ...base,
        ...v,
        version: 1,
        highlights: arr(v.highlights, []),
        metrics: arr(v.metrics, base.metrics),
        product: arr(v.product, []),
        market: arr(v.market, []),
        commitments: arr(v.commitments, []),
        challenges: arr(v.challenges, []),
        next: arr(v.next, []),
        asks: arr(v.asks, []),
        links: arr(v.links, []),
        polished: Boolean(v.polished),
    };
}

/* ---------- numbers ---------- */

interface Amount {
    value: number;
    prefix: string;
    suffix: string;
}

const SCALE: Record<string, number> = {k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9};

/** "$1.24M" → 1240000 with prefix "$"; "14 months" → 14 with suffix "months"; null if it isn't one number. */
export function parseAmount(s: string): Amount | null {
    const m = s.trim().match(/^([^\d\-+.]*)([-+]?\d[\d,]*(?:\.\d+)?|[-+]?\.\d+)\s*([kKmMbB](?![a-zA-Z]))?\s*(.*)$/);
    if (!m) return null;
    const value = parseFloat(m[2].replace(/,/g, "")) * (m[3] ? SCALE[m[3]] : 1);
    if (!Number.isFinite(value)) return null;
    // "$0 / $0" and other compound values aren't a single number.
    if (/\d/.test(m[4])) return null;
    return {value, prefix: m[1].trim(), suffix: m[4].trim()};
}

function compact(n: number): string {
    const a = Math.abs(n);
    const fmt = (x: number, unit: string) => `${parseFloat(x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2))}${unit}`;
    if (a >= 1e9) return fmt(a / 1e9, "B");
    if (a >= 1e6) return fmt(a / 1e6, "M");
    if (a >= 1e4) return fmt(a / 1e3, "k");
    return fmt(a, "");
}

/** "▲ $120k", "▼ 2 months", "—" for no change, "new" with no previous value, "" when it can't be worked out. */
export function metricChange(m: Pick<Metric, "now" | "previous" | "change">): string {
    if (m.change.trim()) return m.change.trim();
    if (!m.now.trim()) return "";
    if (!m.previous.trim()) return "new";
    const a = parseAmount(m.now), b = parseAmount(m.previous);
    if (!a || !b || a.prefix !== b.prefix) return "";
    const d = a.value - b.value;
    if (d === 0) return "—";
    return `${d > 0 ? "▲" : "▼"} ${a.prefix}${compact(d)}${a.suffix ? ` ${a.suffix}` : ""}`;
}

/** Runway in months from cash and monthly burn, when both are plain amounts in the same currency. */
export function suggestedRunway(metrics: Metric[]): string | null {
    const find = (re: RegExp) => metrics.find((m) => re.test(m.label));
    const cash = find(/cash/i), burn = find(/burn/i);
    const a = cash && parseAmount(cash.now), b = burn && parseAmount(burn.now);
    if (!a || !b || a.prefix !== b.prefix || b.value <= 0) return null;
    const months = a.value / b.value;
    return `${months >= 10 ? Math.round(months) : Math.round(months * 10) / 10} months`;
}

/* ---------- the email ---------- */

const H2 = "margin:28px 0 8px;font-size:16px;line-height:1.3;color:#191c1a;";
const TD = "padding:8px 12px;border-bottom:1px solid #e4e6e1;";
const MUTED = "color:#6b706c;";

export function esc(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Personal fields like {{first_name|there}} pass through escaping unchanged, so the app still fills them in. */
const text = (s: string) => esc(s.trim()).replace(/\n+/g, "<br>");
const safeUrl = (u: string) => (/^(https?:\/\/|mailto:)/i.test(u.trim()) ? u.trim() : `https://${u.trim().replace(/^\/+/, "")}`);

const PRODUCT_LABEL: Record<ProductStatus, string> = {done: "Done", on_track: "On track", slipped: "Slipped"};
const COMMITMENT_MARK: Record<Exclude<CommitmentStatus, "">, string> = {done: "✓ Done", slipped: "↻ Slipped", dropped: "✕ Dropped"};

const section = (title: string, body: string) => `<h2 style="${H2}">${title}</h2>\n${body}\n`;
const list = (items: string[], tag: "ul" | "ol" = "ul") =>
    `<${tag} style="margin:0;padding-left:20px;">\n${items.map((i) => `<li style="margin:0 0 4px;">${i}</li>`).join("\n")}\n</${tag}>`;

export function subjectFor(orgName: string, b: Pick<Builder, "month">): string {
    return `${orgName} update · ${b.month.trim() || monthLabel()}`;
}

/** The email, from the builder's answers. Sections with nothing in them are left out. */
export function renderBuilder(b: Builder, orgName: string): string {
    const parts: string[] = [];
    parts.push(`<p style="margin:0 0 12px;">Hi {{first_name|there}},</p>`);
    if (b.headline.trim()) parts.push(`<p style="margin:0 0 16px;"><strong>TL;DR:</strong> ${text(b.headline)}</p>`);
    if (b.oneLiner.trim()) parts.push(`<p style="margin:0 0 20px;font-size:13px;${MUTED}">${text(b.oneLiner)}</p>`);

    const highlights = b.highlights.filter((h) => h.text.trim());
    if (highlights.length) parts.push(section("Highlights", list(highlights.map((h) => text(h.text)))));

    const metrics = b.metrics.filter((m) => m.label.trim() && m.now.trim());
    if (metrics.length) {
        const row = (c: [string, string, string], head = false) =>
            `<tr><td style="${TD}${head ? MUTED : ""}">${c[0]}</td><td style="${TD}text-align:right;${head ? MUTED : "font-weight:600;"}">${c[1]}</td><td style="${TD}text-align:right;${head ? MUTED : ""}">${c[2]}</td></tr>`;
        parts.push(section("Numbers", `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px;">
${row(["Metric", "Now", "Change"], true)}
${metrics.map((m) => row([text(m.label), text(m.now), text(metricChange(m) || "")])).join("\n")}
</table>`));
    }

    const product = b.product.filter((p) => p.text.trim());
    if (product.length) parts.push(section("Product &amp; technology", list(product.map((p) => `<strong>${PRODUCT_LABEL[p.status]}:</strong> ${text(p.text)}`))));

    const market = b.market.filter((m) => m.text.trim());
    if (market.length) parts.push(section("Market &amp; end users", list(market.map((m) => (m.status.trim() ? `<strong>${text(m.status)}:</strong> ` : "") + text(m.text)))));

    const commitments = b.commitments.filter((c) => c.text.trim());
    if (commitments.length) {
        parts.push(section("Last month's commitments", list(commitments.map((c) => {
            const mark = c.status ? `<strong>${COMMITMENT_MARK[c.status]}:</strong> ` : "";
            return mark + text(c.text) + (c.note.trim() ? ` <span style="${MUTED}">(${text(c.note)})</span>` : "");
        }))));
    }

    const challenges = b.challenges.filter((c) => c.what.trim());
    if (challenges.length) {
        parts.push(section("Challenges", list(challenges.map((c) =>
            `<strong>${text(c.what)}</strong>${c.action.trim() ? ` ${text(c.action)}` : ""}`))));
    }

    const next = b.next.filter((n) => n.text.trim());
    if (next.length) parts.push(section("Next month", list(next.map((n) => text(n.text)))));

    const asks = b.asks.filter((a) => a.text.trim() && !a.resolved);
    const thanks = b.asks.filter((a) => a.resolved && a.thanks.trim());
    if (asks.length || thanks.length) {
        let body = asks.length ? list(asks.map((a) => text(a.text) + (a.carried ? ` <span style="${MUTED}">(still open)</span>` : "")), "ol") : "";
        if (thanks.length) body += `\n<p style="margin:12px 0 0;">${thanks.map((t) => `Thank you ${text(t.thanks)}.`).join(" ")}</p>`;
        parts.push(section("How you can help", body));
    }

    parts.push(`<p style="margin:28px 0 0;">Thank you for your support,</p>`);
    parts.push(`<p style="margin:0;">${text(b.signer) || `The ${esc(orgName)} team`}</p>`);
    const links = b.links.filter((l) => l.label.trim() && l.url.trim());
    if (links.length) {
        parts.push(`<p style="margin:24px 0 0;font-size:13px;${MUTED}">${links.map((l) =>
            `<a href="${esc(safeUrl(l.url))}" style="color:#2b302c;">${text(l.label)}</a>`).join(" · ")}</p>`);
    }

    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:620px;margin:0 auto;padding:24px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#2b302c;">
${parts.join("\n")}
</div>
</body>
</html>
`;
}

/* ---------- steps and how complete they are ---------- */

export type StepId = "basics" | "highlights" | "numbers" | "product" | "market" | "commitments" | "challenges" | "next" | "asks" | "signoff" | "review";
export type StepState = "empty" | "partial" | "done" | "optional";

export interface StepInfo {
    id: StepId;
    title: string;
    /** What to put here, in one line. */
    hint: string;
    /** The target, shown next to the title ("2–4"). */
    target?: string;
}

export const STEPS: StepInfo[] = [
    {id: "basics", title: "Basics", hint: "The month, the one thing that mattered most, and what the company does."},
    {id: "highlights", title: "Highlights", target: "2–4", hint: "This month's wins, framed as outcomes: what changed because of them."},
    {id: "numbers", title: "Numbers", hint: "Cash, burn, runway, team and the round. Last update's values are carried over, so the change is worked out for you."},
    {id: "product", title: "Product & technology", target: "1–4", hint: "Milestones against the plan, each marked done, on track or slipped."},
    {id: "market", title: "Market & end users", target: "0–5", hint: "Conversations, demos, trials, LOIs, programs and grants, each with its status. Name organizations only if they're OK with it."},
    {id: "commitments", title: "Last month's commitments", hint: "What you said you'd do last month: done, slipped (why) or dropped."},
    {id: "challenges", title: "Challenges", target: "1–3", hint: "What's harder than expected, said plainly, and what you're doing about it."},
    {id: "next", title: "Next month", target: "2–4", hint: "Concrete things you'll do. They come back as commitments in the next update."},
    {id: "asks", title: "How investors can help", target: "1–3", hint: "Specific asks: an intro to a kind of person, a hire, feedback on something, a decision you're weighing."},
    {id: "signoff", title: "Sign-off & links", hint: "Who signs it, and the links at the bottom: deck, website, LinkedIn."},
    {id: "review", title: "Review & polish", hint: "Read it as an investor will, fix anything by hand, then copy or send it."},
];

const count = (xs: {text?: string; what?: string}[]) => xs.filter((x) => (x.text ?? x.what ?? "").trim()).length;

export function stepState(b: Builder, id: StepId): StepState {
    switch (id) {
        case "basics":
            return b.headline.trim() && b.oneLiner.trim() && b.month.trim() ? "done" : b.headline.trim() || b.oneLiner.trim() ? "partial" : "empty";
        case "highlights": {
            const n = count(b.highlights);
            return n >= 2 ? "done" : n ? "partial" : "empty";
        }
        case "numbers": {
            const filled = b.metrics.filter((m) => m.label.trim() && m.now.trim()).length;
            return filled && filled === b.metrics.filter((m) => m.label.trim()).length ? "done" : filled ? "partial" : "empty";
        }
        case "product":
            return count(b.product) ? "done" : "empty";
        case "market":
            return count(b.market) ? "done" : "optional";
        case "commitments":
            if (!b.commitments.length) return "optional";
            return b.commitments.every((c) => c.status) ? "done" : "partial";
        case "challenges":
            return count(b.challenges) ? "done" : "empty";
        case "next": {
            const n = count(b.next);
            return n >= 2 ? "done" : n ? "partial" : "empty";
        }
        case "asks":
            return b.asks.some((a) => a.text.trim() && !a.resolved) ? "done" : "empty";
        case "signoff":
            return b.signer.trim() ? "done" : "partial";
        case "review":
            return "optional";
    }
}

/** What's still missing, as short sentences for the review step. */
export function missingItems(b: Builder): string[] {
    const out: string[] = [];
    if (!b.headline.trim()) out.push("No TL;DR yet (Basics).");
    if (!b.oneLiner.trim()) out.push("No company one-liner, so a forwarded email won't explain what you do (Basics).");
    if (count(b.highlights) < 2) out.push("Fewer than 2 highlights.");
    const emptyMetrics = b.metrics.filter((m) => m.label.trim() && !m.now.trim()).map((m) => m.label);
    if (emptyMetrics.length) out.push(`No value for ${emptyMetrics.join(", ")} (Numbers).`);
    if (!count(b.product)) out.push("Nothing under Product & technology.");
    const unmarked = b.commitments.filter((c) => c.text.trim() && !c.status).length;
    if (unmarked) out.push(`${unmarked} of last month's commitments not marked done, slipped or dropped.`);
    if (!count(b.challenges)) out.push("No challenges. Investors trust updates that include the hard parts.");
    if (count(b.next) < 2) out.push("Fewer than 2 things for next month.");
    if (!b.asks.some((a) => a.text.trim() && !a.resolved)) out.push("No asks. Say how investors can help.");
    return out;
}
