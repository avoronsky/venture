import type {Mandate, Priority, StageId} from "./pipeline";
import type {Contact} from "./contacts";
import type {EntryKind, HolderKind} from "./equity";

export type {Contact};

export type Role = "owner" | "editor" | "viewer";

export interface Organization {
    id: string;
    name: string;
    /** ISO 4217 code; all rounds in the organization use it. */
    currency: string;
    created_at: string;
}

/** An organization the signed-in user belongs to, with their role in it. */
export interface Membership {
    org: Organization;
    role: Role;
}

export interface Member {
    org_id: string;
    email: string;
    role: Role;
    invited_by: string | null;
    added_at: string;
}

export interface Investor {
    id: string;
    org_id: string;
    round_id: string;
    name: string;
    website: string;
    /** People at the investor; the first one is shown on cards. */
    contacts: Contact[];
    type: string;
    stage: StageId;
    priority: Priority;
    mandate: Mandate;
    check_min: number;
    check_max: number;
    amount: number;
    can_lead: boolean;
    via: string;
    geo: string;
    next_step: string;
    next_date: string | null;
    last_contact: string | null;
    notes: string;
    created_by: string | null;
    created_at: string;
    updated_at: string;
}

export type InvestorInput = Omit<Investor, "id" | "org_id" | "round_id" | "created_by" | "created_at" | "updated_at">;

export interface Activity {
    id: number;
    org_id: string;
    investor_id: string;
    kind: "note" | "stage" | "system";
    body: string;
    /** The day it happened, chosen by the author (defaults to the day it was written). */
    occurred_on: string;
    /** Who wrote it, or who caused a stage change. Null for history recorded before comments existed. */
    author_email: string | null;
    edited_at: string | null;
    created_by: string | null;
    created_at: string;
}

export interface CommentStats {
    investor_id: string;
    comment_count: number;
    last_comment_on: string | null;
}

export type RoundStatus = "active" | "closed";

/** One fundraising round (Seed, Series A, a bridge...). Each round has its own pipeline of investors. */
export interface Round {
    id: string;
    org_id: string;
    name: string;
    status: RoundStatus;
    target: number;
    instrument: string;
    cap: number;
    close_date: string | null;
    created_at: string;
    updated_at: string;
}

export type RoundInput = Pick<Round, "name" | "status" | "target" | "instrument" | "cap" | "close_date">;

/** An entry in the signed-in user's private investor database. */
export interface MyInvestor {
    id: string;
    name: string;
    type: string;
    website: string;
    contacts: Contact[];
    min_check: number;
    created_at: string;
    updated_at: string;
}

export type MyInvestorInput = Pick<MyInvestor, "name" | "type" | "website" | "contacts" | "min_check">;

export interface MyInvestorComment {
    id: number;
    investor_id: string;
    kind: "note";
    body: string;
    occurred_on: string;
    created_at: string;
    edited_at: string | null;
}

