import {useState} from "react";
import {Link} from "react-router-dom";
import {Award, Plus, RefreshCw} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {EquityTabs} from "@/components/equity/EquityTabs";
import {PoolForm} from "@/components/equity/forms";
import {GrantForm} from "@/components/equity/GrantForm";
import {GrantPanel} from "@/components/equity/GrantPanel";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Skeleton} from "@/components/ui/skeleton";
import {Sheet, SheetContent} from "@/components/ui/sheet";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {useOrg} from "@/hooks/useOrg";
import {useEquity} from "@/hooks/useEquity";
import {formatShares, HOLDER_KINDS} from "@/lib/equity";
import {todayISO} from "@/lib/pipeline";
import {GRANT_STATUS, grantPosition, poolUse, vestingSchedule} from "@/lib/vesting";
import {cn} from "@/lib/utils";

type Panel = {kind: "new"} | {kind: "grant"; id: string} | {kind: "pool"; id?: string};

/** Option pools and everyone's grants. Owners only. */
export default function Options() {
    const {org} = useOrg();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const [panel, setPanel] = useState<Panel | null>(null);
    const today = todayISO();
    const close = () => setPanel(null);
    const canGrant = Boolean(data?.pools.length && data.classes.length && data.holders.length);
    const selected = panel?.kind === "grant" ? data?.grants.find((g) => g.id === panel.id) : undefined;

    return (
        <AppShell title="Cap table" description={<span>Option grants and their vesting. Each person sees only their own signed grants.</span>}
                  actions={data && (
                      <>
                          <Button variant="outline" onClick={() => setPanel({kind: "pool"})}><Plus/>Add option pool</Button>
                          {canGrant && <Button onClick={() => setPanel({kind: "new"})}><Plus/>Add grant</Button>}
                      </>
                  )}>
            <EquityTabs/>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">Options didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending ? <Skeleton className="h-60 rounded-xl"/> : (
                <div className="flex flex-col gap-8">
                    {data.pools.map((pool) => {
                        const inPool = data.grants.filter((g) => g.pool_id === pool.id);
                        const sum = {granted: 0, exercised: 0, drafts: 0, used: 0};
                        for (const g of inPool) {
                            const p = grantPosition(g, data.adjustments, data.entries, today);
                            sum.granted += p.outstanding;
                            sum.exercised += p.exercised;
                            if (p.status === "draft") sum.drafts += g.options;
                            sum.used += poolUse(g, data.entries, today);
                        }
                        return (
                            <section key={pool.id} aria-label={pool.name} className="flex flex-col gap-3 rounded-lg border bg-card p-5">
                                <div className="flex items-center justify-between gap-3">
                                    <h2 className="font-semibold">{pool.name}</h2>
                                    <Button variant="ghost" size="sm" onClick={() => setPanel({kind: "pool", id: pool.id})}>Edit</Button>
                                </div>
                                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                                    {([["Reserved", pool.reserved], ["Granted", sum.granted], ["Exercised", sum.exercised], ["In drafts", sum.drafts], ["Available", pool.reserved - sum.used]] as const).map(([label, n]) => (
                                        <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-bold tracking-[-0.02em]">{formatShares(n)}</dd></div>
                                    ))}
                                </dl>
                            </section>
                        );
                    })}

                    {data.grants.length === 0 ? (
                        <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                            <Award className="h-8 w-8 text-muted-foreground"/>
                            <h2 className="text-2xl font-bold tracking-[-0.02em]">No grants yet</h2>
                            {canGrant ? <p className="text-muted-foreground">Add a grant for each person. Keep it as a draft until the agreement is signed.</p> : (
                                <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
                                    <li className={cn(data.classes.length > 0 && "line-through")}>Add a share class on the <Link className="underline" to={`/o/${org.id}/equity`}>Shares</Link> tab.</li>
                                    <li className={cn(data.holders.length > 0 && "line-through")}>Add each person there as a holder.</li>
                                    <li className={cn(data.pools.length > 0 && "line-through")}>Add the option pool.</li>
                                </ol>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-lg border bg-card">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Person</TableHead>
                                        <TableHead className="text-right">Options</TableHead>
                                        <TableHead className="text-right">Vested</TableHead>
                                        <TableHead className="text-right">Exercised</TableHead>
                                        <TableHead>Next vesting</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.grants.map((g) => {
                                        const p = grantPosition(g, data.adjustments, data.entries, today);
                                        const holder = data.holders.find((h) => h.id === g.stakeholder_id);
                                        const next = p.status === "vesting" ? vestingSchedule(g, data.adjustments).find((e) => e.on > today) : undefined;
                                        return (
                                            <TableRow key={g.id}>
                                                <TableCell>
                                                    <button type="button" className="text-left font-medium hover:underline" onClick={() => setPanel({kind: "grant", id: g.id})}>{holder?.name}</button>
                                                    <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                                                        <Badge variant={p.status === "vesting" || p.status === "vested" ? "secondary" : "outline"}>{GRANT_STATUS[p.status]}</Badge>
                                                        {holder && HOLDER_KINDS[holder.kind]}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="tabular text-right">{formatShares(g.options)}</TableCell>
                                                <TableCell className="tabular text-right">{p.vested ? formatShares(p.vested) : "–"}</TableCell>
                                                <TableCell className="tabular text-right">{p.exercised ? formatShares(p.exercised) : "–"}</TableCell>
                                                <TableCell className="text-muted-foreground">{next ? `${formatShares(next.options)} on ${next.on}` : "–"}</TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </div>
            )}

            <Sheet open={Boolean(panel)} onOpenChange={(o) => !o && close()}>
                <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
                    {panel?.kind === "new" && data && <GrantForm data={data} onDone={close}/>}
                    {selected && data && <GrantPanel key={selected.id} grant={selected} data={data} onDone={close}/>}
                    {panel?.kind === "pool" && <PoolForm pool={data?.pools.find((p) => p.id === panel.id)} onDone={close}/>}
                </SheetContent>
            </Sheet>
        </AppShell>
    );
}
