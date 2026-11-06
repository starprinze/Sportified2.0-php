// Which backend implements each API module. The app ships on one backend at a time; the per-module override exists for
// local development and for verifying a module against the new backend before the rest is ready.
//
//   VITE_API_BACKEND=supabase|laravel            default for every module (default: supabase)
//   VITE_API_BACKEND_<MODULE>=supabase|laravel   override one module, e.g. VITE_API_BACKEND_EVENTS=laravel

export type Backend = "supabase" | "laravel";

const parse = (v: unknown): Backend | undefined => (v === "laravel" || v === "supabase" ? v : undefined);

export function backendFor(module: string): Backend {
  const env = import.meta.env as Record<string, unknown>;
  return parse(env[`VITE_API_BACKEND_${module.toUpperCase()}`]) ?? parse(env.VITE_API_BACKEND) ?? "supabase";
}
