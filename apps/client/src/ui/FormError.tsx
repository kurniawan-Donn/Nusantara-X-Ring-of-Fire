import { useTranslation } from 'react-i18next';
import { VALIDATION_PARAMS } from '../i18n';

/** Renders an i18n key (validation or API error) as an inline error message. */
export function FormError({ messageKey }: { messageKey: string | undefined }) {
  const { t } = useTranslation();
  if (!messageKey) return null;
  return (
    <p className="form-error" role="alert">
      {t(messageKey, VALIDATION_PARAMS)}
    </p>
  );
}
