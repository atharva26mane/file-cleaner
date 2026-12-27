import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Choice, Folder } from './cleaner';
import { Back, Button, C, count, mb, T, Thumb } from './ui';

const options: { id: Choice; label: string; note: string }[] = [
  { id: 'KEEP', label: 'Keep all', note: 'Never shown for deleting' },
  { id: 'CLEAN', label: 'Clean', note: 'I’ll swipe through these' },
  { id: 'NOT_SURE', label: 'Not sure', note: 'Only suggest exact copies' },
];

/** First start: one folder at a time, one tap each. */
export function Setup({ folders, choose, finish }: { folders: Folder[]; choose: (f: Folder, c: Choice) => Promise<void>; finish: () => void }) {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const f = folders[i];
  const pick = async (c: Choice) => {
    setBusy(true);
    try { await choose(f, c); if (i + 1 < folders.length) setI(i + 1); else finish(); } finally { setBusy(false); }
  };
  return (
    <View style={[st.page, { justifyContent: 'space-between' }]}>
      <View style={{ gap: 4 }}>
        <T s={15} c={C.sub}>Folder {i + 1} of {folders.length}</T>
        <T s={36} w={800} numberOfLines={2} accessibilityRole="header" style={{ lineHeight: 40, letterSpacing: -0.6 }}>{f.name}</T>
        <T s={17} c={C.sub}>{count(f.count)}, {mb(f.size)}</T>
      </View>
      <View style={st.fan}>
        {f.previews.length ? [...f.previews].reverse().map((p, n, all) => {
          const at = all.length - 1 - n;
          return <Thumb key={p} path={p} name={p} px={512} style={[st.print, { transform: [{ translateX: [0, 58, -58][at] }, { translateY: at ? 14 : 0 }, { rotate: ['0deg', '9deg', '-9deg'][at] }] }]} />;
        }) : <View style={[st.print, st.none]}><T s={20} w={700} c={C.sub} style={{ textAlign: 'center' }}>No photos in this folder</T></View>}
      </View>
      <View style={{ gap: 10 }}>
        {options.map((o) => (
          <Pressable key={o.id} accessibilityRole="button" disabled={busy} onPress={() => pick(o.id)} style={[st.option, o.id === 'KEEP' && { backgroundColor: C.navy }]}>
            <T s={19} w={700} c={o.id === 'KEEP' ? C.white : C.ink}>{o.label}</T>
            <T s={15} c={o.id === 'KEEP' ? C.sky : C.sub}>{o.note}</T>
          </Pressable>
        ))}
        <Button label="Finish later" h={48} bg="transparent" fg={C.navy} onPress={finish} />
      </View>
    </View>
  );
}

/** Kept safe: change the choice for any folder. */
export function Folders({ folders, choose, close }: { folders: Folder[]; choose: (f: Folder, c: Choice) => Promise<void>; close: () => void }) {
  return (
    <View style={[st.page, { paddingBottom: 0 }]}>
      <Back onPress={close} />
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <T s={34} w={800} accessibilityRole="header">Kept safe</T>
        <T s={17} c={C.sub} style={{ lineHeight: 25 }}>Folders marked Keep all, your gallery favourites, and files named like an Aadhaar, PAN, marksheet or resume are never shown for deleting.</T>
        {folders.map((f) => (
          <View key={f.path} style={st.row}>
            <View><T s={18} w={700} numberOfLines={1}>{f.name}</T><T s={15} c={C.sub}>{count(f.count)}, {mb(f.size)}</T></View>
            <View style={st.seg}>
              {options.map((o) => {
                const on = (f.choice ?? 'NOT_SURE') === o.id;
                return (
                  <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => choose(f, o.id)} style={[st.pick, on && { backgroundColor: C.navy }]}>
                    <T w={on ? 700 : 500} c={on ? C.white : C.ink}>{o.label}</T>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.sky, padding: 20, paddingTop: 12, paddingBottom: 12, gap: 14 },
  fan: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 180 },
  print: { position: 'absolute', width: 160, height: 214, borderWidth: 6, borderColor: C.white, borderRadius: 10 },
  none: { backgroundColor: C.mist, alignItems: 'center', justifyContent: 'center', padding: 12 },
  option: { minHeight: 72, borderRadius: 22, backgroundColor: C.white, paddingHorizontal: 20, justifyContent: 'center' },
  row: { backgroundColor: C.white, borderRadius: 24, padding: 14, gap: 12 },
  seg: { flexDirection: 'row', backgroundColor: C.mist, borderRadius: 16, padding: 3 },
  pick: { flex: 1, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
