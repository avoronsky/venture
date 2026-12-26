import {type ReactNode, useState} from "react";
import {Loader2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Segmented} from "@/components/updates/EmailFrame";
import {Field, FormHeader} from "./forms";
import {GrantFacts, price} from "./GrantFacts";
import {GrantForm} from "./GrantForm";
import {useOrg} from "@/hooks/useOrg";
import {type EquityData, useEquityMutations} from "@/hooks/useEquity";
import {formatShares, parseShares} from "@/lib/equity";
import {filingDue} from "@/lib/calendar";
import {todayISO} from "@/lib/pipeline";
import {addDays, exerciseDeadline, grantPosition, heldLongEnoughFrom, vestedOn} from "@/lib/vesting";
import type {OptionGrant} from "@/lib/types";

type Mode = "view" | "edit" | "exercise" | "end" | "adjust";
interface Props {
    grant: OptionGrant;
    data: EquityData;
    onBack: () => void;
}

/** One grant for owners: its numbers, and everything that can happen to it. */
export function GrantPanel({grant, data, onDone}: {grant: OptionGrant; data: EquityData; onDone: () => void}) {
    const {org} = useOrg();
    const {saveGrant, removeAdjustment} = useEquityMutations(org.id);
    const [mode, setMode] = useState<Mode>("view");
    const today = todayISO();
    const holder = data.holders.find((h) => h.id === grant.stakeholder_id);
    const pool = data.pools.find((p) => p.id === grant.pool_id);
    const mine = data.adjustments.filter((a) => a.grant_id === grant.id);
    const p = grantPosition(grant, data.adjustments, data.entries, today);
    const due = filingDue(grant, pool?.filing_days ?? 0);
    const back = () => setMode("view");

    if (mode === "edit") return <GrantForm grant={grant} data={data} onDone={grant.signed_on ? back : onDone}/>;
    if (mode === "exercise") return <ExerciseForm grant={grant} data={data} onBack={back}/>;
    if (mode === "end") return <EndForm grant={grant} data={data} onBack={back}/>;
    if (mode === "adjust") return <AdjustForm grant={grant} data={data} onBack={back}/>;

    return (
        <>
            <FormHeader title={holder?.name ?? "Grant"} description={
                !holder?.email ? "Add an email address to this person to let them see their grants."
                    : grant.signed_on ? `${holder.email} can see this grant under My equity.` : `${holder.email} will see this grant once it's signed.`}/>
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
                <GrantFacts currency={org.currency} class_name={data.classes.find((c) => c.id === grant.class_id)?.name ?? ""} holding_months={pool?.holding_months ?? 0}
                            grant={grant} adjustments={data.adjustments} exercises={data.entries.filter((e) => e.grant_id === grant.id)} today={today}/>
                {due && (
                    <div className="flex flex-col items-start gap-2 rounded-lg border bg-card p-3 text-sm">
                        <p>
                            <strong className="font-medium">{due < today ? `The agreement was due at the tax office on ${due}.` : `File the agreement with the tax office by ${due}.`}</strong>
                            {!grant.signature && " If it was signed with a qualified digital signature or notarized, choose that under Edit instead."}
                        </p>
                        <Button variant="outline" size="sm" disabled={saveGrant.isPending} onClick={() => saveGrant.mutate({id: grant.id, values: {filed_on: today}})}>Mark as filed today</Button>
                    </div>
                )}
                {grant.filed_on && (
                    <p className="flex items-center justify-between text-sm text-muted-foreground">Agreement filed on {grant.filed_on}
                        <Button variant="ghost" size="sm" disabled={saveGrant.isPending} onClick={() => saveGrant.mutate({id: grant.id, values: {filed_on: null}})}>Undo</Button></p>
                )}
                {mine.length > 0 && (
                    <ul className="flex flex-col divide-y rounded-lg border bg-card text-sm">
                        {mine.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-3 py-1.5 pl-3 pr-1.5">
                                {a.kind === "pause" ? `Paused ${a.occurred_on} to ${a.until_on}` : `${formatShares(a.options ?? 0)} accelerated on ${a.occurred_on}`}
                                <Button variant="ghost" size="sm" disabled={removeAdjustment.isPending} onClick={() => removeAdjustment.mutate(a.id)}>Undo</Button>
                            </li>
                        ))}
                    </ul>
                )}
                {grant.note && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{grant.note}</p>}
                <div className="flex flex-wrap gap-2">
                    {p.exercisable > 0 && <Button onClick={() => setMode("exercise")}>Record exercise</Button>}
                    <Button variant="outline" onClick={() => setMode("edit")}>Edit</Button>
                    {grant.signed_on && !grant.ended_on && (
                        <>
                            <Button variant="outline" onClick={() => setMode("adjust")}>Pause or accelerate</Button>
                            <Button variant="outline" onClick={() => setMode("end")}>End vesting</Button>
                        </>
                    )}
                    {grant.ended_on && (
                        <Button variant="outline" disabled={saveGrant.isPending}
                                onClick={() => saveGrant.mutate({id: grant.id, values: {ended_on: null, ended_vested: null, exercise_until: null}})}>Undo end</Button>
                    )}
                </div>
                {p.exercised > 0 && <p className="text-xs text-muted-foreground">To undo an exercise, void it in the ledger on the Shares tab.</p>}
            </div>
        </>
    );
}

