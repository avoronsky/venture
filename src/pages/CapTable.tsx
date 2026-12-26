import {useMemo, useState} from "react";
import {Download, Layers, PieChart, Plus, RefreshCw, UserPlus} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {EquityTabs} from "@/components/equity/EquityTabs";
import {ClassForm, EntryForm, HolderForm, PoolForm} from "@/components/equity/forms";
import {Segmented} from "@/components/updates/EmailFrame";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Skeleton} from "@/components/ui/skeleton";
import {Sheet, SheetContent} from "@/components/ui/sheet";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {useOrg} from "@/hooks/useOrg";
import {useMoney} from "@/hooks/useMoney";
import {useEquity, useEquityMutations} from "@/hooks/useEquity";
import {capTable, capTableCSV, ENTRY_KINDS, formatPercent, formatShares, HOLDER_KINDS} from "@/lib/equity";
import {grantPosition} from "@/lib/vesting";
import {fullyDiluted} from "@/lib/safes";
import {downloadCSV} from "@/lib/importExport";
import {todayISO} from "@/lib/pipeline";
import {cn} from "@/lib/utils";
import type {OptionPool, ShareEntry, Stakeholder} from "@/lib/types";

type Panel = {kind: "entry"} | {kind: "class"} | {kind: "holder"; holder?: Stakeholder} | {kind: "pool"; pool?: OptionPool};

