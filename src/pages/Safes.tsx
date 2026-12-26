import {useMemo, useState} from "react";
import {useSearchParams} from "react-router-dom";
import {FileSignature, Plus, RefreshCw} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {EquityTabs} from "@/components/equity/EquityTabs";
import {SafeForm} from "@/components/equity/SafeForm";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Skeleton} from "@/components/ui/skeleton";
import {Sheet, SheetContent} from "@/components/ui/sheet";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {useOrg} from "@/hooks/useOrg";
import {useEquity, useWonInvestors} from "@/hooks/useEquity";
import {capTable, formatPercent, formatShares} from "@/lib/equity";
import {currencySymbol, formatMoney, todayISO} from "@/lib/pipeline";
import {fullyDiluted, SAFE_STATUS, safeStatus, safeTotals} from "@/lib/safes";

/** Every SAFE, with what it would convert into today. Owners only. */
export default function Safes() {
    const {org} = useOrg();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const investorsQ = useWonInvestors(org.id, true);
    // ?investor=<id> opens the form for a pipeline investor.
    const [params, setParams] = useSearchParams();
    const investorId = params.get("investor");
    const [panel, setPanel] = useState<string | null>(null); // a SAFE's id, or "new"
    const today = todayISO();
    const close = () => {
        setPanel(null);
        if (investorId) setParams({}, {replace: true});
    };

    const fd = useMemo(() => data && fullyDiluted(capTable(data.entries, data.holders, data.classes, today), data.pools, data.safes, today, data.entries), [data, today]);
    const names = useMemo(() => new Map(data?.holders.map((h) => [h.id, h.name])), [data]);
    const totals = data ? safeTotals(data.safes, today) : [];
    const open = Boolean(panel || investorId);

    return (
        <AppShell title="Cap table" description={<span>SAFEs become shares when they convert. Only owners can see this.</span>}
                  actions={data && <Button onClick={() => setPanel("new")}><Plus/>Add SAFE</Button>}>
            <EquityTabs/>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">SAFEs didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending ? <Skeleton className="h-60 rounded-xl"/> : data.safes.length === 0 ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                    <FileSignature className="h-8 w-8 text-muted-foreground"/>
                    <h2 className="text-2xl font-bold tracking-[-0.02em]">No SAFEs yet</h2>
                    <p className="max-w-lg text-muted-foreground">Add one here, or open an investor that committed or closed in your pipeline and choose Add SAFE.</p>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <p><span className="text-2xl font-bold tracking-[-0.02em]">{totals.map((t) => currencySymbol(t.currency) + t.amount.toLocaleString("en-US")).join(" + ") || "Nothing"}</span>
                        <span className="text-muted-foreground"> outstanding</span></p>
                    <div className="rounded-lg border bg-card">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Investor</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                    <TableHead>Terms</TableHead>
                                    <TableHead className="text-right">Shares (est.)</TableHead>
                                    <TableHead className="text-right">% (est.)</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.safes.map((s) => {
                                    const status = safeStatus(s, today);
                                    const shares = fd?.safeShares[s.id];
                                    const terms = [
                                        s.cap ? `${formatMoney(s.cap, s.currency)} ${s.cap_type}-money cap` : "Uncapped",
                                        s.discount && `${s.discount}% discount`, s.mfn && "MFN", s.pro_rata && "pro-rata",
                                    ].filter(Boolean).join(", ");
                                    return (
                                        <TableRow key={s.id}>
                                            <TableCell>
                                                <button type="button" className="text-left font-medium hover:underline" onClick={() => setPanel(s.id)}>{names.get(s.stakeholder_id)}</button>
                                                <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                                                    <Badge variant={status === "outstanding" ? "secondary" : "outline"}>{SAFE_STATUS[status]}</Badge>
                                                    {status === "converted" || status === "cancelled" ? s.ended_on : s.signed_on}
                                                </span>
                                            </TableCell>
                                            <TableCell className="tabular text-right">{currencySymbol(s.currency)}{s.amount.toLocaleString("en-US")}</TableCell>
                                            <TableCell className="min-w-48 text-muted-foreground">{terms}</TableCell>
                                            <TableCell className="tabular text-right">{shares != null ? formatShares(shares) : "–"}</TableCell>
                                            <TableCell className="tabular text-right">{shares != null && fd ? formatPercent(shares / fd.total) : "–"}</TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {fd ? "Estimates assume every outstanding SAFE converts at its cap today, before any new money. If a discount gives a lower price in the next round, the SAFE gets more shares."
                            : "The SAFEs add up to 100% or more of the company at their caps, so their shares can't be worked out. Check the amounts and caps."}
                        {data.pools.length === 0 && " If you have an option pool, add it on the Shares tab: SAFE conversion counts it."}
                    </p>
                </div>
            )}

            <Sheet open={open} onOpenChange={(o) => !o && close()}>
                <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
                    {open && data && !investorsQ.isPending && (
                        <SafeForm key={panel ?? investorId} safe={data.safes.find((s) => s.id === panel)} holders={data.holders}
                                  investors={investorsQ.data ?? []} investorId={panel ? null : investorId} onDone={close}/>
                    )}
                </SheetContent>
            </Sheet>
        </AppShell>
    );
}
