import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { BinItem, FileItem, Job, native } from './cleaner';
import { Back, Button, C, count, mb, sum, T, Thumb } from './ui';

function Page({ title, note, items, marked, tag, tap, back, label, press, busy, empty, foot }: {
  title: string; note: string; items: { id: string; path: string; name: string }[]; marked: Set<string>; tag: string;
  tap: (id: string) => void; back: () => void; label: string; press: () => void; busy: boolean; empty: string; foot: string;
}) {
  return (
    <View style={st.page}>
      <Back onPress={back} />
      <View style={{ gap: 4 }}>
        <T s={34} w={800} accessibilityRole="header">{title}</T>
        <T s={17} c={C.sub}>{items.length ? note : empty}</T>
      </View>
      <FlatList data={items} numColumns={3} keyExtractor={(f) => f.id} extraData={marked} style={{ flex: 1 }}
        columnWrapperStyle={{ gap: 8 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}${marked.has(item.id) ? ', ' + tag : ''}`} onPress={() => tap(item.id)} style={st.cell}>
            <Thumb path={item.path} name={item.name} style={[st.fill, marked.has(item.id) && { opacity: 0.35 }]} />
            {marked.has(item.id) ? <View style={st.tag}><T s={15} w={700} c={C.white}>{tag}</T></View> : null}
          </Pressable>
        )} />
      {items.length ? (
        <View style={{ gap: 8 }}>
          <Button label={label} bg={C.red} h={64} onPress={press} disabled={busy || items.length === marked.size} />
          <T s={15} c={C.sub} style={{ textAlign: 'center' }}>{foot}</T>
        </View>
      ) : null}
    </View>
  );
}

/** To Delete: tap puts a file back, the button erases the rest for good. */
export function Bin({ items, close }: { items: BinItem[]; close: () => void }) {
  const [list, setList] = useState(items);
  const [back, setBack] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const left = list.filter((f) => !back.has(String(f.id)));
  const putBack = async (id: string) => {
    if (busy || back.has(id)) return;
    if (await native.putBack(Number(id)).catch(() => false)) setBack((s) => new Set(s).add(id));
    else Alert.alert('Could not put it back', 'The file is still in To Delete.');
  };
  const erase = () => Alert.alert(`Delete ${count(left.length)} for good?`, `This frees ${mb(sum(left))} and can’t be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      setBusy(true);
      try {
        await native.emptyBin(left.map((f) => f.id));
        const now: BinItem[] = JSON.parse(await native.bin());
        setList(now); setBack(new Set());
        if (now.length) Alert.alert('Some files stayed', `${count(now.length)} could not be deleted.`);
      } finally { setBusy(false); }
    } }]);
  return (
    <Page title="To Delete" note="Tap a file to put it back in its folder." empty="Nothing here. Files you swipe left wait here first."
      items={list.map((f) => ({ id: String(f.id), path: f.path, name: f.name }))} marked={back} tag="Put back" tap={putBack} back={close}
      label={`Delete ${count(left.length)} for good`} press={erase} busy={busy} foot={`Frees ${mb(sum(left))}. This can’t be undone.`} />
  );
}

/** Exact copies and old app files: all selected, tap the ones to keep. */
export function Safe({ job, close }: { job: Job; close: (done: FileItem[]) => void }) {
  const [keep, setKeep] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const go = job.files.filter((f) => !keep.has(f.path));
  const move = async () => {
    setBusy(true);
    try {
      const moved = new Set(await native.manyToDelete(JSON.stringify(go)));
      if (moved.size < go.length) Alert.alert('Some files stayed', `${count(go.length - moved.size)} changed or are protected.`);
      close(job.files.filter((f) => moved.has(f.path)));
    } catch { setBusy(false); Alert.alert('That didn’t work', 'Please try again.'); }
  };
  return (
    <Page title={job.name} note={job.name === 'Exact copies' ? 'The same file is also saved elsewhere. Tap any you want to keep.' : 'Tap any you want to keep.'} empty=""
      items={job.files.map((f) => ({ id: f.path, path: f.path, name: f.name }))} marked={keep} tag="Keep" back={() => close([])}
      tap={(id) => setKeep((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; })}
      label={`Move ${count(go.length)} to To Delete`} press={move} busy={busy} foot={`${mb(sum(go))}. You can still put them back.`} />
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.sky, padding: 20, paddingTop: 12, paddingBottom: 16, gap: 14 },
  cell: { flex: 1, maxWidth: '32%', aspectRatio: 0.87, borderRadius: 16, overflow: 'hidden', backgroundColor: C.mist },
  fill: { width: '100%', height: '100%' },
  tag: { position: 'absolute', left: 8, right: 8, bottom: 8, paddingVertical: 5, borderRadius: 10, backgroundColor: C.navy, alignItems: 'center' },
});
