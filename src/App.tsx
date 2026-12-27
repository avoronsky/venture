import {lazy, Suspense} from "react";
import {BrowserRouter, Navigate, Route, Routes, useParams} from "react-router-dom";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {ThemeProvider} from "next-themes";
import {Toaster} from "@/components/ui/sonner";
import {TooltipProvider} from "@/components/ui/tooltip";
import {AuthProvider} from "@/hooks/useAuth";
import {ProtectedRoute} from "@/components/ProtectedRoute";
import {OrgRoute} from "@/components/OrgRoute";
import {OwnerOnly} from "@/components/OwnerOnly";
import {LegacyInvestorRedirect, RoundIndex, RoundRoute} from "@/components/RoundRoute";
import {FullPageSpinner} from "@/components/FullPageSpinner";
import {SetupRequired} from "@/pages/SetupRequired";
import {isSupabaseConfigured} from "@/lib/supabase";

const Auth = lazy(() => import("@/pages/Auth"));
const Home = lazy(() => import("@/pages/Home"));
const Organizations = lazy(() => import("@/pages/Organizations"));
const Pipeline = lazy(() => import("@/pages/Pipeline"));
const OrgSettings = lazy(() => import("@/pages/OrgSettings"));
const Updates = lazy(() => import("@/pages/Updates"));
const UpdatePage = lazy(() => import("@/pages/UpdatePage"));
const RecipientLists = lazy(() => import("@/pages/RecipientLists"));
const CapTable = lazy(() => import("@/pages/CapTable"));
const Safes = lazy(() => import("@/pages/Safes"));
const Options = lazy(() => import("@/pages/Options"));
const VestingCalendar = lazy(() => import("@/pages/VestingCalendar"));
const RoundModel = lazy(() => import("@/pages/RoundModel"));
const MyEquity = lazy(() => import("@/pages/MyEquity"));
const InvestorDatabase = lazy(() => import("@/pages/InvestorDatabase"));
const Privacy = lazy(() => import("@/pages/Privacy"));
const Terms = lazy(() => import("@/pages/Terms"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const queryClient = new QueryClient({
    defaultOptions: {queries: {staleTime: 30_000, refetchOnWindowFocus: true, retry: 1}},
});

function LegacyListsRedirect() {
    const {orgId, listId} = useParams();
    return <Navigate to={`/o/${orgId}/updates/lists${listId ? `/${listId}` : ""}`} replace/>;
}

function App() {
    if (!isSupabaseConfigured) return <SetupRequired/>;

    return (
        <QueryClientProvider client={queryClient}>
            <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
                <TooltipProvider delayDuration={300}>
                    <AuthProvider>
                        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                            <Suspense fallback={<FullPageSpinner/>}>
                                <Routes>
                                    <Route path="/auth" element={<Auth/>}/>
                                    {/* Public: no sign-in needed (Google's consent screen links here) */}
                                    <Route path="/privacy" element={<Privacy/>}/>
                                    <Route path="/terms" element={<Terms/>}/>
                                    {/* Last-used organization, or onboarding for a user with none */}
                                    <Route path="/" element={<ProtectedRoute><Home/></ProtectedRoute>}/>
                                    <Route path="/orgs" element={<ProtectedRoute><Organizations/></ProtectedRoute>}/>
                                    {/* The user's own option grants, member of the organization or not */}
                                    <Route path="/my-equity" element={<ProtectedRoute><MyEquity/></ProtectedRoute>}/>
                                    {/* Each user's private investor database */}
                                    <Route path="/investors" element={<ProtectedRoute><InvestorDatabase/></ProtectedRoute>}/>
                                    <Route path="/investors/:investorId" element={<ProtectedRoute><InvestorDatabase/></ProtectedRoute>}/>
                                    <Route path="/o/:orgId" element={<ProtectedRoute><OrgRoute/></ProtectedRoute>}>
                                        {/* Last-used round, or "create your first round" */}
                                        <Route index element={<RoundIndex/>}/>
                                        <Route path="r/:roundId" element={<RoundRoute/>}>
                                            <Route index element={<Pipeline/>}/>
                                            <Route path="investors/:investorId" element={<Pipeline/>}/>
                                        </Route>
                                        <Route path="investors/:investorId" element={<LegacyInvestorRedirect/>}/>
                                        {/* Investor updates: drafts, sent history, and recipient lists. Owners only. */}
                                        <Route path="updates" element={<OwnerOnly><Updates/></OwnerOnly>}/>
                                        <Route path="updates/:updateId" element={<OwnerOnly><UpdatePage/></OwnerOnly>}/>
                                        <Route path="updates/lists" element={<OwnerOnly><RecipientLists/></OwnerOnly>}/>
                                        <Route path="updates/lists/:listId" element={<OwnerOnly><RecipientLists/></OwnerOnly>}/>
                                        {/* Where recipient lists used to be */}
                                        <Route path="lists" element={<LegacyListsRedirect/>}/>
                                        <Route path="lists/:listId" element={<LegacyListsRedirect/>}/>
                                        {/* Cap table, its share ledger, SAFEs and options. Owners only. */}
                                        <Route path="equity" element={<OwnerOnly><CapTable/></OwnerOnly>}/>
                                        <Route path="equity/safes" element={<OwnerOnly><Safes/></OwnerOnly>}/>
                                        <Route path="equity/options" element={<OwnerOnly><Options/></OwnerOnly>}/>
                                        <Route path="equity/calendar" element={<OwnerOnly><VestingCalendar/></OwnerOnly>}/>
                                        <Route path="equity/round" element={<OwnerOnly><RoundModel/></OwnerOnly>}/>
                                        <Route path="settings" element={<OrgSettings/>}/>
                                    </Route>
                                    <Route path="/o" element={<Navigate to="/orgs" replace/>}/>
                                    <Route path="*" element={<NotFound/>}/>
                                </Routes>
                            </Suspense>
                        </BrowserRouter>
                        <Toaster position="bottom-center" richColors closeButton/>
                    </AuthProvider>
                </TooltipProvider>
            </ThemeProvider>
        </QueryClientProvider>
    );
}

export default App;
