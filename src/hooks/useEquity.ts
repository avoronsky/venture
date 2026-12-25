import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {errorMessage, supabase} from "@/lib/supabase";
import {normalizeContacts} from "@/lib/contacts";
import type {OptionPool, OptionPoolInput, Safe, SafeInput, ShareClass, ShareEntry, ShareEntryInput, Stakeholder, StakeholderInput} from "@/lib/types";

// Everything lives under [orgId, "equity"], so realtime can refresh it all with one key.
export const equityKeys = {
    all: (orgId: string) => [orgId, "equity"] as const,
    table: (orgId: string) => [orgId, "equity", "table"] as const,
    investors: (orgId: string) => [orgId, "equity", "won-investors"] as const,
};

const PAGE = 1000;

/** The API returns at most 1,000 rows at a time, and a partial ledger would give wrong totals. */
async function fetchAll<T>(table: string, orgId: string, order: string): Promise<T[]> {
    const rows: T[] = [];
    for (; ;) {
        const {data, error} = await supabase.from(table).select("*").eq("org_id", orgId)
            .order(order).order("id").range(rows.length, rows.length + PAGE - 1);
        if (error) throw error;
        rows.push(...(data as T[]));
        if (data.length < PAGE) return rows;
    }
}

/** Everything the cap table is worked out from: holders, share classes, the ledger, SAFEs and option pools. */
export function useEquity(orgId: string) {
    return useQuery({
        queryKey: equityKeys.table(orgId),
        queryFn: async () => {
            const [holders, classes, entries, safes, pools] = await Promise.all([
                fetchAll<Stakeholder>("stakeholders", orgId, "name"),
                fetchAll<ShareClass>("share_classes", orgId, "created_at"),
                fetchAll<ShareEntry>("share_entries", orgId, "occurred_on"),
                fetchAll<Safe>("safes", orgId, "created_at"),
                fetchAll<OptionPool>("option_pools", orgId, "approved_on"),
            ]);
            return {
                holders,
                safes: safes.map((s) => ({...s, amount: Number(s.amount), cap: s.cap == null ? null : Number(s.cap), discount: Number(s.discount) || 0})),
                pools: pools.map((p) => ({...p, reserved: Number(p.reserved)})),
                classes: classes.map((c) => ({...c, nominal_value: Number(c.nominal_value) || 0})),
                entries: entries.map((e) => ({
                    ...e, shares: Number(e.shares), price_per_share: e.price_per_share == null ? null : Number(e.price_per_share),
                })),
            };
        },
    });
}

export interface WonInvestor {
    id: string;
    name: string;
    email: string;
    /** Their amount in the pipeline, and their round's cap; 0 when not set. */
    amount: number;
    cap: number;
}

/** Investors that committed or closed in any round, to add as holders. */
export function useWonInvestors(orgId: string, enabled: boolean) {
    return useQuery({
        queryKey: equityKeys.investors(orgId),
        enabled,
        queryFn: async (): Promise<WonInvestor[]> => {
            const {data, error} = await supabase.from("investors").select("id, name, contacts, amount, rounds(cap)")
                .eq("org_id", orgId).in("stage", ["committed", "closed"]).order("name");
            if (error) throw error;
            return (data ?? []).map((i) => ({
                id: i.id, name: i.name, email: normalizeContacts(i.contacts)[0]?.email?.toLowerCase() ?? "",
                amount: Number(i.amount) || 0, cap: Number((i.rounds as unknown as {cap: number} | null)?.cap) || 0,
            }));
        },
    });
}

function onError(error: unknown) {
    const code = (error as {code?: string} | null)?.code;
    toast.error(code === "23505" ? "That name is already used." : code === "23503" ? "It has shares or a SAFE, so it can't be deleted." : errorMessage(error));
}

export function useEquityMutations(orgId: string) {
    const qc = useQueryClient();
    const onSuccess = () => qc.invalidateQueries({queryKey: equityKeys.all(orgId)});

    const saveHolder = useMutation({
        mutationFn: async ({id, values}: {id?: string; values: StakeholderInput}) => {
            const row = {...values, name: values.name.trim(), email: values.email.trim().toLowerCase()};
            const {error} = id
                ? await supabase.from("stakeholders").update(row).eq("id", id).eq("org_id", orgId)
                : await supabase.from("stakeholders").insert({...row, org_id: orgId});
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    const removeHolder = useMutation({
        mutationFn: async (id: string) => {
            const {error} = await supabase.from("stakeholders").delete().eq("id", id).eq("org_id", orgId);
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    const addClass = useMutation({
        mutationFn: async ({name, nominal}: {name: string; nominal: number}) => {
            const {error} = await supabase.from("share_classes").insert({org_id: orgId, name: name.trim(), nominal_value: nominal});
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    const record = useMutation({
        mutationFn: async (values: ShareEntryInput) => {
            const {error} = await supabase.from("share_entries").insert({...values, note: values.note.trim(), org_id: orgId});
            if (error) throw error;
        },
        onSuccess: () => {
            toast.success("Recorded in the ledger");
            return onSuccess();
        },
        onError,
    });

    const voidEntry = useMutation({
        mutationFn: async (id: number) => {
            const {error} = await supabase.from("share_entries").update({voided_at: new Date().toISOString()}).eq("id", id).eq("org_id", orgId);
            if (error) throw error;
        },
        onSuccess: () => {
            toast.success("Entry voided");
            return onSuccess();
        },
        onError,
    });

    /** Saves a SAFE. For an investor that isn't a holder yet, adds the holder first. */
    const saveSafe = useMutation({
        mutationFn: async ({id, values, newHolder}: {id?: string; values: SafeInput; newHolder?: WonInvestor}) => {
            let holderId = values.stakeholder_id;
            if (newHolder) {
                const {data, error} = await supabase.from("stakeholders")
                    .insert({org_id: orgId, name: newHolder.name.trim(), kind: "investor", email: newHolder.email, investor_id: newHolder.id}).select("id").single();
                if (error) throw error;
                holderId = data.id;
            }
            const row = {...values, stakeholder_id: holderId, note: values.note.trim()};
            const {error} = id
                ? await supabase.from("safes").update(row).eq("id", id).eq("org_id", orgId)
                : await supabase.from("safes").insert({...row, org_id: orgId});
            if (error) throw error;
        },
        onSuccess: () => {
            toast.success("SAFE saved");
        },
        onError,
        // Also after an error: the holder may have been added.
        onSettled: onSuccess,
    });

    const removeSafe = useMutation({
        mutationFn: async (id: string) => {
            const {error} = await supabase.from("safes").delete().eq("id", id).eq("org_id", orgId);
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    const savePool = useMutation({
        mutationFn: async ({id, values}: {id?: string; values: OptionPoolInput}) => {
            const row = {...values, name: values.name.trim()};
            const {error} = id
                ? await supabase.from("option_pools").update(row).eq("id", id).eq("org_id", orgId)
                : await supabase.from("option_pools").insert({...row, org_id: orgId});
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    const removePool = useMutation({
        mutationFn: async (id: string) => {
            const {error} = await supabase.from("option_pools").delete().eq("id", id).eq("org_id", orgId);
            if (error) throw error;
        },
        onSuccess,
        onError,
    });

    return {saveHolder, removeHolder, addClass, record, voidEntry, saveSafe, removeSafe, savePool, removePool};
}
