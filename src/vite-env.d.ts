/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Phase 2: base URL of the DOWNLY backend API (no trailing slash). */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
