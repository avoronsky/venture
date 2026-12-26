import {type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {AlertTriangle, Braces, Check, CheckCheck, Code2, Eye, FlaskConical, ListOrdered, Loader2, Monitor, PenLine, RefreshCw, Send, Smartphone, Trash2} from "lucide-react";
import {toast} from "sonner";
import {useOrg} from "@/hooks/useOrg";
import {useGmail} from "@/hooks/useGmail";
import {rememberUpdateList, useListMembers, useRecipientLists, useUpdateMutations} from "@/hooks/useUpdates";
import type {SendRunner} from "@/hooks/useSendRunner";
import {EmailPreview, Segmented, VisualEditor} from "@/components/updates/EmailFrame";
import {GmailAccount, SendProgressBar} from "@/components/updates/bits";
import {CopyMenu} from "@/components/updates/CopyMenu";
import {MarketStatusOptions, StepForm} from "@/components/updates/StepForms";
import {ReviewChecklist, StepCard, StepRail} from "@/components/updates/StepRail";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {blankPlaceholders, PLACEHOLDERS, type RecipientFields, renderTemplate, unknownPlaceholders} from "@/lib/emailTemplate";
import {sendGmail} from "@/lib/gmail";
import type {InvestorUpdate} from "@/lib/types";
import {type Builder, emptyBuilder, readBuilder, renderBuilder, type StepId, subjectFor} from "@/lib/updateBuilder";
import {cn} from "@/lib/utils";

const SAMPLE: RecipientFields = {email: "ann@example.com", name: "Ann Lee", firm: "Example Capital"};
/** Nobody in particular: personal fields show their fallback ("Hi there,"). What a copied email for a group uses. */
const ANYONE: RecipientFields = {email: "", name: "", firm: ""};
const ANYONE_KEY = "__anyone";
const NO_LIST = "none";
/** Editor and preview: tall enough to write in, leaving room for the sticky bar. */
const PANE_HEIGHT = "h-[60svh] min-h-[380px] xl:h-[64svh]";

type Saved = Pick<InvestorUpdate, "subject" | "body_html" | "list_id"> & {builder: Builder | null};

/**
 * Writing a draft. Built step by step (Basics … Sign-off), each step generating its part of the email, then
 * Review & polish with the visual or HTML editor. Updates written as HTML (before the builder, or pasted from
 * Claude) open straight in the editor. A live personalized preview, copy, mark as sent, test and send.
 */
export function Composer({update, runner}: {update: InvestorUpdate; runner: SendRunner}) {
    const {org} = useOrg();
    const navigate = useNavigate();
    const gmail = useGmail();
    const {data: lists = []} = useRecipientLists(org.id);
    const {data: membersByList} = useListMembers(org.id);
    const {saveDraft, remove, markSent} = useUpdateMutations(org.id);

    const [subject, setSubject] = useState(update.subject);
    const [builder, setBuilder] = useState<Builder | null>(() => readBuilder(update.builder));
    const [step, setStep] = useState<StepId>(() => (readBuilder(update.builder) ? "basics" : "review"));
    const [rebuildOpen, setRebuildOpen] = useState(false);
    const building = Boolean(builder) && step !== "review";
    const [useBuilderOpen, setUseBuilderOpen] = useState(false);
    const [html, setHtml] = useState(update.body_html);
    const [listId, setListId] = useState<string | null>(update.list_id);
    const [mode, setMode] = useState<"visual" | "html">("visual");
    // Bumped when the HTML tab changes the source, so the visual editor reloads it.
    const [visualKey, setVisualKey] = useState(0);
    const [width, setWidth] = useState<"desktop" | "mobile">("desktop");
    const [pane, setPane] = useState<"edit" | "preview">("edit");
    const [previewEmail, setPreviewEmail] = useState<string | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [testing, setTesting] = useState(false);

    /* ---- autosave ---- */
    const saved = useRef<Saved>({subject: update.subject, body_html: update.body_html, list_id: update.list_id, builder});
    const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
    const current = useMemo<Saved>(() => ({subject, body_html: html, list_id: listId, builder}), [subject, html, listId, builder]);
    const changes = useCallback((): Partial<Saved> => {
        const c: Partial<Saved> = {};
        if (current.subject !== saved.current.subject) c.subject = current.subject;
        if (current.body_html !== saved.current.body_html) c.body_html = current.body_html;
        if (current.list_id !== saved.current.list_id) c.list_id = current.list_id;
        if (current.builder !== saved.current.builder) c.builder = current.builder;
        return c;
    }, [current]);

    const save = useCallback(async () => {
        const c = changes();
        if (!Object.keys(c).length) return true;
        setSaveState("saving");
        try {
            await saveDraft.mutateAsync({id: update.id, values: c});
            saved.current = {...saved.current, ...c};
            setSaveState(Object.keys(changes()).length ? "dirty" : "saved");
            return true;
        } catch {
            setSaveState("dirty");
            return false;
        }
    }, [changes, saveDraft, update.id]);

    useEffect(() => {
        if (!Object.keys(changes()).length) return;
        setSaveState("dirty");
        const t = window.setTimeout(save, 900);
        return () => window.clearTimeout(t);
    }, [changes, save]);

    // Unsaved typing when leaving the page.
    const saveRef = useRef(save);
    useEffect(() => {
        saveRef.current = save;
    }, [save]);
    useEffect(() => () => void saveRef.current(), []);

    /* ---- the builder writes the email ---- */
    // Until the email is edited by hand, every change to a step regenerates it. The subject follows the month
    // for as long as it's the generated one.
    const autoSubject = useRef(builder ? subjectFor(org.name, builder) : null);
    useEffect(() => {
        if (!builder || builder.polished) return;
        const h = renderBuilder(builder, org.name);
        if (h !== html) {
            setHtml(h);
            setVisualKey((k) => k + 1); // so an open visual editor shows the rebuilt email
        }
    }, [builder, org.name, html]);
    useEffect(() => {
        if (!builder) return;
        const next = subjectFor(org.name, builder);
        if (autoSubject.current !== next) {
            setSubject((s) => (s === autoSubject.current || !s.trim() ? next : s));
            autoSubject.current = next;
        }
    }, [builder, org.name]);
    const setB = useCallback((patch: (b: Builder) => Builder) => setBuilder((b) => (b ? patch(b) : b)), []);
    // Editing in Review & polish detaches the email from the steps until it's rebuilt.
    const editHtml = useCallback((h: string) => {
        setHtml(h);
        setBuilder((b) => (b && !b.polished ? {...b, polished: true} : b));
    }, []);
    const goStep = (s: StepId) => {
        setStep(s);
        setPane("edit");
        window.scrollTo({top: 0, behavior: "smooth"});
    };

    /* ---- recipients and preview ---- */
    const list = lists.find((l) => l.id === listId);
    const members = useMemo(() => (listId ? membersByList?.get(listId) ?? [] : []), [listId, membersByList]);
    // Without Gmail sending, the email is copied and sent to everyone at once, so preview it as "anyone" by default.
    const previewKey = previewEmail ?? (gmail.configured ? members[0]?.email ?? null : ANYONE_KEY);
    const previewAs: RecipientFields = previewKey === ANYONE_KEY ? ANYONE
        : members.find((m) => m.email === previewKey) ?? members[0] ?? (gmail.configured ? SAMPLE : ANYONE);
    const previewLabel = previewAs === ANYONE ? "for anyone (personal fields use their fallbacks)"
        : `for ${previewAs.name || previewAs.email}`;
    const renderedSubject = renderTemplate(subject, previewAs);
    const renderedHtml = useMemo(() => renderTemplate(html, previewAs, {html: true}), [html, previewAs]);

    const unknown = unknownPlaceholders(subject, html);
    const blanks = members.length ? blankPlaceholders(`${subject}\n${html}`, members) : [];
    // What's missing to mark it as sent (copying works any time), and additionally to send it from the app.
    const missing: string[] = [];
    if (!subject.trim()) missing.push("Add a subject.");
    if (!html.trim()) missing.push("Write the update.");
    const problems = [...missing];
    if (!list) problems.push("Choose who gets it.");
    else if (!members.length) problems.push(`${list.name} has nobody on it yet.`);
    const [markOpen, setMarkOpen] = useState(false);

    const switchMode = (m: "visual" | "html") => {
        if (m === "visual") setVisualKey((k) => k + 1);
        setMode(m);
    };

    const sendTest = async () => {
        setTesting(true);
        try {
            const sender = await gmail.ensure();
            if (!sender) return;
            await sendGmail(sender, {to: {email: sender.email, name: sender.name}, subject: `[Test] ${renderedSubject}`, html: renderedHtml});
            toast.success(`Test sent to ${sender.email}`, {description: `Personalized ${previewLabel}.`});
        } catch (e) {
            toast.error(e instanceof Error ? e.message : "The test didn't send.");
        } finally {
            setTesting(false);
        }
    };

    const deleteDraft = async () => {
        await remove.mutateAsync(update.id);
        navigate(`/o/${org.id}/updates`, {replace: true});
    };
    const copyProps = {
        subject: renderedSubject, html: renderedHtml, templateSubject: subject, templateHtml: html,
        listName: list?.name ?? null, personalizedFor: previewLabel,
    };

    // Connect Gmail on the click itself (browsers block Google's popup later), then confirm.
    const askToSend = async () => {
        if (await gmail.ensure(15 * 60_000)) setConfirmOpen(true);
    };

    const send = async () => {
        setConfirmOpen(false);
        const sender = gmail.sender;
        if (!sender) return;
        if (!(await save())) return;
        rememberUpdateList(org.id, listId);
        await runner.run({id: update.id, subject, body_html: html}, sender);
    };

    const placeholderMenu = (insert: (text: string) => void, trigger?: ReactNode) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                {trigger ?? <Button variant="ghost" size="sm" className="shrink-0" title="Insert a personal field"><Braces/><span className="hidden sm:inline">Personalize</span></Button>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    Filled in for each person. Text after | is used when it's empty.
                </DropdownMenuLabel>
                {PLACEHOLDERS.map((p) => (
                    <DropdownMenuItem key={p.key} onSelect={() => insert(p.example)} className="flex justify-between gap-3">
                        <span>{p.label}</span><code className="text-xs text-muted-foreground">{p.example}</code>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );

    const htmlArea = useRef<HTMLTextAreaElement>(null);
    const insertIntoHtml = (text: string) => {
        const el = htmlArea.current;
        if (!el) return editHtml(html + text);
        const {selectionStart: a, selectionEnd: b} = el;
        editHtml(el.value.slice(0, a) + text + el.value.slice(b));
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(a + text.length, a + text.length);
        });
    };

    // Who it goes to and its subject: at the top for updates written as HTML, in the Basics step for built ones.
    const toAndSubject = (nested: boolean) => (
                    <div className={cn("grid gap-x-4 gap-y-4", nested ? "" : "rounded-lg border bg-card p-4 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]")}>
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <Label htmlFor="update-list" className="text-xs text-muted-foreground">To</Label>
                        <Select value={listId ?? NO_LIST} onValueChange={(v) => setListId(v === NO_LIST ? null : v)}>
                            <SelectTrigger id="update-list"><SelectValue placeholder="Choose a list"/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NO_LIST} disabled>Choose a list</SelectItem>
                                {lists.map((l) => (
                                    <SelectItem key={l.id} value={l.id}>{l.name} · {membersByList?.get(l.id)?.length ?? 0}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <span className="min-h-4 text-xs text-muted-foreground">
                            {!gmail.configured ? "Optional: personalizes the preview, and is kept in the history. "
                                : list ? `${members.length} ${members.length === 1 ? "person" : "people"}, one email each. ` : lists.length ? "" : "No lists yet. "}
                            <Link to={`/o/${org.id}/updates/lists${listId ? `/${listId}` : ""}`} className="underline underline-offset-2 hover:text-foreground">
                                {lists.length ? "Edit lists" : "Create one"}
                            </Link>
                        </span>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <Label htmlFor="update-subject" className="text-xs text-muted-foreground">Subject</Label>
                        <div className="relative">
                            <Input id="update-subject" value={subject} maxLength={300} onChange={(e) => setSubject(e.target.value)}
                                   placeholder="Investor update · November 2026" className="pr-10"/>
                            <span className="absolute inset-y-0 right-1 flex items-center">
                                {placeholderMenu((t) => setSubject((s) => s + t),
                                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Add a personal field, like the first name" aria-label="Add a personal field to the subject"><Braces/></Button>)}
                            </span>
                        </div>
                        {/* An empty line on wide screens keeps both columns the same height */}
                        <span className={cn("min-h-4 truncate text-xs text-muted-foreground", subject === renderedSubject && "hidden md:block")}>
                            {subject !== renderedSubject ? <>Arrives as: {renderedSubject}</> : "\u00a0"}
                        </span>
                    </div>
                </div>
    );

    return (
        <div className="flex flex-col gap-4 sm:gap-5">
            {!builder && toAndSubject(false)}
            {builder && <StepRail b={builder} step={step} onStep={goStep}/>}
            <MarketStatusOptions/>

            {/* Below xl: one pane at a time, chosen with one control. From xl: editor and preview side by side. */}
            <div className="flex items-center justify-between gap-2 xl:hidden">
                {building ? (
                    <Segmented label="Show" value={pane === "preview" ? "preview" : "steps"} onChange={(v) => setPane(v === "preview" ? "preview" : "edit")}
                               options={[{value: "steps", label: <><ListOrdered/>Step</>}, {value: "preview", label: <><Eye/>Preview</>, title: "See the email so far"}]}/>
                ) : (
                    <Segmented label="Show" value={pane === "preview" ? "preview" : mode} onChange={(v) => {
                        if (v === "preview") return setPane("preview");
                        setPane("edit");
                        if (v !== mode) switchMode(v);
                    }} options={[
                        {value: "visual", label: <><PenLine/>Write</>, title: "Edit it the way it looks; paste from Google Docs or Word"},
                        {value: "html", label: <><Code2/>HTML</>, title: "Edit the HTML source"},
                        {value: "preview", label: <><Eye/>Preview</>, title: "See it as a recipient will"},
                    ]}/>
                )}
                <SaveIndicator state={saveState}/>
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
                {/* Editor: the current step, or Review & polish */}
                <section className={cn("flex min-w-0 flex-col gap-2", pane !== "edit" && "hidden xl:flex")} aria-label={building ? "Step" : "Editor"}>
                    {building && builder ? (
                        <>
                            <div className="hidden h-8 items-center justify-between gap-2 xl:flex">
                                <span className="text-[13px] text-muted-foreground">Fill in each step. The email on the right builds itself.</span>
                                <SaveIndicator state={saveState}/>
                            </div>
                            {builder.polished && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
                                    <span>You edited the email by hand, so changes here don't show in it yet.</span>
                                    <Button size="sm" variant="outline" onClick={() => setRebuildOpen(true)}><RefreshCw/>Rebuild email</Button>
                                </div>
                            )}
                            <StepCard step={step} onStep={goStep}>
                                {step === "basics" && toAndSubject(true)}
                                <StepForm step={step} b={builder} set={setB}/>
                            </StepCard>
                        </>
                    ) : (
                        <>
                            {builder ? (
                                <ReviewChecklist b={builder} onStep={goStep}/>
                            ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                                    <span className="text-muted-foreground">This update is written as HTML.</span>
                                    <Button size="sm" variant="outline" onClick={() => setUseBuilderOpen(true)}><ListOrdered/>Build it step by step</Button>
                                </div>
                            )}
                            <div className="hidden h-8 items-center justify-between gap-2 xl:flex">
                                <Segmented label="Editor" value={mode} onChange={switchMode}
                                           options={[{value: "visual", label: <><PenLine/>Write</>, title: "Edit it the way it looks; paste from Google Docs or Word"},
                                               {value: "html", label: <><Code2/>HTML</>, title: "Edit the HTML source"}]}/>
                                <span className="flex items-center gap-3">
                                    {builder?.polished && (
                                        <button type="button" onClick={() => setRebuildOpen(true)} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                                            <RefreshCw className="h-3 w-3"/>Rebuild from the steps
                                        </button>
                                    )}
                                    <SaveIndicator state={saveState}/>
                                </span>
                            </div>
                    {mode === "visual" ? (
                            <VisualEditor key={`${update.id}:${visualKey}`} initialHtml={html} onChange={editHtml} className={PANE_HEIGHT}
                                          toolbarExtra={(insert) => placeholderMenu(insert)}/>
                        ) : (
                            <div className={cn("flex flex-col overflow-hidden rounded-lg border", PANE_HEIGHT)}>
                                <div className="flex items-center justify-end border-b bg-card px-1.5 py-1">{placeholderMenu(insertIntoHtml)}</div>
                                <Textarea ref={htmlArea} value={html} onChange={(e) => editHtml(e.target.value)} spellCheck={false}
                                          aria-label="HTML source"
                                          className="min-h-0 flex-1 resize-none rounded-none border-0 font-mono text-[12.5px] leading-relaxed shadow-none focus-visible:ring-0"/>
                            </div>
                        )}
                        </>
                    )}
                </section>

                {/* Preview */}
                <section className={cn("flex min-w-0 flex-col gap-2 xl:sticky xl:top-4 xl:self-start", pane !== "preview" && "hidden xl:flex")} aria-label="Preview">
                    <div className="flex h-8 items-center justify-between gap-2">
                        {members.length > 0 || !gmail.configured ? (
                            <Select value={previewAs === ANYONE ? ANYONE_KEY : previewAs.email} onValueChange={setPreviewEmail}>
                                <SelectTrigger className="h-8 w-auto min-w-0 max-w-[70%] gap-1.5 text-[13px]" aria-label="Preview as">
                                    <span className="shrink-0 text-muted-foreground">As</span><SelectValue/>
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ANYONE_KEY}>Anyone (fallbacks)</SelectItem>
                                    {members.map((m) => <SelectItem key={m.id} value={m.email}>{m.name || m.email}{m.firm && ` · ${m.firm}`}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        ) : <span className="text-[13px] text-muted-foreground">As a sample recipient</span>}
                        <Segmented label="Preview width" value={width} onChange={setWidth}
                                   options={[{value: "desktop", label: <Monitor/>, title: "Desktop"}, {value: "mobile", label: <Smartphone/>, title: "Phone"}]}/>
                    </div>
                    <div className={cn("flex flex-col overflow-hidden rounded-lg border", PANE_HEIGHT)}>
                        <div className="border-b bg-card px-3 py-2 text-[13px] [overflow-wrap:anywhere]">
                            <span className="text-muted-foreground">Subject: </span><span className="font-medium">{renderedSubject || "(no subject)"}</span>
                        </div>
                        <EmailPreview html={renderedHtml} narrow={width === "mobile"} className="min-h-0 flex-1 rounded-none border-0"/>
                    </div>
                </section>
            </div>

            {(unknown.length > 0 || blanks.length > 0) && (
                <div className="flex flex-col gap-1 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
                    {unknown.length > 0 && (
                        <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning"/>
                            {unknown.join(", ")} {unknown.length === 1 ? "isn't a" : "aren't"} known {unknown.length === 1 ? "field" : "fields"} and will be sent as written.
                        </span>
                    )}
                    {blanks.map((b) => (
                        <span key={b.placeholder} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning"/>
                            {b.placeholder} is empty for {b.count} {b.count === 1 ? "person" : "people"} on the list. Add a fallback, like {b.placeholder.replace("}}", "|…}}")}.
                        </span>
                    ))}
                </div>
            )}

            {/* Stays at the bottom of the screen, so Send is always in reach. */}
            <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
                {runner.progress ? (
                    <SendProgressBar {...runner.progress}/>
                ) : !gmail.configured ? (
                    // Compose-only: copy the email into your own mail app, then record it as sent. One row, also on phones.
                    <div className="flex items-center gap-2">
                        <span className="hidden min-w-0 flex-1 text-xs text-muted-foreground sm:block">
                            Copy the email, send it from your own mail app, then mark it as sent to keep it in the history.
                        </span>
                        <DeleteDraft onConfirm={deleteDraft}/>
                        <CopyMenu primary {...copyProps} className="min-w-0 flex-1 sm:flex-none"/>
                        <Button variant="outline" className="min-w-0 flex-1 sm:flex-none" onClick={() => setMarkOpen(true)} disabled={missing.length > 0}
                                title={missing[0] ?? "Record that you sent it from your own email"}>
                            <CheckCheck/>Mark as sent
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
                            <GmailAccount/>
                            <DeleteDraft onConfirm={deleteDraft}/>
                        </div>
                        <div className="flex min-w-0 flex-col gap-1.5 sm:items-end">
                            <div className="grid grid-cols-2 gap-2 sm:flex">
                                <CopyMenu {...copyProps} className="col-span-2 sm:col-span-1"/>
                                <Button variant="outline" onClick={sendTest} disabled={testing || !html.trim()}
                                        title="Send this version to your own inbox, personalized as in the preview">
                                    {testing ? <Loader2 className="animate-spin"/> : <FlaskConical/>}<span className="sm:hidden">Test</span><span className="hidden sm:inline">Send me a test</span>
                                </Button>
                                <Button onClick={askToSend} disabled={problems.length > 0 || gmail.connecting}>
                                    <Send/>Send to {members.length || "…"}
                                </Button>
                            </div>
                            {problems.length > 0 && <span className="text-xs text-muted-foreground">{problems[0]}</span>}
                        </div>
                    </div>
                )}
            </div>

            <AlertDialog open={rebuildOpen} onOpenChange={setRebuildOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Rebuild the email from the steps?</AlertDialogTitle>
                        <AlertDialogDescription>
                            The email is generated again from what's in the steps. Changes you made by hand in Review &amp; polish are replaced.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => setB((b) => ({...b, polished: false}))}>Rebuild</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={useBuilderOpen} onOpenChange={setUseBuilderOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Build this update step by step?</AlertDialogTitle>
                        <AlertDialogDescription>
                            You'll fill in the update section by section, and the email is generated from your answers. The current email
                            is replaced, so copy anything you want to keep first.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => {
                            setBuilder(emptyBuilder());
                            goStep("basics");
                        }}>Start building</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={markOpen} onOpenChange={setMarkOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Mark as sent?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Do this after you've sent it from your own email. The update moves to the history{list ? <>, recorded as sent to <span className="font-medium text-foreground">{list.name}</span></> : null},
                            and the next update can start from it. Nothing is sent by the app. If you mark it too early, you can move it back to drafts.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={async () => {
                            if (!(await save())) return;
                            rememberUpdateList(org.id, listId);
                            await markSent.mutateAsync(update.id);
                        }}><CheckCheck className="h-4 w-4"/>Mark as sent</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Send to {members.length} {members.length === 1 ? "person" : "people"}?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="flex flex-col gap-2">
                                <span>
                                    <span className="font-medium text-foreground">{subject}</span> goes to everyone on{" "}
                                    <span className="font-medium text-foreground">{list?.name}</span>, each as their own email
                                    {gmail.sender ? <> from <span className="font-medium text-foreground">{gmail.sender.email}</span></> : " from your Gmail"}.
                                </span>
                                <span>After sending, the update can't be edited. It stays here with who received it. Keep this tab open until it finishes.</span>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={send}><Send className="h-4 w-4"/>Send now</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function SaveIndicator({state}: {state: "saved" | "dirty" | "saving"}) {
    return (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
            {state === "saving" ? <><Loader2 className="h-3 w-3 animate-spin"/>Saving</>
                : state === "dirty" ? "Unsaved changes" : <><Check className="h-3 w-3"/>Saved</>}
        </span>
    );
}

function DeleteDraft({onConfirm}: {onConfirm: () => void}) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="ghost" size="icon" aria-label="Delete draft" title="Delete draft" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
                <Trash2/>
            </Button>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
                        <AlertDialogDescription>It hasn't been sent to anyone. This can't be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onConfirm}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
