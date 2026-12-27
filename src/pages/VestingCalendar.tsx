import {useMemo, useState} from "react";
import {Link} from "react-router-dom";
import {format, parseISO} from "date-fns";
import {CalendarDays, ChevronLeft, ChevronRight, Download, RefreshCw} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {EquityTabs} from "@/components/equity/EquityTabs";
import {GrantPanel} from "@/components/equity/GrantPanel";
import {VestingChart} from "@/components/equity/VestingChart";
import {VestingTimeline} from "@/components/equity/VestingTimeline";
import {Segmented} from "@/components/updates/EmailFrame";
import {Button} from "@/components/ui/button";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {Sheet, SheetContent} from "@/components/ui/sheet";
import {Skeleton} from "@/components/ui/skeleton";
import {useOrg} from "@/hooks/useOrg";
import {useEquity} from "@/hooks/useEquity";
import {CALENDAR_KINDS, calendarEvents, type CalendarEvent, describeEvent, isKeyDate, monthWeeks, toICS} from "@/lib/calendar";
import {downloadICS} from "@/lib/importExport";
import {todayISO} from "@/lib/pipeline";
import {addMonths} from "@/lib/vesting";
import {cn} from "@/lib/utils";

const EVERYONE = "everyone";
const PER_DAY = 3;
const UPCOMING = 10;

