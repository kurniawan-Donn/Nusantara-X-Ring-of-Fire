import { z } from 'zod';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '../config/auth';
import { FACTION_KEYS } from '../config/factions';
import { SUPPORTED_LANGUAGES } from '../config/languages';

// Every validation message is an i18n key (rendered by the client as t(message)).

export const usernameSchema = z
  .string({ error: 'validation.required' })
  .trim()
  .min(USERNAME_MIN_LENGTH, 'validation.username.tooShort')
  .max(USERNAME_MAX_LENGTH, 'validation.username.tooLong')
  .regex(USERNAME_PATTERN, 'validation.username.invalidChars');

export const passwordSchema = z
  .string({ error: 'validation.required' })
  .min(PASSWORD_MIN_LENGTH, 'validation.password.tooShort')
  .max(PASSWORD_MAX_LENGTH, 'validation.password.tooLong');

export const languageSchema = z.enum(SUPPORTED_LANGUAGES, { error: 'validation.language.invalid' });
export const factionSchema = z.enum(FACTION_KEYS, { error: 'validation.faction.invalid' });

export const registerRequestSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  /** Language picked before logging in (localStorage); saved to the new account. */
  language: languageSchema.optional(),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/** Login only checks presence/length; format rules apply at registration. */
export const loginRequestSchema = z.object({
  username: z.string({ error: 'validation.required' }).trim().min(1, 'validation.required').max(USERNAME_MAX_LENGTH, 'validation.username.tooLong'),
  password: z.string({ error: 'validation.required' }).min(1, 'validation.required').max(PASSWORD_MAX_LENGTH, 'validation.password.tooLong'),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const chooseFactionRequestSchema = z.object({ faction: factionSchema });
export type ChooseFactionRequest = z.infer<typeof chooseFactionRequestSchema>;

export const updateLanguageRequestSchema = z.object({ language: languageSchema });
export type UpdateLanguageRequest = z.infer<typeof updateLanguageRequestSchema>;

/** Case-insensitive uniqueness key for usernames. */
export function usernameKey(username: string): string {
  return username.trim().toLowerCase();
}