function Actions({ready, pending, label, onBack}: {ready: boolean; pending: boolean; label: string; onBack: () => void}) {
    return (
        <div className="flex gap-2">
            <Button type="submit" disabled={!ready || pending}>{pending && <Loader2 className="animate-spin"/>}{label}</Button>
            <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
        </div>
    );
}

const Warning = ({children}: {children: ReactNode}) => <p className="rounded-md border bg-card p-3 text-sm">{children}</p>;

function ExerciseForm({grant, data, onBack}: Props) {
    const {org} = useOrg();
    const {record} = useEquityMutations(org.id);
    const [date, setDate] = useState(todayISO());
    const [text, setText] = useState("");
    const n = parseShares(text);
    // Backdated: what had vested by then, less every exercise so far, later ones included.
    const exercised = data.entries.filter((e) => e.grant_id === grant.id && !e.voided_at).reduce((a, e) => a + e.shares, 0);
    const deadline = exerciseDeadline(grant);
    const late = Boolean(deadline && date > deadline);
    const early = Boolean(grant.signed_on && date < grant.signed_on);
    const available = date && !late && !early ? Math.max(0, vestedOn(grant, data.adjustments, date) - exercised) : 0;
    const held = heldLongEnoughFrom(grant, data.pools.find((p) => p.id === grant.pool_id)?.holding_months ?? 0);
    const tooMany = n != null && n > available;
    return (
        <>
            <FormHeader title="Record exercise" description="Issues the shares in the ledger. Do this once the person has paid and the shares are registered."/>
            <form className="flex flex-col gap-4 px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (!n || tooMany) return;
                await record.mutateAsync({
                    kind: "issue", class_id: grant.class_id, from_id: null, to_id: grant.stakeholder_id, shares: n,
                    price_per_share: grant.exercise_price, occurred_on: date, note: "Options exercised", grant_id: grant.id,
                });
                onBack();
            }}>
                <Field id="x-date" label="Date" error={late ? `They could be exercised until ${deadline}` : early ? "The grant wasn't signed yet" : undefined}>
                    <Input id="x-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}/>
                </Field>
                <Field id="x-options" label="Options" hint={`${formatShares(available)} can be exercised on that date`}
                       error={text.trim() && !n ? "Use a whole number" : tooMany ? `Only ${formatShares(available)} can be exercised on that date` : undefined}>
                    <Input id="x-options" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)}/>
                </Field>
                {n && !tooMany ? <p className="text-sm">To pay: <strong>{price(Math.round(n * grant.exercise_price * 100) / 100, org.currency)}</strong></p> : null}
                {held && date && date < held && <Warning>This is before the holding period ends on {held}. The company may owe tax on it, so check with your accountant first.</Warning>}
                <Actions ready={Boolean(n && !tooMany && date)} pending={record.isPending} label="Record exercise" onBack={onBack}/>
            </form>
        </>
    );
}

