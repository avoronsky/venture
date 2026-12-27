import {type KeyboardEvent, type PointerEvent, useEffect, useId, useMemo, useRef, useState} from "react";
import {format, parseISO} from "date-fns";
import {formatShares} from "@/lib/equity";
import {addDays, type VestingPoint, vestingSeries} from "@/lib/vesting";
import {cn} from "@/lib/utils";
import type {MyGrant} from "@/lib/types";

// Bottom to top, in the order an option goes through them.
const PARTS = [
    {key: "exercised", label: "Exercised", fill: "fill-vest-exercised", swatch: "bg-vest-exercised"},
    {key: "vested", label: "Vested, not exercised", fill: "fill-vest-vested", swatch: "bg-vest-vested"},
    {key: "unvested", label: "Still to vest", fill: "fill-vest-unvested", swatch: "bg-vest-unvested"},
] as const;

const HEIGHT = 260, TOP = 24, BOTTOM = 24, LEFT = 48, RIGHT = 8;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const nice = (iso: string) => format(parseISO(iso), "d MMM yyyy");
const NOTHING: Omit<VestingPoint, "on"> = {exercised: 0, vested: 0, unvested: 0};

/** Whole-number ticks from 0 to at least max, about four of them. */
function ticks(max: number): number[] {
    const rough = Math.max(1, max / 4), power = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough && Number.isInteger(s)) ?? 10 * power);
    return Array.from({length: Math.ceil(max / step) + 1}, (_, i) => i * step);
}

/**
 * Options exercised, vested and still to vest over time, for all given grants together.
 * `own` is for the person's own grant, inside its card: no frame, and worded for them.
 */