/** A named list of people an organization sends investor updates to. */
export interface RecipientList {
    id: string;
    org_id: string;
    name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

export interface RecipientListMember {
    id: string;
    list_id: string;
    org_id: string;
    email: string;
    name: string;
    firm: string;
    /** The pipeline investor this person was picked from, if any. */
    investor_id: string | null;
    created_at: string;
}

export type RecipientInput = Pick<RecipientListMember, "email" | "name" | "firm"> & {investor_id?: string | null};

/** draft → sending → sent, partial (some failed) or failed (none went out). */
export type UpdateStatus = "draft" | "sending" | "sent" | "partial" | "failed";

/** One investor update email. Only drafts can change. */
export interface InvestorUpdate {
    id: string;
    org_id: string;
    subject: string;
    body_html: string;
    status: UpdateStatus;
    list_id: string | null;
    /** The list's name when it was sent, kept if the list is renamed or deleted. */
    list_name: string | null;
    /** The Gmail account it was sent from. */
    sender_email: string | null;
    author_email: string | null;
    created_at: string;
    updated_at: string;
    sent_at: string | null;
    /** How it went out: sent by the app through Gmail, or sent from your own email and marked as sent here. */
    sent_via: "gmail" | "manual" | null;
    /** The step-by-step builder's answers the email was generated from (see lib/updateBuilder); null for HTML-only updates. */
    builder: unknown;
}

/** The outcome for one recipient of a sent update. */
export interface UpdateDelivery {
    id: number;
    update_id: string;
    org_id: string;
    email: string;
    name: string;
    firm: string;
    status: "pending" | "sent" | "failed";
    error: string | null;
    gmail_message_id: string | null;
    attempts: number;
    sent_at: string | null;
    updated_at: string;
}

/** A person or firm that holds, or will hold, equity in the organization. */
export interface Stakeholder {
    id: string;
    org_id: string;
    name: string;
    kind: HolderKind;
    email: string;
    /** The pipeline investor this holder came from, if any. */
    investor_id: string | null;
    created_at: string;
    updated_at: string;
}

export type StakeholderInput = Pick<Stakeholder, "name" | "kind" | "email" | "investor_id">;

export interface ShareClass {
    id: string;
    org_id: string;
    name: string;
    nominal_value: number;
    created_at: string;
}

/** One line of the share ledger. It never changes; a mistake is voided and stays visible. */
export interface ShareEntry {
    id: number;
    org_id: string;
    class_id: string;
    kind: EntryKind;
    /** Who gives up shares (transfer, cancel). */
    from_id: string | null;
    /** Who receives shares (issue, transfer). */
    to_id: string | null;
    shares: number;
    price_per_share: number | null;
    occurred_on: string;
    note: string;
    /** Set when the issue is an exercise of this option grant. */
    grant_id: string | null;
    author_email: string | null;
    created_at: string;
    voided_at: string | null;
    voided_by: string | null;
}

export type ShareEntryInput = Pick<ShareEntry, "class_id" | "kind" | "from_id" | "to_id" | "shares" | "price_per_share" | "occurred_on" | "note"> & {grant_id?: string};

/** One SAFE. A draft until it has a signing date; it becomes shares only when it converts. */
export interface Safe {
    id: string;
    org_id: string;
    stakeholder_id: string;
    amount: number;
    /** Its own currency, for the amount and the cap. It can differ from the organization's. */
    currency: string;
    /** Whether the cap includes the shares the SAFEs convert into. */
    cap_type: "post" | "pre";
    /** Null = uncapped. */
    cap: number | null;
    /** Percent off the next round's price. */
    discount: number;
    mfn: boolean;
    pro_rata: boolean;
    signed_on: string | null;
    ended_on: string | null;
    ended_as: "converted" | "cancelled" | null;
    note: string;
    created_at: string;
    updated_at: string;
}

export type SafeInput = Omit<Safe, "id" | "org_id" | "created_at" | "updated_at">;

/** Shares set aside for options. */
export interface OptionPool {
    id: string;
    org_id: string;
    name: string;
    reserved: number;
    approved_on: string;
    /** Months from signing during which exercising may cost extra tax. 0 = no such rule. */
    holding_months: number;
    /** Working days after signing to file an agreement with the tax office. 0 = no such rule. */
    filing_days: number;
    created_at: string;
    updated_at: string;
}

export type OptionPoolInput = Pick<OptionPool, "name" | "reserved" | "approved_on" | "holding_months" | "filing_days">;

/** What a grant's vesting is worked out from. Its holder can see all of this. */
export interface GrantTerms {
    id: string;
    options: number;
    exercise_price: number;
    /** Null = draft. */
    signed_on: string | null;
    vesting_start: string;
    vesting_months: number;
    cliff_months: number;
    /** 1 = monthly, 3 = quarterly, 12 = yearly. */
    interval_months: number;
    /** Days to exercise after leaving. */
    exercise_window_days: number;
    /** Last day to exercise, whatever happens. */
    expires_on: string | null;
    /** When vesting stopped, what the person kept, and the last day to exercise it. */
    ended_on: string | null;
    ended_vested: number | null;
    exercise_until: string | null;
}

export interface OptionGrant extends GrantTerms {
    org_id: string;
    pool_id: string;
    stakeholder_id: string;
    class_id: string;
    /** How the agreement was signed. Null = not recorded. */
    signature: "qualified" | "notarized" | "other" | null;
    /** When it was filed with the tax office. */
    filed_on: string | null;
    note: string;
    created_at: string;
    updated_at: string;
}

export type OptionGrantInput = Omit<OptionGrant, "id" | "org_id" | "created_at" | "updated_at">;

/** accelerate: options that vest that day. pause: days that don't count, up to and including until_on. */
export interface VestingAdjustment {
    id: string;
    org_id: string;
    grant_id: string;
    kind: "accelerate" | "pause";
    occurred_on: string;
    until_on: string | null;
    options: number | null;
    created_at: string;
}

export type VestingAdjustmentInput = Pick<VestingAdjustment, "grant_id" | "kind" | "occurred_on" | "until_on" | "options">;

/** One of the signed-in user's own grants, from my_equity(). */
export interface MyGrant {
    org_id: string;
    org_name: string;
    currency: string;
    class_name: string;
    holding_months: number;
    grant: GrantTerms;
    adjustments: Pick<VestingAdjustment, "grant_id" | "kind" | "occurred_on" | "until_on" | "options">[];
    exercises: Pick<ShareEntry, "grant_id" | "shares" | "occurred_on" | "voided_at">[];
}
