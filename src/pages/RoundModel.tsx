import {type ReactNode, useEffect, useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {Calculator, Download, RefreshCw} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {EquityTabs} from "@/components/equity/EquityTabs";
import {Field} from "@/components/equity/forms";
import {Segmented} from "@/components/updates/EmailFrame";
import {Button} from "@/components/ui/button";
import {Checkbox} from "@/components/ui/checkbox";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Skeleton} from "@/components/ui/skeleton";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {useOrg} from "@/hooks/useOrg";
import {useMoney} from "@/hooks/useMoney";
import {type EquityData, useEquity} from "@/hooks/useEquity";
import {capTable, formatPercent, formatShares, HOLDER_KINDS} from "@/lib/equity";
import {type DilutedView, dilutedView} from "@/lib/holdings";
import {downloadCSV} from "@/lib/importExport";
import {currencySymbol, formatMoney, parseMoney, todayISO} from "@/lib/pipeline";
import {modelRound} from "@/lib/round";
import {safeStatus} from "@/lib/safes";
import {cn} from "@/lib/utils";

const PLANNED = "planned";

interface Inputs {
    valuation: string;
    basis: "pre" | "post";
    investment: string;
    pool: string;
    drafts: boolean;
    planned: string;
    plannedCap: string;
    plannedDiscount: string;
    /** Units of the organization's currency per unit of a SAFE's currency. */
    rates: Record<string, string>;
}
const EMPTY: Inputs = {valuation: "", basis: "pre", investment: "", pool: "", drafts: false, planned: "", plannedCap: "", plannedDiscount: "", rates: {}};

// Kept for this browser tab only, so switching pages doesn't lose the scenario.
const storageKey = (orgId: string) => `venture.round-model.${orgId}`;
function stored(orgId: string): Inputs {
    try {
        return {...EMPTY, ...JSON.parse(sessionStorage.getItem(storageKey(orgId)) ?? "{}")};
    } catch {
        return EMPTY;
    }
}

const decimal = (text: string) => (/^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : NaN);
const percent = (text: string, below: number) => {
    const n = text.trim() ? decimal(text) : 0;
    return n >= 0 && n < below ? n : null;
};

/** What a priced round would do to everyone's ownership. Changes nothing in the cap table. Owners only. */
export default function RoundModel() {
    const {org} = useOrg();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const today = todayISO();
    const now = useMemo(() => {
        if (!data) return null;
        const table = capTable(data.entries, data.holders, data.classes, today);
        return {table, view: dilutedView(data, table, today)};
    }, [data, today]);

    return (
        <AppShell title="Cap table" description={<span>Try out a new round. Nothing here changes your cap table, and only owners can see it.</span>}>
            <EquityTabs/>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">The cap table didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending || !now ? <Skeleton className="h-96 rounded-xl"/> : !now.table.total ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                    <Calculator className="h-8 w-8 text-muted-foreground"/>
                    <h2 className="text-2xl font-bold tracking-[-0.02em]">Record your shares first</h2>
                    <p className="text-muted-foreground">Add the founders' shares on the <Link className="underline" to={`/o/${org.id}/equity`}>Shares</Link> tab, then model a round here.</p>
                </div>
            ) : !now.view ? (
                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">The SAFEs add up to 100% or more of the company at their caps. Check their amounts and caps on the SAFEs tab.</p>
            ) : <Model key={org.id} data={data} issued={now.table.total} view={now.view} today={today}/>}
        </AppShell>
    );
}

