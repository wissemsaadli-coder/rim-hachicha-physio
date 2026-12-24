import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ChevronRight, Info, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRTL } from '@/i18n/direction';
import { errorMessage } from '@/lib/errors';
import { useBrand } from '@/session/ClinicContext';
import { Button, IconButton } from './controls';
import { C } from './theme';
import { Txt } from './Txt';

/** A scrolling screen; pulling down reloads what it shows. */
export function Screen({ children, refresh = true, top }: { children: ReactNode; refresh?: boolean; /** Stays above the scroll. */ top?: ReactNode }) {
  const { colors } = useBrand();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [pulling, setPulling] = useState(false);
  const reload = useCallback(async () => {
    setPulling(true);
    try {
      await queryClient.refetchQueries({ type: 'active' });
    } finally {
      setPulling(false);
    }
  }, [queryClient]);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'web' ? undefined : 'padding'} keyboardVerticalOffset={insets.top + 44}>
      {top}
      <ScrollView
        contentContainerStyle={[styles.screen, { paddingBottom: 24 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={refresh ? <RefreshControl refreshing={pulling} onRefresh={() => void reload()} colors={[colors[700]]} tintColor={colors[700]} /> : undefined}
      >
        <View style={styles.column}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style, flush }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** No padding, for lists. */ flush?: boolean }) {
  return <View style={[styles.card, !flush && { padding: 16, gap: 10 }, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Txt variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
        {children}
      </Txt>
      {action}
    </View>
  );
}

/** Rows separated by thin lines, inside a flush card. */
export function Rows({ children }: { children: ReactNode[] }) {
  return children.filter(Boolean).map((child, i) => (
    <View key={i} style={i > 0 ? styles.divided : undefined}>
      {child}
    </View>
  ));
}

export function Row({ onPress, start, title, subtitle, end, label }: { onPress?: () => void; start?: ReactNode; title: string; subtitle?: string; end?: ReactNode; label?: string }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.soft }]}>
      {start}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="strong" numberOfLines={2}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="small" numberOfLines={3}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {end}
      {onPress ? <Chevron /> : null}
    </Pressable>
  );
}

export function Chevron() {
  return <ChevronRight size={18} color={C.faint} style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />;
}

const TONES = {
  gray: { bg: C.soft, fg: C.body },
  green: { bg: C.greenBg, fg: C.green },
  red: { bg: C.redBg, fg: C.red },
  amber: { bg: '#fef3c7', fg: C.amber },
};
export type Tone = keyof typeof TONES | 'brand';

export function Badge({ tone, children }: { tone: Tone; children: string }) {
  const { colors } = useBrand();
  const look = tone === 'brand' ? { bg: colors[100], fg: colors[800] } : TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look.bg }]}>
      <Txt variant="small" color={look.fg} style={{ fontSize: 12, lineHeight: 17, fontWeight: '600' }}>
        {children}
      </Txt>
    </View>
  );
}

export function Alert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: string }) {
  const { colors } = useBrand();
  const look = { error: { bg: C.redBg, fg: C.red, Icon: AlertCircle }, success: { bg: C.greenBg, fg: C.green, Icon: CheckCircle2 }, info: { bg: colors[50], fg: colors[900], Icon: Info } }[tone];
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.alert, { backgroundColor: look.bg }]}>
      <look.Icon size={18} color={look.fg} style={{ marginTop: 2 }} />
      <Txt color={look.fg} style={{ flex: 1, fontSize: 14, lineHeight: 21 }}>
        {children}
      </Txt>
    </View>
  );
}

export function Loading() {
  const { t } = useTranslation();
  const { colors } = useBrand();
  return <ActivityIndicator accessibilityLabel={t('common.loading')} style={{ padding: 32 }} color={colors[700]} size="large" />;
}

export function Empty({ icon: Icon, text, children }: { icon: LucideIcon; text: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon size={36} color={C.faint} strokeWidth={1.5} />
      <Txt center color={C.muted}>
        {text}
      </Txt>
      {children}
    </View>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

/** Waiting, failed or loaded: the three states of anything read from the server. */
export function Loaded<T>({ query, children }: { query: QueryLike<T>; children: (data: T) => ReactNode }) {
  const { t } = useTranslation();
  // What was loaded before stays on screen when a later refresh fails.
  if (query.data !== undefined) return children(query.data);
  if (!query.isError) return <Loading />;
  return (
    <View style={{ gap: 12, padding: 4 }}>
      <Alert tone="error">{errorMessage(t, query.error)}</Alert>
      <Button variant="secondary" title={t('common.retry')} onPress={() => void query.refetch()} />
    </View>
  );
}

/** A panel sliding up from the bottom, for one short task. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <Pressable accessible={false} importantForAccessibility="no" style={styles.backdrop} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: 16 + insets.bottom, marginTop: insets.top + 24 }]}>
          <View style={styles.sheetHead}>
            <Txt variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Txt>
            <IconButton icon={X} label={t('common.close')} onPress={onClose} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, flexGrow: 1 },
  // Readable on a tablet too.
  column: { gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  divided: { borderTopWidth: 1, borderTopColor: C.soft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'center' },
  alert: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12 },
  empty: { alignItems: 'center', gap: 12, padding: 28 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,23,42,0.5)' },
  sheet: { backgroundColor: '#fff', borderTopStartRadius: 22, borderTopEndRadius: 22, flexShrink: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingStart: 20, paddingEnd: 8, paddingTop: 10, paddingBottom: 6 },
});
