import {Award, RefreshCw} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {GrantFacts} from "@/components/equity/GrantFacts";
import {VestingChart} from "@/components/equity/VestingChart";
import {Button} from "@/components/ui/button";
import {Skeleton} from "@/components/ui/skeleton";
import {useAuth} from "@/hooks/useAuth";
import {useMyEquity} from "@/hooks/useEquity";
import {todayISO} from "@/lib/pipeline";

/** The signed-in person's own option grants. Read-only, and nothing about anyone else. */
export default function MyEquity() {
    const {email} = useAuth();
    const {data, isPending, isError, error, refetch} = useMyEquity();
    const today = todayISO();
    return (
        <AppShell title="My equity" description={<span>Your option grants. Your signed agreement is what counts if anything here differs from it.</span>}>
            {isError ? (
                <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-6">
                    <h2 className="text-lg font-semibold">Your grants didn't load</h2>
                    <p className="text-muted-foreground">{(error as Error).message}</p>
                    <Button variant="outline" onClick={() => refetch()}><RefreshCw/>Try again</Button>
                </div>
            ) : isPending ? <Skeleton className="h-60 rounded-xl"/> : data.length === 0 ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6 sm:p-10">
                    <Award className="h-8 w-8 text-muted-foreground"/>
                    <h2 className="text-2xl font-bold tracking-[-0.02em]">No grants to show</h2>
                    <p className="max-w-lg text-muted-foreground">Signed grants for <span className="font-medium text-foreground">{email}</span> appear here. If you expected one, ask the company to check your email address.</p>
                </div>
            ) : (
                <div className="flex flex-col gap-6">
                    {data.map((m) => (
                        <section key={m.grant.id} aria-label={`${m.org_name}, signed ${m.grant.signed_on}`} className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-8">
                            <h2 className="text-xl font-bold tracking-[-0.02em]">{m.org_name}</h2>
                            <GrantFacts {...m} today={today}/>
                            <VestingChart own grants={[m.grant]} adjustments={m.adjustments} exercises={m.exercises} today={today}/>
                        </section>
                    ))}
                </div>
            )}
        </AppShell>
    );
}
