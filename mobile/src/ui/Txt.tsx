import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { isRTL } from '@/i18n/direction';
import { C } from './theme';

const styles = StyleSheet.create({
  title: { fontSize: 22, lineHeight: 30, fontWeight: '700', color: C.text },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: C.text },
  strong: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: C.text },
  body: { fontSize: 15, lineHeight: 22, color: C.body },
  small: { fontSize: 13, lineHeight: 19, color: C.muted },
});

/** 'left' means "where lines start" on phones, which swap it in Arabic; browsers have a word for it. */
const start = Platform.OS === 'web' ? ({ textAlign: 'start' } as unknown as TextStyle) : ({ textAlign: 'left' } as const);

/** Without it, browsers guess a direction from each text's first letter. */
const direction = () => (Platform.OS === 'web' ? ({ dir: isRTL() ? 'rtl' : 'ltr' } as object) : undefined);

interface Props extends TextProps {
  variant?: keyof typeof styles;
  color?: string;
  center?: boolean;
}

export function Txt({ variant = 'body', color, center, style, ...rest }: Props) {
  return <Text {...rest} {...direction()} maxFontSizeMultiplier={1.6} style={[styles[variant], start, color ? { color } : null, center ? { textAlign: 'center' } : null, style]} />;
}

/** Keeps phone numbers, emails and amounts in reading order inside Arabic text. */
export const ltr = (text: string) => `\u2066${text}\u2069`;

/** Months and days come in lower case in French, but open a line here. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Text a person wrote, which may be in another language than the app: each line keeps its own reading order. */
export const own = (text: string) =>
  text
    .split('\n')
    .map((line) => `\u2068${line}\u2069`)
    .join('\n');
