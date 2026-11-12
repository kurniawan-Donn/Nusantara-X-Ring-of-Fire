import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { loginRequestSchema, registerRequestSchema } from '@nusantarax/shared';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { VALIDATION_PARAMS } from '../i18n';
import { FormError } from '../ui/FormError';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { GameVersion } from '../ui/GameVersion';

type Mode = 'login' | 'register';
type FieldErrors = Partial<Record<'username' | 'password', string>>;

export function AuthScreen() {
  const { t } = useTranslation();
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setFieldErrors({});
    setFormError(undefined);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(undefined);

    // Same shared schema the server uses, for instant feedback.
    const schema = mode === 'register' ? registerRequestSchema : loginRequestSchema;
    const parsed = schema.safeParse({ username, password });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'username' || field === 'password') && !errors[field]) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') await auth.register(parsed.data);
      else await auth.login(parsed.data);
    } catch (error) {
      if (error instanceof ApiError && error.issues.length > 0) {
        const errors: FieldErrors = {};
        for (const issue of error.issues) {
          if (issue.path === 'username' || issue.path === 'password') errors[issue.path] = issue.message;
        }
        setFieldErrors(errors);
      } else {
        setFormError(`errors.${error instanceof ApiError ? error.code : 'internal'}`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen screen-center">
      <div className="panel auth-panel">
        <h1 className="game-title">{t('app.title')}</h1>
        <p className="tagline">{t('app.tagline')}</p>

        <div className="tabs" role="tablist">
          {(['login', 'register'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={mode === tab}
              className="tab"
              onClick={() => switchMode(tab)}
            >
              {t(`auth.${tab}.title`)}
            </button>
          ))}
        </div>

        <form className="form" onSubmit={(event) => void onSubmit(event)} noValidate>
          <label className="field">
            <span>{t('auth.username')}</span>
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              aria-invalid={Boolean(fieldErrors.username)}
            />
            {mode === 'register' && !fieldErrors.username && (
              <small className="hint">{t('auth.usernameHint', VALIDATION_PARAMS)}</small>
            )}
            <FormError messageKey={fieldErrors.username} />
          </label>

          <label className="field">
            <span>{t('auth.password')}</span>
            <input
              name="password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
            />
            {mode === 'register' && !fieldErrors.password && (
              <small className="hint">{t('auth.passwordHint', VALIDATION_PARAMS)}</small>
            )}
            <FormError messageKey={fieldErrors.password} />
          </label>

          <FormError messageKey={formError} />

          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t('common.loading') : t(`auth.${mode}.submit`)}
          </button>
        </form>

        <div className="auth-footer">
          <LanguageSwitcher />
          <GameVersion />
        </div>
      </div>
    </div>
  );
}