function EndForm({grant, data, onBack}: Props) {
    const {org} = useOrg();
    const {saveGrant} = useEquityMutations(org.id);
    const [date, setDate] = useState(todayISO());
    // Null = follow the date; a typed value stays.
    const [keptText, setKept] = useState<string | null>(null);
    const [untilText, setUntil] = useState<string | null>(null);
    const exercised = data.entries.filter((e) => e.grant_id === grant.id && !e.voided_at).reduce((a, e) => a + e.shares, 0);
    const vested = date ? vestedOn(grant, data.adjustments, date) : 0;
    const shown = keptText ?? formatShares(Math.max(vested, exercised));
    const kept = shown.trim() === "0" ? 0 : parseShares(shown);
    const until = untilText ?? (date ? addDays(date, grant.exercise_window_days) : "");
    const keptError = kept == null ? "Use a whole number" : kept > grant.options ? "That's more than was granted" : kept < exercised ? `${formatShares(exercised)} were already exercised` : undefined;
    const dateBad = Boolean(date && grant.signed_on && date < grant.signed_on);
    const untilBad = Boolean(until && until < date);
    const held = heldLongEnoughFrom(grant, data.pools.find((p) => p.id === grant.pool_id)?.holding_months ?? 0);
    return (
        <>
            <FormHeader title="End vesting" description="When someone leaves, or a grant is cancelled. What they don't keep goes back to the pool."/>
            <form className="flex flex-col gap-4 px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (keptError || dateBad || untilBad) return;
                await saveGrant.mutateAsync({id: grant.id, values: {ended_on: date, ended_vested: kept, exercise_until: until}});
                onBack();
            }}>
                <Field id="n-date" label="Last day" error={dateBad ? "The grant wasn't signed yet" : undefined}>
                    <Input id="n-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}/>
                </Field>
                <Field id="n-kept" label="Options they keep" error={keptError} hint={`${formatShares(vested)} vested by then. Enter 0 to cancel all of them.`}>
                    <Input id="n-kept" inputMode="numeric" value={shown} onChange={(e) => setKept(e.target.value)}/>
                </Field>
                <Field id="n-until" label="Can exercise until" error={untilBad ? "Must be on or after the last day" : undefined}
                       hint={`The grant gives them ${grant.exercise_window_days} days. Unexercised options go back to the pool after this.`}>
                    <Input id="n-until" type="date" required value={until} onChange={(e) => setUntil(e.target.value)}/>
                </Field>
                {held && until && until < held && (kept ?? 0) > exercised && (
                    <Warning>They would have to exercise before the holding period ends on {held}, which the company may owe tax on. A later deadline avoids that, if the agreement allows it.</Warning>
                )}
                <Actions ready={Boolean(date && until && !keptError && !dateBad && !untilBad)} pending={saveGrant.isPending} label="End vesting" onBack={onBack}/>
            </form>
        </>
    );
}

function AdjustForm({grant, data, onBack}: Props) {
    const {org} = useOrg();
    const {addAdjustment} = useEquityMutations(org.id);
    const [kind, setKind] = useState<"pause" | "accelerate">("pause");
    const [date, setDate] = useState(todayISO());
    const [until, setUntil] = useState("");
    const [text, setText] = useState("");
    const n = parseShares(text);
    const left = date ? grant.options - vestedOn(grant, data.adjustments, date) : 0;
    const tooMany = n != null && n > left;
    const untilBad = Boolean(until && until < date);
    const ready = Boolean(date && (kind === "pause" ? until && !untilBad : n && !tooMany));
    return (
        <>
            <FormHeader title="Pause or accelerate" description="Changes when options vest, not how many were granted."/>
            <form className="flex flex-col gap-4 px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (!ready) return;
                await addAdjustment.mutateAsync({grant_id: grant.id, kind, occurred_on: date, until_on: kind === "pause" ? until : null, options: kind === "pause" ? null : n});
                onBack();
            }}>
                <div className="flex flex-col gap-1.5">
                    <div><Segmented label="Change" value={kind} onChange={setKind} options={[{value: "pause", label: "Pause"}, {value: "accelerate", label: "Accelerate"}]}/></div>
                    <p className="text-xs text-muted-foreground">{kind === "pause" ? "For example during unpaid leave. Later vesting dates move back by the same number of days." : "Extra options vest at once, for example as part of a leaving deal."}</p>
                </div>
                <Field id="a-date" label={kind === "pause" ? "First day" : "Date"}>
                    <Input id="a-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}/>
                </Field>
                {kind === "pause" ? (
                    <Field id="a-until" label="Last day" error={untilBad ? "Must be on or after the first day" : undefined}>
                        <Input id="a-until" type="date" required value={until} onChange={(e) => setUntil(e.target.value)}/>
                    </Field>
                ) : (
                    <Field id="a-options" label="Options" hint={`${formatShares(left)} not vested by then`}
                           error={text.trim() && !n ? "Use a whole number" : tooMany ? `Only ${formatShares(left)} not vested by then` : undefined}>
                        <Input id="a-options" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)}/>
                    </Field>
                )}
                <Actions ready={ready} pending={addAdjustment.isPending} label="Save" onBack={onBack}/>
            </form>
        </>
    );
}
