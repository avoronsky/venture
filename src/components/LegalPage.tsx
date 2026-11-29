import type {ReactNode} from "react";
import {Link} from "react-router-dom";
import {ArrowLeft} from "lucide-react";
import {LEGAL} from "@/lib/legal";

/** Public page layout for the privacy policy and terms: readable column, no sign-in needed. */
export function LegalPage({title, children}: {title: string; children: ReactNode}) {
    return (
        <main className="min-h-svh bg-background">
            <div className="mx-auto flex max-w-[720px] flex-col gap-8 px-5 py-10 sm:py-14">
                <nav className="flex items-center justify-between text-sm text-muted-foreground">
                    <Link to="/" className="inline-flex items-center gap-1.5 hover:text-foreground"><ArrowLeft className="h-4 w-4"/>{LEGAL.app}</Link>
                    <span className="flex gap-4">
                        <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
                        <Link to="/terms" className="hover:text-foreground">Terms</Link>
                    </span>
                </nav>
                <header className="flex flex-col gap-2">
                    <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.025em]">{title}</h1>
                    <p className="text-sm text-muted-foreground">Effective {LEGAL.effective}</p>
                </header>
                <article className="legal flex flex-col gap-4 text-[15px] leading-relaxed text-foreground/90
                    [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-[-0.01em] [&_h2]:text-foreground
                    [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-foreground
                    [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
                    {children}
                </article>
                <footer className="border-t pt-6 text-sm text-muted-foreground">
                    {LEGAL.app} is operated by {LEGAL.operator}.{" "}
                    {LEGAL.email ? <>Questions: <a className="underline underline-offset-2" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</> : null}
                </footer>
            </div>
        </main>
    );
}

/** How to reach the operator, as a sentence fragment. */
export function Contact() {
    return LEGAL.email
        ? <>by email at <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a></>
        : <>through the owner of your organization, who can pass your request to {LEGAL.operator}</>;
}
