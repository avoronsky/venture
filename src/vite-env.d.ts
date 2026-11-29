/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_ANON_KEY?: string;
    readonly VITE_BASE_PATH?: string;
    /** Google OAuth Web client id for sending investor updates through Gmail. */
    readonly VITE_GOOGLE_CLIENT_ID?: string;
    /** Named on the privacy policy and terms: who runs this deployment, a contact email, the governing law. */
    readonly VITE_LEGAL_NAME?: string;
    readonly VITE_LEGAL_EMAIL?: string;
    readonly VITE_LEGAL_JURISDICTION?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
