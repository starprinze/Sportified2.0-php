import * as laravel from "./realtime.laravel";

export type { ChangeType, RealtimeChange, RealtimeTopic, SubscribeTarget } from "./realtime.types";

/** Subscribe to changes on a topic. Implemented by polling the Laravel API. Returns the function that stops it. */
export const subscribeToChanges: typeof laravel.subscribeToChanges = (target, handler) =>
  laravel.subscribeToChanges(target, handler);
