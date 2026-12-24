import { fmtDateTime } from '@shared/datetime';
import type { TreatmentPlan, TreatmentSession } from '@shared/types';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useClock, usePlans, useSaveSession, useSessions } from '@/features/data';
import { errorMessage } from '@/lib/errors';
import { useBrand } from '@/session/ClinicContext';
import { Button, Choice, Field } from '@/ui/controls';
import { Alert, Loaded, Screen } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt, capitalize } from '@/ui/Txt';

/** Records what was done in an appointment, or edits a session already recorded. */
export default function SessionScreen() {
  const { t } = useTranslation();
  const { tz, lang } = useClock();
  const { patientId, appointmentId, sessionId, start } = useLocalSearchParams<{ patientId: string; appointmentId?: string; sessionId?: string; start?: string }>();
  const plans = usePlans(patientId);
  const sessions = useSessions(patientId);
  return (
    <Screen refresh={false}>
      <Stack.Screen options={{ title: sessionId ? t('treatment.editSession') : t('treatment.recordSession') }} />
      {start ? <Txt variant="heading">{capitalize(fmtDateTime(start, tz, lang))}</Txt> : null}
      <Loaded query={plans}>
        {(planList) => (
          <Loaded query={sessions}>
            {(list) => {
              // An appointment recorded already opens its session, not a second one.
              const session = list.find((s) => (sessionId ? s.id === sessionId : s.appointment === appointmentId));
              if (sessionId && !session) return <Alert tone="error">{t('errors.SESSION_NOT_FOUND')}</Alert>;
              return <SessionForm key={session?.id ?? 'new'} plans={planList} session={session} patientId={patientId} appointmentId={appointmentId} />;
            }}
          </Loaded>
        )}
      </Loaded>
    </Screen>
  );
}

function SessionForm({ plans, session, patientId, appointmentId }: { plans: TreatmentPlan[]; session?: TreatmentSession; patientId: string; appointmentId?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSaveSession(patientId);
  const [planId, setPlanId] = useState(session ? (session.plan ?? '') : (plans.find((p) => p.status === 'active')?.id ?? ''));
  const [summary, setSummary] = useState(session?.summary ?? '');
  const [homeExercises, setHomeExercises] = useState(session?.homeExercises ?? '');
  const [painBefore, setPainBefore] = useState<number | null>(session?.painBefore ?? null);
  const [painAfter, setPainAfter] = useState<number | null>(session?.painAfter ?? null);
  const [privateNotes, setPrivateNotes] = useState(session?.privateNotes ?? '');
  const choices = plans.filter((p) => p.status !== 'cancelled' || p.id === planId);

  const submit = async () => {
    try {
      await save.mutateAsync({
        id: session?.id,
        appointmentId: session ? undefined : appointmentId,
        planId: planId || null,
        summary: summary.trim(),
        homeExercises: homeExercises.trim(),
        painBefore,
        painAfter,
        privateNotes: privateNotes.trim(),
      });
      router.back();
    } catch {
      /* shown below */
    }
  };

  return (
    <View style={{ gap: 18 }}>
      {choices.length > 0 ? (
        <Choice label={t('treatment.plan')} options={[...choices.map((p) => ({ value: p.id, label: p.title })), { value: '', label: t('treatment.noPlan') }]} value={planId} onChange={setPlanId} />
      ) : null}
      <Field label={t('treatment.summary')} hint={t('treatment.summaryHint')} optional multiline maxLength={3000} value={summary} onChangeText={setSummary} />
      <Field label={t('treatment.homeExercises')} hint={t('treatment.summaryHint')} optional multiline maxLength={3000} value={homeExercises} onChangeText={setHomeExercises} />
      <PainScale label={t('treatment.painBefore')} value={painBefore} onChange={setPainBefore} />
      <PainScale label={t('treatment.painAfter')} value={painAfter} onChange={setPainAfter} />
      <Field label={t('treatment.privateNotes')} hint={t('treatment.privateNotesHint')} optional multiline maxLength={5000} value={privateNotes} onChangeText={setPrivateNotes} />
      {save.isError ? <Alert tone="error">{errorMessage(t, save.error)}</Alert> : null}
      <Button title={t('common.save')} loading={save.isPending} onPress={() => void submit()} />
    </View>
  );
}

/** 0 to 10 in two rows of large targets. Tapping the chosen number again clears it. */
function PainScale({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const { colors } = useBrand();
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="strong" style={{ fontSize: 14 }}>
        {label}
      </Txt>
      <View accessibilityLabel={label} style={styles.scale}>
        {Array.from({ length: 11 }, (_, n) => {
          const on = n === value;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${n}`}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(on ? null : n)}
              style={[styles.number, on && { backgroundColor: colors[700], borderColor: colors[700] }]}
            >
              <Txt variant="strong" center maxFontSizeMultiplier={1.2} color={on ? '#fff' : C.body}>
                {String(n)}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scale: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  number: { width: 48, height: 44, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
