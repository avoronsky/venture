import {PageTabs} from "@/components/PageTabs";
import {useOrg} from "@/hooks/useOrg";

/** Switches between investor updates and the lists they go to. */
export function UpdatesTabs() {
    const base = `/o/${useOrg().org.id}/updates`;
    return <PageTabs label="Investor updates pages" tabs={[{to: base, label: "Updates", end: true}, {to: `${base}/lists`, label: "Recipient lists"}]}/>;
}
