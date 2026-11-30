// Turning an update into something to paste elsewhere: into Gmail or Outlook while the app can't send,
// or into a chat with Claude to write the next one. No app imports, so it can be unit-tested with plain Node.

import {htmlToText} from "./mime.ts";

/** What's inside <body>, without the document wrapper, which mail apps drop or mangle when pasting. */
export function emailFragment(html: string): string {
    const m = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
    return (m ? m[1] : html.replace(/<!DOCTYPE[^>]*>|<\/?html\b[^>]*>|<head\b[\s\S]*?<\/head>/gi, "")).trim();
}

/**
 * A previous update, ready to paste into Claude with the investor-update skill. The text is for reading
 * the numbers and items; the HTML is there so the next update keeps exactly the same structure and styling.
 */
export function forClaude(u: {subject: string; html: string; sentAt?: string | null; listName?: string | null}): string {
    const when = u.sentAt ? new Date(u.sentAt).toLocaleDateString("en-US", {year: "numeric", month: "long", day: "numeric"}) : null;
    const meta = [when ? `sent ${when}` : "not sent yet", u.listName ? `to ${u.listName}` : null].filter(Boolean).join(", ");
    return [
        `Previous investor update (${meta}). Use it with the investor-update skill: carry over the numbers, last month's commitments and open asks, and keep the same structure.`,
        "",
        `Subject: ${u.subject}`,
        "",
        htmlToText(u.html),
        "",
        "HTML:",
        "```html",
        u.html.trim(),
        "```",
        "",
    ].join("\n");
}
