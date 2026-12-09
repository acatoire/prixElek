/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the production proxy (Cloudflare Worker). Empty in dev. */
  readonly VITE_PROXY_BASE_URL?: string;
}

declare module 'virtual:*' {
  const mod: Record<string, unknown>;
  export default mod;
}