function Model({data, issued, view, today}: {data: EquityData; issued: number; view: DilutedView; today: string}) {
    const {org} = useOrg();
    const money = useMoney();
    const [f, setF] = useState<Inputs>(() => stored(org.id));
    const set = (patch: Partial<Inputs>) => setF((old) => ({...old, ...patch}));
    useEffect(() => {
        try {
            sessionStorage.setItem(storageKey(org.id), JSON.stringify(f));
        } catch { /* storage unavailable */
        }
    }, [f, org.id]);

    const valuation = parseMoney(f.valuation), investment = parseMoney(f.investment);
    const preMoney = f.basis === "pre" ? valuation : valuation - investment;
    const target = percent(f.pool, 100);
    const planned = parseMoney(f.planned), plannedCap = parseMoney(f.plannedCap), plannedDiscount = percent(f.plannedDiscount, 100);
    const drafts = data.safes.filter((s) => safeStatus(s, today) === "draft");
    const safes = data.safes.filter((s) => safeStatus(s, today) === "outstanding" || (f.drafts && drafts.includes(s)));
    const currencies = [...new Set(safes.map((s) => s.currency))].filter((c) => c !== org.currency).sort();
    const rate = (c: string) => (c === org.currency ? 1 : decimal(f.rates[c] ?? ""));
    const errors = {
        valuation: f.valuation.trim() && !valuation ? "Use a number like 8M" : f.basis === "post" && valuation && investment >= valuation ? "Must be more than the investment" : undefined,
        investment: f.investment.trim() && !investment ? "Use a number like 2M" : undefined,
        pool: target == null ? "Use a number from 0 to 99" : undefined,
        planned: f.planned.trim() && !planned ? "Use a number like 250K" : undefined,
        plannedCap: f.plannedCap.trim() && !plannedCap ? "Use a number like 5M" : plannedCap && planned >= plannedCap ? "Must be more than the amount" : undefined,
        plannedDiscount: plannedDiscount == null ? "Use a number from 0 to 99" : undefined,
    };
    const ready = preMoney > 0 && investment > 0 && !Object.values(errors).some(Boolean) && currencies.every((c) => rate(c) > 0);

    const poolLeft = view.pools.reduce((a, p) => a + p.left, 0);
    const result = ready ? modelRound({
        issued, poolLeft, options: view.rows.reduce((a, r) => a + r.options, 0), preMoney, investment, poolTarget: (target ?? 0) / 100,
        safes: [
            ...safes.map((s) => ({id: s.id, amount: s.amount * rate(s.currency), cap: s.cap && s.cap * rate(s.currency), cap_type: s.cap_type, discount: s.discount})),
            ...(planned ? [{id: PLANNED, amount: planned, cap: plannedCap || null, cap_type: "post" as const, discount: plannedDiscount ?? 0}] : []),
        ],
    }) : null;

    const rows = result ? (() => {
        const before = new Map(view.rows.map((r) => [r.holder.id, r]));
        const converted = new Map<string, number>();
        for (const s of safes) converted.set(s.stakeholder_id, (converted.get(s.stakeholder_id) ?? 0) + result.safes[s.id].shares);
        const people = data.holders.map((h) => {
            const b = before.get(h.id);
            return {key: h.id, name: h.name, kind: HOLDER_KINDS[h.kind] as string, before: b?.total ?? 0, shares: (b?.issued ?? 0) + (b?.options ?? 0) + (converted.get(h.id) ?? 0)};
        }).filter((r) => r.before || r.shares).sort((a, b) => b.shares - a.shares || a.name.localeCompare(b.name));
        return [
            {key: "new", name: "New investors", kind: "This round", before: 0, shares: result.newShares},
            ...people,
            ...(planned ? [{key: PLANNED, name: "SAFEs still to raise", kind: "Planned", before: 0, shares: result.safes[PLANNED].shares}] : []),
            ...(poolLeft || result.poolAdded ? [{key: "pool", name: "Option pool", kind: "Not granted yet", before: poolLeft, shares: poolLeft + result.poolAdded}] : []),
        ];
    })() : [];
    const founders = new Set(data.holders.filter((h) => h.kind === "founder").map((h) => h.id));
    const part = (key: "before" | "shares", total: number) => rows.filter((r) => founders.has(r.key)).reduce((a, r) => a + r[key], 0) / total;
    const perShare = (n: number) => currencySymbol(org.currency) + n.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: n < 10 ? 4 : 2});
    const value = (shares: number) => formatMoney(Math.round(shares * (result?.price ?? 0)), org.currency);
    const nominal = Math.max(0, ...data.classes.map((c) => c.nominal_value));

    const exportCSV = () => {
        if (!result) return;
        downloadCSV(`${org.name} round model ${today}`, ["Holder", "Type", "% today (fully diluted)", "Shares after", "% after", `Value (${org.currency})`], [
            ...rows.map((r) => [r.name, r.kind, r.before ? formatPercent(r.before / view.total) : "", r.shares, formatPercent(r.shares / result.total), Math.round(r.shares * result.price)]),
            ["Total", "", "100.00%", result.total, "100.00%", Math.round(result.total * result.price)],
        ]);
    };

    const input = (id: string, key: "valuation" | "investment" | "pool" | "planned" | "plannedCap" | "plannedDiscount", placeholder: string) =>
        <Input id={id} inputMode="decimal" value={f[key]} placeholder={placeholder} onChange={(e) => set({[key]: e.target.value})}/>;

    return (
        <div className="flex flex-col gap-10">
            <section aria-label="The round" className="flex flex-col gap-5 rounded-lg border bg-card p-5">
                <div className="grid gap-5 sm:grid-cols-3">
                    <Field id="m-valuation" label={money.label(f.basis === "pre" ? "Pre-money valuation" : "Post-money valuation")} error={errors.valuation}
                           hint={valuation && investment && preMoney > 0 ? (f.basis === "pre" ? `${money.format(preMoney + investment)} post-money` : `${money.format(preMoney)} pre-money`) : undefined}>
                        {input("m-valuation", "valuation", "8M")}
                    </Field>
                    <Field id="m-investment" label={money.label("New investment")} error={errors.investment}>{input("m-investment", "investment", "2M")}</Field>
                    <Field id="m-pool" label="Free option pool after (%)" error={errors.pool} hint="Not granted yet. Empty for no top-up.">{input("m-pool", "pool", "10")}</Field>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <Segmented label="Valuation basis" value={f.basis} onChange={(basis) => set({basis})} options={[{value: "pre", label: "Pre-money"}, {value: "post", label: "Post-money"}]}/>
                    {drafts.length > 0 && (
                        <Label className="flex items-center font-normal"><Checkbox className="mr-2" checked={f.drafts} onCheckedChange={(v) => set({drafts: v === true})}/>
                            Include {drafts.length} draft {drafts.length === 1 ? "SAFE" : "SAFEs"}</Label>
                    )}
                </div>
                {currencies.length > 0 && (
                    <div className="grid gap-5 sm:grid-cols-3">
                        {currencies.map((c) => (
                            <Field key={c} id={`m-rate-${c}`} label={`1 ${c} in ${org.currency}`} hint="For SAFEs in this currency" error={f.rates[c]?.trim() && !(rate(c) > 0) ? "Use a number like 0.92" : undefined}>
                                <Input id={`m-rate-${c}`} inputMode="decimal" value={f.rates[c] ?? ""} onChange={(e) => set({rates: {...f.rates, [c]: e.target.value}})}/>
                            </Field>
                        ))}
                    </div>
                )}
                <details open={Boolean(planned) || undefined}>
                    <summary className="cursor-pointer text-sm font-medium">SAFEs still to raise before the round</summary>
                    <div className="mt-3 grid gap-5 sm:grid-cols-3">
                        <Field id="m-planned" label={money.label("Amount")} error={errors.planned}>{input("m-planned", "planned", "250K")}</Field>
                        <Field id="m-planned-cap" label={money.label("Post-money cap")} error={errors.plannedCap}>{input("m-planned-cap", "plannedCap", "Uncapped")}</Field>
                        <Field id="m-planned-discount" label="Discount (%)" error={errors.plannedDiscount}>{input("m-planned-discount", "plannedDiscount", "0")}</Field>
                    </div>
                </details>
            </section>

            {!ready ? (
                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    {currencies.length ? "Enter a valuation, an investment and the exchange rate" : "Enter a valuation and an investment"} to see the result.
                </p>
            ) : !result ? (
                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    This round doesn't work: the SAFEs and the option pool would take up the whole pre-money valuation. Try a higher valuation or a smaller pool.
                </p>
            ) : (
                <>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                        <Stat label="Founders after" value={formatPercent(part("shares", result.total))} note={`${formatPercent(part("before", view.total))} today`}/>
                        <Stat label="New investors" value={formatPercent(result.newShares / result.total)} note={`${formatShares(result.newShares)} shares`}/>
                        <Stat label="Price per share" value={perShare(result.price)} note={`${formatMoney(result.postMoney, org.currency)} post-money`}/>
                        <Stat label="Pool top-up" value={formatShares(result.poolAdded)} note={result.poolAdded ? "new shares" : "not needed"}/>
                    </dl>
                    {result.price < nominal && <p className="rounded-md border bg-card p-3 text-sm">The price is below the nominal value of {perShare(nominal)} per share. Check with your lawyer whether shares can be issued at this price.</p>}

                    <section aria-labelledby="after" className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="after" className="text-lg font-semibold">Ownership after the round</h2>
                            <Button variant="outline" size="sm" onClick={exportCSV}><Download/>Export</Button>
                        </div>
                        <div className="rounded-lg border bg-card">
                            <Table>
                                <TableHeader><TableRow>
                                    <TableHead>Holder</TableHead>
                                    <TableHead className="text-right">Today</TableHead>
                                    <TableHead className="text-right">After</TableHead>
                                    <TableHead className="text-right">Shares after</TableHead>
                                    <TableHead className="text-right">Value</TableHead>
                                </TableRow></TableHeader>
                                <TableBody>
                                    {rows.map((r) => (
                                        <TableRow key={r.key}>
                                            <TableCell><span className="font-medium">{r.name}</span><span className="block text-xs text-muted-foreground">{r.kind}</span></TableCell>
                                            <Num muted>{r.before ? formatPercent(r.before / view.total) : "–"}</Num>
                                            <Num>{formatPercent(r.shares / result.total)}</Num>
                                            <Num>{formatShares(r.shares)}</Num>
                                            <Num>{value(r.shares)}</Num>
                                        </TableRow>
                                    ))}
                                    <TableRow className="font-semibold">
                                        <TableCell>Total</TableCell><Num>100.00%</Num><Num>100.00%</Num><Num>{formatShares(result.total)}</Num><Num>{value(result.total)}</Num>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Today is fully diluted, with signed SAFEs at their caps. Value is at the round's price, before any exercise price or investor preferences.
                        </p>
                    </section>

                    {(safes.length > 0 || planned > 0) && (
                        <section aria-labelledby="conversion" className="flex flex-col gap-3">
                            <h2 id="conversion" className="text-lg font-semibold">How the SAFEs convert</h2>
                            <div className="rounded-lg border bg-card">
                                <Table>
                                    <TableHeader><TableRow>
                                        <TableHead>SAFE</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                        <TableHead className="text-right">Price</TableHead>
                                        <TableHead>Set by</TableHead>
                                        <TableHead className="text-right">Shares</TableHead>
                                        <TableHead className="text-right">Value</TableHead>
                                    </TableRow></TableHeader>
                                    <TableBody>
                                        {[...safes.map((s) => ({id: s.id, name: data.holders.find((h) => h.id === s.stakeholder_id)?.name, amount: s.amount, currency: s.currency, cap: s.cap, discount: s.discount})),
                                            ...(planned ? [{id: PLANNED, name: "Still to raise", amount: planned, currency: org.currency, cap: plannedCap, discount: plannedDiscount ?? 0}] : [])].map((s) => {
                                            const c = result.safes[s.id];
                                            return (
                                                <TableRow key={s.id}>
                                                    <TableCell className="font-medium">{s.name}</TableCell>
                                                    <Num>{formatMoney(s.amount, s.currency)}</Num>
                                                    <Num>{perShare(c.price)}</Num>
                                                    <TableCell className="whitespace-nowrap text-muted-foreground">{c.by === "cap" ? `${formatMoney(s.cap, s.currency)} cap` : c.by === "discount" ? `${s.discount}% discount` : "Round price"}</TableCell>
                                                    <Num>{formatShares(c.shares)}</Num>
                                                    <Num>{value(c.shares)}</Num>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Each SAFE converts at its cap price or the round price less its discount, whichever is lower. The pool top-up comes out of the pre-money valuation.
                                {safes.some((s) => s.pro_rata) && " Pro-rata rights aren't included: an investor who uses them buys part of the new shares."}
                                {safes.some((s) => s.mfn) && " MFN clauses aren't applied: if an investor can take better terms, change them on the SAFE first."}
                            </p>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}

function Stat({label, value, note}: {label: string; value: string; note: string}) {
    return (
        <div>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-bold tracking-[-0.02em]">{value}</dd>
            <dd className="text-xs text-muted-foreground">{note}</dd>
        </div>
    );
}

function Num({children, muted}: {children: ReactNode; muted?: boolean}) {
    return <TableCell className={cn("tabular text-right", muted && "text-muted-foreground")}>{children}</TableCell>;
}
