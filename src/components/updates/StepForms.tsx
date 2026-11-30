import {type KeyboardEvent, type ReactNode, useEffect, useRef} from "react";
import {ArrowUp, Plus, Sparkles, X} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {
    type Builder,
    type CommitmentStatus,
    metricChange,
    newId,
    type ProductStatus,
    type StepId,
    suggestedRunway,
} from "@/lib/updateBuilder";
import {cn} from "@/lib/utils";

type Patch = (b: Builder) => Builder;

/* ---------- a list of rows: add, remove, reorder ---------- */

interface RowsProps<T extends {id: string}> {
    items: T[];
    onChange: (items: T[]) => void;
    make: () => T;
    addLabel: string;
    empty?: ReactNode;
    row: (item: T, set: (patch: Partial<T>) => void, index: number) => ReactNode;
}

function Rows<T extends {id: string}>({items, onChange, make, addLabel, empty, row}: RowsProps<T>) {
    const move = (i: number, d: -1 | 1) => {
        const next = [...items];
        [next[i], next[i + d]] = [next[i + d], next[i]];
        onChange(next);
    };
    return (
        <div className="flex flex-col gap-2">
            {items.length === 0 && empty && <p className="rounded-md border border-dashed px-3 py-3 text-sm text-muted-foreground">{empty}</p>}
            {items.map((item, i) => (
                <div key={item.id} className="group flex items-start gap-1.5">
                    <div className="min-w-0 flex-1">{row(item, (patch) => onChange(items.map((x) => (x.id === item.id ? {...x, ...patch} : x))), i)}</div>
                    {/* One row of small controls, the height of an input, so rows stay even */}
                    <div className="flex h-9 shrink-0 items-center">
                        <Button type="button" variant="ghost" size="icon" aria-label="Move up" title="Move up" onClick={() => move(i, -1)}
                                className={cn("h-7 w-7 text-muted-foreground opacity-50 group-focus-within:opacity-100 group-hover:opacity-100", i === 0 && "invisible")}><ArrowUp/></Button>
                        <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" aria-label="Remove"
                                title="Remove" onClick={() => onChange(items.filter((x) => x.id !== item.id))}><X/></Button>
                    </div>
                </div>
            ))}
            <div><Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, make()])}><Plus/>{addLabel}</Button></div>
        </div>
    );
}

/** Rows of one line of text. Enter adds the next row, so a list can be typed without the mouse. */
function TextRows({items, onChange, placeholder, addLabel, empty}: {
    items: {id: string; text: string}[]; onChange: (items: {id: string; text: string}[]) => void; placeholder: string; addLabel: string; empty?: ReactNode;
}) {
    const focusId = useRef<string | null>(null);
    const refs = useRef(new Map<string, HTMLInputElement>());
    useEffect(() => {
        if (focusId.current) refs.current.get(focusId.current)?.focus();
        focusId.current = null;
    });
    const onKey = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        const item = {id: newId(), text: ""};
        focusId.current = item.id;
        onChange([...items.slice(0, i + 1), item, ...items.slice(i + 1)]);
    };
    return (
        <Rows items={items} onChange={onChange} make={() => {
            const item = {id: newId(), text: ""};
            focusId.current = item.id;
            return item;
        }} addLabel={addLabel} empty={empty} row={(item, set, i) => (
            <Input ref={(el) => {
                if (el) refs.current.set(item.id, el);
                else refs.current.delete(item.id);
            }} value={item.text} onChange={(e) => set({text: e.target.value})} onKeyDown={(e) => onKey(e, i)}
                   placeholder={placeholder} aria-label={placeholder}/>
        )}/>
    );
}

