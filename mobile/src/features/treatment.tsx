import { fmtDateTime } from '@shared/datetime';
import { formatDay, fullName } from '@shared/format';
import type { TreatmentPlan, TreatmentSession } from '@shared/types';
import { CheckCircle2, Circle, CircleDot, ClipboardList, Dumbbell, Flag, Lock, Pencil } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useBrand } from '@/session/ClinicContext';
import { IconButton } from '@/ui/controls';
import { Card, Empty } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt, capitalize, ltr, own } from '@/ui/Txt';
import { PlanBadge } from './badges';
import { useClock } from './data';

/** Sessions done against the planned number. */
export function Progress({ done, planned }: { done: number; planned?: number }) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  if (!planned) return <Txt>{t('treatment.sessionsDone', { count: done })}</Txt>;
  const pct = Math.min(100, Math.round((done / planned) * 100));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('treatment.progress', { done, planned })} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt style={{ fontSize: 14 }}>{t('treatment.progress', { done, planned })}</Txt>
        <Txt variant="strong" style={{ fontSize: 14 }}>
          {ltr(`${pct}%`)}
        </Txt>
      </View>
      <View style={styles.track}>
        <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: colors[600] }} />
      </View>
    </View>
  );
}

function Note({ icon, title, text, bg, fg, action }: { icon: ReactNode; title: string; text: string; bg: string; fg: string; action?: ReactNode }) {
  return (
    <View style={[styles.note, { backgroundColor: bg }]}>
      <View style={{ paddingTop: 2 }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Txt variant="strong" color={fg}>
          {title}
        </Txt>
        <Txt color={fg}>{text}</Txt>
      </View>
      {action}
    </View>
  );
}

const PHASE = {
  done: { Icon: CheckCircle2, color: C.green },
  in_progress: { Icon: CircleDot, color: '' },
  upcoming: { Icon: Circle, color: C.faint },
};

/** The full course of a treatment: progress, next step, goals and stages. Internal notes only reach the team. */
export function PlanCard({ plan, onEditNextStep }: { plan: TreatmentPlan; onEditNextStep?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  const { lang } = useClock();
  const open = plan.status !== 'completed' && plan.status !== 'cancelled';
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Txt variant="heading">{own(plan.title)}</Txt>
          <Txt variant="small">
            {t('treatment.startedOn', { date: formatDay(plan.startDate, lang) })}
            {plan.endDate ? ` · ${t('treatment.endsOn', { date: formatDay(plan.endDate, lang) })}` : ''}
          </Txt>
        </View>
        <PlanBadge status={plan.status} />
      </View>
      {plan.condition ? <Txt>{plan.condition}</Txt> : null}
      <Progress done={plan.sessionsDone} planned={plan.plannedSessions} />
      {open && (plan.nextStep || onEditNextStep) ? (
        <Note
          icon={<Flag size={18} color={colors[700]} />}
          title={t('treatment.nextStep')}
          text={own(plan.nextStep || '—')}
          bg={colors[50]}
          fg={colors[900]}
          action={onEditNextStep ? <IconButton icon={Pencil} label={t('app.editNextStep')} color={colors[700]} onPress={onEditNextStep} /> : undefined}
        />
      ) : null}
      {plan.goals ? (
        <View>
          <Txt variant="strong">{t('treatment.goals')}</Txt>
          <Txt>{own(plan.goals)}</Txt>
        </View>
      ) : null}
      {plan.phases.length > 0 ? (
        <View style={{ gap: 12 }}>
          <Txt variant="strong">{t('treatment.process')}</Txt>
          {plan.phases.map((phase) => {
            const { Icon, color } = PHASE[phase.status];
            return (
              <View key={phase.id} style={{ flexDirection: 'row', gap: 10 }}>
                <Icon size={20} color={color || colors[700]} style={{ marginTop: 1 }} accessibilityLabel={t(`treatment.phaseStatus.${phase.status}`)} />
                <View style={{ flex: 1 }}>
                  <Txt variant="strong" color={phase.status === 'upcoming' ? C.muted : C.text}>
                    {own(phase.title)}
                  </Txt>
                  {phase.description ? <Txt style={{ fontSize: 14, lineHeight: 21 }}>{own(phase.description)}</Txt> : null}
                  {phase.plannedSessions ? <Txt variant="small">{t('treatment.plannedSessionsCount', { count: phase.plannedSessions })}</Txt> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {plan.privateNotes ? <Note icon={<Lock size={16} color={C.amber} />} title={t('treatment.privateNotes')} text={own(plan.privateNotes)} bg={C.amberBg} fg={C.amber} /> : null}
    </Card>
  );
}

/** Sessions, newest first, with what was done and the exercises to do at home. */
export function SessionCards({ sessions, onEdit }: { sessions: TreatmentSession[]; onEdit?: (s: TreatmentSession) => void }) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  const { tz, lang } = useClock();
  if (!sessions.length) return <Empty icon={ClipboardList} text={t('treatment.noSessions')} />;
  return sessions.map((s) => (
    <Card key={s.id}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Txt variant="strong">{capitalize(fmtDateTime(s.date, tz, lang))}</Txt>
          <Txt variant="small">
            {t('treatment.minutes', { count: s.durationMinutes })}
            {s.therapist ? ` · ${t('treatment.with', { name: fullName(s.therapist) })}` : ''}
          </Txt>
        </View>
        {onEdit ? <IconButton icon={Pencil} label={t('treatment.editSession')} color={C.muted} onPress={() => onEdit(s)} /> : null}
      </View>
      {s.summary ? <Txt>{own(s.summary)}</Txt> : null}
      {s.painBefore != null || s.painAfter != null ? (
        <Txt style={{ fontSize: 14 }}>
          {t('treatment.pain')} <Txt variant="strong" style={{ fontSize: 14 }}>{ltr(`${s.painBefore ?? '–'}/10 → ${s.painAfter ?? '–'}/10`)}</Txt>
        </Txt>
      ) : null}
      {s.homeExercises ? <Note icon={<Dumbbell size={18} color={colors[700]} />} title={t('treatment.homeExercises')} text={own(s.homeExercises)} bg={C.bg} fg={C.body} /> : null}
      {s.privateNotes ? <Note icon={<Lock size={16} color={C.amber} />} title={t('treatment.privateNotes')} text={own(s.privateNotes)} bg={C.amberBg} fg={C.amber} /> : null}
    </Card>
  ));
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: C.soft, overflow: 'hidden' },
  note: { flexDirection: 'row', gap: 10, borderRadius: 12, padding: 12 },
});
