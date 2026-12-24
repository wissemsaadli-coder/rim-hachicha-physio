import type { Language } from '@shared/types';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES, changeLanguage } from '@/i18n';
import { useBrand, useClinic } from '@/session/ClinicContext';
import { Logo } from '@/ui/Logo';
import { Screen } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** The frame of the screens before sign-in: clinic, title and language. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { name } = useBrand();
  const { clinic } = useClinic();
  return (
    <Screen refresh={false}>
      <View style={{ paddingTop: insets.top + 12, gap: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Logo size={48} />
          <Txt variant="heading" style={{ flex: 1 }} numberOfLines={2}>
            {clinic ? name : 'Physiotherapy'}
          </Txt>
        </View>
        <View style={{ gap: 6 }}>
          <Txt variant="title" accessibilityRole="header">
            {title}
          </Txt>
          {subtitle ? <Txt>{subtitle}</Txt> : null}
        </View>
        {children}
        <LanguageLinks />
      </View>
    </Screen>
  );
}

function LanguageLinks() {
  const { t, i18n } = useTranslation();
  const { colors } = useBrand();
  return (
    <View accessibilityLabel={t('nav.language')} style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
      {LANGUAGES.map((l: Language) => {
        const on = i18n.resolvedLanguage === l;
        return (
          <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => void changeLanguage(l)} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <Txt variant={on ? 'strong' : 'body'} color={on ? colors[700] : C.muted}>
              {t(`app.language.${l}`)}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
