/** Best-effort human message from anything that was thrown. Never throws. */
export function errMsg(err: unknown, fallback = "Something went wrong"): string {
  const m = (err as { message?: unknown } | null | undefined)?.message;
  return typeof m === "string" && m ? m : fallback;
}
