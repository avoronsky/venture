import {type FormEvent, type ReactNode, useState} from "react";
import {Loader2, Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {SheetDescription, SheetHeader, SheetTitle} from "@/components/ui/sheet";
import {Segmented} from "@/components/updates/EmailFrame";
import {useOrg} from "@/hooks/useOrg";
import {useMoney} from "@/hooks/useMoney";
import {useEquityMutations, useWonInvestors} from "@/hooks/useEquity";
import {capTable, ENTRY_KINDS, type EntryKind, formatShares, HOLDER_KINDS, type HolderKind, parseShares} from "@/lib/equity";
import {todayISO} from "@/lib/pipeline";
import type {OptionPool, ShareClass, ShareEntry, Stakeholder} from "@/lib/types";

export function Field({id, label, hint, error, children}: {id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode}) {
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {error ? <p className="text-xs text-destructive">{error}</p> : hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export function FormHeader({title, description}: {title: string; description: string}) {
    return (
        <SheetHeader className="border-b px-6 py-4 text-left">
            <SheetTitle className="text-xl">{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
    );
}

/** "0.01" or "0,01"; null when it isn't a number of zero or more. */
// eslint-disable-next-line react-refresh/only-export-components
export function decimal(text: string): number | null {
    const s = text.trim().replace(",", ".");
    return /^\d+(\.\d{1,6})?$/.test(s) ? Number(s) : null;
}

const NONE = "none";

export function HolderForm({holder, inUse, onDone}: {holder?: Stakeholder; inUse: boolean; onDone: () => void}) {
    const {org} = useOrg();
    const {saveHolder, removeHolder} = useEquityMutations(org.id);
    const {data: investors = []} = useWonInvestors(org.id, true);
    const [name, setName] = useState(holder?.name ?? "");
    const [kind, setKind] = useState<HolderKind>(holder?.kind ?? "founder");
    const [email, setEmail] = useState(holder?.email ?? "");
    const [investorId, setInvestorId] = useState<string | null>(holder?.investor_id ?? null);

    const pickInvestor = (id: string) => {
        const inv = investors.find((i) => i.id === id);
        setInvestorId(inv?.id ?? null);
        if (!inv) return;
        setKind("investor");
        if (!name.trim()) setName(inv.name);
        if (!email.trim()) setEmail(inv.email);
    };
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        await saveHolder.mutateAsync({id: holder?.id, values: {name, kind, email, investor_id: investorId}});
        onDone();
    };

    return (
        <>
            <FormHeader title={holder ? "Edit holder" : "Add holder"} description="A person or firm that holds, or will hold, equity."/>
            <form onSubmit={submit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
                {(investors.length > 0 || investorId) && (
                    <Field id="h-investor" label="From your pipeline" hint="Investors that committed or closed in any round.">
                        <Select value={investorId ?? NONE} onValueChange={pickInvestor}>
                            <SelectTrigger id="h-investor"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>Not linked</SelectItem>
                                {investors.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                                {investorId && !investors.some((i) => i.id === investorId) && <SelectItem value={investorId}>Linked investor</SelectItem>}
                            </SelectContent>
                        </Select>
                    </Field>
                )}
                <Field id="h-name" label="Name">
                    <Input id="h-name" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)}/>
                </Field>
                <Field id="h-kind" label="Type">
                    <Select value={kind} onValueChange={(v) => setKind(v as HolderKind)}>
                        <SelectTrigger id="h-kind"><SelectValue/></SelectTrigger>
                        <SelectContent>{Object.entries(HOLDER_KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
                    </Select>
                </Field>
                <Field id="h-email" label="Email (optional)" hint="Someone with option grants can sign in with this Google address and see their own signed grants, and nothing else.">
                    <Input id="h-email" type="email" maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)}/>
                </Field>
                <div className="flex items-center justify-between gap-2">
                    <Button type="submit" disabled={!name.trim() || saveHolder.isPending}>
                        {saveHolder.isPending && <Loader2 className="animate-spin"/>}{holder ? "Save" : "Add holder"}
                    </Button>
                    {holder && !inUse && (
                        <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={removeHolder.isPending}
                                onClick={async () => {
                                    await removeHolder.mutateAsync(holder.id);
                                    onDone();
                                }}><Trash2/>Remove</Button>
                    )}
                </div>
            </form>
        </>
    );
}

export function ClassForm({first, onDone}: {first: boolean; onDone: () => void}) {
    const {org} = useOrg();
    const money = useMoney();
    const {addClass} = useEquityMutations(org.id);
    const [name, setName] = useState(first ? "Common" : "");
    const [nominal, setNominal] = useState("");
    const value = decimal(nominal);
    return (
        <>
            <FormHeader title="Add share class" description="For example Common, or Seed Preferred."/>
            <form className="flex flex-col gap-4 px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (value == null) return;
                await addClass.mutateAsync({name, nominal: value});
                onDone();
            }}>
                <Field id="c-name" label="Name">
                    <Input id="c-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)}/>
                </Field>
                <Field id="c-nominal" label={money.label("Nominal value per share")} error={nominal.trim() && value == null ? "Use a number like 1 or 0.01" : undefined}
                       hint="From your articles of association. It can't be changed here later, so check it first.">
                    <Input id="c-nominal" required inputMode="decimal" placeholder="1 or 0.01" value={nominal} onChange={(e) => setNominal(e.target.value)}/>
                </Field>
                <div><Button type="submit" disabled={!name.trim() || value == null || addClass.isPending}>
                    {addClass.isPending && <Loader2 className="animate-spin"/>}Add class
                </Button></div>
            </form>
        </>
    );
}

const VERB: Record<EntryKind, string> = {
    issue: "New shares are created for a holder.",
    transfer: "Existing shares move from one holder to another.",
    cancel: "A holder's shares cease to exist, for example after a buyback.",
};

export function EntryForm({holders, classes, entries, onDone}: {
    holders: Stakeholder[]; classes: ShareClass[]; entries: ShareEntry[]; onDone: () => void;
}) {
    const {org} = useOrg();
    const money = useMoney();
    const {record} = useEquityMutations(org.id);
    const [kind, setKind] = useState<EntryKind>("issue");
    const [classId, setClassId] = useState(classes[0]?.id ?? "");
    const [fromId, setFromId] = useState("");
    const [toId, setToId] = useState("");
    const [sharesText, setShares] = useState("");
    const [priceText, setPrice] = useState("");
    const [date, setDate] = useState(todayISO());
    const [note, setNote] = useState("");

    const shares = parseShares(sharesText);
    const price = priceText.trim() ? decimal(priceText) : null;
    const priceBad = Boolean(priceText.trim()) && price == null;
    const needsFrom = kind !== "issue", needsTo = kind !== "cancel";
    const available = needsFrom && fromId && date
        ? capTable(entries, holders, classes, date).rows.find((r) => r.holder.id === fromId)?.byClass[classId] ?? 0 : null;
    const tooMany = shares != null && available != null && shares > available;
    const ready = Boolean(classId && date && shares && !priceBad && !tooMany && (!needsFrom || fromId) && (!needsTo || toId) && !(needsFrom && needsTo && fromId === toId));

    const holderSelect = (id: string, value: string, set: (v: string) => void, exclude?: string) => (
        <Select value={value} onValueChange={set}>
            <SelectTrigger id={id}><SelectValue placeholder="Choose a holder"/></SelectTrigger>
            <SelectContent>{holders.filter((h) => h.id !== exclude).map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
        </Select>
    );

    return (
        <>
            <FormHeader title="Record shares" description="Adds an entry to the ledger. The cap table is worked out from it."/>
            <form className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (!ready || !shares) return;
                await record.mutateAsync({
                    kind, class_id: classId, shares, price_per_share: price, occurred_on: date, note,
                    from_id: needsFrom ? fromId : null, to_id: needsTo ? toId : null,
                });
                onDone();
            }}>
                <div className="flex flex-col gap-1.5">
                    <Segmented label="Kind of entry" value={kind} onChange={setKind}
                               options={(Object.keys(ENTRY_KINDS) as EntryKind[]).map((k) => ({value: k, label: ENTRY_KINDS[k]}))}/>
                    <p className="text-xs text-muted-foreground">{VERB[kind]}</p>
                </div>
                {needsFrom && <Field id="e-from" label="From">{holderSelect("e-from", fromId, setFromId)}</Field>}
                {needsTo && <Field id="e-to" label="To">{holderSelect("e-to", toId, setToId, needsFrom ? fromId : undefined)}</Field>}
                <Field id="e-class" label="Share class">
                    <Select value={classId} onValueChange={setClassId}>
                        <SelectTrigger id="e-class"><SelectValue/></SelectTrigger>
                        <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="e-shares" label="Shares" hint={available != null ? `${formatShares(available)} held on that date` : undefined}
                           error={sharesText.trim() && shares == null ? "Use a whole number" : tooMany ? `Only ${formatShares(available!)} held on that date` : undefined}>
                        <Input id="e-shares" inputMode="numeric" value={sharesText} onChange={(e) => setShares(e.target.value)} placeholder="1,000"/>
                    </Field>
                    <Field id="e-price" label={money.label("Price per share")} hint="Optional" error={priceBad ? "Use a number like 1.25" : undefined}>
                        <Input id="e-price" inputMode="decimal" value={priceText} onChange={(e) => setPrice(e.target.value)}/>
                    </Field>
                </div>
                <Field id="e-date" label="Date">
                    <Input id="e-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}/>
                </Field>
                <Field id="e-note" label="Note (optional)">
                    <Input id="e-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Founders' agreement, resolution number…"/>
                </Field>
                <div><Button type="submit" disabled={!ready || record.isPending}>{record.isPending && <Loader2 className="animate-spin"/>}Record</Button></div>
            </form>
        </>
    );
}

