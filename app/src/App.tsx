import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, Platform, StatusBar as Bar, View } from 'react-native';

import pkg from '../package.json';
import { Choice, Data, FileItem, Folder, Job, native } from './cleaner';
import { Folders, Setup } from './Folders';
import { Bin, Safe } from './Grid';
import { Home } from './Home';
import { Swipe } from './Swipe';
import { Button, C, T } from './ui';

type Screen = { at: 'home' | 'bin' | 'folders' | 'setup' } | { at: 'job'; job: Job };

export default function App() {
  const [access, setAccess] = useState(() => native.hasAccess());
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [screen, setScreen] = useState<Screen>({ at: 'home' });
  const here = useRef(screen.at);
  useEffect(() => { here.current = screen.at; }, [screen]);

  const load = useCallback(async (first = false) => {
    setFailed(false);
    try {
      const d: Data = JSON.parse(await native.load());
      setData(d);
      if (first && d.folders.length && d.folders.every((f) => !f.choice)) setScreen({ at: 'setup' });
    } catch { setFailed(true); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (access) load(true);
  }, [access, load]);

  // coming back from settings or another app: check the permission, and look again when on home
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      const ok = native.hasAccess();
      setAccess(ok);
      if (ok && here.current === 'home') load();
    });
    return () => sub.remove();
  }, [load]);

  /** Takes the decided files off the home screen without searching the phone again. */
  const leave = async (done: FileItem[], to: Screen = { at: 'home' }) => {
    const gone = new Set(done.map((f) => f.path));
    const bin = JSON.parse(await native.bin());
    setData((d) => d && { ...d, bin, jobs: d.jobs.map((j) => ({ ...j, files: j.files.filter((f) => !gone.has(f.path)) })).filter((j) => j.files.length) });
    setScreen(to);
  };
  const choose = async (f: { path: string }, c: Choice) => {
    await native.setFolder(f.path, c);
    setData((d) => d && { ...d, folders: d.folders.map((x) => (x.path === f.path ? { ...x, choice: c } : x)) });
  };
  const reload = () => { setData(null); setScreen({ at: 'home' }); load(); };

  const swipeBack = useRef<(() => void) | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (here.current === 'home') return false;
      swipeBack.current?.();
      return true;
    });
    return () => sub.remove();
  }, []);
  useEffect(() => { swipeBack.current = reload; });

  /** Copies are looked up again first: the other copy may have been swiped away a minute ago. */
  const open = async (job: Job) => {
    if (!job.safe) return setScreen({ at: 'job', job });
    setData(null);
    try {
      const d: Data = JSON.parse(await native.load());
      setData(d);
      const now = d.jobs.find((j) => j.name === job.name);
      if (now) setScreen({ at: 'job', job: now });
    } catch { setFailed(true); }
  };

  const update = () => {
    if (!native.openUpdater()) Alert.alert('Updater is not installed', 'Install the File Cleaner Updater app once. After that, updates come from there.');
  };

  let body;
  if (!access) body = (
    <Center>
      <T s={36} w={800} style={{ lineHeight: 40 }}>Let File Cleaner see your files</T>
      <T s={17} c={C.sub} style={{ lineHeight: 26 }}>It needs “All files access” to find what fills your storage. This app has no internet permission, so your files can’t leave your phone.</T>
      <Button label="Allow access" onPress={() => native.askAccess()} />
    </Center>
  );
  else if (failed) body = <Center><T s={30} w={800}>Could not read your files</T><Button label="Try again" onPress={() => load()} /></Center>;
  else if (!data) body = <Center><ActivityIndicator size="large" color={C.navy} /><T s={18} style={{ textAlign: 'center' }}>Looking through your files</T></Center>;
  else if (screen.at === 'setup') body = <Setup folders={data.folders} choose={choose} finish={reload} />;
  else if (screen.at === 'folders') body = <Folders folders={data.folders} choose={(f: Folder, c) => choose(f, c)} close={reload} />;
  else if (screen.at === 'bin') body = <Bin items={data.bin} close={reload} />;
  else if (screen.at === 'job') body = screen.job.safe
    ? <Safe job={screen.job} close={(done) => leave(done)} />
    : <Swipe job={screen.job} binCount={data.bin.length} close={(done) => leave(done)} openBin={(done) => leave(done, { at: 'bin' })} keepFolder={(p) => choose({ path: p }, 'KEEP')} />;
  else body = <Home data={data} version={pkg.version} update={update} open={open} openBin={() => setScreen({ at: 'bin' })} openFolders={() => setScreen({ at: 'folders' })} />;

  return (
    <View style={{ flex: 1, backgroundColor: C.sky, paddingTop: Platform.OS === 'android' ? Bar.currentHeight ?? 24 : 0, paddingBottom: Platform.OS === 'android' ? 24 : 0 }}>
      <StatusBar style="dark" />
      {body}
    </View>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 18 }}>{children}</View>;
}
