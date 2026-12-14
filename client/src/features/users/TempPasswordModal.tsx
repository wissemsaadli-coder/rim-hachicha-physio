import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  name: string;
  identifier?: string;
  password: string | null;
}

export function TempPasswordModal({ open, onClose, name, identifier, password }: Props) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!password) return;
    await navigator.clipboard?.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('users.tempPasswordTitle')}
      size="sm"
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="space-y-4">
        <Alert variant="info">{t('users.tempPasswordHelp', { name })}</Alert>
        {identifier && <p className="text-sm text-slate-600">{t('users.loginWith', { identifier })}</p>}
        <div className="flex items-center gap-2">
          <code dir="ltr" className="flex-1 rounded-lg bg-slate-100 px-4 py-3 text-center font-mono text-lg tracking-wider text-slate-900 select-all">
            {password}
          </code>
          <Button variant="secondary" onClick={copy} aria-label={t('common.copy')}>
            {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
            <span className="hidden sm:inline">{copied ? t('common.copied') : t('common.copy')}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
