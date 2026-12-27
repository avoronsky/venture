import {NavLink} from "react-router-dom";
import {cn} from "@/lib/utils";

/** Links between the pages of one section. `end`: active only on exactly that path. */
export function PageTabs({label, tabs}: {label: string; tabs: {to: string; label: string; end?: boolean}[]}) {
    return (
        <nav className="mb-6 flex gap-x-5 border-b max-sm:gap-x-4" aria-label={label}>
            {tabs.map((t) => (
                <NavLink key={t.to} to={t.to} end={t.end}
                         className={({isActive}) => cn("-mb-px whitespace-nowrap border-b-2 pb-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                             isActive ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                    {t.label}
                </NavLink>
            ))}
        </nav>
    );
}
