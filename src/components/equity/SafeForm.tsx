import {type FormEvent, useState} from "react";
import {Loader2, Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Checkbox} from "@/components/ui/checkbox";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {Segmented} from "@/components/updates/EmailFrame";
import {Field, FormHeader} from "./forms";
import {useOrg} from "@/hooks/useOrg";
import {useEquityMutations, type WonInvestor} from "@/hooks/useEquity";
import {formatPercent} from "@/lib/equity";
import {postMoneyShare} from "@/lib/safes";
import {CURRENCIES, parseMoney} from "@/lib/pipeline";
import type {Safe, Stakeholder} from "@/lib/types";

const text = (n: number | null | undefined) => (n ? n.toLocaleString("en-US") : "");
type Ending = "open" | "converted" | "cancelled";

export function SafeForm({safe, holders, investors, investorId, onDone}: {
    safe?: Safe; holders: Stakeholder[]; investors: WonInvestor[];
    /** Opened from this pipeline investor. */
    investorId?: string | null; onDone: () => void;
}) {
    const {org} = useOrg();
    const {saveSafe, removeSafe} = useEquityMutations(org.id);
    // A pipeline investor may already be a holder, linked or added by name.
    const holderOf = (i: WonInvestor) => holders.find((h) => h.investor_id === i.id)
        ?? holders.find((h) => h.name.trim().toLowerCase() === i.name.trim().toLowerCase());
    const fresh = investors.filter((i, n) => !holderOf(i)
        && investors.findIndex((x) => x.name.trim().toLowerCase() === i.name.trim().toLowerCase()) === n);
    const from = investors.find((i) => i.id === investorId);
    const keyOf = (i: WonInvestor) => {
        const h = holderOf(i);
        return h ? `h:${h.id}` : `i:${(fresh.find((x) => x.name.trim().toLowerCase() === i.name.trim().toLowerCase()) ?? i).id}`;
    };

    const [who, setWho] = useState(safe ? `h:${safe.stakeholder_id}` : from ? keyOf(from) : "");
    const [amountText, setAmount] = useState(text(safe?.amount ?? from?.amount));
    const [currency, setCurrency] = useState(safe?.currency ?? org.currency);
    const [capType, setCapType] = useState<Safe["cap_type"]>(safe?.cap_type ?? "post");
    const [capText, setCap] = useState(text(safe ? safe.cap : from?.cap));
    const [discountText, setDiscount] = useState(safe?.discount ? String(safe.discount) : "");
    const [mfn, setMfn] = useState(safe?.mfn ?? false);
    const [proRata, setProRata] = useState(safe?.pro_rata ?? false);
    const [signedOn, setSignedOn] = useState(safe?.signed_on ?? "");
    const [ending, setEnding] = useState<Ending>(safe?.ended_as ?? "open");
    const [endedOn, setEndedOn] = useState(safe?.ended_on ?? "");
    const [note, setNote] = useState(safe?.note ?? "");

    const pick = (key: string) => {
        setWho(key);
        const inv = key.startsWith("i:") ? investors.find((i) => i.id === key.slice(2)) : undefined;
        if (inv && !amountText.trim()) setAmount(text(inv.amount));
        if (inv && !capText.trim()) setCap(text(inv.cap));
    };

    const amount = parseMoney(amountText);
    const cap = capText.trim() ? parseMoney(capText) : null;
    const discount = discountText.trim() ? Number(discountText.replace(",", ".")) : 0;
    const discountBad = !(discount >= 0 && discount < 100);
    const capBad = cap === 0 ? "Use a number like 5M" : cap && amount >= cap ? "The cap has to be more than the amount" : undefined;
    const endBad = ending !== "open" && (!signedOn || !endedOn || endedOn < signedOn);
    const ready = Boolean(who && amount && !capBad && !discountBad && !endBad);
    const share = amount && cap && !capBad ? postMoneyShare({amount, cap, cap_type: capType}) : null;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!ready) return;
        await saveSafe.mutateAsync({
            id: safe?.id,
            newHolder: who.startsWith("i:") ? investors.find((i) => i.id === who.slice(2)) : undefined,
            values: {
                stakeholder_id: who.slice(2), amount, currency, cap_type: capType, cap, discount, mfn, pro_rata: proRata, signed_on: signedOn || null,
                ended_as: ending === "open" ? null : ending, ended_on: ending === "open" ? null : endedOn, note,
            },
        });
        onDone();
    };

    return (
        <>
            <FormHeader title={safe ? "Edit SAFE" : "Add SAFE"} description="One agreement. An investor can have several."/>
            <form onSubmit={submit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
                <Field id="s-who" label="Investor" hint={fresh.length ? "Investors from your pipeline become holders when you save." : undefined}>
                    <Select value={who} onValueChange={pick}>
                        <SelectTrigger id="s-who"><SelectValue placeholder="Choose an investor"/></SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                {holders.map((h) => <SelectItem key={h.id} value={`h:${h.id}`}>{h.name}</SelectItem>)}
                                {fresh.map((i) => <SelectItem key={i.id} value={`i:${i.id}`}>{i.name} (pipeline)</SelectItem>)}
                            </SelectGroup>
                        </SelectContent>
                    </Select>
                </Field>
                <div className="grid grid-cols-[1fr_7rem] gap-4">
                    <Field id="s-amount" label="Amount" error={amountText.trim() && !amount ? "Use a number like 250K" : undefined}>
                        <Input id="s-amount" inputMode="decimal" value={amountText} onChange={(e) => setAmount(e.target.value)} placeholder="250K"/>
                    </Field>
                    <Field id="s-currency" label="Currency">
                        <Select value={currency} onValueChange={setCurrency}>
                            <SelectTrigger id="s-currency"><SelectValue/></SelectTrigger>
                            <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.code}</SelectItem>)}</SelectContent>
                        </Select>
                    </Field>
                </div>
                <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">Cap type</span>
                    <div><Segmented label="Cap type" value={capType} onChange={setCapType} options={[{value: "post", label: "Post-money"}, {value: "pre", label: "Pre-money"}]}/></div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="s-cap" label="Valuation cap" error={capBad}
                           hint={share != null ? `${formatPercent(share)} of the company before new money` : "Leave empty if uncapped"}>
                        <Input id="s-cap" inputMode="decimal" value={capText} onChange={(e) => setCap(e.target.value)} placeholder="5M"/>
                    </Field>
                    <Field id="s-discount" label="Discount (%)" hint="Off the next round's price" error={discountBad ? "Use a number from 0 to 99" : undefined}>
                        <Input id="s-discount" inputMode="decimal" value={discountText} onChange={(e) => setDiscount(e.target.value)} placeholder="0"/>
                    </Field>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                    <Label className="flex items-center gap-2 font-normal"><Checkbox className="mr-2" checked={mfn} onCheckedChange={(v) => setMfn(v === true)}/>Most favored nation</Label>
                    <Label className="flex items-center gap-2 font-normal"><Checkbox className="mr-2" checked={proRata} onCheckedChange={(v) => setProRata(v === true)}/>Pro-rata right</Label>
                </div>
                <Field id="s-signed" label="Signed on" hint="Leave empty for a draft. Drafts don't count toward ownership.">
                    <Input id="s-signed" type="date" value={signedOn} onChange={(e) => setSignedOn(e.target.value)}/>
                </Field>
                {safe?.signed_on && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id="s-ending" label="Status" hint={ending === "converted" ? "Also record the new shares in the ledger." : undefined}>
                            <Select value={ending} onValueChange={(v) => setEnding(v as Ending)}>
                                <SelectTrigger id="s-ending"><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="open">Outstanding</SelectItem>
                                    <SelectItem value="converted">Converted</SelectItem>
                                    <SelectItem value="cancelled">Cancelled</SelectItem>
                                </SelectContent>
                            </Select>
                        </Field>
                        {ending !== "open" && (
                            <Field id="s-ended" label={ending === "converted" ? "Converted on" : "Cancelled on"} error={endedOn && endBad ? "Must be on or after signing" : undefined}>
                                <Input id="s-ended" type="date" required value={endedOn} onChange={(e) => setEndedOn(e.target.value)}/>
                            </Field>
                        )}
                    </div>
                )}
                <Field id="s-note" label="Note (optional)">
                    <Input id="s-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}/>
                </Field>
                <div className="flex items-center justify-between gap-2">
                    <Button type="submit" disabled={!ready || saveSafe.isPending}>{saveSafe.isPending && <Loader2 className="animate-spin"/>}Save SAFE</Button>
                    {safe && !safe.signed_on && (
                        <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={removeSafe.isPending} onClick={async () => {
                            await removeSafe.mutateAsync(safe.id);
                            onDone();
                        }}><Trash2/>Delete draft</Button>
                    )}
                </div>
            </form>
        </>
    );
}
