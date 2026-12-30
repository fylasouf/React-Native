const BASE = 'https://speed.cloudflare.com';
const DURATION = 9000, STREAMS = 4;

function request(method, url, live, { body, onBytes, timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    let seen = 0;
    const count = e => { onBytes && onBytes(e.loaded - seen); seen = e.loaded; };
    live.add(x);
    x.open(method, url);
    x.timeout = timeout;
    if (onBytes) { if (body) x.upload.onprogress = count; else x.onprogress = count; }
    const end = fn => () => { live.delete(x); fn(); };
    x.onload = end(() => x.status < 300 ? resolve() : reject(new Error('server')));
    x.onerror = x.ontimeout = end(() => reject(new Error('network')));
    x.onabort = end(() => reject(new Error('aborted')));
    x.send(body);
  });
}

async function latency(live) {
  const s = [];
  for (let i = 0; i < 12; i++) {
    const t = performance.now();
    await request('GET', `${BASE}/__down?bytes=0&r=${Math.random()}`, live);
    if (i > 0) s.push(performance.now() - t); // first one includes TLS setup
  }
  const sorted = [...s].sort((a, b) => a - b);
  const jitter = s.slice(1).reduce((n, v, i) => n + Math.abs(v - s[i]), 0) / (s.length - 1);
  return { ping: sorted[Math.floor(s.length / 2)], jitter };
}

async function throughput(upload, live, onSpeed) {
  const body = upload ? '0'.repeat(2e6) : undefined;
  const url = upload ? `${BASE}/__up` : `${BASE}/__down?bytes=10000000`;
  let bytes = 0, base = 0, start = 0, done = false, error;
  const t0 = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    if (!start && now - t0 > 1500) { start = now; base = bytes; } // skip warm-up
    const [b, t] = start ? [bytes - base, now - start] : [bytes, now - t0];
    if (t > 100) onSpeed((b * 8) / t / 1000);
    if (now - t0 > DURATION) { done = true; live.forEach(x => x.abort()); }
  }, 200);
  const worker = async () => {
    while (!done && !error) {
      try { await request(upload ? 'POST' : 'GET', url, live, { body, timeout: 30000, onBytes: n => { bytes += n; } }); }
      catch (e) { if (!done) { error = e; live.forEach(x => x.abort()); } }
    }
  };
  await Promise.all(Array.from({ length: STREAMS }, worker));
  clearInterval(timer);
  if (error) throw error;
  const elapsed = performance.now() - (start || t0);
  return ((bytes - base) * 8) / elapsed / 1000; // Mbps
}

export function createTest(onUpdate) {
  const live = new Set();
  let cancelled = false;
  const guard = () => { if (cancelled) throw new Error('aborted'); };
  return {
    cancel() { cancelled = true; live.forEach(x => x.abort()); },
    async run() {
      onUpdate({ phase: 'ping', speed: 0 });
      const l = await latency(live); guard();
      onUpdate({ ...l, phase: 'download' });
      const down = await throughput(false, live, speed => onUpdate({ speed })); guard();
      onUpdate({ down, phase: 'upload', speed: 0 });
      const up = await throughput(true, live, speed => onUpdate({ speed })); guard();
      return { ...l, down, up, date: Date.now() };
    },
  };
}
