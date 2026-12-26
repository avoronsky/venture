import type {ReactNode} from "react";
import {Navigate} from "react-router-dom";
import {useOrg} from "@/hooks/useOrg";

/** Pages only organization owners may open (investor updates, cap table). Anyone else goes to the pipeline. */
export function OwnerOnly({children}: {children: ReactNode}) {
    const {org, isOwner} = useOrg();
    return isOwner ? <>{children}</> : <Navigate to={`/o/${org.id}`} replace/>;
}
