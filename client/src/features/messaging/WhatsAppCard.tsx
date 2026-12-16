import { Check, Copy, MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox, TextField } from '../../components/ui/Field';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import {
  PATIENT_EVENTS,
  SUGGESTED_TEMPLATE_NAMES,
  eventKey,
  useSaveMessaging,
  type MessageLang,
  type MessagingSettings,
  type MessagingSettingsResponse,
  type PatientEvent,
} from './api';
import { ChannelStatus } from './ChannelStatus';
import { SecretField } from './SecretField';
import { TestSend } from './TestSend';

const META_GUIDE_URL = 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started';
const TEMPLATES_URL = 'https://business.facebook.com/latest/whatsapp_manager/message_templates';
const LANGS: MessageLang[] = ['fr', 'ar', 'en'];

function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        })
      }
    >
      {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {done ? t('common.copied') : t('common.copy')}
    </Button>
  );
}

/** The text to paste into WhatsApp Manager for one event, in each language. */
function SuggestedText({ event, suggested }: { event: PatientEvent; suggested: MessagingSettingsResponse['suggestedTemplates'] }) {
  const { t } = useTranslation();
  return (
    <details className="mt-1.5 text-xs text-slate-600">
      <summary className="cursor-pointer text-brand-700 hover:underline">{t('messaging.whatsapp.showSuggested')}</summary>
      <ul className="mt-2 space-y-2">
        {LANGS.map((lang) => {
          const text = suggested[lang]?.[event];
          if (!text) return null;
          return (
            <li key={lang} className="rounded-lg bg-white p-2 ring-1 ring-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700">{t(`messaging.languages.${lang}`)}</span>
                <CopyButton text={text} />
              </div>
              <p lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mt-1 whitespace-pre-wrap text-slate-800">
                {text}
              </p>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

interface Props {
  settings: MessagingSettings['whatsapp'];
  suggested: MessagingSettingsResponse['suggestedTemplates'];
}

/** WhatsApp Business Cloud API (Meta): number, token and the approved templates. */
export function WhatsAppCard({ settings, suggested }: Props) {
  const { t } = useTranslation();
  const save = useSaveMessaging();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [phoneNumberId, setPhoneNumberId] = useState(settings.phoneNumberId);
  const [accessToken, setAccessToken] = useState<string | null | undefined>(undefined);
  const [apiVersion, setApiVersion] = useState(settings.apiVersion);
  const [defaultCountryCode, setDefaultCountryCode] = useState(settings.defaultCountryCode);
  const [templates, setTemplates] = useState<Partial<Record<PatientEvent, string>>>(settings.templates);
  const [languages, setLanguages] = useState(settings.languages);
  const [saved, setSaved] = useState(false);

  const fields = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const sameTemplates = PATIENT_EVENTS.every((e) => (templates[e] ?? '') === (settings.templates[e] ?? ''));
  const sameLanguages = LANGS.every((l) => languages[l] === settings.languages[l]);
  const dirty =
    enabled !== settings.enabled ||
    phoneNumberId !== settings.phoneNumberId ||
    accessToken !== undefined ||
    apiVersion !== settings.apiVersion ||
    defaultCountryCode !== settings.defaultCountryCode ||
    !sameTemplates ||
    !sameLanguages;
  const missing = PATIENT_EVENTS.filter((e) => !settings.templates[e]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const clean = Object.fromEntries(PATIENT_EVENTS.map((ev) => [ev, (templates[ev] ?? '').trim()]));
    save.mutate(
      {
        whatsapp: {
          enabled,
          phoneNumberId: phoneNumberId.trim(),
          apiVersion: apiVersion.trim(),
          defaultCountryCode: defaultCountryCode.trim(),
          templates: clean,
          languages: { fr: languages.fr.trim(), ar: languages.ar.trim(), en: languages.en.trim() },
          ...(accessToken !== undefined && { accessToken }),
        },
      },
      {
        onSuccess: (r) => {
          setAccessToken(undefined);
          setTemplates(r.settings.whatsapp.templates);
          setSaved(true);
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <MessageCircle className="size-5 text-brand-700" aria-hidden />
            {t('messaging.whatsapp.title')}
          </span>
        }
        description={t('messaging.whatsapp.intro')}
        actions={<ChannelStatus on={settings.enabled} />}
      />
      <form onSubmit={submit} className="space-y-5 p-5 sm:px-6" noValidate>
        <details className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-inset ring-sky-200">
          <summary className="cursor-pointer font-medium">{t('messaging.whatsapp.howTo')}</summary>
          <ol className="mt-2 list-decimal space-y-1 ps-5">
            <li>
              <Trans
                i18nKey="messaging.whatsapp.step1"
                components={{ a: <a href={META_GUIDE_URL} target="_blank" rel="noreferrer noopener" className="font-medium underline" /> }}
              />
            </li>
            <li>{t('messaging.whatsapp.step2')}</li>
            <li>{t('messaging.whatsapp.step3')}</li>
            <li>
              <Trans
                i18nKey="messaging.whatsapp.step4"
                values={{ vars: '{{patient_name}}, {{date}}, {{time}}, {{clinic_name}}' }}
                components={{ a: <a href={TEMPLATES_URL} target="_blank" rel="noreferrer noopener" className="font-medium underline" /> }}
              />
            </li>
            <li>{t('messaging.whatsapp.step5')}</li>
          </ol>
          <p className="mt-2 text-xs">{t('messaging.whatsapp.rules')}</p>
        </details>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('messaging.whatsapp.phoneNumberId')}
            hint={t('messaging.whatsapp.phoneNumberIdHint')}
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            value={phoneNumberId}
            onChange={(e) => setPhoneNumberId(e.target.value.replace(/\s+/g, ''))}
            error={fieldMessage(t, fields['whatsapp.phoneNumberId'])}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label={t('messaging.whatsapp.countryCode')}
              hint={t('messaging.whatsapp.countryCodeHint')}
              inputMode="numeric"
              dir="ltr"
              value={defaultCountryCode}
              onChange={(e) => setDefaultCountryCode(e.target.value.replace(/[^\d]/g, ''))}
              error={fieldMessage(t, fields['whatsapp.defaultCountryCode'])}
            />
            <TextField
              label={t('messaging.whatsapp.apiVersion')}
              hint={t('messaging.whatsapp.apiVersionHint')}
              dir="ltr"
              value={apiVersion}
              onChange={(e) => setApiVersion(e.target.value)}
              error={fieldMessage(t, fields['whatsapp.apiVersion'])}
            />
          </div>
        </div>
        <SecretField
          label={t('messaging.whatsapp.accessToken')}
          hint={t('messaging.whatsapp.accessTokenHint')}
          isSet={settings.accessTokenSet}
          value={accessToken}
          onChange={setAccessToken}
        />

        <fieldset>
          <legend className="text-sm font-medium text-slate-900">{t('messaging.whatsapp.templates')}</legend>
          <p className="mt-0.5 text-xs text-slate-500">{t('messaging.whatsapp.templatesHelp')}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {PATIENT_EVENTS.map((ev) => (
              <div key={ev}>
                <TextField
                  label={t(`messaging.events.${eventKey(ev)}`)}
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={SUGGESTED_TEMPLATE_NAMES[ev]}
                  value={templates[ev] ?? ''}
                  onChange={(e) => setTemplates((prev) => ({ ...prev, [ev]: e.target.value.toLowerCase().replace(/[\s-]+/g, '_') }))}
                  error={fieldMessage(t, fields[`whatsapp.templates.${ev}`])}
                />
                <SuggestedText event={ev} suggested={suggested} />
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3"
            onClick={() => setTemplates((prev) => Object.fromEntries(PATIENT_EVENTS.map((ev) => [ev, prev[ev] || SUGGESTED_TEMPLATE_NAMES[ev]])))}
          >
            {t('messaging.whatsapp.useSuggestedNames')}
          </Button>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-900">{t('messaging.whatsapp.languageCodes')}</legend>
          <p className="mt-0.5 text-xs text-slate-500">{t('messaging.whatsapp.languageCodesHelp')}</p>
          <div className="mt-3 grid grid-cols-3 gap-4">
            {LANGS.map((l) => (
              <TextField
                key={l}
                label={t(`messaging.languages.${l}`)}
                dir="ltr"
                value={languages[l]}
                onChange={(e) => setLanguages((prev) => ({ ...prev, [l]: e.target.value }))}
                error={fieldMessage(t, fields[`whatsapp.languages.${l}`])}
              />
            ))}
          </div>
        </fieldset>

        <Checkbox
          label={t('messaging.whatsapp.enable')}
          description={t('messaging.whatsapp.enableHelp')}
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        {enabled && missing.length > 0 && sameTemplates && (
          <Alert variant="info">{t('messaging.whatsapp.missingTemplates', { events: missing.map((ev) => t(`messaging.events.${eventKey(ev)}`)).join(', ') })}</Alert>
        )}

        <div aria-live="polite" className="empty:hidden">
          {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
          {saved && !dirty && <Alert variant="success">{t('messaging.saved')}</Alert>}
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending} disabled={!dirty}>
            {t('common.save')}
          </Button>
        </div>
      </form>
      <div className="border-t border-slate-100 p-5 sm:px-6">
        <TestSend
          channel="whatsapp"
          defaultTo=""
          blockedReason={
            !settings.phoneNumberId || !settings.accessTokenSet
              ? t('messaging.test.needsSaved')
              : !settings.templates['appointment.reminder']
                ? t('messaging.test.needsReminderTemplate')
                : dirty
                  ? t('messaging.test.unsaved')
                  : undefined
          }
        />
      </div>
    </Card>
  );
}
