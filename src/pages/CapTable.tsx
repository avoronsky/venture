import {useMemo, useState} from "react";
import {Download, Layers, PieChart, Plus, RefreshCw, UserPlus} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {ClassForm, EntryForm, HolderForm} from "@/components/equity/forms";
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
import {downloadCSV} from "@/lib/importExport";
import {todayISO} from "@/lib/pipeline";
import {cn} from "@/lib/utils";
import type {ShareEntry, Stakeholder} from "@/lib/types";

type Panel = {kind: "entry"} | {kind: "class"} | {kind: "holder"; holder?: Stakeholder};

/** Who holds shares, as of any day, and the ledger it's worked out from. Owners only. */
export default function CapTable() {
    const {org} = useOrg();
    const money = useMoney();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const {voidEntry} = useEquityMutations(org.id);
    const [date, setDate] = useState(todayISO());
    const [panel, setPanel] = useState<Panel | null>(null);
    const [voiding, setVoiding] = useState<ShareEntry | null>(null);
    const asOf = date || todayISO();

    const table = useMemo(() => data && capTable(data.entries, data.holders, data.classes, asOf), [data, asOf]);
    const names = useMemo(() => new Map(data?.holders.map((h) => [h.id, h.name])), [data]);
    const classNames = useMemo(() => new Map(data?.classes.map((c) => [c.id, c.name])), [data]);
    const usedHolders = useMemo(() => new Set(data?.entries.flatMap((e) => [e.from_id, e.to_id])), [data]);
    const close = () => setPanel(null);
    const canRecord = Boolean(data?.classes.length && data.holders.length);

    const exportCSV = () => {
        if (!data || !table) return;
        const {header, rows} = capTableCSV(table, data.classes);
        downloadCSV(`${org.name} cap table ${asOf}`, header, rows);
    };

    return (
        <AppShell
            title="Cap table"
            description={<span>Issued shares, worked out from the ledger below. Only owners can see this.</span>}
            actions={data && (
                <>
                    <Button variant="outline" onClick={() => setPanel({kind: "class"})}><Layers/>Add class</Button>
                    <Button variant="outline" onClick={() => setPanel({kind: "holder"})}><UserPlus/>Add holder</Button>
                    {canRecord && <Button onClick={() => setPanel({kind: "entry"})}><Plus/>Record shares</Button>}
                </>
            )}
        >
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
                                <Button variant="outline" onClick={exportCSV} disabled={!table.rows.length}><Download/>Export</Button>
                            </div>
                            {table.rows.length === 0 ? (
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
                            <p className="text-xs text-muted-foreground">
                                Share capital at nominal value: {money.symbol}{table.nominalCapital.toLocaleString("en-US", {minimumFractionDigits: 2})}
                                {" "}({data.classes.map((c) => `${c.name} ${money.symbol}${c.nominal_value}`).join(", ")} per share).
                            </p>
                        </section>
                    )}

                    <HoldersWithoutShares holders={data.holders.filter((h) => !table.rows.some((r) => r.holder.id === h.id))}
                                          onOpen={(holder) => setPanel({kind: "holder", holder})}/>

                    {data.entries.length > 0 && (
                        <section className="flex flex-col gap-3" aria-labelledby="ledger">
                            <h2 id="ledger" className="text-lg font-semibold">Ledger</h2>
                            <ul className="flex flex-col divide-y rounded-lg border bg-card">
                                {[...data.entries].reverse().map((e) => (
                                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                                        <div className="min-w-0">
                                            <p className={cn("text-sm", e.voided_at && "text-muted-foreground line-through")}>
                                                <span className="font-medium">{ENTRY_KINDS[e.kind]} {formatShares(e.shares)} {classNames.get(e.class_id)}</span>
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
                    {panel?.kind === "holder" && <HolderForm holder={panel.holder} hasEntries={usedHolders.has(panel.holder?.id ?? "")} onDone={close}/>}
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
