import { useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { FileItem, Job, native } from './cleaner';
import { Back, Button, C, count, day, mb, T, Thumb, usePreview } from './ui';

/** One file at a time. Left = delete, right = keep. */
export function Swipe({ job, binCount, close, openBin, keepFolder }: {
  job: Job; binCount: number; close: (done: FileItem[]) => void; openBin: (done: FileItem[]) => void; keepFolder: (path: string) => Promise<void>;
}) {
  const { width } = useWindowDimensions();
  const [files, setFiles] = useState(job.files);
  const [i, setI] = useState(0);
  const [log, setLog] = useState<('delete' | 'keep' | 'skip')[]>([]);
  const [x] = useState(() => new Animated.Value(0));
  const busy = useRef(false);
  const file = files[i];
  const next = files[i + 1];
  const risk = usePreview(file?.path, 1080)?.risk;
  const deleted = log.filter((l) => l === 'delete').length;

  const decide = (what: 'delete' | 'keep') => {
    if (busy.current || !file) return;
    busy.current = true;
    Animated.timing(x, { toValue: what === 'delete' ? -width * 1.2 : width * 1.2, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(async () => {
      let done: 'delete' | 'keep' | 'skip' = what;
      let offer: string | null = null;
      try {
        if (what === 'keep') offer = await native.keep(file.path, file.size, file.modified);
        else if (!(await native.toDelete(file.path, file.size, file.modified))) done = 'skip';
      } catch { done = 'skip'; }
      if (done === 'skip') Alert.alert('Left where it is', 'This file changed or is protected, so it was not moved.');
      setLog((l) => [...l, done]);
      setI((n) => n + 1);
      x.setValue(0);
      busy.current = false;
      if (offer) askFolder(offer);
    });
  };

  const askFolder = (path: string) => Alert.alert(
    `Always keep ${path.split('/').pop()}?`, 'You kept 3 files from this folder. It will never come up again.',
    [{ text: 'No' }, { text: 'Always keep', onPress: async () => {
      await keepFolder(path);
      setFiles((all) => all.filter((f, n) => n <= i || !f.path.startsWith(path + '/')));
    } }]);

  const undo = async () => {
    if (busy.current || i === 0) return;
    busy.current = true;
    const last = log[log.length - 1];
    const ok = last === 'skip' || (await native.undo().catch(() => false));
    if (ok) { setLog((l) => l.slice(0, -1)); setI((n) => n - 1); } else Alert.alert('Could not undo', 'You can still put the file back from To Delete.');
    busy.current = false;
  };

  const latest = useRef(decide);
  // the gesture is made once, so it always calls the newest version of decide
  // eslint-disable-next-line react-hooks/refs
  latest.current = decide;
  // eslint-disable-next-line react-hooks/refs
  const pan = useMemo(() => {
    // Measured from where the finger first touched. PanResponder's own dx starts later, which loses fast flicks.
    let from = 0;
    let at = 0;
    const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => { from = e.nativeEvent.pageX; at = Date.now(); return false; },
      onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (e) => x.setValue(e.nativeEvent.pageX - from),
      onPanResponderRelease: (e) => {
        const dx = e.nativeEvent.pageX - from;
        const flick = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, Date.now() - at) > 0.5;
        if (Math.abs(dx) > 90 || flick) latest.current(dx < 0 ? 'delete' : 'keep');
        else back();
      },
      onPanResponderTerminate: back,
    });
  }, [x]);

  const seen = files.slice(0, i);
  const tilt = x.interpolate({ inputRange: [-width, width], outputRange: ['-16deg', '16deg'] });
  return (
    <View style={st.page}>
      <View style={st.top}>
        <Back onPress={() => close(seen)} />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <T s={19} w={700} numberOfLines={1} accessibilityRole="header">{job.name}</T>
          <T s={15} c={C.sub}>{files.length - i} left to check</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`To Delete, ${count(binCount + deleted)}`} onPress={() => openBin(seen)} style={st.bin}>
          <View style={st.can}><View style={st.lid} /></View>
          <T w={700} c={C.darkRed}>{binCount + deleted}</T>
        </Pressable>
      </View>
      <View style={st.stage}>
        {file ? (
          <>
            {files[i + 2] ? <View style={[st.under, { left: 26, right: 26, top: 0, bottom: 0, opacity: 0.55 }]} /> : null}
            {next ? <View style={[st.under, { left: 12, right: 12, top: 10, bottom: 12 }]}><Thumb key={next.path} path={next.path} name={next.name} px={1080} style={[st.fill, { opacity: 0.4 }]} /></View> : null}
            <Animated.View {...pan.panHandlers} style={[st.card, { transform: [{ translateX: x }, { rotate: tilt }] }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${file.name}`} style={{ flex: 1 }}
                onPress={() => { if (!native.openFile(file.path)) Alert.alert('Can’t open this file', 'No app on your phone opens it from here.'); }}>
                <Thumb key={file.path} path={file.path} name={file.name} px={1080} fit="contain" style={st.photo} />
                {file.kind === 'VIDEO' ? <View style={st.play}><View style={st.triangle} /></View> : null}
              </Pressable>
              {risk ? <View style={st.risk}><T s={15} w={700} c={C.white}>Risky: {risk}</T></View> : null}
              <View style={st.info}>
                <View style={{ flex: 1 }}>
                  <T w={700} numberOfLines={1} ellipsizeMode="middle">{file.name}</T>
                  <T s={15} c={C.sub}>{day(file.modified)}</T>
                </View>
                <T w={700}>{mb(file.size)}</T>
              </View>
              <Animated.View style={[st.stamp, { right: 20, backgroundColor: C.red, opacity: x.interpolate({ inputRange: [-80, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}><T s={24} w={800} c={C.white}>Delete</T></Animated.View>
              <Animated.View style={[st.stamp, { left: 20, backgroundColor: C.navy, opacity: x.interpolate({ inputRange: [0, 80], outputRange: [0, 1], extrapolate: 'clamp' }) }]}><T s={24} w={800} c={C.white}>Keep</T></Animated.View>
            </Animated.View>
          </>
        ) : (
          <View style={st.done}>
            <T s={30} w={800}>All checked</T>
            <T s={17} c={C.sub} style={{ textAlign: 'center', lineHeight: 25 }}>The files you kept stay where they are and won’t be asked again.</T>
            {deleted ? <Button label="Open To Delete" bg={C.red} onPress={() => openBin(seen)} /> : null}
            <Button label="Back to home" bg={C.mist} fg={C.ink} onPress={() => close(seen)} />
          </View>
        )}
      </View>
      <View style={st.actions}>
        <Button label="←  Delete" bg={C.red} h={64} style={{ flex: 1 }} disabled={!file} onPress={() => decide('delete')} />
        <Button label="Undo" bg={C.white} fg={C.ink} h={64} disabled={i === 0} onPress={undo} />
        <Button label="Keep  →" h={64} style={{ flex: 1 }} disabled={!file} onPress={() => decide('keep')} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.sky, padding: 20, paddingTop: 12, paddingBottom: 16, gap: 16, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bin: { height: 48, minWidth: 48, borderRadius: 16, paddingHorizontal: 12, gap: 8, backgroundColor: C.blush, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  can: { width: 11, height: 12, marginTop: 4, borderWidth: 2, borderTopWidth: 0, borderColor: C.darkRed, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  lid: { position: 'absolute', left: -5, top: -4, width: 17, height: 2, backgroundColor: C.darkRed },
  stage: { flex: 1 },
  under: { position: 'absolute', borderRadius: 28, backgroundColor: '#B3CDE4', overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  card: { position: 'absolute', left: 0, right: 0, top: 20, bottom: 24, borderRadius: 28, overflow: 'hidden', backgroundColor: C.white, elevation: 6 },
  photo: { flex: 1, width: '100%', backgroundColor: C.mist },
  play: { position: 'absolute', alignSelf: 'center', top: '42%', width: 68, height: 68, borderRadius: 34, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  triangle: { marginLeft: 6, borderLeftWidth: 22, borderTopWidth: 14, borderBottomWidth: 14, borderLeftColor: C.white, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  risk: { backgroundColor: C.darkRed, paddingHorizontal: 18, paddingVertical: 10 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  stamp: { position: 'absolute', top: 22, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 14, pointerEvents: 'none' },
  done: { flex: 1, borderRadius: 28, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  actions: { flexDirection: 'row', gap: 10 },
});
