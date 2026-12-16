import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/Field';

interface SecretFieldProps {
  label: string;
  hint?: React.ReactNode;
  /** Whether a value is already saved on the server. */
  isSet: boolean;
  /** undefined keeps the saved value, null removes it, a string replaces it. */
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  error?: string;
  autoComplete?: string;
}

/**
 * A credential the server never sends back. The field stays empty while a
 * value is saved; typing replaces it and "Remove" deletes it on save.
 */
export function SecretField({ label, hint, isSet, value, onChange, error, autoComplete = 'off' }: SecretFieldProps) {
  const { t } = useTranslation();
  const removing = value === null;
  return (
    <div className="space-y-1.5">
      <PasswordField
        label={
          <span className="inline-flex flex-wrap items-center gap-2">
            {label}
            {isSet && !removing && <Badge tone="green">{t('messaging.secretSaved')}</Badge>}
            {removing && <Badge tone="amber">{t('messaging.secretRemoving')}</Badge>}
          </span>
        }
        hint={hint}
        error={error}
        value={typeof value === 'string' ? value : ''}
        placeholder={isSet && !removing ? t('messaging.secretKeep') : ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
        autoComplete={autoComplete}
        spellCheck={false}
        dir="ltr"
      />
      {isSet && (
        <Button variant="ghost" size="sm" onClick={() => onChange(removing ? undefined : null)}>
          {removing ? t('messaging.secretUndoRemove') : t('messaging.secretRemove')}
        </Button>
      )}
    </div>
  );
}
