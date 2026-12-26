import {NavLink} from "react-router-dom";
import {useOrg} from "@/hooks/useOrg";
import {cn} from "@/lib/utils";

/** Switches between the cap table's pages. */
export function EquityTabs() {
    const {org} = useOrg();
    return (
        <nav className="mb-6 flex gap-5 border-b" aria-label="Cap table pages">
            {([["", "Shares"], ["/safes", "SAFEs"], ["/options", "Options"], ["/calendar", "Calendar"]] as const).map(([path, label]) => (
                <NavLink key={path} to={`/o/${org.id}/equity${path}`} end
                         className={({isActive}) => cn("-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                             isActive ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                    {label}
                </NavLink>
            ))}
        </nav>
    );
}