function Field({label, hint, htmlFor, children}: {label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode}) {
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={htmlFor}>{label}</Label>
            {children}
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

const PRODUCT_STATUSES: {value: ProductStatus; label: string}[] = [
    {value: "done", label: "Done"}, {value: "on_track", label: "On track"}, {value: "slipped", label: "Slipped"},
];
const MARKET_STATUSES = ["In talks", "Demo", "Trial", "LOI", "MoU", "Applied", "Accepted", "Signed", "Paused", "Lost"];
const COMMITMENT_STATUSES: {value: Exclude<CommitmentStatus, "">; label: string; className: string}[] = [
    {value: "done", label: "✓ Done", className: "data-[on=true]:bg-highlight data-[on=true]:text-highlight-foreground"},
    {value: "slipped", label: "↻ Slipped", className: "data-[on=true]:bg-warning-soft data-[on=true]:text-warning"},
    {value: "dropped", label: "✕ Dropped", className: "data-[on=true]:bg-destructive-soft data-[on=true]:text-destructive"},
];
const COMMON_LINKS = ["Deck", "Website", "LinkedIn"];

/** The form for one step of the builder. */
export function StepForm({step, b, set}: {step: StepId; b: Builder; set: (patch: Patch) => void}) {
    switch (step) {
        case "basics":
            return (
                <div className="flex flex-col gap-5">
                    <Field label="Month" htmlFor="b-month" hint="Used in the subject line.">
                        <Input id="b-month" value={b.month} onChange={(e) => set((x) => ({...x, month: e.target.value}))} placeholder="November 2026" className="max-w-[240px]"/>
                    </Field>
                    <Field label="TL;DR" htmlFor="b-headline" hint="One sentence: the single most important thing that happened this month.">
                        <Textarea id="b-headline" rows={2} value={b.headline} onChange={(e) => set((x) => ({...x, headline: e.target.value}))}
                                  placeholder="Our first field trial ran 30 days without a stop, and the first paid pilot is in negotiation."/>
                    </Field>
                    <Field label="Company one-liner" htmlFor="b-oneliner" hint="Two sentences: what you do, and what makes it different. It helps anyone the email is forwarded to. It carries over to next month.">
                        <Textarea id="b-oneliner" rows={2} value={b.oneLiner} onChange={(e) => set((x) => ({...x, oneLiner: e.target.value}))}
                                  placeholder="We build … for … . Unlike …, we … ."/>
                    </Field>
                </div>
            );

        case "highlights":
            return <TextRows items={b.highlights} onChange={(highlights) => set((x) => ({...x, highlights}))} addLabel="Add a highlight"
                             placeholder="A win, as an outcome: what changed because of it"/>;

        case "next":
            return <TextRows items={b.next} onChange={(next) => set((x) => ({...x, next}))} addLabel="Add a commitment"
                             placeholder="Something concrete you'll do next month"/>;

        case "numbers": {
            const runway = suggestedRunway(b.metrics);
            return (
                <div className="flex flex-col gap-3">
                    <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 pr-[62px] text-xs text-muted-foreground sm:grid">
                        <span>Metric</span><span>Now</span><span>Last update</span><span>Change</span>
                    </div>
                    <Rows items={b.metrics} onChange={(metrics) => set((x) => ({...x, metrics}))} addLabel="Add a metric"
                          make={() => ({id: newId(), label: "", now: "", previous: "", change: ""})}
                          row={(m, update) => {
                              const auto = metricChange({...m, change: ""});
                              const isRunway = /runway/i.test(m.label);
                              return (
                                  <div className="grid grid-cols-3 gap-x-2 gap-y-1 rounded-md border p-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-y-2 sm:border-0 sm:p-0">
                                      <Input value={m.label} onChange={(e) => update({label: e.target.value})} placeholder="Metric" aria-label="Metric"
                                             className="col-span-3 mb-1 font-medium sm:col-span-1 sm:mb-0"/>
                                      {/* Column names over the inputs on phones, where the header row is hidden */}
                                      <span className="text-[11px] text-muted-foreground sm:hidden">Now</span>
                                      <span className="text-[11px] text-muted-foreground sm:hidden">Last update</span>
                                      <span className="text-[11px] text-muted-foreground sm:hidden">Change</span>
                                      <div className="relative">
                                          <Input value={m.now} onChange={(e) => update({now: e.target.value})} aria-label={`${m.label || "Metric"} now`}
                                                 placeholder={isRunway && runway ? runway : /cash|burn|round/i.test(m.label) ? "$0" : "Now"}/>
                                          {isRunway && runway && !m.now.trim() && (
                                              <button type="button" onClick={() => update({now: runway})} title="Use cash ÷ burn"
                                                      className="absolute inset-y-0 right-1 my-auto inline-flex h-7 items-center gap-1 rounded px-1.5 text-xs text-muted-foreground hover:bg-sunken hover:text-foreground">
                                                  <Sparkles className="h-3 w-3"/>Use
                                              </button>
                                          )}
                                      </div>
                                      <Input value={m.previous} onChange={(e) => update({previous: e.target.value})} aria-label={`${m.label || "Metric"} last update`} placeholder="Last update"/>
                                      <Input value={m.change} onChange={(e) => update({change: e.target.value})} aria-label={`${m.label || "Metric"} change`}
                                             placeholder={auto || "Change"} title="Worked out from now and last update; type to override"/>
                                  </div>
                              );
                          }}/>
                    <p className="text-xs text-muted-foreground">
                        Write numbers as you'd say them: $1.2M, $85k, 14 months. When both values are plain amounts, the change is worked out for you.
                        {runway ? <> Cash ÷ burn gives about <strong>{runway}</strong> of runway.</> : null}
                    </p>
                </div>
            );
        }

        case "product":
            return (
                <Rows items={b.product} onChange={(product) => set((x) => ({...x, product}))} addLabel="Add a milestone"
                      make={() => ({id: newId(), status: "on_track" as ProductStatus, text: ""})}
                      row={(p, update) => (
                          <div className="flex flex-col gap-2 sm:flex-row">
                              <Select value={p.status} onValueChange={(v) => update({status: v as ProductStatus})}>
                                  <SelectTrigger className="sm:w-36" aria-label="Status"><SelectValue/></SelectTrigger>
                                  <SelectContent>{PRODUCT_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                              </Select>
                              <Input value={p.text} onChange={(e) => update({text: e.target.value})} placeholder="A milestone, at the level you'd share publicly" aria-label="Milestone" className="flex-1"/>
                          </div>
                      )}/>
            );

        case "market":
            return (
                <Rows items={b.market} onChange={(market) => set((x) => ({...x, market}))} addLabel="Add a conversation or program"
                      make={() => ({id: newId(), status: "In talks", text: ""})}
                      empty="Nothing yet? Skip this step, or add customer conversations, trials, LOIs, programs or grants."
                      row={(m, update) => (
                          <div className="flex flex-col gap-2 sm:flex-row">
                              <Input value={m.status} onChange={(e) => update({status: e.target.value})} list="market-statuses" aria-label="Status" placeholder="Status" className="sm:w-36"/>
                              <Input value={m.text} onChange={(e) => update({text: e.target.value})} placeholder="Who or what, e.g. a pilot with a logistics operator" aria-label="Conversation or program" className="flex-1"/>
                          </div>
                      )}/>
            );

        case "commitments":
            return (
                <>
                    <Rows items={b.commitments} onChange={(commitments) => set((x) => ({...x, commitments}))} addLabel="Add a commitment"
                          make={() => ({id: newId(), text: "", status: "" as CommitmentStatus, note: ""})}
                          empty="Nothing carried over. This step fills itself from last update's “Next month” once you start an update from a previous one. You can also add what you committed to, or skip it."
                          row={(c, update) => (
                              <div className="flex flex-col gap-2 rounded-md border p-2">
                                  <Input value={c.text} onChange={(e) => update({text: e.target.value})} placeholder="What you said you'd do" aria-label="Commitment" className="border-0 px-1 shadow-none focus-visible:ring-0"/>
                                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                                      {COMMITMENT_STATUSES.map((s) => (
                                          <button key={s.value} type="button" data-on={c.status === s.value} aria-pressed={c.status === s.value}
                                                  onClick={() => update({status: c.status === s.value ? "" : s.value})}
                                                  className={cn("rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground data-[on=true]:border-transparent data-[on=true]:font-medium", s.className)}>
                                              {s.label}
                                          </button>
                                      ))}
                                      {(c.status === "slipped" || c.status === "dropped") && (
                                          <Input value={c.note} onChange={(e) => update({note: e.target.value})} placeholder="Why, in a few words" aria-label="Why"
                                                 className="h-8 min-w-[180px] flex-1 text-sm"/>
                                      )}
                                  </div>
                              </div>
                          )}/>
                </>
            );

        case "challenges":
            return (
                <Rows items={b.challenges} onChange={(challenges) => set((x) => ({...x, challenges}))} addLabel="Add a challenge"
                      make={() => ({id: newId(), what: "", action: ""})}
                      row={(c, update) => (
                          <div className="flex flex-col gap-2 rounded-md border p-2">
                              <Input value={c.what} onChange={(e) => update({what: e.target.value})} placeholder="What happened" aria-label="What happened" className="font-medium"/>
                              <Textarea rows={2} value={c.action} onChange={(e) => update({action: e.target.value})} placeholder="What you're doing about it" aria-label="What you're doing about it"/>
                          </div>
                      )}/>
            );

        case "asks":
            return (
                <Rows items={b.asks} onChange={(asks) => set((x) => ({...x, asks}))} addLabel="Add an ask"
                      make={() => ({id: newId(), text: "", carried: false, resolved: false, thanks: ""})}
                      row={(a, update) => (
                          <div className={cn("flex flex-col gap-2", a.carried && "rounded-md border p-2")}>
                              {a.carried && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                                      <span className="text-muted-foreground">Open since last update</span>
                                      <span className="inline-flex rounded-md bg-sunken p-0.5">
                                          {[{v: false, l: "Still open"}, {v: true, l: "Resolved"}].map((o) => (
                                              <button key={String(o.v)} type="button" aria-pressed={a.resolved === o.v} onClick={() => update({resolved: o.v})}
                                                      className={cn("rounded-[5px] px-2 py-0.5", a.resolved === o.v ? "bg-card font-medium text-foreground shadow-[0_0_0_1px_var(--border)]" : "text-muted-foreground")}>
                                                  {o.l}
                                              </button>
                                          ))}
                                      </span>
                                  </div>
                              )}
                              <Input value={a.text} onChange={(e) => update({text: e.target.value})} aria-label="Ask"
                                     placeholder="A specific ask, e.g. an intro to a procurement lead at an innovation unit"
                                     className={cn(a.resolved && "text-muted-foreground line-through")}/>
                              {a.resolved && (
                                  <Input value={a.thanks} onChange={(e) => update({thanks: e.target.value})} aria-label="Thank you note"
                                         placeholder="Optional: Thank you … (e.g. to Ann for the intro to X)"/>
                              )}
                          </div>
                      )}/>
            );

        case "signoff": {
            const missingCommon = COMMON_LINKS.filter((l) => !b.links.some((x) => x.label.trim().toLowerCase() === l.toLowerCase()));
            return (
                <div className="flex flex-col gap-5">
                    <Field label="Signed by" htmlFor="b-signer" hint="Carries over to next month.">
                        <Input id="b-signer" value={b.signer} onChange={(e) => set((x) => ({...x, signer: e.target.value}))} placeholder="Alex, CTO" className="max-w-[320px]"/>
                    </Field>
                    <div className="flex flex-col gap-2">
                        <Label>Links at the bottom</Label>
                        <Rows items={b.links} onChange={(links) => set((x) => ({...x, links}))} addLabel="Add a link"
                              make={() => ({id: newId(), label: "", url: ""})}
                              row={(l, update) => (
                                  <div className="grid grid-cols-[minmax(0,120px)_minmax(0,1fr)] gap-2">
                                      <Input value={l.label} onChange={(e) => update({label: e.target.value})} placeholder="Label" aria-label="Link label"/>
                                      <Input value={l.url} onChange={(e) => update({url: e.target.value})} placeholder="https://…" aria-label="Link address" type="url"/>
                                  </div>
                              )}/>
                        {missingCommon.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                Quick add:
                                {missingCommon.map((label) => (
                                    <button key={label} type="button" onClick={() => set((x) => ({...x, links: [...x.links, {id: newId(), label, url: ""}]}))}
                                            className="rounded-full border px-2 py-0.5 hover:text-foreground">+ {label}</button>
                                ))}
                            </div>
                        )}
                        <span className="text-xs text-muted-foreground">They carry over to next month. Don't link anything that shouldn't be forwarded.</span>
                    </div>
                </div>
            );
        }

        case "review":
            return null;
    }
}

export function MarketStatusOptions() {
    return <datalist id="market-statuses">{MARKET_STATUSES.map((s) => <option key={s} value={s}/>)}</datalist>;
}
