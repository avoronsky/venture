import {toCSV} from "./csv";
import {STAGE_BY_ID, todayISO} from "./pipeline";
import type {Investor} from "./types";
import {contactsToText} from "./contacts";

const EXPORT_COLS: (keyof Investor)[] = ["name", "website", "contacts", "type", "stage", "priority", "mandate", "check_min", "check_max", "amount", "can_lead", "via", "geo", "next_step", "next_date", "last_contact", "notes"];

export function downloadInvestorsCSV(investors: Investor[], orgName: string) {
    const csv = toCSV(EXPORT_COLS as string[], investors.map((r) => EXPORT_COLS.map((c) => (c === "stage" ? STAGE_BY_ID[r.stage].name : c === "contacts" ? contactsToText(r.contacts) : r[c]))));
    saveCSV(csv, `${slug(orgName) || "pipeline"}-pipeline-${todayISO()}`);
}

/** Downloads a table as "<title in kebab case>.csv". */
export function downloadCSV(title: string, header: string[], rows: unknown[][]) {
    saveCSV(toCSV(header, rows), slug(title) || "export");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Downloads an iCalendar file as "<title in kebab case>.ics". */
export function downloadICS(title: string, ics: string) {
    saveFile(ics, "text/calendar;charset=utf-8", `${slug(title) || "calendar"}.ics`);
}

const saveCSV = (csv: string, name: string) => saveFile(csv, "text/csv;charset=utf-8", `${name}.csv`);

function saveFile(text: string, type: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const a = Object.assign(document.createElement("a"), {href: url, download: name});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
