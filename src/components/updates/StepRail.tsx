import {type ReactNode, useEffect, useRef} from "react";
import {AlertTriangle, ArrowLeft, ArrowRight, Check, ShieldAlert} from "lucide-react";
import {Button} from "@/components/ui/button";
import {type Builder, missingItems, type StepId, stepState, STEPS} from "@/lib/updateBuilder";
import {cn} from "@/lib/utils";

/** The ordered steps, with where each one stands. Scrolls sideways on narrow screens. */
export function StepRail({b, step, onStep}: {b: Builder; step: StepId; onStep: (s: StepId) => void}) {
    const active = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        active.current?.scrollIntoView({block: "nearest", inline: "center", behavior: "smooth"});
    }, [step]);
    return (
        <nav aria-label="Steps" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-8 sm:px-8">
            <ol className="flex min-w-max gap-1">
                {STEPS.map((s, i) => {
                    const state = stepState(b, s.id);
                    const current = s.id === step;
                    return (
                        <li key={s.id}>
                            <button ref={current ? active : undefined} type="button" onClick={() => onStep(s.id)} aria-current={current ? "step" : undefined}
                                    className={cn("flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] transition-colors",
                                        current ? "border-foreground bg-foreground text-background" : "border-transparent text-muted-foreground hover:bg-sunken hover:text-foreground")}>
                                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular",
                                    current ? "bg-background text-foreground"
                                        : state === "done" ? "bg-highlight text-highlight-foreground"
                                            : state === "partial" ? "bg-warning-soft text-warning" : "border bg-card")}>
                                    {state === "done" && !current ? <Check className="h-3.5 w-3.5"/> : i + 1}
                                </span>
                                <span className="whitespace-nowrap">{s.title}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

/** One step's frame: number, title, target and what to put here; Back and Next at the bottom. */
export function StepCard({step, children, onStep}: {step: StepId; children: ReactNode; onStep: (s: StepId) => void}) {
    const i = STEPS.findIndex((s) => s.id === step);
    const s = STEPS[i];
    const prev = STEPS[i - 1], next = STEPS[i + 1];
    return (
        <div className="flex flex-col gap-5 rounded-lg border bg-card p-4 sm:p-5">
            <header className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold tracking-[-0.01em]">
                        <span className="mr-2 text-muted-foreground">{i + 1}.</span>{s.title}
                    </h2>
                    {s.target && <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-xs text-muted-foreground">Aim for {s.target}</span>}
                </div>
                <p className="text-sm text-muted-foreground">{s.hint}</p>
            </header>
            {children}
            <footer className="flex items-center justify-between gap-2 border-t pt-4">
                {prev ? <Button variant="ghost" onClick={() => onStep(prev.id)}><ArrowLeft/>{prev.title}</Button> : <span/>}
                {next && <Button variant={next.id === "review" ? "default" : "outline"} onClick={() => onStep(next.id)}>{next.title}<ArrowRight/></Button>}
            </footer>
        </div>
    );
}

/** At the start of Review & polish: what's missing, each linking back to its step, and the forwarding check. */
export function ReviewChecklist({b, onStep}: {b: Builder; onStep: (s: StepId) => void}) {
    const missing = missingItems(b);
    const stepFor = (m: string): StepId | null => {
        const map: [RegExp, StepId][] = [[/TL;DR|one-liner/, "basics"], [/highlight/i, "highlights"], [/Numbers/, "numbers"], [/Product/, "product"],
            [/commitments/, "commitments"], [/challenges/i, "challenges"], [/next month/i, "next"], [/asks/i, "asks"]];
        return map.find(([re]) => re.test(m))?.[1] ?? null;
    };
    return (
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
            {missing.length === 0 ? (
                <p className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-success"/>Every section is filled in.</p>
            ) : (
                <ul className="flex flex-col gap-1.5 text-sm">
                    {missing.map((m) => {
                        const target = stepFor(m);
                        return (
                            <li key={m} className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning"/>
                                <span>{m}{target && <> <button type="button" onClick={() => onStep(target)} className="underline underline-offset-2 hover:text-foreground">Go there</button></>}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
            <p className="flex items-start gap-2 border-t pt-3 text-xs text-muted-foreground">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0"/>
                Read it as if it will be forwarded: no customer or partner names they haven't cleared, no contract values, no sensitive technical detail.
            </p>
        </div>
    );
}
