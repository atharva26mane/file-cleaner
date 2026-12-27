import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Data, Job } from './cleaner';
import { C, count, mb, sum, T, Thumb } from './ui';

export function Home({ data, open, openBin, openFolders, update, version }: {
  data: Data; open: (j: Job) => void; openBin: () => void; openFolders: () => void; update: () => void; version: string;
}) {
  const hero = data.jobs.find((j) => !j.safe) ?? data.jobs[0];
  const rest = data.jobs.filter((j) => j !== hero);
  return (
    <View style={st.page}>
      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
        <T s={38} w={800} style={st.title} accessibilityRole="header">{hero ? 'What do you want to clear?' : 'Nothing to clear'}</T>
        <T c={C.sub}>{mb(data.free)} free of {mb(data.total)}</T>
        {hero ? (
          <Pressable accessibilityRole="button" onPress={() => open(hero)} style={st.hero}>
            <View style={st.heroText}>
              <T s={24} w={800} c={C.white} numberOfLines={2} style={{ lineHeight: 27 }}>{hero.name}</T>
              <T c={C.sky}>{count(hero.files.length)}, {mb(sum(hero.files))}</T>
            </View>
            <View style={st.start}><T s={17} w={700}>{hero.safe ? 'Check them' : 'Start swiping'}</T></View>
            {hero.files[1] ? <Thumb path={hero.files[1].path} name={hero.files[1].name} style={[st.print, st.printBack]} /> : null}
            <Thumb path={hero.files[0].path} name={hero.files[0].name} style={[st.print, st.printFront]} />
          </Pressable>
        ) : (
          <T s={17} c={C.sub} style={{ lineHeight: 25 }}>Files from folders marked Clean show up here. Tap Kept safe to change a folder.</T>
        )}
        {rest.length ? (
          <View style={st.list}>
            {rest.map((j, i) => (
              <Pressable key={j.name} accessibilityRole="button" onPress={() => open(j)} style={[st.row, i < rest.length - 1 && st.line]}>
                <View style={{ flex: 1 }}>
                  <T s={18} w={700}>{j.name}</T>
                  <T s={15} c={C.sub}>{count(j.files.length)}{j.safe ? ', safe to clear' : ''}</T>
                </View>
                <T s={18} w={700}>{mb(sum(j.files))}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Pressable accessibilityRole="button" onPress={update} style={st.update}>
          <T w={700} c={C.navy}>Check for update</T><T s={15} c={C.sub}>Version {version}</T>
        </Pressable>
      </ScrollView>
      <View style={st.foot}>
        <Pressable accessibilityRole="button" onPress={openBin} style={[st.tile, { backgroundColor: C.red }]}>
          <T s={17} w={700} c={C.white}>To Delete</T><T s={22} w={800} c={C.white}>{data.bin.length ? mb(sum(data.bin)) : 'Empty'}</T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={openFolders} style={[st.tile, { backgroundColor: C.white }]}>
          <T s={17} w={700}>Kept safe</T><T s={22} w={800} numberOfLines={1} adjustsFontSizeToFit>{count(data.kept)}</T>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.sky },
  scroll: { padding: 20, paddingTop: 16, gap: 16 },
  title: { lineHeight: 41, letterSpacing: -0.7 },
  hero: { height: 216, borderRadius: 28, backgroundColor: C.navy, padding: 20, justifyContent: 'space-between', overflow: 'hidden' },
  heroText: { width: 172, gap: 4 },
  start: { alignSelf: 'flex-start', height: 48, borderRadius: 16, backgroundColor: C.white, paddingHorizontal: 20, justifyContent: 'center' },
  print: { position: 'absolute', width: 96, height: 132, borderWidth: 5, borderColor: C.white, borderRadius: 8 },
  printBack: { right: 16, top: 34, transform: [{ rotate: '9deg' }] },
  printFront: { right: 42, top: 64, transform: [{ rotate: '-6deg' }] },
  list: { backgroundColor: C.white, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 6 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  update: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  tile: { flex: 1, minHeight: 92, borderRadius: 24, padding: 16, justifyContent: 'space-between' },
});
