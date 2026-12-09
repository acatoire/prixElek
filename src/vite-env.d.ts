/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the production proxy (Cloudflare Worker). Empty in dev. */
  readonly VITE_PROXY_BASE_URL?: string;
  /** Google OAuth client ID. Empty → sign-in disabled. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

declare module 'virtual:*' {
  const mod: Record<string, unknown>;
  export default mod;
}
