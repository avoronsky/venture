import type {ReactNode} from "react";
import {Badge} from "@/components/ui/badge";
import {formatShares} from "@/lib/equity";
import {currencySymbol} from "@/lib/pipeline";
import {exerciseDeadline, GRANT_STATUS, grantPosition, heldLongEnoughFrom, INTERVALS, vestingSchedule} from "@/lib/vesting";
import {cn} from "@/lib/utils";
import type {MyGrant} from "@/lib/types";

type Facts = Pick<MyGrant, "currency" | "class_name" | "holding_months" | "grant" | "adjustments" | "exercises">;

// eslint-disable-next-line react-refresh/only-export-components
export const months = (n: number) => (n % 12 === 0 && n > 0 ? `${n / 12} ${n === 12 ? "year" : "years"}` : `${n} ${n === 1 ? "month" : "months"}`);
// eslint-disable-next-line react-refresh/only-export-components
export const price = (n: number, currency: string) => currencySymbol(currency) + n.toLocaleString("en-US", {minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 6});

function Stat({label, value}: {label: string; value: number}) {
    return (
        <div>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-bold tracking-[-0.02em]">{formatShares(value)}</dd>
        </div>
    );
}

function Row({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="flex justify-between gap-6 py-2">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="text-right">{children}</dd>
        </div>
    );
}

/** A grant's numbers, terms and dates on a day. Its owner and its holder both see this. */
export function GrantFacts({currency, class_name, holding_months, grant: g, adjustments, exercises, today}: Facts & {today: string}) {
    const p = grantPosition(g, adjustments, exercises, today);
    const schedule = vestingSchedule(g, adjustments);
    const next = p.status === "vesting" ? schedule.find((e) => e.on > today) : undefined;
    const held = heldLongEnoughFrom(g, holding_months);
    const deadline = exerciseDeadline(g);
    const pct = Math.round((p.vested / g.options) * 100);

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2"><Badge variant={p.status === "vesting" || p.status === "vested" ? "secondary" : "outline"}>{GRANT_STATUS[p.status]}</Badge></div>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Stat label="Granted" value={g.options}/>
                    <Stat label="Vested" value={p.vested}/>
                    <Stat label="Exercised" value={p.exercised}/>
                    <Stat label="Can exercise" value={p.exercisable}/>
                </dl>
                <div role="progressbar" aria-label="Vested" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-foreground" style={{width: `${pct}%`}}/>
                </div>
                {next && <p className="text-sm text-muted-foreground">Next: {formatShares(next.options)} {next.options === 1 ? "option vests" : "options vest"} on {next.on}{next.kind === "cliff" && ", the end of the cliff"}.</p>}
            </div>

            <dl className="divide-y border-y text-sm">
                <Row label="Share class">{class_name}</Row>
                <Row label="Exercise price">{price(g.exercise_price, currency)} per share</Row>
                <Row label="Signed on">{g.signed_on ?? "Not signed yet"}</Row>
                <Row label="Vesting">{months(g.vesting_months)} from {g.vesting_start}, {INTERVALS[g.interval_months].toLowerCase()}, {g.cliff_months ? `${months(g.cliff_months)} cliff` : "no cliff"}</Row>
                {held && <Row label="Holding period ends"><span className={cn(held > today && p.exercisable > 0 && "font-medium")}>{held}</span></Row>}
                {g.ended_on && <Row label="Vesting stopped">{g.ended_on}, {formatShares(g.ended_vested ?? 0)} kept</Row>}
                {deadline ? <Row label="Exercise by">{deadline}</Row> : <Row label="After leaving">{g.exercise_window_days} days to exercise</Row>}
            </dl>
            {held && held > today && p.exercisable > 0 && (
                <p className="text-sm text-muted-foreground">Exercising before {held} may be taxed differently. Check with a tax adviser first.</p>
            )}

            {schedule.length > 0 && (
                <details className="text-sm">
                    <summary className="cursor-pointer font-medium">All vesting dates</summary>
                    <table className="mt-2 w-full">
                        <thead className="text-xs text-muted-foreground">
                            <tr><th className="py-1 text-left font-normal">Date</th><th className="text-right font-normal">Options</th><th className="text-right font-normal">Total vested</th></tr>
                        </thead>
                        <tbody>
                            {schedule.map((e, i) => (
                                <tr key={i} className={cn("border-t", e.on > today && "text-muted-foreground")}>
                                    <td className="py-1.5">{e.on}{e.kind === "cliff" ? " (cliff)" : e.kind === "accelerate" ? " (accelerated)" : ""}</td>
                                    <td className="tabular text-right">{formatShares(e.options)}</td>
                                    <td className="tabular text-right">{formatShares(e.total)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </details>
            )}
        </div>
    );
}