/** Vesting dates and deadlines for everyone with a signed grant. Owners only. */
export default function VestingCalendar() {
    const {org} = useOrg();
    const {data, isPending, isError, error, refetch} = useEquity(org.id);
    const today = todayISO();
    const [month, setMonth] = useState(today.slice(0, 7));
    const [person, setPerson] = useState(EVERYONE);
    const [show, setShow] = useState<"all" | "key">("all");
    const [openDay, setOpenDay] = useState<string | null>(null);
    const [grantId, setGrantId] = useState<string | null>(null);
    const [more, setMore] = useState(UPCOMING);

    const names = useMemo(() => new Map(data?.holders.map((h) => [h.id, h.name])), [data]);
    const all = useMemo(() => (data ? calendarEvents(data.grants, data.adjustments, data.entries, data.pools) : []), [data]);
    const events = useMemo(() => all.filter((e) => (person === EVERYONE || e.stakeholderId === person) && (show === "all" || isKeyDate(e))), [all, person, show]);
    const byDay = useMemo(() => {
        const m = new Map<string, CalendarEvent[]>();
        for (const e of events) m.set(e.on, [...(m.get(e.on) ?? []), e]);
        return m;
    }, [events]);

    const signed = data?.grants.filter((g) => g.signed_on) ?? [];
    const people = [...new Set(signed.map((g) => g.stakeholder_id))].map((id) => ({id, name: names.get(id) ?? ""})).sort((a, b) => a.name.localeCompare(b.name));
    const shownGrants = signed.filter((g) => person === EVERYONE || g.stakeholder_id === person);
    const upcoming = events.filter((e) => e.on >= today);
    // An agreement stays due until it's filed, so a missed one doesn't slip out of sight.
    const overdue = events.filter((e) => e.kind === "filing" && e.on < today);
    const inMonth = events.filter((e) => e.on.startsWith(month));
    const grant = data?.grants.find((g) => g.id === grantId);
    const title = (e: CalendarEvent) => `${names.get(e.stakeholderId)}: ${describeEvent(e)}`;
    const step = (n: number) => {
        setMonth(addMonths(`${month}-01`, n).slice(0, 7));
        setOpenDay(null);
    };

    const exportICS = () => {
        const who = person === EVERYONE ? "" : ` ${names.get(person)}`;
        downloadICS(`${org.name}${who} vesting`, toICS(`${org.name} vesting`, upcoming.map((e) => ({id: e.id, on: e.on, title: title(e)})), new Date()));
    };

    const list = (items: CalendarEvent[]) => (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {items.map((e) => (
                <li key={e.id}>
                    <button type="button" onClick={() => setGrantId(e.grantId)} className="flex w-full items-baseline gap-4 px-4 py-2.5 text-left text-sm hover:bg-sunken focus-visible:outline-2 focus-visible:outline-ring">
                        <span className="tabular w-24 shrink-0 text-muted-foreground">{format(parseISO(e.on), "d MMM yyyy")}</span>
                        <span className="min-w-0"><span className="font-medium">{names.get(e.stakeholderId)}</span>
                            <span className="block text-muted-foreground">{describeEvent(e)}</span></span>
                    </button>
                </li>
            ))}
        </ul>
    );

    return (
        <AppShell title="Cap table" description={<span>Vesting dates and deadlines of signed grants. Only owners can see this.</span>}
                  actions={signed.length > 0 && <Button variant="outline" onClick={exportICS} disabled={!upcoming.length}><Download/>Export .ics</Button>}>
            <EquityTabs/>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">The calendar didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending ? <Skeleton className="h-96 rounded-xl"/> : signed.length === 0 ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                    <CalendarDays className="h-8 w-8 text-muted-foreground"/>
                    <h2 className="text-2xl font-bold tracking-[-0.02em]">No dates yet</h2>
                    <p className="text-muted-foreground">Dates appear here once a grant on the <Link className="underline" to={`/o/${org.id}/equity/options`}>Options</Link> tab is signed.</p>
                </div>
            ) : (
                <div className="flex flex-col gap-10">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Select value={person} onValueChange={(v) => {
                            setPerson(v);
                            setMore(UPCOMING);
                        }}>
                            <SelectTrigger className="w-52" aria-label="Person"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={EVERYONE}>Everyone</SelectItem>
                                {people.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <Segmented label="Dates to show" value={show} onChange={setShow}
                                   options={[{value: "all", label: "All dates"}, {value: "key", label: "Key dates", title: "Everything but regular vesting"}]}/>
                    </div>

                    {overdue.length > 0 && (
                        <section aria-labelledby="overdue" className="flex flex-col gap-3">
                            <h2 id="overdue" className="text-lg font-semibold text-destructive">Overdue</h2>
                            {list(overdue)}
                        </section>
                    )}

                    <VestingChart grants={shownGrants} adjustments={data.adjustments} exercises={data.entries} today={today}/>

                    <section aria-labelledby="month" className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="month" className="text-lg font-semibold" aria-live="polite">{format(parseISO(`${month}-01`), "MMMM yyyy")}</h2>
                            <div className="flex items-center gap-1">
                                <Button variant="outline" size="sm" onClick={() => {
                                    setMonth(today.slice(0, 7));
                                    setOpenDay(null);
                                }}>Today</Button>
                                <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => step(-1)}><ChevronLeft/></Button>
                                <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => step(1)}><ChevronRight/></Button>
                            </div>
                        </div>
                        {/* The grid needs room for names; phones get the month as a list. */}
                        <table className="hidden w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-lg border bg-card sm:table">
                            <thead>
                                <tr>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <th key={d} className="px-2 py-1.5 text-left text-xs font-medium text-muted-foreground">{d}</th>)}</tr>
                            </thead>
                            <tbody>
                                {monthWeeks(month).map((week) => (
                                    <tr key={week[0]}>
                                        {week.map((day) => {
                                            const items = byDay.get(day) ?? [];
                                            const shown = openDay === day || items.length <= PER_DAY ? items : items.slice(0, PER_DAY - 1);
                                            const outside = !day.startsWith(month);
                                            return (
                                                <td key={day} className={cn("h-24 border-t p-1 align-top [&+td]:border-l", outside && "bg-background")}>
                                                    <span className={cn("tabular mb-1 inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs text-muted-foreground",
                                                        day === today && "bg-foreground font-medium text-background")} aria-current={day === today ? "date" : undefined}>{Number(day.slice(8))}</span>
                                                    <ul className="flex flex-col gap-1">
                                                        {shown.map((e) => (
                                                            <li key={e.id}>
                                                                <button type="button" title={title(e)} aria-label={title(e)} onClick={() => setGrantId(e.grantId)}
                                                                        className={cn("block w-full rounded px-1.5 py-1 text-left text-xs leading-tight hover:underline focus-visible:outline-2 focus-visible:outline-ring",
                                                                            isKeyDate(e) ? "bg-foreground text-background" : "bg-sunken")}>
                                                                    <span className="block truncate font-medium">{names.get(e.stakeholderId)}</span>
                                                                    <span className="block truncate">{e.kind === "vest" ? `${e.options} vest` : CALENDAR_KINDS[e.kind]}</span>
                                                                </button>
                                                            </li>
                                                        ))}
                                                        {shown.length < items.length && (
                                                            <li><button type="button" className="px-1.5 text-xs text-muted-foreground hover:underline" onClick={() => setOpenDay(day)}>{items.length - shown.length} more</button></li>
                                                        )}
                                                    </ul>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="sm:hidden">{inMonth.length ? list(inMonth) : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Nothing this month.</p>}</div>
                    </section>

                    <section aria-labelledby="upcoming" className="flex flex-col gap-3">
                        <h2 id="upcoming" className="text-lg font-semibold">Coming up</h2>
                        {upcoming.length ? list(upcoming.slice(0, more)) : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Nothing coming up.</p>}
                        {upcoming.length > more && <div><Button variant="outline" size="sm" onClick={() => setMore(more + 20)}>Show more</Button></div>}
                    </section>

                    <VestingTimeline grants={shownGrants} data={data} today={today} onOpen={setGrantId}/>
                </div>
            )}

            <Sheet open={Boolean(grant)} onOpenChange={(o) => !o && setGrantId(null)}>
                <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
                    {grant && data && <GrantPanel key={grant.id} grant={grant} data={data} onDone={() => setGrantId(null)}/>}
                </SheetContent>
            </Sheet>
        </AppShell>
    );
}
