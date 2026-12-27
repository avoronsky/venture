import {PageTabs} from "@/components/PageTabs";
import {useOrg} from "@/hooks/useOrg";

/** Switches between the cap table's pages. */
export function EquityTabs() {
    const base = `/o/${useOrg().org.id}/equity`;
    return <PageTabs label="Cap table pages" tabs={[
        {to: base, label: "Shares", end: true}, {to: `${base}/safes`, label: "SAFEs"}, {to: `${base}/options`, label: "Options"}, {to: `${base}/calendar`, label: "Calendar"},
        {to: `${base}/round`, label: "New round"},
    ]}/>;
}