export function VestingChart({grants, adjustments, exercises, today, own}: {
    grants: MyGrant["grant"][]; adjustments: MyGrant["adjustments"]; exercises: MyGrant["exercises"]; today: string; own?: boolean;
}) {
    const title = useId();
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [active, setActive] = useState<string | null>(null);
    useEffect(() => {
        if (!box.current) return;
        const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
        watch.observe(box.current);
        return () => watch.disconnect();
    }, []);

    const points = useMemo(() => vestingSeries(grants, adjustments, exercises), [grants, adjustments, exercises]);
    if (!points.length) return null;

    const at = (day: string) => points.filter((p) => p.on <= day).at(-1) ?? NOTHING;
    const first = [points[0].on, today].sort()[0], last = [points.at(-1)!.on, today].sort().at(-1)!;
    const span = Math.max(30, (ms(last) - ms(first)) / 86_400_000);
    const start = first, end = addDays(last, Math.ceil(span * 0.04));
    // Days the crosshair stops at.
    const stops = [...new Set([...points.map((p) => p.on), today])].sort();

    const yTicks = ticks(Math.max(...points.map((p) => p.exercised + p.vested + p.unvested)));
    const top = yTicks.at(-1)!;
    const right = Math.max(LEFT + 1, width - RIGHT);
    const x = (day: string) => LEFT + ((ms(day) - ms(start)) / (ms(end) - ms(start))) * (right - LEFT);
    const y = (n: number) => HEIGHT - BOTTOM - (n / top) * (HEIGHT - TOP - BOTTOM);
    const tickLabel = (n: number) => (top >= 10_000 ? (n ? `${n / 1000}K` : "0") : formatShares(n));

    const firstYear = Number(start.slice(0, 4)) + 1, lastYear = Number(end.slice(0, 4));
    const years = Array.from({length: Math.max(0, lastYear - firstYear + 1)}, (_, i) => firstYear + i);
    const every = Math.max(1, Math.ceil((years.length * 44) / Math.max(1, right - LEFT)));

    // A step area between two running totals: values hold until the next change.
    const area = (part: number) => {
        const sum = (p: VestingPoint, n: number) => PARTS.slice(0, n).reduce((a, k) => a + p[k.key], 0);
        const edge = (n: number) => points.flatMap((p, i) => [[x(p.on), y(sum(p, n))], [x(points[i + 1]?.on ?? end), y(sum(p, n))]]);
        return `M${[...edge(part + 1), ...edge(part).reverse()].map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join("L")}Z`;
    };

    const now = at(today);
    const shown = active ? at(active) : null;
    const onMove = (e: PointerEvent<SVGSVGElement>) => {
        const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
        setActive(stops.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)));
    };
    const onKey = (e: KeyboardEvent) => {
        const i = stops.indexOf(active ?? today);
        const next = {ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: stops.length - 1}[e.key];
        if (e.key === "Escape") setActive(null);
        if (next == null) return;
        e.preventDefault();
        setActive(stops[Math.min(stops.length - 1, Math.max(0, next))]);
    };
    const yearEnds = Array.from({length: Number(last.slice(0, 4)) - Number(start.slice(0, 4)) + 1}, (_, i) => `${Number(start.slice(0, 4)) + i}-12-31`);
    const rows = [...new Set([...yearEnds, today])].sort();

    return (
        <section aria-labelledby={title} className="flex flex-col gap-3">
            {own ? <h3 id={title} className="font-semibold">Vesting over time</h3> : <h2 id={title} className="text-lg font-semibold">Vesting over time</h2>}
            <div className={cn("flex flex-col gap-4", !own && "rounded-lg border bg-card p-5")}>
                <ul className="flex flex-wrap gap-x-8 gap-y-3" aria-label="Legend, with today's numbers">
                    {PARTS.map((p) => (
                        <li key={p.key}>
                            <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className={`h-2.5 w-2.5 rounded-[3px] ${p.swatch}`}/>{p.label}</span>
                            <span className="text-xl font-bold tracking-[-0.02em]">{formatShares(now[p.key])}</span>
                        </li>
                    ))}
                </ul>
                <div ref={box} className="relative" style={{height: HEIGHT}}>
                    {width > 0 && (
                        <svg width={width} height={HEIGHT} role="img" tabIndex={0} className="block touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-ring"
                             aria-label={`Options over time. Today: ${PARTS.map((p) => `${formatShares(now[p.key])} ${p.label.toLowerCase()}`).join("; ")}. Use the arrow keys for other dates.`}
                             onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)} onKeyDown={onKey} onBlur={() => setActive(null)}>
                            {yTicks.map((n) => (
                                <g key={n}>
                                    <line x1={LEFT} x2={right} y1={y(n)} y2={y(n)} className="stroke-border"/>
                                    <text x={LEFT - 8} y={y(n)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-xs">{tickLabel(n)}</text>
                                </g>
                            ))}
                            {years.map((year, i) => i % every === 0 && x(`${year}-01-01`) < right - 28 && (
                                <text key={year} x={x(`${year}-01-01`)} y={HEIGHT - 6} className="fill-muted-foreground text-xs">{year}</text>
                            ))}
                            {PARTS.map((p, i) => <path key={p.key} d={area(i)} className={`${p.fill} stroke-card`} strokeWidth={1}/>)}
                            <line x1={x(today)} x2={x(today)} y1={TOP - 6} y2={HEIGHT - BOTTOM} className="stroke-foreground" strokeWidth={1.5} strokeDasharray="6 4"/>
                            <text x={Math.min(right - 18, Math.max(LEFT + 18, x(today)))} y={12} textAnchor="middle" className="fill-foreground text-xs font-medium">Today</text>
                            {active && <line x1={x(active)} x2={x(active)} y1={TOP} y2={HEIGHT - BOTTOM} className="stroke-foreground"/>}
                        </svg>
                    )}
                    {active && shown && (
                        <div role="status" className="pointer-events-none absolute top-7 z-10 w-60 rounded-md border bg-popover p-3 text-sm shadow-md"
                             style={{left: Math.max(0, x(active) + 252 > width ? x(active) - 252 : x(active) + 12)}}>
                            <p className="mb-1.5 text-xs text-muted-foreground">{nice(active)}{active === today && ", today"}</p>
                            <ul className="flex flex-col gap-1">
                                {[...PARTS].reverse().map((p) => (
                                    <li key={p.key} className="flex items-center gap-2">
                                        <span className={`h-0.5 w-3 shrink-0 ${p.swatch}`}/>
                                        <strong className="font-semibold">{formatShares(shown[p.key])}</strong>
                                        <span className="truncate text-xs text-muted-foreground">{p.label.toLowerCase()}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
                <details className="text-sm">
                    <summary className="cursor-pointer text-muted-foreground">Show as a table</summary>
                    <table className="mt-2 w-full">
                        <thead className="text-xs text-muted-foreground">
                            <tr><th className="py-1 text-left font-normal">Date</th>{PARTS.map((p) => <th key={p.key} className="pl-3 text-right font-normal">{p.label}</th>)}</tr>
                        </thead>
                        <tbody>
                            {rows.map((day) => (
                                <tr key={day} className="border-t">
                                    <td className="py-1.5">{nice(day)}{day === today && ", today"}</td>
                                    {PARTS.map((p) => <td key={p.key} className="tabular pl-3 text-right">{formatShares(at(day)[p.key])}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </details>
                <p className="text-xs text-muted-foreground">{own ? "Later dates assume you stay and don't exercise more options." : "Later dates assume everyone stays and nobody exercises more options."}</p>
            </div>
        </section>
    );
}
