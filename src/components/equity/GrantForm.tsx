import {type FormEvent, useState} from "react";
import {Loader2, Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {decimal, Field, FormHeader} from "./forms";
import {price as formatPrice} from "./GrantFacts";
import {useOrg} from "@/hooks/useOrg";
import {useMoney} from "@/hooks/useMoney";
import {type EquityData, useEquityMutations} from "@/hooks/useEquity";
import {formatShares, HOLDER_KINDS, parseShares} from "@/lib/equity";
import {todayISO} from "@/lib/pipeline";
import {defaultTerms, INTERVALS, poolUse} from "@/lib/vesting";
import type {OptionGrant} from "@/lib/types";

const SIGNATURES = {qualified: "Qualified digital signature", notarized: "Notarized", other: "On paper or another way"};

const whole = (text: string, min: number, max: number) => {
    const n = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
    return n >= min && n <= max ? n : null;
};

export function GrantForm({grant, data, onDone}: {grant?: OptionGrant; data: EquityData; onDone: () => void}) {
    const {org} = useOrg();
    const money = useMoney();
    const {saveGrant, removeGrant} = useEquityMutations(org.id);
    const [holderId, setHolderId] = useState(grant?.stakeholder_id ?? "");
    const [poolId, setPoolId] = useState(grant?.pool_id ?? data.pools[0]?.id ?? "");
    const [classId, setClassId] = useState(grant?.class_id ?? data.classes[0]?.id ?? "");
    const [optionsText, setOptions] = useState(grant ? formatShares(grant.options) : "");
    const [priceText, setPrice] = useState(grant ? String(grant.exercise_price) : "");
    const [signedOn, setSignedOn] = useState(grant?.signed_on ?? "");
    const [signature, setSignature] = useState<OptionGrant["signature"]>(grant?.signature ?? null);
    const [start, setStart] = useState(grant?.vesting_start ?? todayISO());
    const [monthsText, setMonths] = useState(String(grant?.vesting_months ?? 48));
    const [cliffText, setCliff] = useState(String(grant?.cliff_months ?? 12));
    const [interval, setIntervalMonths] = useState(String(grant?.interval_months ?? 1));
    const [windowText, setWindow] = useState(String(grant?.exercise_window_days ?? 90));
    const [expires, setExpires] = useState(grant?.expires_on ?? "");
    const [note, setNote] = useState(grant?.note ?? "");

    // Advisors and employees usually have different terms; picking a person fills them in for a new grant.
    const pickHolder = (id: string) => {
        setHolderId(id);
        if (grant) return;
        const t = defaultTerms(data.holders.find((h) => h.id === id)?.kind);
        setMonths(String(t.vesting_months));
        setCliff(String(t.cliff_months));
    };

    const today = todayISO();
    const pool = data.pools.find((p) => p.id === poolId);
    const free = pool ? pool.reserved - data.grants.filter((g) => g.pool_id === poolId && g.id !== grant?.id).reduce((a, g) => a + poolUse(g, data.entries, today), 0) : 0;
    const options = parseShares(optionsText);
    const tooMany = options != null && !grant?.ended_on && options > free;
    const price = decimal(priceText);
    const nominal = data.classes.find((c) => c.id === classId)?.nominal_value ?? 0;
    const vesting = whole(monthsText, 1, 120);
    const cliff = whole(cliffText, 0, vesting ?? 120);
    const windowDays = whole(windowText, 0, 3650);
    const expiresBad = Boolean(expires && signedOn && expires <= signedOn);
    const ready = Boolean(holderId && pool && classId && options && !tooMany && price != null && start && vesting != null && cliff != null && windowDays != null && !expiresBad);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!ready || !options || price == null || vesting == null || cliff == null || windowDays == null) return;
        await saveGrant.mutateAsync({
            id: grant?.id,
            values: {
                stakeholder_id: holderId, pool_id: poolId, class_id: classId, options, exercise_price: price, signed_on: signedOn || null, signature,
                filed_on: grant?.filed_on && signedOn && grant.filed_on >= signedOn ? grant.filed_on : null, vesting_start: start,
                vesting_months: vesting, cliff_months: cliff, interval_months: Number(interval), exercise_window_days: windowDays, expires_on: expires || null, note: note.trim(),
            },
        });
        onDone();
    };

    return (
        <>
            <FormHeader title={grant ? "Edit grant" : "Add grant"} description="Options one person can turn into shares once they vest. Use the terms in the signed agreement."/>
            <form onSubmit={submit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
                <Field id="g-holder" label="Person">
                    <Select value={holderId} onValueChange={pickHolder}>
                        <SelectTrigger id="g-holder"><SelectValue placeholder="Choose a person"/></SelectTrigger>
                        <SelectContent>{data.holders.map((h) => <SelectItem key={h.id} value={h.id}>{h.name} ({HOLDER_KINDS[h.kind].toLowerCase()})</SelectItem>)}</SelectContent>
                    </Select>
                </Field>
                {data.pools.length > 1 && (
                    <Field id="g-pool" label="Pool">
                        <Select value={poolId} onValueChange={setPoolId}>
                            <SelectTrigger id="g-pool"><SelectValue/></SelectTrigger>
                            <SelectContent>{data.pools.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </Field>
                )}
                {data.classes.length > 1 && (
                    <Field id="g-class" label="Share class">
                        <Select value={classId} onValueChange={setClassId}>
                            <SelectTrigger id="g-class"><SelectValue/></SelectTrigger>
                            <SelectContent>{data.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </Field>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="g-options" label="Options" hint={`${formatShares(Math.max(0, free))} left in the pool`}
                           error={optionsText.trim() && !options ? "Use a whole number" : tooMany ? `Only ${formatShares(Math.max(0, free))} left in the pool` : undefined}>
                        <Input id="g-options" inputMode="numeric" value={optionsText} onChange={(e) => setOptions(e.target.value)} placeholder="100"/>
                    </Field>
                    <Field id="g-price" label={money.label("Exercise price")} error={priceText.trim() && price == null ? "Use a number like 1 or 1.25" : undefined}
                           hint={price != null && price < nominal ? `Below the nominal value of ${formatPrice(nominal, org.currency)}. Check this with your lawyer.` : "Per share"}>
                        <Input id="g-price" inputMode="decimal" value={priceText} onChange={(e) => setPrice(e.target.value)}/>
                    </Field>
                </div>
                <Field id="g-signed" label="Signed on" hint="Leave empty for a draft. A draft holds its options in the pool, and the person can't see it.">
                    <Input id="g-signed" type="date" value={signedOn} onChange={(e) => setSignedOn(e.target.value)}/>
                </Field>
                {signedOn && (
                    <Field id="g-signature" label="How it was signed" hint={pool?.filing_days ? "Decides whether the agreement has to be filed with the tax office." : undefined}>
                        <Select value={signature ?? "unset"} onValueChange={(v) => setSignature(v === "unset" ? null : v as OptionGrant["signature"])}>
                            <SelectTrigger id="g-signature"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="unset">Not recorded</SelectItem>
                                {Object.entries(SIGNATURES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </Field>
                )}
                <Field id="g-start" label="Vesting starts" hint="Often the person's first day. It can be before signing.">
                    <Input id="g-start" type="date" required value={start} onChange={(e) => setStart(e.target.value)}/>
                </Field>
                <div className="grid grid-cols-3 gap-4">
                    <Field id="g-months" label="Months" error={vesting == null ? "1 to 120" : undefined}>
                        <Input id="g-months" inputMode="numeric" value={monthsText} onChange={(e) => setMonths(e.target.value)}/>
                    </Field>
                    <Field id="g-cliff" label="Cliff" error={cliff == null ? `0 to ${vesting ?? 120}` : undefined}>
                        <Input id="g-cliff" inputMode="numeric" value={cliffText} onChange={(e) => setCliff(e.target.value)}/>
                    </Field>
                    <Field id="g-interval" label="Vests">
                        <Select value={interval} onValueChange={setIntervalMonths}>
                            <SelectTrigger id="g-interval"><SelectValue/></SelectTrigger>
                            <SelectContent>{Object.entries(INTERVALS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
                        </Select>
                    </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="g-window" label="Exercise window (days)" hint="After leaving" error={windowDays == null ? "0 to 3650" : undefined}>
                        <Input id="g-window" inputMode="numeric" value={windowText} onChange={(e) => setWindow(e.target.value)}/>
                    </Field>
                    <Field id="g-expires" label="Expire on (optional)" hint="Last day to exercise" error={expiresBad ? "Must be after signing" : undefined}>
                        <Input id="g-expires" type="date" value={expires} onChange={(e) => setExpires(e.target.value)}/>
                    </Field>
                </div>
                <Field id="g-note" label="Note (optional)" hint="Only owners see this.">
                    <Input id="g-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}/>
                </Field>
                <div className="flex items-center justify-between gap-2">
                    <Button type="submit" disabled={!ready || saveGrant.isPending}>{saveGrant.isPending && <Loader2 className="animate-spin"/>}Save grant</Button>
                    {grant && !grant.signed_on && (
                        <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={removeGrant.isPending} onClick={async () => {
                            await removeGrant.mutateAsync(grant.id);
                            onDone();
                        }}><Trash2/>Delete draft</Button>
                    )}
                </div>
            </form>
        </>
    );
}
