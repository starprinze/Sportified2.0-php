// Single entry point for backend access. UI code imports from "@/api" and never from the
// Supabase client. In Phase 2 the implementations move to the Laravel REST API without the
// UI changing. See docs/data-access-layer.md.
export * from "./errors";
export * as auth from "./auth";
export * as access from "./access";
export * as profile from "./profile";
export * as dashboards from "./dashboards";
