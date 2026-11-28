import * as laravel from "./engagement.laravel";

export type { ReactionRow } from "./engagement.types";

const impl = () => laravel;
export const listReactions: typeof laravel.listReactions = (...a) => impl().listReactions(...a);
export const addReaction: typeof laravel.addReaction = (...a) => impl().addReaction(...a);
export const listCommentary: typeof laravel.listCommentary = (...a) => impl().listCommentary(...a);
export const addCommentary: typeof laravel.addCommentary = (...a) => impl().addCommentary(...a);
export const deleteCommentary: typeof laravel.deleteCommentary = (...a) => impl().deleteCommentary(...a);
