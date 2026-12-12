/** Error codes returned by the API. The client renders them via i18n key `errors.<code>`. */
export const API_ERROR_CODES = [
  'validation_failed',
  'unauthorized',
  'invalid_credentials',
  'username_taken',
  'faction_change_used',
  'faction_unchanged',
  'no_city',
  'upgrade_blocked',
  'training_blocked',
  'healing_blocked',
  'queue_empty',
  'march_blocked',
  'march_not_found',
  'already_returning',
  'report_not_found',
  'not_found',
  'not_a_bot',
  'placement_failed',
  'marches_active',
  'alliance_blocked',
  'alliance_not_found',
  'request_not_found',
  'chat_rate_limited',
  'migration_blocked',
  'eruption_active',
  'item_blocked',
  'speedup_blocked',
  'survivors_blocked',
  /** Phase 11C-UI: too many battle previews in a short time. */
  'preview_rate_limited',
  /** Phase 11D: an Ember Market trade was refused (reason in MARKET_BLOCK_REASONS). */
  'market_blocked',
  'quest_blocked',
  'internal',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiIssue {
  /** Dotted field path, e.g. "username". */
  path: string;
  /** i18n key, e.g. "validation.username.tooShort". */
  message: string;
}

export interface ApiErrorBody {
  error: ApiErrorCode;
  issues?: ApiIssue[];
  /** Extra detail for some codes, e.g. the block reason of `upgrade_blocked` / `training_blocked` / `healing_blocked`. */
  reason?: string;
  /** `speedup_blocked`: what the speedup would do now (plan_changed, free_finish_too_early…). */
  preview?: unknown;
}