export function PoolForm({pool, onDone}: {pool?: OptionPool; onDone: () => void}) {
    const {org} = useOrg();
    const {savePool, removePool} = useEquityMutations(org.id);
    const [name, setName] = useState(pool?.name ?? "Option pool");
    const [text, setText] = useState(pool ? formatShares(pool.reserved) : "");
    const [date, setDate] = useState(pool?.approved_on ?? todayISO());
    const [holdingText, setHolding] = useState(pool?.holding_months ? String(pool.holding_months) : "");
    const holding = holdingText.trim() ? Number(holdingText) : 0;
    const [filingText, setFiling] = useState(pool?.filing_days ? String(pool.filing_days) : "");
    const filing = filingText.trim() ? Number(filingText) : 0;
    const filingBad = !Number.isInteger(filing) || filing < 0 || filing > 90;
    const holdingBad = !Number.isInteger(holding) || holding < 0 || holding > 120;
    const reserved = parseShares(text);
    return (
        <>
            <FormHeader title={pool ? "Edit option pool" : "Add option pool"} description="Shares set aside for employee and advisor options. They count as fully diluted, not as issued."/>
            <form className="flex flex-col gap-4 px-6 py-5" onSubmit={async (e) => {
                e.preventDefault();
                if (!reserved || holdingBad || filingBad) return;
                await savePool.mutateAsync({id: pool?.id, values: {name, reserved, approved_on: date, holding_months: holding, filing_days: filing}});
                onDone();
            }}>
                <Field id="p-name" label="Name"><Input id="p-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)}/></Field>
                <Field id="p-reserved" label="Shares reserved" hint="The whole pool, options already promised included." error={text.trim() && !reserved ? "Use a whole number" : undefined}>
                    <Input id="p-reserved" required inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} placeholder="1,000"/>
                </Field>
                <Field id="p-date" label="Approved on"><Input id="p-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}/></Field>
                <Field id="p-holding" label="Tax holding period in months (optional)" error={holdingBad ? "Use a whole number from 0 to 120" : undefined}
                       hint="In some countries, exercising sooner than this after the grant is taxed. Estonia's period is 36. Check yours with your lawyer.">
                    <Input id="p-holding" inputMode="numeric" value={holdingText} onChange={(e) => setHolding(e.target.value)} placeholder="None"/>
                </Field>
                <Field id="p-filing" label="Working days to file agreements (optional)" error={filingBad ? "Use a whole number from 0 to 90" : undefined}
                       hint="For countries where the tax office needs agreements that weren't signed with a qualified digital signature or notarized. Estonia's limit is 5.">
                    <Input id="p-filing" inputMode="numeric" value={filingText} onChange={(e) => setFiling(e.target.value)} placeholder="None"/>
                </Field>
                <div className="flex items-center justify-between gap-2">
                    <Button type="submit" disabled={!name.trim() || !reserved || !date || holdingBad || filingBad || savePool.isPending}>{savePool.isPending && <Loader2 className="animate-spin"/>}{pool ? "Save" : "Add pool"}</Button>
                    {pool && <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={removePool.isPending} onClick={async () => {
                        await removePool.mutateAsync(pool.id);
                        onDone();
                    }}><Trash2/>Remove</Button>}
                </div>
            </form>
        </>
    );
}
