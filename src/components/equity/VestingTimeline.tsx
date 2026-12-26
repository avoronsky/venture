import type {EquityData} from "@/hooks/useEquity";
import {formatShares} from "@/lib/equity";
import {addMonths, grantPosition, vestingSchedule} from "@/lib/vesting";
import type {OptionGrant} from "@/lib/types";

const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Signed grants on one time axis: how far each has vested, its cliff, and today. */
export function VestingTimeline({grants, data, today, onOpen}: {grants: OptionGrant[]; data: EquityData; today: string; onOpen: (id: string) => void}) {
    const rows = grants.map((g) => {
        const schedule = vestingSchedule(g, data.adjustments);
        const planned = schedule.at(-1)?.on ?? addMonths(g.vesting_start, g.vesting_months);
        const end = g.ended_on && g.ended_on < planned ? g.ended_on : planned;
        return {
            g, end, cliff: schedule.find((e) => e.kind === "cliff")?.on, p: grantPosition(g, data.adjustments, data.entries, today),
            name: data.holders.find((h) => h.id === g.stakeholder_id)?.name ?? "",
        };
    }).sort((a, b) => a.name.localeCompare(b.name) || a.g.vesting_start.localeCompare(b.g.vesting_start));
    if (!rows.length) return null;

    // Whole years around everything shown.
    const firstYear = Number([today, ...rows.map((r) => r.g.vesting_start)].sort()[0].slice(0, 4));
    const lastYear = Number([today, ...rows.map((r) => r.end)].sort().at(-1)!.slice(0, 4)) + 1;
    const from = ms(`${firstYear}-01-01`), to = ms(`${lastYear}-01-01`);
    const x = (iso: string) => ((ms(iso) - from) / (to - from)) * 100;
    const years = Array.from({length: lastYear - firstYear}, (_, i) => firstYear + i);
    const every = Math.ceil(years.length / 6);

    return (
        <section aria-labelledby="timeline" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h2 id="timeline" className="text-lg font-semibold">Timeline</h2>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
                    <li className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-foreground"/>Vested so far</li>
                    <li className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-foreground/20"/>Still to vest</li>
                    <li className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-foreground"/>Cliff</li>
                    <li className="flex items-center gap-1.5"><span className="h-3 border-l border-dashed border-foreground"/>Today</li>
                </ul>
            </div>
            <div className="flex flex-col gap-4 rounded-lg border bg-card p-5">
                {rows.map(({g, end, cliff, p, name}) => {
                    const start = x(g.vesting_start), stop = x(end);
                    const reached = p.vested > 0 ? Math.min(stop, Math.max(start, x(today))) : start;
                    return (
                        <div key={g.id} className="flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                                <button type="button" className="font-medium hover:underline" onClick={() => onOpen(g.id)}>{name}</button>
                                <span className="tabular text-xs text-muted-foreground">
                                    {formatShares(p.vested)} vested, {formatShares(p.unvested)} to vest, {formatShares(p.exercised)} exercised
                                </span>
                            </div>
                            <div className="relative h-4" title={`${g.vesting_start} to ${end}${cliff ? `, cliff ${cliff}` : ""}`}>
                                <div className="absolute top-1 h-2 rounded-full bg-foreground/20" style={{left: `${start}%`, width: `${stop - start}%`}}/>
                                {reached > start && <div className="absolute top-1 h-2 rounded-full bg-foreground" style={{left: `${start}%`, width: `${reached - start}%`}}/>}
                                {cliff && <span className="absolute top-0 h-4 w-0.5 bg-foreground ring-2 ring-card" style={{left: `${x(cliff)}%`}}/>}
                                <span className="absolute -inset-y-2 border-l border-dashed border-foreground" style={{left: `${x(today)}%`}}/>
                            </div>
                        </div>
                    );
                })}
                <div className="relative h-5 border-t text-xs text-muted-foreground" aria-hidden="true">
                    {years.map((y, i) => i % every === 0 && <span key={y} className="tabular absolute top-1 border-l pl-1" style={{left: `${x(`${y}-01-01`)}%`}}>{y}</span>)}
                </div>
            </div>
        </section>
    );
}
