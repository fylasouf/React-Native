import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createTest } from './src/speed';
import { Ctx, Gauge, useUI, fmt } from './src/ui';

const TABS = ['home', 'history', 'stats', 'settings', 'about'];

export default function App() {
  const [prefs, setPrefs] = useState({ mode: 'dark', lang: 'ar' });
  const [history, setHistory] = useState([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('pulse').then(s => { if (s) { const d = JSON.parse(s); setPrefs(d.prefs); setHistory(d.history); } }).catch(() => {}).finally(() => setLoaded(true));
  }, []);
  useEffect(() => { if (loaded) AsyncStorage.setItem('pulse', JSON.stringify({ prefs, history })).catch(() => {}); }, [prefs, history, loaded]);
  return (
    <SafeAreaProvider>
      <Ctx.Provider value={prefs}>
        <Shell {...{ prefs, setPrefs, history, setHistory }} />
      </Ctx.Provider>
    </SafeAreaProvider>
  );
}

function Shell({ prefs, setPrefs, history, setHistory }) {
  const { c, t, row } = useUI();
  const [tab, setTab] = useState('home');
  const [s, setS] = useState({ phase: 'ready' });
  const test = useRef(null);
  const fade = useRef(new Animated.Value(1)).current;
  const net = useNetInfo();
  const busy = ['ping', 'download', 'upload'].includes(s.phase);

  const go = k => { if (k === tab) return; Haptics.selectionAsync(); setTab(k); fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start(); };
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { if (tab === 'home') return false; go('home'); return true; }); return () => h.remove(); }, [tab]);
  useEffect(() => {
    const a = AppState.addEventListener('change', v => { if (v === 'background') test.current?.cancel(); });
    const n = NetInfo.addEventListener(v => { if (v.isConnected === false) test.current?.cancel(); });
    return () => { a.remove(); n(); test.current?.cancel(); };
  }, []);

  const toggle = async () => {
    if (busy) return test.current.cancel();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if ((await NetInfo.fetch()).isConnected === false) return setS({ phase: 'error', error: 'offline' });
    setS({ phase: 'ping' });
    const run = test.current = createTest(p => setS(v => ({ ...v, ...p })));
    try {
      const r = await run.run();
      setHistory(h => [{ ...r, net: net.type }, ...h].slice(0, 100));
      setS({ ...r, phase: 'done', speed: r.down });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      const off = (await NetInfo.fetch()).isConnected === false;
      setS({ phase: 'error', error: off ? 'offline' : e.message });
    }
  };

  const color = s.phase === 'upload' ? c.up : c.down;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={prefs.mode === 'dark' ? 'light' : 'dark'} />
      <Animated.View style={{ flex: 1, opacity: fade }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
          <T size={28} weight="700">{tab === 'home' ? 'Pulse' : t(tab)}</T>
          {tab === 'home' && <>
            <T dim>{net.isConnected === false ? t('offline') : [net.type?.toUpperCase(), net.details?.cellularGeneration?.toUpperCase(), net.details?.carrier, net.details?.ipAddress].filter(Boolean).join('  |  ')}</T>
            <Gauge value={busy || s.phase === 'done' ? s.speed : 0} color={color} label="Mbps" />
            <T center color={s.phase === 'error' ? '#FF6B6B' : c.dim}>{s.phase === 'error' ? t(s.error) : s.phase === 'ready' || s.phase === 'done' ? t(s.phase) : t(s.phase) + '…'}</T>
            <Result r={s} />
            <Button label={t(busy ? 'stop' : 'start')} onPress={toggle} outline={busy} />
            {s.phase === 'done' && <Button outline label={t('share')} onPress={() => share(s, t)} />}
          </>}
          {tab === 'history' && (history.length ? <>
            {history.map(r => <Pressable key={r.date} onPress={() => share(r, t)} accessibilityHint={t('share')}><T dim size={12}>{new Date(r.date).toLocaleString(prefs.lang)}  {r.net}</T><Result r={r} /></Pressable>)}
            <Clear onClear={() => setHistory([])} />
          </> : <T dim>{t('empty')}</T>)}
          {tab === 'stats' && <Stats history={history} />}
          {tab === 'settings' && <>
            <View style={[row, { justifyContent: 'space-between', alignItems: 'center' }]}><T>{t('theme')}</T><Switch value={prefs.mode === 'light'} onValueChange={v => { Haptics.selectionAsync(); setPrefs({ ...prefs, mode: v ? 'light' : 'dark' }); }} /></View>
            <Button outline label={t('lang')} onPress={() => setPrefs({ ...prefs, lang: prefs.lang === 'ar' ? 'en' : 'ar' })} />
          </>}
          {tab === 'about' && <><T>{t('aboutText')}</T><T dim>{t('loss')}</T><T dim>1.0.0</T></>}
        </ScrollView>
      </Animated.View>
      <View style={[row, { borderTopWidth: 1, borderColor: c.line }]}>
        {TABS.map(k => <Pressable key={k} onPress={() => go(k)} accessibilityRole="tab" style={{ flex: 1, alignItems: 'center', paddingVertical: 12, gap: 6 }}>
          <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: tab === k ? c.down : 'transparent' }} />
          <Text numberOfLines={1} style={{ fontSize: 11, color: tab === k ? c.text : c.dim }}>{t(k)}</Text>
        </Pressable>)}
      </View>
    </SafeAreaView>
  );
}