/** Who holds shares, as of any day, and the ledger it's worked out from. Owners only. */
export default function CapTable() {
    const {org} = useOrg();
    const money = useMoney();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const {voidEntry} = useEquityMutations(org.id);
    const [date, setDate] = useState(todayISO());
    const [panel, setPanel] = useState<Panel | null>(null);
    const [voiding, setVoiding] = useState<ShareEntry | null>(null);
    const [view, setView] = useState<"issued" | "diluted">("issued");
    const asOf = date || todayISO();

    const table = useMemo(() => data && capTable(data.entries, data.holders, data.classes, asOf), [data, asOf]);
    const diluted = useMemo(() => {
        if (!data || !table) return null;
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
        return {...fd, rows, pools: data.pools.filter((p) => p.approved_on <= asOf).map((p) => ({pool: p, left: poolLeft.get(p.id) ?? 0})), safeTotal: rows.reduce((a, r) => a + r.safe, 0)};
    }, [data, table, asOf]);
    const names = useMemo(() => new Map(data?.holders.map((h) => [h.id, h.name])), [data]);
    const classNames = useMemo(() => new Map(data?.classes.map((c) => [c.id, c.name])), [data]);
    const usedHolders = useMemo(() => new Set([...(data?.entries.flatMap((e) => [e.from_id, e.to_id]) ?? []), ...(data?.safes.map((s) => s.stakeholder_id) ?? []), ...(data?.grants.map((g) => g.stakeholder_id) ?? [])]), [data]);
    const close = () => setPanel(null);
    const canRecord = Boolean(data?.classes.length && data.holders.length);

    const exportCSV = () => {
        if (!data || !table) return;
        if (view === "diluted") {
            if (!diluted) return;
            const pct = (n: number) => formatPercent(n / diluted.total);
            downloadCSV(`${org.name} fully diluted ${asOf}`, ["Holder", "Type", "Issued", "From SAFEs (estimate)", "Options", "Total", "% fully diluted"], [
                ...diluted.rows.map((r) => [r.holder.name, HOLDER_KINDS[r.holder.kind], r.issued, r.safe, r.options, r.total, pct(r.total)]),
                ...diluted.pools.map(({pool, left}) => [pool.name, "Not granted yet", 0, 0, left, left, pct(left)]),
                ["Total", "", table.total, diluted.safeTotal, diluted.pool, diluted.total, "100.00%"],
            ]);
            return;
        }
        const {header, rows} = capTableCSV(table, data.classes);
        downloadCSV(`${org.name} cap table ${asOf}`, header, rows);
    };

    return (
        <AppShell
            title="Cap table"
            description={<span>Who owns the company, worked out from the ledger below. Only owners can see this.</span>}
            actions={data && (
                <>
                    <Button variant="outline" onClick={() => setPanel({kind: "class"})}><Layers/>Add class</Button>
                    <Button variant="outline" onClick={() => setPanel({kind: "pool"})}><Plus/>Add option pool</Button>
                    <Button variant="outline" onClick={() => setPanel({kind: "holder"})}><UserPlus/>Add holder</Button>
                    {canRecord && <Button onClick={() => setPanel({kind: "entry"})}><Plus/>Record shares</Button>}
                </>
            )}
        >
            <EquityTabs/>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">The cap table didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending || !table ? (
                <Skeleton className="h-60 rounded-xl"/>
            ) : (
                <div className="flex flex-col gap-10">
                    {data.entries.length === 0 ? (
                        <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                            <PieChart className="h-8 w-8 text-muted-foreground"/>
                            <h2 className="text-2xl font-bold tracking-[-0.02em]">Set up your cap table</h2>
                            <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
                                <li className={cn(data.classes.length > 0 && "line-through")}>Add a share class, usually Common.</li>
                                <li className={cn(data.holders.length > 0 && "line-through")}>Add the holders, starting with the founders.</li>
                                <li>Record the shares each of them was issued.</li>
                            </ol>
                        </div>
                    ) : (
                        <section className="flex flex-col gap-4" aria-label="Holdings">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="as-of" className="text-xs text-muted-foreground">As of</Label>
                                    <Input id="as-of" type="date" className="w-44" value={date} onChange={(e) => setDate(e.target.value)}/>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <Segmented label="Shares to show" value={view} onChange={setView}
                                               options={[{value: "issued", label: "Issued"}, {value: "diluted", label: "Fully diluted"}]}/>
                                    <Button variant="outline" onClick={exportCSV} disabled={view === "issued" ? !table.rows.length : !diluted?.total}><Download/>Export</Button>
                                </div>
                            </div>
                            {view === "diluted" ? (
                                diluted ? <Diluted d={diluted} issued={table.total} onHolder={(holder) => setPanel({kind: "holder", holder})} onPool={(pool) => setPanel({kind: "pool", pool})}/>
                                    : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">The SAFEs add up to 100% or more of the company at their caps, so this can't be worked out. Check their amounts and caps.</p>
                            ) : table.rows.length === 0 ? (
                                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No shares were issued by this date.</p>
                            ) : (
                                <div className="rounded-lg border bg-card">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Holder</TableHead>
                                                {data.classes.length > 1 && data.classes.map((c) => <TableHead key={c.id} className="text-right">{c.name}</TableHead>)}
                                                <TableHead className="text-right">Shares</TableHead>
                                                <TableHead className="text-right">% of issued</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {table.rows.map((r) => (
                                                <TableRow key={r.holder.id}>
                                                    <TableCell>
                                                        <button type="button" className="text-left font-medium hover:underline" onClick={() => setPanel({kind: "holder", holder: r.holder})}>{r.holder.name}</button>
                                                        <span className="block text-xs text-muted-foreground">{HOLDER_KINDS[r.holder.kind]}</span>
                                                    </TableCell>
                                                    {data.classes.length > 1 && data.classes.map((c) => <TableCell key={c.id} className="tabular text-right">{r.byClass[c.id] ? formatShares(r.byClass[c.id]) : "–"}</TableCell>)}
                                                    <TableCell className="tabular text-right">{formatShares(r.shares)}</TableCell>
                                                    <TableCell className="tabular text-right">{formatPercent(r.ownership)}</TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="font-semibold">
                                                <TableCell>Total</TableCell>
                                                {data.classes.length > 1 && data.classes.map((c) => <TableCell key={c.id} className="tabular text-right">{formatShares(table.totalByClass[c.id] ?? 0)}</TableCell>)}
                                                <TableCell className="tabular text-right">{formatShares(table.total)}</TableCell>
                                                <TableCell className="tabular text-right">100.00%</TableCell>
                                            </TableRow>
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                            {view === "issued" && <p className="text-xs text-muted-foreground">
                                Share capital at nominal value: {money.symbol}{table.nominalCapital.toLocaleString("en-US", {minimumFractionDigits: 2})}
                                {" "}({data.classes.map((c) => `${c.name} ${money.symbol}${c.nominal_value}`).join(", ")} per share).
                            </p>}
                        </section>
                    )}

                    <HoldersWithoutShares holders={data.holders.filter((h) => !(view === "diluted" && diluted ? diluted.rows : table.rows).some((r) => r.holder.id === h.id))}
                                          onOpen={(holder) => setPanel({kind: "holder", holder})}/>

                    {data.entries.length > 0 && (
                        <section className="flex flex-col gap-3" aria-labelledby="ledger">
                            <h2 id="ledger" className="text-lg font-semibold">Ledger</h2>
                            <ul className="flex flex-col divide-y rounded-lg border bg-card">
                                {[...data.entries].reverse().map((e) => (
                                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                                        <div className="min-w-0">
                                            <p className={cn("text-sm", e.voided_at && "text-muted-foreground line-through")}>
                                                <span className="font-medium">{e.grant_id ? "Exercise" : ENTRY_KINDS[e.kind]} {formatShares(e.shares)} {classNames.get(e.class_id)}</span>
                                                {" · "}{[e.from_id, e.to_id].filter(Boolean).map((id) => names.get(id!)).join(" → ")}
                                                {e.price_per_share != null && ` · ${money.symbol}${e.price_per_share} per share`}
                                            </p>
                                            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                                                {[e.occurred_on, e.note, e.author_email && `recorded by ${e.author_email}`, e.voided_at && `voided by ${e.voided_by ?? "unknown"}`].filter(Boolean).join(" · ")}
                                            </p>
                                        </div>
                                        {!e.voided_at && <Button variant="ghost" size="sm" onClick={() => setVoiding(e)}>Void</Button>}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </div>
            )}

            <Sheet open={Boolean(panel)} onOpenChange={(o) => !o && close()}>
                <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
                    {panel?.kind === "entry" && data && <EntryForm holders={data.holders} classes={data.classes} entries={data.entries} onDone={close}/>}
                    {panel?.kind === "class" && <ClassForm first={!data?.classes.length} onDone={close}/>}
                    {panel?.kind === "holder" && <HolderForm holder={panel.holder} inUse={usedHolders.has(panel.holder?.id ?? "")} onDone={close}/>}
                    {panel?.kind === "pool" && <PoolForm pool={panel.pool} onDone={close}/>}
                </SheetContent>
            </Sheet>

            <AlertDialog open={Boolean(voiding)} onOpenChange={(o) => !o && setVoiding(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Void this entry?</AlertDialogTitle>
                        <AlertDialogDescription>
                            It stops counting toward the cap table on every date and stays in the ledger, crossed out. You can't undo this, but you can record it again.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep</AlertDialogCancel>
                        <AlertDialogAction onClick={() => voiding && voidEntry.mutate(voiding.id)}>Void entry</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppShell>
    );
}

interface DilutedView {
    rows: {holder: Stakeholder; issued: number; safe: number; options: number; total: number}[];
    pools: {pool: OptionPool; left: number}[];
    pool: number;
    safeTotal: number;
    total: number;
    uncapped: unknown[];
}

function Diluted({d, issued, onHolder, onPool}: {d: DilutedView; issued: number; onHolder: (h: Stakeholder) => void; onPool: (p: OptionPool) => void}) {
    const n = (v: number) => (v ? formatShares(v) : "–");
    const row = (key: string, name: string, kind: string, open: () => void, values: [number, number, number], total: number) => (
        <TableRow key={key}>
            <TableCell>
                <button type="button" className="text-left font-medium hover:underline" onClick={open}>{name}</button>
                <span className="block text-xs text-muted-foreground">{kind}</span>
            </TableCell>
            {values.map((v, i) => <TableCell key={i} className="tabular text-right">{n(v)}</TableCell>)}
            <TableCell className="tabular text-right">{formatShares(total)}</TableCell>
            <TableCell className="tabular text-right">{formatPercent(total / d.total)}</TableCell>
        </TableRow>
    );
    return (
        <>
            <div className="rounded-lg border bg-card">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Holder</TableHead>
                            <TableHead className="text-right">Issued</TableHead>
                            <TableHead className="text-right">SAFEs (est.)</TableHead>
                            <TableHead className="text-right">Options</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                            <TableHead className="text-right">%</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {d.rows.map((r) => row(r.holder.id, r.holder.name, HOLDER_KINDS[r.holder.kind], () => onHolder(r.holder), [r.issued, r.safe, r.options], r.total))}
                        {d.pools.map(({pool, left}) => row(pool.id, pool.name, "Not granted yet", () => onPool(pool), [0, 0, left], left))}
                        <TableRow className="font-semibold">
                            <TableCell>Total</TableCell>
                            {[issued, d.safeTotal, d.pool].map((v, i) => <TableCell key={i} className="tabular text-right">{n(v)}</TableCell>)}
                            <TableCell className="tabular text-right">{formatShares(d.total)}</TableCell>
                            <TableCell className="tabular text-right">{d.total ? "100.00%" : "–"}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </div>
            <p className="text-xs text-muted-foreground">
                An estimate: every outstanding SAFE converts at its cap, before any new money. If a SAFE's discount gives a lower price in the next round, it gets more shares.
                {d.uncapped.length > 0 && ` ${d.uncapped.length} uncapped ${d.uncapped.length === 1 ? "SAFE isn't" : "SAFEs aren't"} included.`}
            </p>
        </>
    );
}

function HoldersWithoutShares({holders, onOpen}: {holders: Stakeholder[]; onOpen: (h: Stakeholder) => void}) {
    if (!holders.length) return null;
    return (
        <section className="flex flex-col gap-3" aria-labelledby="no-shares">
            <h2 id="no-shares" className="text-lg font-semibold">Holders without shares on this date</h2>
            <ul className="flex flex-wrap gap-2">
                {holders.map((h) => (
                    <li key={h.id}><Button variant="outline" size="sm" onClick={() => onOpen(h)}>{h.name}
                        <span className="text-muted-foreground">{HOLDER_KINDS[h.kind]}</span></Button></li>
                ))}
            </ul>
        </section>
    );
}
