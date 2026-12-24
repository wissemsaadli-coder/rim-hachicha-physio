import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { useBrand } from '@/session/ClinicContext';
import { isRTL } from '@/i18n/direction';
import { C } from './theme';
import { Txt } from './Txt';

interface ButtonProps {
  title: string;
  onPress: () => void;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary' | 'danger' | 'plain';
  small?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Shares a row with other buttons in equal parts. */
  grow?: boolean;
}

export function Button({ title, onPress, icon: Icon, variant = 'primary', small, loading, disabled, grow }: ButtonProps) {
  const { colors } = useBrand();
  const off = disabled || loading;
  const look = {
    primary: { bg: colors[700], fg: '#fff', line: colors[700] },
    secondary: { bg: '#fff', fg: C.text, line: '#cbd5e1' },
    danger: { bg: C.red, fg: '#fff', line: C.red },
    plain: { bg: 'transparent', fg: colors[700], line: 'transparent' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(loading) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        grow && { flex: 1 },
        { backgroundColor: look.bg, borderColor: look.line, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      {loading ? <ActivityIndicator color={look.fg} size="small" /> : Icon ? <Icon size={small ? 16 : 18} color={look.fg} /> : null}
      <Txt variant="strong" color={look.fg} center style={small ? { fontSize: 14, flexShrink: 1 } : { flexShrink: 1 }}>
        {title}
      </Txt>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, color = C.body, disabled, flip }: { icon: LucideIcon; label: string; onPress: () => void; color?: string; disabled?: boolean; flip?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Icon size={22} color={color} style={flip && isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
    </Pressable>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Numbers, emails and addresses are written left to right in every language. */
  latin?: boolean;
  secret?: boolean;
}

export function Field({ label, hint, error, optional, latin, secret, multiline, style, ...input }: FieldProps) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const rtl = isRTL();
  // Phones swap left and right in Arabic, browsers do not.
  const align = latin ? (rtl && Platform.OS !== 'web' ? 'right' : 'left') : rtl && Platform.OS === 'web' ? 'right' : 'left';
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="strong" style={{ fontSize: 14 }}>
        {label}
        {optional ? <Txt variant="small">{`  (${t('common.optional')})`}</Txt> : null}
      </Txt>
      <View style={{ justifyContent: 'center' }}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={C.faint}
          maxFontSizeMultiplier={1.4}
          multiline={multiline}
          secureTextEntry={secret && !shown}
          autoCapitalize={latin || secret ? 'none' : undefined}
          autoCorrect={latin || secret ? false : undefined}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[
            styles.input,
            { textAlign: align, writingDirection: latin ? 'ltr' : rtl ? 'rtl' : 'ltr' },
            multiline && { minHeight: 92, textAlignVertical: 'top' },
            secret && { paddingEnd: 48 },
            focused && { borderColor: colors[600] },
            error ? { borderColor: C.red } : null,
            style,
          ]}
        />
        {secret ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? t('auth.hidePassword') : t('auth.showPassword')} onPress={() => setShown((v) => !v)} style={styles.eye} hitSlop={6}>
            {shown ? <EyeOff size={20} color={C.muted} /> : <Eye size={20} color={C.muted} />}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Txt variant="small" color={C.red} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="small">{hint}</Txt>
      ) : null}
    </View>
  );
}

interface ChoiceProps<T extends string> {
  label?: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}

/** One choice among a few, as pills that wrap. */
export function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const { colors } = useBrand();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Txt variant="strong" style={{ fontSize: 14 }}>
          {label}
        </Txt>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.pills}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={[styles.pill, on ? { backgroundColor: colors[700], borderColor: colors[700] } : null]}
            >
              <Txt variant="strong" color={on ? '#fff' : C.body} style={{ fontSize: 14 }}>
                {o.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Two to four views of the same screen. */
export function Segments<T extends string>({ options, value, onChange }: Omit<ChoiceProps<T>, 'label'>) {
  const { colors } = useBrand();
  return (
    <View accessibilityRole="tablist" style={styles.segments}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[styles.segment, on && styles.segmentOn]}>
            <Txt variant="strong" center numberOfLines={1} color={on ? colors[800] : C.muted} style={{ fontSize: 13 }}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, help, value, onChange, disabled }: { label: string; help?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useBrand();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Txt color={C.text}>{label}</Txt>
        {help ? <Txt variant="small">{help}</Txt> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: colors[600], false: '#cbd5e1' }} thumbColor="#fff" />
    </View>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;
}

const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#94a3b8', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: C.text, backgroundColor: '#fff' },
  eye: { position: 'absolute', end: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', backgroundColor: C.line, borderRadius: 12, padding: 3 },
  segment: { flex: 1, minHeight: 40, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,0.12)' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
});