function T({ children, size = 15, weight = '400', dim, color, center }) {
  const { c, align } = useUI();
  return <Text style={[{ fontSize: size, fontWeight: weight, color: color || (dim ? c.dim : c.text) }, center ? { textAlign: 'center' } : align]}>{children}</Text>;
}
function Button({ label, onPress, outline }) {
  const { c } = useUI();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ padding: 17, borderRadius: 32, alignItems: 'center', borderWidth: 1, borderColor: outline ? c.line : c.text, backgroundColor: outline ? 'transparent' : c.text, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
    <Text style={{ fontSize: 17, fontWeight: '600', color: outline ? c.text : c.bg }}>{label}</Text>
  </Pressable>;
}
function Result({ r }) {
  const { c, t, row } = useUI();
  return <View style={[row, { backgroundColor: c.card, borderRadius: 16, paddingVertical: 14, marginTop: 4 }]}>
    {[['ping', r.ping, 'ms'], ['jitter', r.jitter, 'ms'], ['download', r.down, 'Mbps', c.down], ['upload', r.up, 'Mbps', c.up]].map(([k, v, unit, col]) =>
      <View key={k} style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ color: col || c.dim, fontSize: 12 }}>{t(k)}</Text>
        <Text style={{ color: c.text, fontSize: 22, fontWeight: '500' }}>{fmt(v)}</Text>
        <Text style={{ color: c.dim, fontSize: 11 }}>{unit}</Text>
      </View>)}
  </View>;
}
function Stats({ history }) {
  const { c, t } = useUI();
  if (!history.length) return <T dim>{t('empty')}</T>;
  const col = k => history.map(r => r[k]);
  const avg = k => col(k).reduce((a, b) => a + b, 0) / history.length;
  const recent = history.slice(0, 12).reverse(), max = Math.max(...recent.map(r => r.down), 1);
  return <>
    <T dim>{t('avg')}</T><Result r={{ ping: avg('ping'), jitter: avg('jitter'), down: avg('down'), up: avg('up') }} />
    <T dim>{t('best')}</T><Result r={{ ping: Math.min(...col('ping')), jitter: Math.min(...col('jitter')), down: Math.max(...col('down')), up: Math.max(...col('up')) }} />
    <T dim>{t('trend')}</T>
    <View style={{ height: 140, alignItems: 'flex-end', gap: 6, flexDirection: 'row' }}>
      {recent.map(r => <View key={r.date} style={{ flex: 1, height: `${(r.down / max) * 100}%`, backgroundColor: c.down, borderRadius: 4 }} />)}
    </View>
  </>;
}
function Clear({ onClear }) {
  const { t } = useUI();
  const [armed, setArmed] = useState(false);
  return <Button outline label={t(armed ? 'confirm' : 'clear')} onPress={() => armed ? onClear() : setArmed(true)} />;
}
const share = (r, t) => Share.share({ message: `Pulse\n${t('download')}: ${fmt(r.down)} Mbps\n${t('upload')}: ${fmt(r.up)} Mbps\n${t('ping')}: ${fmt(r.ping)} ms\n${t('jitter')}: ${fmt(r.jitter)} ms` });
