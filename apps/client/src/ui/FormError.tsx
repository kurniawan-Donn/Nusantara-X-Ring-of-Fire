import { useTranslation } from 'react-i18next';
import { VALIDATION_PARAMS } from '../i18n';
import { resolveErrorKey } from './errorKey';

/**
 * Renders an i18n key (validation or API error) as an inline error message. A key without a
 * translation (an unknown reason, or a raw message from a schema) never shows up as raw text:
 * it falls back to the generic message of its group, then to the internal error.
 */
export function FormError({ messageKey }: { messageKey: string | undefined }) {
  const { t, i18n } = useTranslation();
  if (!messageKey) return null;
  return (
    <p className="form-error" role="alert">
      {t(resolveErrorKey(messageKey, (key) => i18n.exists(key)), VALIDATION_PARAMS)}
    </p>
  );
}
