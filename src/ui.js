import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

export const themes = {
  dark: { bg: '#000000', card: '#101216', line: '#23272F', text: '#F4F6F8', dim: '#858D99', down: '#5B8CFF', up: '#B98CFF' },
  light: { bg: '#F6F7F9', card: '#FFFFFF', line: '#E1E4EA', text: '#0D1117', dim: '#667080', down: '#2458E6', up: '#7B3FE4' },
};

const dict = {
  en: { home: 'Home', history: 'History', stats: 'Statistics', settings: 'Settings', about: 'About', start: 'Start test', stop: 'Stop', ready: 'Ready', ping: 'Ping', jitter: 'Jitter', download: 'Download', upload: 'Upload', done: 'Test complete', share: 'Share result', offline: 'No internet. Connect and start again.', network: 'The connection dropped. Start the test again.', server: 'The test server refused. Try again in a minute.', aborted: 'Test stopped', empty: 'No results yet. Run your first test.', clear: 'Clear history', confirm: 'Tap again to delete', avg: 'Average', best: 'Best', trend: 'Last 12 downloads (Mbps)', theme: 'Light appearance', lang: 'العربية', loss: 'Packet loss is not shown: it cannot be measured reliably over HTTPS.', aboutText: 'Pulse measures your connection against Cloudflare’s edge network. A full test can use several hundred MB on fast connections.' },
  ar: { home: 'الرئيسية', history: 'السجل', stats: 'الإحصائيات', settings: 'الإعدادات', about: 'حول', start: 'ابدأ الاختبار', stop: 'إيقاف', ready: 'جاهز', ping: 'الاستجابة', jitter: 'التذبذب', download: 'التنزيل', upload: 'الرفع', done: 'اكتمل الاختبار', share: 'مشاركة النتيجة', offline: 'لا يوجد إنترنت. اتصل ثم ابدأ من جديد.', network: 'انقطع الاتصال. أعد الاختبار.', server: 'رفض خادم الاختبار الطلب. حاول بعد دقيقة.', aborted: 'توقف الاختبار', empty: 'لا نتائج بعد. ابدأ أول اختبار.', clear: 'مسح السجل', confirm: 'اضغط مجدداً للحذف', avg: 'المتوسط', best: 'الأفضل', trend: 'آخر 12 تنزيلاً (Mbps)', theme: 'المظهر الفاتح', lang: 'English', loss: 'لا يُعرض فقد الحزم لأنه لا يُقاس بدقة عبر HTTPS.', aboutText: 'يقيس Pulse اتصالك عبر شبكة Cloudflare. قد يستهلك الاختبار الكامل مئات الميغابايت على الشبكات السريعة.' },
};

export const Ctx = createContext(null);
export function useUI() {
  const { mode, lang } = useContext(Ctx);
  const rtl = lang === 'ar';
  return { c: themes[mode], t: k => dict[lang][k], rtl, row: { flexDirection: rtl ? 'row-reverse' : 'row' }, align: { textAlign: rtl ? 'right' : 'left' } };
}
export const fmt = n => n == null ? '—' : n.toFixed(n < 100 ? 1 : 0);

// 60 radial ticks on a 270° dial; log scale keeps slow and fast links readable
export function Gauge({ value, color, label }) {
  const { c } = useUI();
  const [shown, setShown] = useState(0);
  const target = useRef(0); target.current = value || 0;
  useEffect(() => {
    let id;
    const tick = () => { setShown(v => Math.abs(target.current - v) < 0.05 ? target.current : v + (target.current - v) * 0.12); id = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  const fill = Math.min(1, Math.log10(1 + shown) / 3);
  return (
    <View style={{ width: '82%', maxWidth: 340, aspectRatio: 1, alignSelf: 'center', justifyContent: 'center', alignItems: 'center' }}>
      <Svg viewBox="0 0 200 200" width="100%" height="100%" style={{ position: 'absolute' }}>
        {Array.from({ length: 60 }, (_, i) => {
          const a = (135 + i * (270 / 59)) * Math.PI / 180, on = i / 59 < fill, r = on ? 78 : 84;
          return <Line key={i} x1={100 + r * Math.cos(a)} y1={100 + r * Math.sin(a)} x2={100 + 96 * Math.cos(a)} y2={100 + 96 * Math.sin(a)} stroke={on ? color : c.line} strokeWidth={2.4} strokeLinecap="round" />;
        })}
      </Svg>
      <Text style={{ color: c.text, fontSize: 64, fontWeight: '200', fontVariant: ['tabular-nums'] }}>{fmt(shown)}</Text>
      <Text style={{ color: c.dim, fontSize: 14 }}>{label}</Text>
    </View>
  );
}
