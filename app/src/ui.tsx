import { useEffect, useState } from 'react';
import { Image, ImageStyle, Pressable, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';

import { native, Preview } from './cleaner';

export const C = {
  sky: '#CFE3F5', ink: '#10244A', navy: '#12306B', red: '#BF3014', sub: '#475A7C', white: '#FFFFFF',
  line: '#D6E2EE', mist: '#DCE9F5', blush: '#FBE0D9', darkRed: '#8F1F0C',
};

export const mb = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
export const count = (n: number, one = 'file') => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
export const sum = (list: { size: number }[]) => list.reduce((s, x) => s + x.size, 0);
export const day = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getFullYear()}`;
};

type W = 500 | 700 | 800;
const face = { 500: 'BricolageGrotesque_500Medium', 700: 'BricolageGrotesque_700Bold', 800: 'BricolageGrotesque_800ExtraBold' };
/** Text in the app's font. Grows with the phone's text size, up to a limit that still fits. */
export function T({ s = 16, w = 500, c = C.ink, style, ...rest }: TextProps & { s?: number; w?: W; c?: string }) {
  return <Text maxFontSizeMultiplier={1.25} {...rest} style={[{ fontFamily: face[w], fontSize: s, color: c }, style]} />;
}

export function Button({ label, onPress, bg = C.navy, fg = C.white, h = 60, style, disabled }: {
  label: string; onPress: () => void; bg?: string; fg?: string; h?: number; style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [st.button, { backgroundColor: bg, height: h, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      <T s={h > 50 ? 18 : 16} w={700} c={fg} numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

export function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} style={st.back}>
      <View style={st.arrow} />
    </Pressable>
  );
}

const cache = new Map<string, Preview>();
export function usePreview(path: string | undefined, px: number): Preview | null {
  const key = `${px}:${path}`;
  const [got, setGot] = useState<{ key: string; p: Preview } | null>(null);
  useEffect(() => {
    if (!path || cache.has(key)) return;
    let live = true;
    native.preview(path, px).catch(() => ({ uri: null, risk: null })).then((p) => {
      if (cache.size > 600) cache.clear();
      cache.set(key, p);
      if (live) setGot({ key, p });
    });
    return () => { live = false; };
  }, [key, path, px]);
  return cache.get(key) ?? (got?.key === key ? got.p : null);
}

export function Thumb({ path, name, px = 256, style, fit = 'cover' }: {
  path: string; name: string; px?: number; style?: StyleProp<ImageStyle>; fit?: 'cover' | 'contain';
}) {
  const p = usePreview(path, px);
  if (p?.uri) return <Image source={{ uri: p.uri }} style={style} resizeMode={fit} fadeDuration={0} />;
  return (
    <View style={[st.blank, style as StyleProp<ViewStyle>]}>
      {p ? <T s={px > 300 ? 34 : 15} w={800} c={C.sub}>{(name.split('.').pop() ?? '').slice(0, 5).toUpperCase()}</T> : null}
    </View>
  );
}

const st = StyleSheet.create({
  button: { borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  back: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 11, height: 11, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: C.ink, transform: [{ translateX: 2 }, { rotate: '45deg' }] },
  blank: { backgroundColor: C.mist, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
