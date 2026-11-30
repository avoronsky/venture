import {Bot, ChevronDown, Code2, Copy, Heading, Mail} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {htmlToText} from "@/lib/mime";
import {emailFragment, forClaude} from "@/lib/updateCopy";
import {cn} from "@/lib/utils";

/**
 * Copies the email as formatted content. Pasted into Gmail, Outlook or Apple Mail, it keeps its
 * headings, lists and table. Plain text goes along for apps that don't take formatting.
 */
async function copyEmail(html: string): Promise<boolean> {
    const fragment = emailFragment(html);
    try {
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
            await navigator.clipboard.write([new ClipboardItem({
                "text/html": new Blob([fragment], {type: "text/html"}),
                "text/plain": new Blob([htmlToText(html)], {type: "text/plain"}),
            })]);
        } else {
            await navigator.clipboard.writeText(htmlToText(html));
        }
        return true;
    } catch {
        return false;
    }
}

async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

const done = (ok: boolean, what: string, description?: string) =>
    ok ? toast.success(`${what} copied`, {description}) : toast.error("Couldn't copy. Allow clipboard access for this site and try again.");

interface CopyProps {
    /** As the recipient will see them: placeholders already filled in. */
    subject: string;
    html: string;
    /** The template, with placeholders, for Claude. */
    templateSubject: string;
    templateHtml: string;
    sentAt?: string | null;
    listName?: string | null;
    /** Who the copied email is personalized for, shown in the confirmation. */
    personalizedFor: string;
}

/** Copy the email to send it yourself, or copy the update for Claude to write the next one. */
export function CopyMenu({primary = false, className, ...p}: CopyProps & {primary?: boolean; className?: string}) {
    const copyMail = async () => done(await copyEmail(p.html), "Email",
        `Personalized ${p.personalizedFor}. Paste it into a new email; then copy the subject.`);
    return (
        <div className={cn("flex", className)}>
            <Button variant={primary ? "default" : "outline"} className="flex-1 rounded-r-none" onClick={copyMail}
                    title="Copy the email with its formatting, to paste into Gmail or Outlook">
                <Copy/>Copy email
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant={primary ? "default" : "outline"} size="icon" aria-label="More ways to copy"
                            className={cn("rounded-l-none", primary ? "border-l border-l-background/25" : "border-l-0")}>
                        <ChevronDown/>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                    <DropdownMenuItem onSelect={copyMail} className="items-start gap-2.5">
                        <Mail className="mt-0.5"/>
                        <span><span className="block">Email</span><span className="block text-xs text-muted-foreground">Formatted, to paste into Gmail or Outlook</span></span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={async () => done(await copyText(p.subject), "Subject")} className="items-start gap-2.5">
                        <Heading className="mt-0.5"/>
                        <span><span className="block">Subject</span><span className="block truncate text-xs text-muted-foreground">{p.subject || "(no subject)"}</span></span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={async () => done(await copyText(p.html), "HTML")} className="items-start gap-2.5">
                        <Code2 className="mt-0.5"/>
                        <span><span className="block">HTML source</span><span className="block text-xs text-muted-foreground">For mail apps that accept HTML</span></span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator/>
                    <DropdownMenuItem className="items-start gap-2.5"
                                      onSelect={async () => done(await copyText(forClaude({subject: p.templateSubject, html: p.templateHtml, sentAt: p.sentAt, listName: p.listName})),
                                          "Update for Claude", "Paste it to Claude with this month's notes to draft the next update.")}>
                        <Bot className="mt-0.5"/>
                        <span><span className="block">For Claude</span><span className="block text-xs text-muted-foreground">Subject, text and HTML, to write or polish the next update with the investor-update skill</span></span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
