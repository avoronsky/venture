// Who runs this deployment, for the privacy policy and terms of service.
// Set these as GitHub Actions variables (or in .env) so the pages name the real operator:
//   VITE_LEGAL_NAME          the company or person that runs the app, e.g. "Example Ltd"
//   VITE_LEGAL_EMAIL         where people write about privacy, data deletion and the terms
//   VITE_LEGAL_JURISDICTION  the law that governs the terms, e.g. "England and Wales"

const env = import.meta.env;

export const LEGAL = {
    app: "Venture",
    operator: (env.VITE_LEGAL_NAME as string | undefined)?.trim() || "the operator of Venture",
    email: (env.VITE_LEGAL_EMAIL as string | undefined)?.trim() || "",
    jurisdiction: (env.VITE_LEGAL_JURISDICTION as string | undefined)?.trim() || "",
    effective: "November 29, 2026",
};
