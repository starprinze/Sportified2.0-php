import { createContext } from "react";

const EMPTY: ReadonlySet<string> = new Set<string>();

/** Match ids whose stream is enabled AND manually marked Live. Defaults to
 *  empty, so cards render exactly as before unless a page provides it. */
export const LiveStreamIdsContext = createContext<ReadonlySet<string>>(EMPTY);
