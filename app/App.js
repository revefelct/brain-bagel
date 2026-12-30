import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, Share, StyleSheet, Text, View, useColorScheme, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import CAPTURE from './capture';
import { GAMES, SITE_HTML } from './site';

// Leave empty to use the copy of the site inside the app. Once the site is hosted, put its https address here.
const SITE_URL = '';

function Main() {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), dark = useColorScheme() === 'dark';
  const site = useRef(null);
  const [open, setOpen] = useState([]);      // games on screen, newest last
  const queue = useRef([]), busy = useRef(true);   // shared text waiting for the site to be ready
  const [naming, setNaming] = useState(false);   // the site is asking for a name: uncover it, keep the games
  const [note, setNote] = useState({});      // message shown above each game
  const two = width > 900 && width > height && height > 540;   // iPhone Duo unfolded on its side
  const slots = two ? 2 : 1, shown = naming ? [] : open.slice(-slots), siteOn = shown.length < slots;

  const play = useCallback((id, from) => {
    if (!GAMES[id]) return;
    setNote(n => ({ ...n, [id]: null }));
    setOpen(o => o.includes(id) ? (from && from !== id ? o.filter(x => x !== from) : [...o.filter(x => x !== id), id]) : from ? o.map(x => x === from ? id : x) : [...o, id].slice(-2));
  }, []);
  const close = useCallback(id => setOpen(o => o.filter(x => x !== id)), []);
  useEffect(() => { const s = BackHandler.addEventListener('hardwareBackPress', () => { if (!open.length) return false; close(open[open.length - 1]); return true; }); return () => s.remove(); }, [open, close]);

  // One at a time, and only once the site has said it's ready, so no score is dropped.
  const next = () => {
    const q = queue.current[0]; if (!q || busy.current) return; busy.current = true;
    // JSON.stringify makes the game's text a plain string, never code.
    site.current?.injectJavaScript(`window.dailyReceive ? window.dailyReceive(${JSON.stringify(q.id)}, ${JSON.stringify(q.text).replace(/[\u2028\u2029]/g, '')}) : 0; true;`);
  };
  const revive = () => { busy.current = true; site.current?.reload(); };
  const fromSite = e => {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (!m) return;
    if (m.ready) { busy.current = false; return next(); }
    if (m.play) { setNaming(false); play(m.play); }
    if (m.needName) setNaming(true);
    if (m.named || m.named === false) setNaming(false);
    if (m.saved || m.failed || m.needName) { queue.current.shift(); busy.current = false; next(); }
    if (m.saved) setNote(n => ({ ...n, [m.id]: { good: true, text: m.saved.map(s => `${s.name} ${s.show}, ${s.points} pts saved`).join('. '), next: m.next } }));
    if (m.failed) setNote(n => n[m.id]?.good ? n : ({ ...n, [m.id]: { text: 'Copied, but no score found in it' } }));
  };
  const fromGame = id => e => {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (!m || typeof m.text !== 'string') return;
    if (queue.current.length < 10) queue.current.push({ id, text: m.text.slice(0, 4000) }); next();
    if (m.share) Share.share({ message: m.text }).catch(() => {});
  };
  const webOnly = r => { if (/^(https?|about|blob|data):/i.test(r.url)) return true; Linking.openURL(r.url).catch(() => {}); return false; };
  const bg = dark ? '#141213' : '#fff', ink = dark ? '#f7f4f2' : '#141213', half = width / slots;

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <View style={[st.pane, siteOn ? { left: shown.length * half, width: shown.length ? half : width } : st.off]}>
        <WebView ref={site} source={SITE_URL ? { uri: SITE_URL } : { html: SITE_HTML, baseUrl: 'https://daily-app.invalid/' }} originWhitelist={['*']}
          injectedJavaScriptBeforeContentLoaded="window.DAILY_APP = true; true;" onMessage={fromSite} onContentProcessDidTerminate={revive} onRenderProcessGone={revive} contentInsetAdjustmentBehavior="never"
          onShouldStartLoadWithRequest={r => { if (r.isTopFrame === false || /^about:|^data:/.test(r.url) || r.url.startsWith(SITE_URL || 'https://daily-app.invalid/')) return true; Linking.openURL(r.url).catch(() => {}); return false; }} />
      </View>
      {open.map(id => { const i = shown.indexOf(id), n = note[id]; return (
        <View key={id} style={[st.pane, { paddingTop: inset.top, backgroundColor: bg }, i < 0 ? st.off : { left: i * half, width: half }]}>
          <View style={[st.bar, n?.good && { backgroundColor: '#ffd83d' }]}>
            <Pressable onPress={() => close(id)} style={st.btn} accessibilityRole="button" accessibilityLabel="Back to Brain Bagel"><Text style={[st.back, { color: n?.good ? '#141213' : ink }]}>‹ Brain Bagel</Text></Pressable>
            <Text numberOfLines={2} accessibilityLiveRegion="polite" style={[st.title, { color: n?.good ? '#141213' : ink }]}>{n?.text || GAMES[id].name}</Text>
            {n?.next ? <Pressable onPress={() => play(n.next.id, id)} style={[st.btn, st.next]} accessibilityRole="button" accessibilityLabel={`Play ${n.next.name} next`}><Text numberOfLines={1} style={st.nextText}>{n.next.name} ›</Text></Pressable> : null}
          </View>
          <WebView source={{ uri: GAMES[id].url }} injectedJavaScriptBeforeContentLoaded={CAPTURE} injectedJavaScript={CAPTURE} onMessage={fromGame(id)}
            onShouldStartLoadWithRequest={webOnly} originWhitelist={['*']} onOpenWindow={e => Linking.openURL(e.nativeEvent.targetUrl).catch(() => {})} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsBackForwardNavigationGestures sharedCookiesEnabled style={{ flex: 1 }} />
        </View>); })}
    </View>
  );
}
const st = StyleSheet.create({
  pane: { position: 'absolute', top: 0, bottom: 0 }, off: { left: -10000, width: 400 },
  bar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 }, btn: { minHeight: 44, justifyContent: 'center' },
  back: { fontSize: 17, fontWeight: '700' }, title: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600' },
  next: { backgroundColor: '#141213', borderRadius: 22, paddingHorizontal: 14, maxWidth: 150 }, nextText: { color: '#fff', fontSize: 15, fontWeight: '700' }
});
export default function App() { return <SafeAreaProvider><Main /></SafeAreaProvider>; }
