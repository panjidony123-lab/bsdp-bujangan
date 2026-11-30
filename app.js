// BSDP Bujangan — aplikasi HP (PWA) yang tersambung ke spreadsheet lewat Google Apps Script.
import { html, render, useState, useEffect, useRef, useCallback, useMemo } from './preact-htm.js';
import qrcode from './qrcode.mjs';
import { ICONS } from './icons.js';
import { demoApi, DEMO_TITIK } from './demo.js';

const VERSION = '1.7.1';
const menuPantau = (peran) => (peran === 'DANKI' ? 'Kompi' : peran === 'PASI' ? 'Pantau' : 'Pimpinan');
const CFG = window.BSDP_CONFIG || {};

// ---------------- Penyimpanan lokal ----------------
// Bila penyimpanan browser tidak tersedia, pakai memori (hilang saat halaman ditutup).
const MEM = new Map();
const LS = {
  get(k) { try { return localStorage.getItem('bsdp_' + k); } catch { return MEM.has(k) ? MEM.get(k) : null; } },
  set(k, v) {
    if (v == null) MEM.delete(k); else MEM.set(k, v);
    try { if (v == null) localStorage.removeItem('bsdp_' + k); else localStorage.setItem('bsdp_' + k, v); } catch { /* pakai memori */ }
  },
};

// Tautan aktivasi: #aktivasi?nrp=..&kode=..&api=..
function readActivationLink() {
  const h = location.hash || '';
  if (!h.startsWith('#aktivasi')) return null;
  const q = new URLSearchParams(h.split('?')[1] || '');
  const api = q.get('api');
  if (api && /^https:\/\/script\.google(usercontent)?\.com\//.test(api)) { LS.set('api', api); LS.set('demo', null); }
  history.replaceState(null, '', location.pathname + location.search);
  return { nrp: q.get('nrp') || '', kode: q.get('kode') || '' };
}
const ACTIVATION = readActivationLink();
const apiUrl = () => LS.get('api') || CFG.API_URL || '';

// ---------------- Pasang ke layar utama HP ----------------
// Chrome/Edge Android memberi event beforeinstallprompt → tombol "Pasang aplikasi". iPhone: petunjuk Safari.
let installEvt = null;
const installSubs = new Set();
const notifyInstall = () => installSubs.forEach((f) => f());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; notifyInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; LS.set('terpasang', '1'); notifyInstall(); });
const UA = navigator.userAgent || '';
const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(UA);
const isSamsung = /SamsungBrowser/i.test(UA);
// Browser bawaan HP lain yang sering tidak bisa memasang aplikasi web → arahkan ke Chrome.
const isBawaanLain = /MiuiBrowser|XiaoMi|HeyTapBrowser|OppoBrowser|VivoBrowser|HuaweiBrowser|HiBrowser|UCBrowser|PHX\//i.test(UA);
// Browser bawaan aplikasi lain (WhatsApp, Facebook, Instagram, …) tidak bisa memasang aplikasi.
const isInApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|; wv\)/i.test(UA) || (isIOS && !/Safari\//.test(UA));
const isDemo = () => !apiUrl() || LS.get('demo') === '1';

// ---------------- Klien API ----------------
let onExpired = () => {};
async function api(action, body = {}) {
  const token = LS.get('token');
  if (isDemo()) {
    await new Promise((r) => setTimeout(r, 250));
    const res = demoApi(action, { ...body, token });
    if (!res.ok) { if (res.error === 'SESI_HABIS') onExpired(); throw new Error(res.error === 'SESI_HABIS' ? 'Sesi berakhir. Silakan masuk lagi.' : res.error); }
    return res.data;
  }
  let res;
  try {
    res = await fetch(apiUrl(), { method: 'POST', body: JSON.stringify({ action, token, ...body }), redirect: 'follow', cache: 'no-store' });
  } catch {
    throw new Error('Tidak ada koneksi. Periksa sinyal lalu coba lagi.');
  }
  let j;
  try { j = await res.json(); } catch { throw new Error('Server belum merespons dengan benar. Coba lagi sebentar lagi.'); }
  if (!j.ok) {
    if (j.error === 'SESI_HABIS') { onExpired(); throw new Error('Sesi berakhir. Silakan masuk lagi.'); }
    throw new Error(j.error || 'Terjadi kesalahan.');
  }
  return j.data;
}

// ---------------- GPS ----------------
function getPosition() {
  return new Promise((resolve, reject) => {
    const sim = () => resolve({ lat: DEMO_TITIK.lat + (Math.random() - 0.5) * 0.0004, lon: DEMO_TITIK.lon + (Math.random() - 0.5) * 0.0004, akurasi: 14, simulasi: true });
    if (!('geolocation' in navigator)) return isDemo() ? sim() : reject(new Error('HP ini tidak mendukung GPS.'));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lon: p.coords.longitude, akurasi: Math.round(p.coords.accuracy) };
        // Mode demo: pakai posisi simulasi di dekat titik apel contoh agar alur bisa dicoba dari mana saja.
        if (isDemo()) return sim();
        resolve(pos);
      },
      (e) => {
        if (isDemo()) return sim();
        reject(new Error(e.code === 1
          ? 'Izin lokasi ditolak. Buka pengaturan browser → izinkan Lokasi untuk aplikasi ini, lalu coba lagi.'
          : 'Lokasi tidak dapat ditentukan. Nyalakan GPS (Lokasi) di HP lalu coba lagi di area terbuka.'));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  });
}

// ---------------- UI dasar ----------------
const Icon = ({ n, s = 20 }) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ICONS[n] || '' }}></svg>`;
const MARK = '<path d="M32 4 8 13v17c0 15 10.4 26.5 24 30 13.6-3.5 24-15 24-30V13L32 4Z" fill="#4b5320" stroke="#c2b280" stroke-width="2.5"/><path d="M32 12 15 18.5v11.6C15 41 22.2 49.2 32 52c9.8-2.8 17-11 17-21.9V18.5L32 12Z" fill="#1f2717"/><path d="m32 20 3.1 6.9 7.5.7-5.6 5 1.7 7.3L32 36.1l-6.7 3.8 1.7-7.3-5.6-5 7.5-.7L32 20Z" fill="#c2b280"/><path d="M22 44h20" stroke="#c2b280" stroke-width="2.5" stroke-linecap="round"/>';
const Mark = () => html`<svg class="mark" viewBox="0 0 64 64" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: MARK }}></svg>`;
const Spinner = () => html`<span class="spinner"></span>`;
const Alert = ({ t = 'info', children }) => html`<div class=${'alert ' + t} role=${t === 'crit' ? 'alert' : 'status'}><${Icon} n=${t === 'good' ? 'check' : t === 'info' ? 'info' : 'alert'} s=${18} /><div>${children}</div></div>`;
const KODE_ARTI = { H: 'Hadir', T: 'Terlambat', TH: 'Tanpa keterangan', I: 'Izin', S: 'Sakit', C: 'Cuti', DL: 'Dinas luar', DD: 'Dinas dalam', D: 'Dispensasi' };
const Code = ({ k }) => html`<span class=${'code ' + (k || '')} title=${KODE_ARTI[k] || 'Belum tercatat'}>${k || '–'}</span>`;
function statusBadge(st) {
  const cls = /LEWAT/.test(st) ? 'crit' : /terlambat/i.test(st) ? 'warn' : st === 'Di luar' ? 'warn' : /Kembali/.test(st) ? 'good' : '';
  return html`<span class=${'badge ' + cls}>${st || '–'}</span>`;
}
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function tglPanjang(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${HARI[dt.getUTCDay()]}, ${d} ${BULAN[m - 1]} ${y}`;
}

let toastFn = () => {};
const toast = (msg, type) => toastFn(msg, type);

function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    toastFn = (msg, type = 'ok') => {
      const id = Math.random();
      setList((l) => [...l, { id, msg, type }]);
      setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), type === 'err' ? 6000 : 3800);
    };
  }, []);
  return html`<div class="toasts" aria-live="polite">${list.map((t) => html`<div key=${t.id} class=${'toast ' + (t.type === 'err' ? 'err' : t.type === 'warn' ? 'warn' : '')}>${t.msg}</div>`)}</div>`;
}

// Dialog konfirmasi di dalam aplikasi (pengganti confirm() bawaan browser).
let askFn = () => Promise.resolve(false);
const ask = (text, okLabel = 'Ya, lanjutkan', danger = false) => askFn(text, okLabel, danger);
function Asker() {
  const [q, setQ] = useState(null);
  useEffect(() => { askFn = (text, okLabel, danger) => new Promise((resolve) => setQ({ text, okLabel, danger, resolve })); }, []);
  if (!q) return null;
  const done = (v) => { q.resolve(v); setQ(null); };
  return html`<${Modal} title="Konfirmasi" onClose=${() => done(false)}>
    <p>${q.text}</p>
    <div class="grid2 mt"><button class="btn" onClick=${() => done(false)}>Batal</button><button class=${'btn ' + (q.danger ? 'danger' : 'primary')} onClick=${() => done(true)}>${q.okLabel}</button></div>
  <//>`;
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  return html`<div class="backdrop" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="modal" role="dialog" aria-modal="true" aria-label=${title}>
      <div class="modal-h"><h2>${title}</h2><button class="icon-btn" aria-label="Tutup" onClick=${onClose}><${Icon} n="x" /></button></div>
      <div class="modal-b">${children}</div>
    </div>
  </div>`;
}

function useData(action, deps = [], body) {
  const [st, setSt] = useState({ loading: true, data: null, error: null });
  const load = useCallback(async () => {
    setSt((s) => ({ ...s, loading: true, error: null }));
    try { setSt({ loading: false, data: await api(action, body), error: null }); }
    catch (e) { setSt((s) => ({ loading: false, data: s.data, error: e })); }
  }, deps);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const v = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [load]);
  return { ...st, reload: load };
}

function Clock({ zona }) {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i); }, []);
  let s;
  try { s = t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zona || 'Asia/Jakarta' }); }
  catch { s = t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); }
  return html`<div class="clock" aria-label="Jam sekarang">${s.replace(/\./g, ':')}</div>`;
}

// ---------------- Masuk & aktivasi ----------------
function useInstall() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((n) => n + 1); installSubs.add(f); return () => installSubs.delete(f); }, []);
  return installEvt;
}
function PasangApp({ mb }) {
  const evt = useInstall();
  const [tutup, setTutup] = useState(LS.get('pasangTutup') === '1');
  const isi = pasangIsi(evt, tutup, setTutup);
  return isi ? html`<div style=${mb ? { marginBottom: mb } : null}>${isi}</div>` : null;
}
function pasangIsi(evt, tutup, setTutup) {
  if (isStandalone() || (isDemo() && !evt)) return null;
  const pasang = async () => {
    const e = installEvt;
    if (!e) return;
    installEvt = null; notifyInstall();
    e.prompt();
    try { if ((await e.userChoice).outcome === 'accepted') toast('Aplikasi dipasang di layar utama'); } catch { /* abaikan */ }
  };
  if (evt) return html`<button class="btn block" onClick=${pasang}><${Icon} n="phone" /> Pasang aplikasi di HP</button>`;
  if (tutup || LS.get('terpasang') === '1') return null;
  const x = html`<button class="btn sm" onClick=${() => { LS.set('pasangTutup', '1'); setTutup(true); }}>Tutup</button>`;
  if (isInApp) return html`<${Alert} t="warn"><b>Buka di ${isIOS ? 'Safari' : 'Chrome'} untuk memasang aplikasi.</b> Halaman ini terbuka di dalam aplikasi lain (mis. WhatsApp). Ketuk menu ${isIOS ? 'ikon kompas / ⋯' : '⋮'} → <b>Buka di ${isIOS ? 'Safari' : 'Chrome'}</b>.<//>`;
  if (isIOS) return html`<${Alert}><b>Pasang di iPhone (Safari):</b> ketuk <b>⋯</b> di samping kolom alamat → <b>Bagikan</b> → <b>Tambah ke Layar Utama</b> → <b>Tambah</b>. iPhone lama: tombol <b>Bagikan</b> (kotak berpanah) ada di bawah. Lalu buka dari ikon BSDP dan masuk sekali lagi.<div class="mt">${x}</div><//>`;
  if (isAndroid && isSamsung) return html`<${Alert}><b>Pasang di HP (Samsung Internet):</b> ketuk ikon pasang di kolom alamat bila ada, atau ketuk <b>≡</b> di kanan bawah → <b>Tambahkan halaman ke</b> → <b>Layar Utama</b> → <b>Tambahkan</b>.<div class="mt">${x}</div><//>`;
  if (isAndroid && isBawaanLain) return html`<${Alert}><b>Pasang di HP:</b> browser bawaan ini mungkin tidak bisa memasang aplikasi. Buka alamat ini di <b>Chrome</b>, lalu ketuk <b>⋮</b> → <b>Tambahkan ke layar utama</b> → <b>Instal</b>.<div class="mt">${x}</div><//>`;
  if (isAndroid) return html`<${Alert}><b>Pasang di HP:</b> ketuk menu <b>⋮</b> di kanan atas Chrome → <b>Tambahkan ke layar utama</b> → <b>Instal</b>.<div class="mt">${x}</div><//>`;
  return null;
}

function Auth({ onIn }) {
  const [mode, setMode] = useState(ACTIVATION ? 'aktivasi' : 'login');
  const [f, setF] = useState({ nrp: ACTIVATION ? ACTIVATION.nrp : LS.get('nrp') || '', kode: ACTIVATION ? ACTIVATION.kode : '', pin: '', pin2: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: k.startsWith('pin') ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr(null);
    if (mode === 'aktivasi' && f.pin !== f.pin2) return setErr('Ulangi PIN tidak sama.');
    setBusy(true);
    try {
      const r = mode === 'aktivasi'
        ? await api('aktivasi', { nrp: f.nrp.trim(), kode: f.kode.trim(), pin: f.pin })
        : await api('login', { nrp: f.nrp.trim(), pin: f.pin });
      LS.set('token', r.token);
      LS.set('nrp', f.nrp.trim());
      onIn();
    } catch (ex) { setErr(ex.message); setF((s) => ({ ...s, pin: '', pin2: '' })); }
    finally { setBusy(false); }
  };
  return html`<div class="auth"><div class="auth-card">
    <div class="auth-h"><${Mark} /><h1>BSDP BUJANGAN</h1><p>Absensi apel & keberadaan personel</p></div>
    <div class="auth-b">
      <div class="tabs"><button class=${mode === 'login' ? 'on' : ''} onClick=${() => setMode('login')}>Masuk</button><button class=${mode === 'aktivasi' ? 'on' : ''} onClick=${() => setMode('aktivasi')}>Aktivasi akun baru</button></div>
      <form class="stack" onSubmit=${submit}>
        ${err ? html`<${Alert} t="crit">${err}<//>` : null}
        ${mode === 'aktivasi' ? html`<${Alert}>Masukkan kode aktivasi dari pimpinan, lalu buat PIN 6 digit milik Anda sendiri. Jangan beri tahu PIN ke siapa pun.<//>` : null}
        <label class="field"><span>NRP</span><input class="input" inputmode="numeric" autocomplete="username" value=${f.nrp} onInput=${set('nrp')} required /></label>
        ${mode === 'aktivasi' ? html`<label class="field"><span>Kode aktivasi</span><input class="input mono" autocapitalize="characters" value=${f.kode} onInput=${set('kode')} required maxlength="12" /></label>` : null}
        <label class="field"><span>${mode === 'aktivasi' ? 'Buat PIN (6 angka)' : 'PIN'}</span><input class="input pin" type="password" inputmode="numeric" autocomplete=${mode === 'aktivasi' ? 'new-password' : 'current-password'} value=${f.pin} onInput=${set('pin')} required minlength="6" maxlength="6" /></label>
        ${mode === 'aktivasi' ? html`<label class="field"><span>Ulangi PIN</span><input class="input pin" type="password" inputmode="numeric" autocomplete="new-password" value=${f.pin2} onInput=${set('pin2')} required minlength="6" maxlength="6" /></label>` : null}
        <button class="btn primary block" type="submit" disabled=${busy || f.pin.length !== 6}>${busy ? html`<${Spinner} />` : html`<${Icon} n="login" />`} ${mode === 'aktivasi' ? 'Aktifkan & masuk' : 'Masuk'}</button>
      </form>
      <div class="mt-lg"><${PasangApp} /></div>
      ${isDemo() ? html`<div class="mt-lg"><${Alert} t="warn"><b>Mode demo.</b> Aplikasi belum tersambung ke spreadsheet. Coba masuk dengan NRP <b>31190101</b> (anggota), <b>99990002</b> (pimpinan Ki A), <b>99990004</b> (Pasi, hanya melihat) atau <b>99990001</b> (pimpinan semua kompi), PIN <b>482913</b>.<//></div>` : null}
    </div>
  </div></div>`;
}

// ---------------- Beranda ----------------
function Beranda({ me, reloadMe }) {
  const d = me;
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [keluar, setKeluar] = useState(false);
  const [izinOpen, setIzinOpen] = useState(false);
  const [dinasOpen, setDinasOpen] = useState(false);
  const [dlOpen, setDlOpen] = useState(false);
  useEffect(() => { const i = setInterval(reloadMe, 60000); return () => clearInterval(i); }, []);
  if (!d) return html`<div class="card"><div class="card-b stack"><div class="skeleton"></div><div class="skeleton" style=${{ width: '70%' }}></div></div></div>`;
  const ap = d.apelSekarang;
  const recNow = ap ? (d.catatan.find((c) => c.apel === ap.nama) || {}).kode : null;

  const absen = async () => {
    setErr(null); setBusy('absen');
    try {
      const pos = await getPosition();
      const r = await api('absen', pos);
      setHasil({ ...r, simulasi: pos.simulasi });
      reloadMe();
    } catch (e) { setErr(e.message); }
    finally { setBusy(null); }
  };
  const batal = async (i) => {
    if (!(await ask(`Batalkan pengajuan ${i.kategori.toLowerCase()}?`, 'Ya, batalkan', true))) return;
    try { await api('batalkanIzin', { id: i.id }); toast('Pengajuan izin dibatalkan'); reloadMe(); } catch (e) { toast(e.message, 'err'); }
  };
  const kembali = async () => {
    setErr(null); setBusy('kembali');
    try {
      const pos = await getPosition();
      const r = await api('kembali', pos);
      toast(`Lapor kembali pukul ${r.kembali} — ${r.status}`, /terlambat/i.test(r.status) ? 'warn' : 'ok');
      reloadMe();
    } catch (e) { setErr(e.message); }
    finally { setBusy(null); }
  };

  return html`
    <div class="idcard">
      <div class="row between"><span class="k">Kartu personel digital</span>${d.peran === 'PIMPINAN' ? html`<span class="badge dark">PIMPINAN</span>` : d.peran === 'DANKI' ? html`<span class="badge dark">PIMPINAN ${d.kompi}</span>` : d.peran === 'PASI' ? html`<span class="badge dark">PASI</span>` : null}</div>
      <div class="n">${d.nama}</div>
      <div class="r">${d.bio ? [d.bio.pangkat, d.bio.korps, d.bio.jabatan].filter(Boolean).join(' · ') : [d.dataDiri && d.dataDiri.jabatan, d.peran === 'DANKI' ? 'Pimpinan kompi ' + d.kompi : d.peran === 'PIMPINAN' ? 'Pimpinan semua kompi' : d.peran === 'PASI' ? 'Hanya melihat' : ''].filter(Boolean).join(' · ')}</div>
      <div class="m"><div><span>NRP</span><b>${d.nrp}</b></div>${d.bio && d.bio.kompi ? html`<div><span>Kompi</span><b>${d.bio.peleton || d.bio.kompi}</b></div>` : null}${d.bio && d.bio.kamar ? html`<div><span>Kamar</span><b>${d.bio.kamar}</b></div>` : null}</div>
    </div>

    ${err ? html`<div style=${{ marginBottom: '12px' }}><${Alert} t="crit">${err}<//></div>` : null}

    ${d.bisaAbsen
      ? html`<div class="card"><div class="card-b">
          <div class="label center">${ap ? `Apel ${ap.nama.toLowerCase()} berlangsung` : 'Absensi apel'}</div>
          <${Clock} zona=${d.zona} />
          <div class="small muted center">${tglPanjang(d.hariIni)}</div>
          ${!d.bulanCocok ? html`<div class="mt"><${Alert} t="warn">Tab Absensi di spreadsheet belum untuk bulan ini — akan diperbarui otomatis saat absen pertama.<//></div>` : null}
          ${!d.setelan.titikSiap ? html`<div class="mt"><${Alert} t="warn">Titik apel belum diatur oleh pimpinan.<//></div>` : null}
          <div class="mt-lg">
            ${ap && !recNow
              ? html`<button class="btn primary hero block" onClick=${absen} disabled=${!!busy}>${busy === 'absen' ? html`<${Spinner} /> Mengambil lokasi…` : html`<${Icon} n="locate" s=${24} /> Absen sekarang`}</button>
                <p class="small muted center mt">Mulai ${ap.jam} · terlambat setelah ${ap.terlambatSetelah} · ditutup ${ap.tutup}<br />Lokasi diambil sekali saat tombol ditekan untuk memastikan Anda di <b>${d.titikApel ? d.titikApel.nama : d.setelan.titikNama}</b> (radius ${d.titikApel ? d.titikApel.radius : d.setelan.radius} m).</p>
                <div class="grid2 mt"><button class="btn ghost block" onClick=${() => setIzinOpen(true)}><${Icon} n="izin" /> Ajukan izin</button><button class="btn ghost block" onClick=${() => setDinasOpen(true)}><${Icon} n="shield" /> Dinas dalam</button></div>
                <p class="small muted center">Tidak bisa hadir? Pilih <b>Ajukan izin</b>, atau <b>Dinas dalam</b> bila sedang jaga/piket di satuan.</p>`
              : ap && recNow
              ? html`<${Alert} t=${recNow === 'H' ? 'good' : recNow === 'T' ? 'warn' : 'info'}>Apel ${ap.nama.toLowerCase()}: tercatat <b>${KODE_ARTI[recNow] || recNow}</b>.<//>`
              : html`<div class="empty"><${Icon} n="clock" s=${26} /><div class="mt">${d.apelBerikut ? `Absen apel ${d.apelBerikut.nama.toLowerCase()} dibuka pukul ${d.apelBerikut.buka} (apel ${d.apelBerikut.jam}).` : 'Semua apel hari ini sudah lewat.'}</div>${d.libur ? html`<div class="small mt"><span class="badge">${d.libur === 'Minggu' ? 'Hari Minggu' : 'Libur: ' + d.libur}</span> hanya apel ${((d.setelan.apelLibur) || ['Malam']).join(' & ').toLowerCase()}.</div>` : null}</div>`}
          </div>
        </div></div>`
      : html`<div class="card"><div class="card-b"><${Alert}>Akun ini tidak terdaftar di tab Absensi, jadi tidak ikut absen apel. Gunakan menu <b>${menuPantau(d.peran)}</b> untuk memantau.<//></div></div>`}

    ${d.bisaAbsen
      ? html`<div class="card"><div class="card-h"><span class="label">Apel hari ini</span></div><div class="card-b"><div class="apel-steps">
          ${d.catatan.map((c) => c.ada === false
            ? html`<div key=${c.apel} class="apel-step off"><div class="t">${c.apel}</div><div class="j">Libur</div><span class="code off">tidak ada</span></div>`
            : html`<div key=${c.apel} class=${'apel-step' + (ap && ap.nama === c.apel ? ' now' : '')}><div class="t">${c.apel}</div><div class="j">${d.setelan.jadwal[c.apel] || '–'}</div><${Code} k=${c.kode} /></div>`)}
        </div></div></div>`
      : null}

    ${d.bisaAbsen
      ? html`<div class="card"><div class="card-h"><span class="label">Keberadaan</span>${d.keberadaan ? statusBadge(d.keberadaan.status) : html`<span class="badge good">Di asrama</span>`}</div>
          <div class="card-b">
            ${d.keberadaan
              ? html`<div class="stack">
                  <div><div class="cell-main">${d.keberadaan.jenis} — ${d.keberadaan.tujuan}</div><div class="cell-sub">Keluar ${d.keberadaan.keluar} · batas kembali ${d.keberadaan.batas}</div></div>
                  ${/LEWAT/.test(d.keberadaan.status) ? html`<${Alert} t="crit">Anda sudah melewati batas kembali. Segera kembali dan lapor.<//>` : null}
                  <button class="btn dark block" onClick=${kembali} disabled=${!!busy}>${busy === 'kembali' ? html`<${Spinner} /> Mengambil lokasi…` : html`<${Icon} n="home" /> Lapor kembali ke asrama`}</button>
                </div>`
              : html`<button class="btn block" onClick=${() => setKeluar(true)}><${Icon} n="door" /> Lapor keluar asrama</button>`}
          </div></div>`
      : null}

    ${d.bio
      ? html`<div class="card"><div class="card-h"><span class="label">Izin</span><button class="btn sm" onClick=${() => setIzinOpen(true)}><${Icon} n="izin" s=${16} /> Ajukan izin</button></div>
          ${d.izin && d.izin.length
            ? html`<ul class="list">${d.izin.map((i) => html`<${IzinItem} key=${i.id} i=${i} hariIni=${d.hariIni} onBatal=${batal} />`)}</ul>`
            : html`<div class="card-b small muted">Tidak ada izin aktif. Izin perlu keterangan dan foto bukti dari kamera, lalu disetujui pimpinan.</div>`}
        </div>`
      : null}

    ${d.bio
      ? html`<div class="card"><div class="card-h"><span class="label">Dinas dalam</span><button class="btn sm" onClick=${() => setDinasOpen(true)}><${Icon} n="shield" s=${16} /> Lapor dinas dalam</button></div>
          ${d.dinas && d.dinas.length
            ? html`<ul class="list">${d.dinas.map((x) => html`<${DinasItem} key=${x.id} x=${x} hariIni=${d.hariIni} onDone=${reloadMe} />`)}</ul>`
            : html`<div class="card-b small muted">Sedang jaga atau piket di satuan? Laporkan di sini — langsung tercatat <b>DD</b>, tanpa foto dan tanpa menunggu persetujuan.</div>`}
        </div>`
      : null}

    ${d.bio
      ? html`<div class="card"><div class="card-h"><span class="label">Dinas luar</span>${d.dinasLuar ? null : html`<button class="btn sm" onClick=${() => setDlOpen(true)}><${Icon} n="pin" s=${16} /> Lapor dinas luar</button>`}</div>
          ${d.dinasLuar
            ? html`<ul class="list"><${DLItem} x=${d.dinasLuar} hariIni=${d.hariIni} onDone=${reloadMe} /></ul>`
            : html`<div class="card-b small muted">Ditugaskan ke luar kota dan belum tahu kapan kembali? Laporkan di sini. Setiap apel tercatat <b>DL</b> sampai Anda kembali.</div>`}
        </div>`
      : null}

    ${d.penekanan
      ? html`<div class="card"><div class="card-h"><span class="label">Penekanan apel terakhir</span><span class="small muted">${d.penekanan.hari ? d.penekanan.hari + ', ' : ''}${d.penekanan.tanggal} · ${d.penekanan.apel}</span></div>
          <div class="card-b"><p style=${{ whiteSpace: 'pre-wrap', margin: 0 }}>${d.penekanan.teks}</p>${d.penekanan.pimpinan ? html`<div class="cell-sub mt">— ${d.penekanan.pimpinan}</div>` : null}</div></div>`
      : null}

    ${hasil ? html`<${Modal} title="Absensi tercatat" onClose=${() => setHasil(null)}>
        <div class="result"><div class=${'big ' + hasil.status}><${Icon} n=${hasil.status === 'H' ? 'check' : 'timer'} s=${44} /></div>
          <h1>${hasil.statusTeks}</h1>
          <p class="muted">Apel ${hasil.apel.toLowerCase()} · pukul ${hasil.waktu} · ${hasil.jarak} m dari ${hasil.titik || 'titik apel'}</p>
          ${hasil.simulasi ? html`<p class="small muted">(mode demo: posisi simulasi)</p>` : null}
          <${Alert}>Menunggu verifikasi pimpinan.<//>
          <button class="btn primary block mt" onClick=${() => setHasil(null)}>Selesai</button></div>
      <//>` : null}
    ${keluar ? html`<${KeluarForm} setelan=${d.setelan} hariIni=${d.hariIni} onClose=${() => setKeluar(false)} onDone=${() => { setKeluar(false); reloadMe(); }} />` : null}
    ${izinOpen ? html`<${IzinForm} me=${d} onClose=${() => setIzinOpen(false)} onDone=${() => { setIzinOpen(false); reloadMe(); }} />` : null}
    ${dinasOpen ? html`<${DinasForm} me=${d} onClose=${() => setDinasOpen(false)} onDone=${() => { setDinasOpen(false); reloadMe(); }} />` : null}
    ${dlOpen ? html`<${DinasLuarForm} me=${d} onClose=${() => setDlOpen(false)} onDone=${() => { setDlOpen(false); reloadMe(); }} />` : null}
  `;
}

const JENIS = ['Pesiar', 'Izin keluar', 'Izin bermalam', 'Dinas luar', 'Rumah sakit', 'Cuti/pulang', 'Lainnya'];
function KeluarForm({ setelan, hariIni, onClose, onDone }) {
  const [f, setF] = useState({ jenis: 'Pesiar', tujuan: '', batasJam: setelan.batasDefault || '21:30', batasTgl: hariIni, catatan: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const lainHari = f.jenis !== 'Pesiar' && f.jenis !== 'Izin keluar';
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const pos = await getPosition();
      const r = await api('keluar', { ...f, batasTgl: lainHari ? f.batasTgl : hariIni, ...pos });
      toast(`Tercatat keluar pukul ${r.keluar} · batas kembali ${r.batas}`);
      onDone();
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title="Lapor keluar asrama" onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <label class="field"><span>Keperluan</span><select class="input" value=${f.jenis} onChange=${set('jenis')}>${JENIS.map((j) => html`<option key=${j} value=${j}>${j}</option>`)}</select></label>
      <label class="field"><span>Tujuan / lokasi</span><input class="input" value=${f.tujuan} onInput=${set('tujuan')} maxlength="120" placeholder="mis. Pusat kota, rumah saudara di …" required /></label>
      <div class=${lainHari ? 'grid2' : ''}>
        ${lainHari ? html`<label class="field"><span>Kembali tanggal</span><input class="input" type="date" min=${hariIni} value=${f.batasTgl} onInput=${set('batasTgl')} /></label>` : null}
        <label class="field"><span>Batas jam kembali</span><input class="input" type="time" value=${f.batasJam} onInput=${set('batasJam')} required /></label>
      </div>
      <label class="field"><span>Catatan (opsional)</span><input class="input" value=${f.catatan} onInput=${set('catatan')} maxlength="120" /></label>
      <${Alert}>Lokasi Anda saat ini akan dicatat. Saat kembali, tekan <b>Lapor kembali</b> di area asrama.<//>
      <button class="btn primary block" type="submit" disabled=${busy}>${busy ? html`<${Spinner} /> Mengambil lokasi…` : html`<${Icon} n="door" /> Lapor keluar`}</button>
    </form>
  <//>`;
}

// ---------------- Riwayat ----------------
function Riwayat() {
  const d = useData('riwayat');
  if (d.loading && !d.data) return html`<div class="card"><div class="card-b stack"><div class="skeleton"></div><div class="skeleton"></div></div></div>`;
  if (d.error && !d.data) return html`<${Alert} t="crit">${d.error.message}<//>`;
  const r = d.data;
  const [y, m] = (r.bulan || '').split('-').map(Number);
  const days = y ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 31;
  const total = Object.values(r.rekap).reduce((a, b) => a + b, 0);
  const bulanIni = r.bulan === r.bulanSekarang;
  const pct = total ? Math.round(((r.rekap.H || 0) + (r.rekap.T || 0)) / total * 100) : null;
  return html`
    <div class="row between" style=${{ marginBottom: '10px' }}><h1>Riwayat ${y ? BULAN[m - 1] + ' ' + y : ''}</h1><button class="icon-btn" aria-label="Muat ulang" onClick=${d.reload}>${d.loading ? html`<${Spinner} />` : html`<${Icon} n="refresh" />`}</button></div>
    <div class="kpis">
      <div class="kpi"><b style=${{ color: 'var(--good-text)' }}>${pct === null ? '–' : pct + '%'}</b><span>Kehadiran</span></div>
      <div class="kpi"><b style=${{ color: 'var(--warn-text)' }}>${r.rekap.T || 0}</b><span>Terlambat</span></div>
      <div class="kpi"><b style=${{ color: 'var(--crit-text)' }}>${r.rekap.TH || 0}</b><span>Tanpa ket.</span></div>
    </div>
    <div class="card"><div class="card-b">
      <div class="chips">${Object.keys(KODE_ARTI).map((k) => html`<span key=${k} class="row" style=${{ gap: '4px' }}><${Code} k=${k} /><span class="small">${r.rekap[k] || 0}</span></span>`)}</div>
      <div class="cal mt-lg">
        <div></div><div class="h">PAGI</div><div class="h">SIANG</div><div class="h">MALAM</div>
        ${r.kode.slice(0, days).map((row, i) => { const lb = r.libur && r.libur[i + 1]; return html`<div key=${'d' + i} class=${'d' + (bulanIni && i + 1 === r.hariIni ? ' today' : '') + (lb ? ' libur' : '')} title=${lb || ''}>${i + 1} ${y ? HARI[new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay()].slice(0, 3) : ''}</div>${row.map((k, j) => (lb && !k && !(r.apelLibur || ['Malam']).includes(APEL3[j]) ? html`<span key=${i + '-' + j} class="code off" title=${'Tidak ada apel · ' + lb}>·</span>` : html`<${Code} key=${i + '-' + j} k=${k} />`))}`; })}
      </div>
    </div></div>
    <div class="card"><div class="card-h"><span class="label">Izin saya</span></div>
      ${r.izin && r.izin.length ? html`<ul class="list">${r.izin.map((i) => html`<${IzinItem} key=${i.id} i=${i} />`)}</ul>` : html`<div class="empty">Belum ada pengajuan izin.</div>`}
    </div>
    <div class="card"><div class="card-h"><span class="label">Dinas dalam saya</span></div>
      ${r.dinas && r.dinas.length ? html`<ul class="list">${r.dinas.map((x) => html`<${DinasItem} key=${x.id} x=${x} riwayat />`)}</ul>` : html`<div class="empty">Belum ada laporan dinas dalam.</div>`}
    </div>
    ${r.dinasLuar && r.dinasLuar.length ? html`<div class="card"><div class="card-h"><span class="label">Dinas luar saya</span></div><ul class="list">${r.dinasLuar.map((x) => html`<${DLItem} key=${x.id} x=${x} riwayat />`)}</ul></div>` : null}
    <div class="card"><div class="card-h"><span class="label">Keluar / masuk asrama</span></div>
      ${r.keberadaan.length ? html`<ul class="list">${r.keberadaan.map((k, i) => html`<li key=${i}><div class="row between"><span class="cell-main">${k.jenis} — ${k.tujuan}</span>${statusBadge(k.status)}</div><div class="cell-sub">Keluar ${k.keluar} · batas ${k.batas}${k.kembali ? ' · kembali ' + k.kembali : ''}</div></li>`)}</ul>` : html`<div class="empty">Belum ada catatan.</div>`}
    </div>`;
}

// ---------------- Izin ----------------
const ZONA_SINGKAT = { 'Asia/Jakarta': 'WIB', 'Asia/Pontianak': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };
// Jenis izin yang biasanya tidak keluar asrama (centang "keluar asrama" mati bawaan) dan kode Absensinya.
const tanpaKeluar = (k) => /dalam perjalanan|terjebak hujan|^\s*sakit\b/i.test(k || '');
const kodeIzin = (k) => (/\bcuti\b/i.test(k || '') ? 'C' : /^\s*sakit\b/i.test(k || '') ? 'S' : 'I');
const APEL3 = ['Pagi', 'Siang', 'Malam'];
const STATUS_IZIN = { MENUNGGU: ['warn', 'Menunggu'], DISETUJUI: ['good', 'Disetujui'], DITOLAK: ['crit', 'Ditolak'], DIBATALKAN: ['', 'Dibatalkan'] };
const izinBadge = (st) => { const [c, l] = STATUS_IZIN[st] || ['', st || '–']; return html`<span class=${'badge ' + c}>${l}</span>`; };
function addDays(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
function hariSingkat(ymd) { const [y, m, d] = ymd.split('-').map(Number); return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].slice(0, 3)} ${d}/${m}`; }
function namaHari(ymd, hariIni) { return hariIni && ymd === hariIni ? 'Hari ini' : hariIni && ymd === addDays(hariIni, 1) ? 'Besok' : hariSingkat(ymd); }
function fmtSlot(v, hariIni) {
  const m = /^(\d{4}-\d{2}-\d{2}) (Pagi|Siang|Malam)$/.exec(v || '');
  return m ? `${namaHari(m[1], hariIni)} ${m[2].toLowerCase()}` : v || '–';
}
const rentang = (i, hariIni) => (i.mulai === i.sampai ? fmtSlot(i.mulai, hariIni) : `${fmtSlot(i.mulai, hariIni)} – ${fmtSlot(i.sampai, hariIni)}`);
const fmtJarak = (m) => (m === '' || m == null || isNaN(+m) ? '' : +m >= 1000 ? `${(+m / 1000).toFixed(1)} km dari titik apel` : `${m} m dari titik apel`);
// Daftar slot apel mulai hari ini: i = urutan global (hari × 3 + apel) agar mudah dibandingkan.
// Minggu & libur nasional: hanya apel yang diatur pimpinan (bawaan: malam).
function liburNama(st, ymd) {
  if (st && st.libur && st.libur[ymd]) return st.libur[ymd];
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0 ? 'Minggu' : '';
}
const apelAda = (st, ymd, k) => !liburNama(st, ymd) || ((st && st.apelLibur) || ['Malam']).includes(APEL3[k]);
function slotList(hariIni, jadwal, days, st, dari) {
  const out = [];
  for (let d = 0; d < days; d++) {
    const ymd = addDays(dari || hariIni, d);
    const lb = liburNama(st, ymd);
    APEL3.forEach((a, k) => out.push({ i: d * 3 + k, v: `${ymd} ${a}`, ymd, ada: apelAda(st, ymd, k), label: `${namaHari(ymd, hariIni)}${lb && lb !== 'Minggu' ? ' (' + lb + ')' : ''} · ${a}${jadwal && jadwal[a] ? ' (' + jadwal[a] + ')' : ''}` }));
  }
  return out;
}
// Geser ke apel terdekat yang dilaksanakan (maju / mundur)
const majuAda = (slots, v) => { const s0 = slots.find((x) => x.v === v); const s = s0 && slots.find((x) => x.i >= s0.i && x.ada); return s ? s.v : v; };
const mundurAda = (slots, v) => { const s0 = slots.find((x) => x.v === v); const s = s0 && [...slots].reverse().find((x) => x.i <= s0.i && x.ada); return s ? s.v : v; };
const hitungAda = (slots, a, b) => slots.filter((x) => x.ada && x.i >= a && x.i <= b).length;

function nowStamp(zona) {
  let s;
  try { s = new Date().toLocaleString('id-ID', { timeZone: zona || 'Asia/Jakarta', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); }
  catch { s = new Date().toLocaleString('id-ID'); }
  return s.replace(/(\d{2})\.(\d{2})\.(\d{2})/, '$1:$2:$3') + (ZONA_SINGKAT[zona] ? ' ' + ZONA_SINGKAT[zona] : '');
}
// Perkecil foto (sisi terpanjang 1280 px) dan beri cap: kategori, nama, waktu, koordinat.
function stampPhoto(src, sw, sh, lines) {
  const scale = Math.min(1, 1280 / Math.max(sw, sh));
  const W = Math.round(sw * scale), H = Math.round(sh * scale);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0, W, H);
  const fs = Math.max(14, Math.round(Math.min(W, H) / 26)), lh = Math.round(fs * 1.35), pad = Math.round(fs * 0.7), bar = Math.round(fs * 0.35);
  const bh = pad * 2 + lh * lines.length;
  g.fillStyle = 'rgba(10,12,8,0.66)'; g.fillRect(0, H - bh, W, bh);
  g.fillStyle = '#c2b280'; g.fillRect(0, H - bh, bar, bh);
  g.textBaseline = 'top';
  lines.forEach((t, i) => {
    g.font = `${i === 0 ? '700 ' : ''}${fs}px system-ui, -apple-system, Roboto, sans-serif`;
    g.fillStyle = i === 0 ? '#ffffff' : '#e9e1c7';
    g.fillText(t, bar + pad, H - bh + pad + i * lh, W - bar - pad * 2);
  });
  let q = 0.74, url = c.toDataURL('image/jpeg', q);
  while (url.length > 1800000 && q > 0.4) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
  return url;
}
function contohFoto() { // mode demo: foto contoh bila kamera tidak tersedia
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 960;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 960);
  gr.addColorStop(0, '#9fb3c8'); gr.addColorStop(0.55, '#d9e2ea'); gr.addColorStop(0.56, '#6b7f4e'); gr.addColorStop(1, '#3b4a2b');
  g.fillStyle = gr; g.fillRect(0, 0, 1280, 960);
  g.fillStyle = '#e9e1c7'; g.fillRect(420, 300, 440, 260); g.fillStyle = '#4b5320'; g.fillRect(470, 380, 120, 180); g.fillRect(660, 360, 150, 90);
  g.fillStyle = '#1f2717'; g.font = '700 54px system-ui, sans-serif'; g.fillText('FOTO CONTOH (DEMO)', 360, 200);
  return c;
}

function Kamera({ info, onDone, onClose }) {
  const video = useRef(null), fileRef = useRef(null), pos = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [noCam, setNoCam] = useState(false);
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null);
  useEffect(() => { getPosition().then((p) => { pos.current = p; }).catch(() => {}); }, []);
  useEffect(() => {
    let stream = null, stopped = false;
    setReady(false);
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { setNoCam(true); return undefined; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        const v = video.current;
        if (v) { v.srcObject = s; v.play().catch(() => {}); }
      })
      .catch(() => setNoCam(true));
    return () => { stopped = true; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, [facing]);
  const lines = () => {
    const p = pos.current;
    return [`BUKTI ${info.kategori.toUpperCase()}`, `${info.nama} · NRP ${info.nrp}`, nowStamp(info.zona),
      p ? `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)} · ±${p.akurasi} m${p.simulasi ? ' (demo)' : ''}` : 'Lokasi GPS belum terbaca'];
  };
  const jepret = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    setShot(stampPhoto(v, v.videoWidth, v.videoHeight, lines()));
  };
  const dariFile = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!isDemo() && Date.now() - f.lastModified > 5 * 60000) { toast('Foto harus diambil langsung dengan kamera saat ini, bukan dari galeri.', 'err'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => setShot(stampPhoto(img, img.naturalWidth, img.naturalHeight, lines()));
      img.onerror = () => toast('Foto tidak dapat dibaca. Coba lagi.', 'err');
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  };
  return html`<div class="cam" role="dialog" aria-modal="true" aria-label="Kamera bukti izin">
    ${shot
      ? html`<img class="cam-view" src=${shot} alt="Pratinjau foto bukti" />`
      : noCam
      ? html`<div class="cam-view cam-msg"><${Icon} n="camera" s=${40} /><div>Kamera di dalam aplikasi tidak bisa dibuka. Pakai kamera HP — foto harus diambil saat ini juga, bukan dari galeri.</div>
          <button class="btn primary" onClick=${() => fileRef.current && fileRef.current.click()}><${Icon} n="camera" /> Buka kamera HP</button>
          ${isDemo() ? html`<button class="btn" onClick=${() => setShot(stampPhoto(contohFoto(), 1280, 960, lines()))}><${Icon} n="image" /> Pakai foto contoh (demo)</button>` : null}</div>`
      : html`<video ref=${video} class="cam-view" playsinline muted autoplay onLoadedMetadata=${() => setReady(true)}></video>`}
    ${!shot && !noCam ? html`<div class="cam-top">${info.kategori} · waktu & lokasi dicap otomatis</div>` : null}
    <div class="cam-bar">
      ${shot
        ? html`<button class="btn" onClick=${() => setShot(null)}><${Icon} n="undo" /> Ulangi</button><button class="btn primary" onClick=${() => onDone(shot)}><${Icon} n="check" /> Pakai foto</button>`
        : html`<button class="btn" onClick=${onClose}>Batal</button>
          ${noCam ? html`<span></span>` : html`<button class="shutter" aria-label="Ambil foto" disabled=${!ready} onClick=${jepret}></button>`}
          ${noCam ? html`<span></span>` : html`<button class="btn" aria-label="Ganti kamera" onClick=${() => setFacing(facing === 'environment' ? 'user' : 'environment')}><${Icon} n="switchcam" /></button>`}`}
    </div>
    <input ref=${fileRef} type="file" accept="image/*" capture="environment" hidden onChange=${dariFile} />
  </div>`;
}

function IzinForm({ me, onClose, onDone }) {
  const d = me;
  const kats = (d.setelan && d.setelan.kategoriIzin) || [];
  const slots = useMemo(() => slotList(d.hariIni, d.setelan.jadwal, 39, d.setelan), [d.hariIni]);
  const defMulai = majuAda(slots, d.apelSekarang ? `${d.hariIni} ${d.apelSekarang.nama}` : d.apelBerikut ? `${d.hariIni} ${d.apelBerikut.nama}` : `${addDays(d.hariIni, 1)} Pagi`);
  const sudahDiLuar = !!d.keberadaan;
  // Batas kembali bawaan = jam apel berikutnya (yang dilaksanakan) setelah rentang izin.
  const batasDari = (v) => {
    const s0 = slots.find((x) => x.v === v);
    const nx = s0 && slots.find((x) => x.i > s0.i && x.ada);
    const jam = nx && d.setelan.jadwal[APEL3[nx.i % 3]];
    return nx && jam ? { batasTgl: nx.ymd, batasJam: jam } : { batasTgl: v.slice(0, 10), batasJam: d.setelan.batasDefault || '21:30' };
  };
  const [f, setF] = useState({ kategori: '', keterangan: '', mulai: defMulai, sampai: defMulai, keluar: true, ...batasDari(defMulai) });
  const [foto, setFoto] = useState(null);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const idx = (v) => { const s = slots.find((x) => x.v === v); return s ? s.i : -1; };
  const iM = idx(f.mulai);
  const opsiMulai = slots.filter((s) => s.i < 24 && s.ada);
  const opsiSampai = slots.filter((s) => s.ada && s.i >= iM && s.i < iM + (kodeIzin(f.kategori) === 'C' ? 90 : 45));
  const pilihKat = (k) => setF({ ...f, kategori: k, keluar: !tanpaKeluar(k) });
  const setMulai = (v) => { const s = idx(f.sampai) < idx(v) ? v : f.sampai; setF({ ...f, mulai: v, sampai: s, ...batasDari(s) }); };
  const setSampai = (v) => setF({ ...f, sampai: v, ...batasDari(v) });
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null);
    if (!f.kategori) return setErr('Pilih jenis izin.');
    if (f.keterangan.trim().length < 5) return setErr('Tulis keterangan izin (minimal 5 huruf).');
    if (!foto) return setErr('Ambil foto bukti dengan kamera.');
    setBusy(true);
    try {
      const pos = await getPosition();
      const keluar = f.keluar && !sudahDiLuar;
      const r = await api('ajukanIzin', { kategori: f.kategori, keterangan: f.keterangan.trim(), mulai: f.mulai, sampai: f.sampai, keluar, batasTgl: f.batasTgl, batasJam: f.batasJam, foto, ...pos });
      toast(`Izin terkirim (${r.jumlah} apel) — menunggu persetujuan pimpinan`);
      onDone();
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  if (cam) return html`<${Kamera} info=${{ kategori: f.kategori || 'Izin', nama: d.nama, nrp: d.nrp, zona: d.zona }} onClose=${() => setCam(false)} onDone=${(u) => { setFoto(u); setCam(false); }} />`;
  return html`<${Modal} title="Ajukan izin" onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <div class="field"><span>Jenis izin</span>
        <div class="chipgrid" role="radiogroup" aria-label="Jenis izin">${kats.map((k) => html`<button type="button" key=${k} role="radio" aria-checked=${f.kategori === k} class=${'chip' + (f.kategori === k ? ' on' : '')} onClick=${() => pilihKat(k)}>${k}</button>`)}</div></div>
      <label class="field"><span>Keterangan (tulis sendiri)</span><textarea class="input" rows="3" maxlength="300" value=${f.keterangan} onInput=${(e) => setF({ ...f, keterangan: e.target.value })} placeholder="mis. kontrol gigi di RSUD, nomor antrean 23" required></textarea><span class="hint">${f.keterangan.length}/300</span></label>
      <div class="stack">
        <label class="field"><span>Mulai apel</span><select class="input" value=${f.mulai} onChange=${(e) => setMulai(e.target.value)}>${opsiMulai.map((s) => html`<option key=${s.v} value=${s.v}>${s.label}</option>`)}</select></label>
        <label class="field"><span>Sampai apel</span><select class="input" value=${f.sampai} onChange=${(e) => setSampai(e.target.value)}>${opsiSampai.map((s) => html`<option key=${s.v} value=${s.v}>${s.label}</option>`)}</select></label>
      </div>
      <div class="hint">${hitungAda(slots, iM, idx(f.sampai))} apel akan tercatat <b>${kodeIzin(f.kategori)}</b> setelah disetujui.${tanpaKeluar(f.kategori) && !f.keluar ? ' Tetap di satuan, tidak perlu lapor keluar.' : ''}</div>
      ${sudahDiLuar
        ? html`<${Alert}>Anda sudah tercatat di luar asrama (${d.keberadaan.jenis}). Tetap tekan <b>Lapor kembali</b> saat tiba di asrama.<//>`
        : html`<label class="check-row"><input type="checkbox" checked=${f.keluar} onChange=${(e) => setF({ ...f, keluar: e.target.checked })} /> Saya keluar asrama untuk izin ini</label>
          ${f.keluar ? html`<div class="grid2">
            <label class="field"><span>Kembali tanggal</span><input class="input" type="date" min=${d.hariIni} value=${f.batasTgl} onInput=${(e) => setF({ ...f, batasTgl: e.target.value })} /></label>
            <label class="field"><span>Batas jam kembali</span><input class="input" type="time" value=${f.batasJam} onInput=${(e) => setF({ ...f, batasJam: e.target.value })} /></label>
          </div>` : null}`}
      <div class="field"><span>Foto bukti (langsung dari kamera)</span>
        ${foto
          ? html`<img class="photo-prev" src=${foto} alt="Foto bukti" /><button type="button" class="btn sm" onClick=${() => setCam(true)}><${Icon} n="undo" s=${16} /> Ambil ulang</button>`
          : html`<button type="button" class="photo-drop" onClick=${() => (f.kategori ? setCam(true) : setErr('Pilih jenis izin dulu, lalu ambil foto.'))}><${Icon} n="camera" s=${30} /> Ambil foto bukti</button>`}
      </div>
      <${Alert}>Foto & lokasi diambil saat ini juga dan dicap waktu. Izin berlaku setelah disetujui pimpinan.<//>
      <button class="btn primary block" type="submit" disabled=${busy}>${busy ? html`<${Spinner} /> Mengirim…` : html`<${Icon} n="izin" /> Kirim pengajuan izin`}</button>
    </form>
  <//>`;
}

// ---------------- Dinas dalam (kode DD: langsung tercatat, tanpa foto, tanpa persetujuan) ----------------
// Aturan satuan: rentang apel terisi otomatis saat jenis dipilih (tetap bisa diubah). Hari turun ikut DD (istirahat).
function aturanDD(jenis) {
  const j = String(jenis || '');
  if (/persiapan|istirahat/i.test(j)) return null;
  if (/gudang\s*munisi/i.test(j)) return { mulai: 'Malam', hari: 7, sampai: 'Malam', teks: 'Jaga gudang munisi ±7 hari, naik sore. Hari turun libur, apel lagi keesokan paginya.' };
  if (/piket/i.test(j)) return { mulai: 'Siang', hari: 1, sampai: 'Malam', teks: 'Piket 1×24 jam mulai 10.00. Hari turun tidak ikut apel siang & malam, apel lagi keesokan paginya.' };
  if (/dinas dalam|jaga pos/i.test(j)) return { mulai: 'Malam', hari: 1, sampai: 'Malam', teks: 'Jaga pos 1×24 jam, naik sore. Hari turun tidak ikut apel malam, apel lagi keesokan paginya.' };
  return null;
}
const maksDD = (jenis) => (/gudang\s*munisi/i.test(jenis || '') ? 30 : 21);
function DinasForm({ me, onClose, onDone }) {
  const d = me;
  const jenis = (d.setelan && d.setelan.jenisDinas) || [];
  const slots = useMemo(() => slotList(d.hariIni, d.setelan.jadwal, 19, d.setelan), [d.hariIni]);
  const defMulai = majuAda(slots, d.apelSekarang ? `${d.hariIni} ${d.apelSekarang.nama}` : d.apelBerikut ? `${d.hariIni} ${d.apelBerikut.nama}` : `${addDays(d.hariIni, 1)} Pagi`);
  const [f, setF] = useState({ jenis: '', keterangan: '', mulai: defMulai, sampai: defMulai });
  const atur = aturanDD(f.jenis);
  const maks = maksDD(f.jenis);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const idx = (v) => { const s = slots.find((x) => x.v === v); return s ? s.i : -1; };
  const iM = idx(f.mulai);
  const opsiMulai = slots.filter((s) => s.i < 24 && s.ada);
  const opsiSampai = slots.filter((s) => s.ada && s.i >= iM && s.i < iM + maks);
  const ujung = (r, mulai) => mundurAda(slots, `${addDays(mulai.slice(0, 10), r.hari)} ${r.sampai}`);
  const pilihJenis = (k) => {
    setErr(null);
    const r = aturanDD(k);
    if (!r) return setF({ ...f, jenis: k, sampai: idx(f.sampai) >= idx(f.mulai) + maksDD(k) ? f.mulai : f.sampai });
    const m = majuAda(slots, `${d.hariIni} ${r.mulai}`);
    setF({ ...f, jenis: k, mulai: m, sampai: ujung(r, m) });
  };
  const setMulai = (v) => setF({ ...f, mulai: v, sampai: atur ? ujung(atur, v) : idx(f.sampai) < idx(v) || idx(f.sampai) >= idx(v) + maks ? v : f.sampai });
  const berikut = slots.find((x) => x.i > idx(f.sampai) && x.ada);
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null);
    if (!f.jenis) return setErr('Pilih jenis dinas dalam.');
    setBusy(true);
    try {
      let pos = {};
      try { pos = await getPosition(); } catch (_) { pos = {}; } // lokasi tidak wajib
      const r = await api('laporDinas', { jenis: f.jenis, keterangan: f.keterangan.trim(), mulai: f.mulai, sampai: f.sampai, ...pos });
      toast(`Dinas dalam tercatat · ${r.diterapkan}`);
      onDone();
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title="Lapor dinas dalam" onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <div class="field"><span>Jenis dinas dalam</span>
        <div class="chipgrid" role="radiogroup" aria-label="Jenis dinas dalam">${jenis.map((k) => html`<button type="button" key=${k} role="radio" aria-checked=${f.jenis === k} class=${'chip' + (f.jenis === k ? ' on' : '')} onClick=${() => pilihJenis(k)}>${k}</button>`)}</div></div>
      ${atur ? html`<${Alert}><b>Aturan satuan:</b> ${atur.teks} Apel mulai & sampai sudah diisi; ubah bila jadwal Anda berbeda.<//>` : null}
      <div class="stack">
        <label class="field"><span>Mulai apel</span><select class="input" value=${f.mulai} onChange=${(e) => setMulai(e.target.value)}>${opsiMulai.map((s) => html`<option key=${s.v} value=${s.v}>${s.label}</option>`)}</select></label>
        <label class="field"><span>Sampai apel</span><select class="input" value=${f.sampai} onChange=${(e) => setF({ ...f, sampai: e.target.value })}>${opsiSampai.map((s) => html`<option key=${s.v} value=${s.v}>${s.label}</option>`)}</select></label>
      </div>
      <div class="hint">${hitungAda(slots, iM, idx(f.sampai))} apel langsung tercatat <b>DD</b> (dinas dalam).${berikut ? html` Apel berikutnya yang wajib diikuti: <b>${namaHari(berikut.ymd, d.hariIni)} ${APEL3[berikut.i % 3].toLowerCase()}</b>.` : ''} Paling lama ${maks / 3} hari sekali lapor.</div>
      <label class="field"><span>Keterangan (opsional)</span><input class="input" maxlength="200" value=${f.keterangan} onInput=${(e) => setF({ ...f, keterangan: e.target.value })} placeholder="mis. jaga pos 2, ronde malam" /></label>
      <${Alert}>Tidak perlu foto dan tidak menunggu persetujuan. Pimpinan kompi tetap bisa melihat dan membatalkan bila tidak sesuai.<//>
      <button class="btn primary block" type="submit" disabled=${busy}>${busy ? html`<${Spinner} /> Menyimpan…` : html`<${Icon} n="shield" /> Laporkan dinas dalam`}</button>
    </form>
  <//>`;
}

function DinasItem({ x, hariIni, staf, lihat, riwayat, onDone }) {
  const [alasan, setAlasan] = useState(false);
  const batal = async (teks = '') => {
    if (!staf && !(await ask(`Batalkan laporan ${x.jenis.toLowerCase()}? Sel DD yang belum diubah akan dikosongkan.`, 'Ya, batalkan', true))) return;
    try {
      const r = await api('batalDinas', { id: x.id, alasan: teks });
      toast(`${staf ? x.nama + ': ' : ''}dinas dalam dibatalkan · ${r.dikosongkan} apel dikosongkan`);
      setAlasan(false); onDone && onDone();
    } catch (e) { toast(e.message, 'err'); }
  };
  const aktif = x.status === 'TERCATAT';
  return html`<li>
    <div class="row between"><span class="cell-main">${staf ? `${x.pangkat} ${x.nama}` : x.jenis}</span>${aktif ? html`<span class="badge dd">Tercatat DD</span>` : html`<span class="badge">Dibatalkan</span>`}</div>
    ${staf ? html`<div class="mt row" style=${{ gap: '6px' }}><span class="badge dd">${x.jenis}</span><${KompiTag} k=${x.kompi} /></div>` : null}
    <div class="cell-sub mt">${rentang(x, hariIni)} · ${x.jumlah} apel</div>
    ${x.keterangan ? html`<p class="ket">${x.keterangan}</p>` : null}
    <div class="cell-sub">Dilaporkan ${String(x.dilaporkan || '').slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2')}${aktif && x.diterapkan && !staf ? ' · ' + x.diterapkan : ''}</div>
    ${!aktif && x.dibatalkanOleh ? html`<div class="cell-sub">Dibatalkan ${x.dibatalkanOleh}${x.alasanBatal ? ': ' + x.alasanBatal : ''}</div>` : null}
    ${aktif && !riwayat && !lihat ? html`<div class="row mt"><button class="btn sm ghost" onClick=${() => (staf ? setAlasan(true) : batal())}>Batalkan</button></div>` : null}
    ${alasan ? html`<${AlasanModal} title=${'Batalkan dinas dalam — ' + x.nama} info=${`${x.jenis}, ${x.jumlah} apel. Sel DD yang belum diubah akan dikosongkan.`} label="Alasan pembatalan" placeholder="mis. jadwal jaga diganti" tombol="Batalkan dinas dalam" onClose=${() => setAlasan(false)} onKirim=${(t) => batal(t)} />` : null}
  </li>`;
}

// ---------------- Dinas luar (kode DL: selesai belum pasti, diakhiri sendiri saat kembali) ----------------
function DinasLuarForm({ me, onClose, onDone }) {
  const d = me;
  const slots = useMemo(() => slotList(d.hariIni, d.setelan.jadwal, 15, d.setelan, addDays(d.hariIni, -7)), [d.hariIni]);
  const def = majuAda(slots, d.apelSekarang ? `${d.hariIni} ${d.apelSekarang.nama}` : d.apelBerikut ? `${d.hariIni} ${d.apelBerikut.nama}` : `${addDays(d.hariIni, 1)} Pagi`);
  const [f, setF] = useState({ keterangan: '', mulai: def });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null);
    if (f.keterangan.trim().length < 5) return setErr('Tulis tempat dan tugas dinas luar.');
    setBusy(true);
    try {
      let pos = {};
      try { pos = await getPosition(); } catch (_) { pos = {}; }
      const r = await api('laporDinasLuar', { keterangan: f.keterangan.trim(), mulai: f.mulai, ...pos });
      toast(`Dinas luar tercatat · ${r.diterapkan}`);
      onDone();
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title="Lapor dinas luar" onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <${Alert}>Untuk dinas atau tugas di luar kota yang <b>belum pasti selesainya</b>. Setiap apel otomatis tercatat <b>DL</b> sampai Anda menekan <b>Saya sudah kembali</b>.<//>
      <label class="field"><span>Tempat & tugas</span><textarea class="input" rows="3" maxlength="200" value=${f.keterangan} onInput=${(e) => setF({ ...f, keterangan: e.target.value })} placeholder="mis. Jayapura, ambil materiil di gudang Kodam (perintah lisan Danki)"></textarea></label>
      <label class="field"><span>Mulai apel (apel pertama yang ditinggalkan)</span><select class="input" value=${f.mulai} onChange=${(e) => setF({ ...f, mulai: e.target.value })}>${slots.filter((x) => x.ada).map((x) => html`<option key=${x.v} value=${x.v}>${x.label}</option>`)}</select></label>
      <div class="hint">Lupa lapor saat berangkat? Pilih tanggal berangkat (paling jauh 7 hari ke belakang).</div>
      <button class="btn primary block" type="submit" disabled=${busy}>${busy ? html`<${Spinner} /> Menyimpan…` : html`<${Icon} n="pin" /> Laporkan dinas luar`}</button>
    </form>
  <//>`;
}

function DLItem({ x, hariIni, staf, lihat, riwayat, onDone }) {
  const [alasan, setAlasan] = useState(false);
  const aktif = x.status === 'BERJALAN';
  const hasil = (r) => (r.sampai ? `dinas luar selesai, DL sampai ${fmtSlot(r.sampai, hariIni)} · ${r.dikosongkan} apel dikosongkan` : 'dinas luar dibatalkan (belum ada apel terlewat)');
  const kembali = async () => {
    if (!(await ask('Anda sudah tiba kembali di asrama? Apel yang belum dimulai dikosongkan dan Anda absen seperti biasa.', 'Ya, saya sudah kembali'))) return;
    try {
      const pos = await getPosition();
      const r = await api('akhiriDinasLuar', { id: x.id, ...pos });
      toast(hasil(r)[0].toUpperCase() + hasil(r).slice(1));
      onDone && onDone();
    } catch (e) { toast(e.message, 'err'); }
  };
  const akhiri = async () => {
    if (!(await ask(`Akhiri dinas luar ${x.nama}? Apel yang belum dimulai dikosongkan.`, 'Akhiri dinas luar'))) return;
    try { const r = await api('akhiriDinasLuar', { id: x.id }); toast(`${x.nama}: ${hasil(r)}`); onDone && onDone(); } catch (e) { toast(e.message, 'err'); }
  };
  const batal = async (teks = '') => {
    if (!staf && !(await ask('Batalkan laporan dinas luar ini? Semua apel DL dari laporan ini dikosongkan.', 'Ya, batalkan', true))) return;
    try { const r = await api('batalDinasLuar', { id: x.id, alasan: teks }); toast(`${staf ? x.nama + ': ' : ''}dinas luar dibatalkan · ${r.dikosongkan} apel dikosongkan`); setAlasan(false); onDone && onDone(); } catch (e) { toast(e.message, 'err'); }
  };
  const badge = aktif ? html`<span class="badge info">Dinas luar${x.hari ? ' · hari ke-' + x.hari : ''}</span>` : x.status === 'SELESAI' ? html`<span class="badge good">Selesai</span>` : html`<span class="badge">Dibatalkan</span>`;
  return html`<li>
    <div class="row between"><span class="cell-main">${staf ? `${x.pangkat} ${x.nama}` : 'Dinas luar'}</span>${badge}</div>
    ${staf ? html`<div class="mt"><${KompiTag} k=${x.kompi} /></div>` : null}
    <p class="ket">${x.keterangan}</p>
    <div class="cell-sub">Sejak ${fmtSlot(x.mulai, hariIni)}${x.sampai ? ' · DL sampai ' + fmtSlot(x.sampai, hariIni) : aktif ? ' · belum ditentukan' : ''}</div>
    ${x.diakhiriOleh ? html`<div class="cell-sub">Diakhiri ${x.diakhiriOleh}${x.waktuAkhir ? ' · ' + String(x.waktuAkhir).slice(0, 16) : ''}</div>` : null}
    ${x.status === 'DIBATALKAN' && x.dibatalkanOleh ? html`<div class="cell-sub">Dibatalkan ${x.dibatalkanOleh}${x.alasanBatal ? ': ' + x.alasanBatal : ''}</div>` : null}
    ${aktif && !riwayat && !lihat ? (staf
      ? html`<div class="row mt" style=${{ gap: '8px' }}><button class="btn sm" onClick=${akhiri}>Akhiri</button><button class="btn sm ghost" onClick=${() => setAlasan(true)}>Batalkan</button></div>`
      : html`<div class="stack mt"><button class="btn primary block" onClick=${kembali}><${Icon} n="home" /> Saya sudah kembali</button><button class="btn sm ghost" onClick=${() => batal()}>Batalkan (salah lapor)</button></div>`) : null}
    ${alasan ? html`<${AlasanModal} title=${'Batalkan dinas luar — ' + x.nama} info="Semua apel DL dari laporan ini dikosongkan. Untuk anggota yang sudah kembali, pakai Akhiri." label="Alasan pembatalan" placeholder="mis. tidak ada surat perintah" tombol="Batalkan dinas luar" onClose=${() => setAlasan(false)} onKirim=${(t) => batal(t)} />` : null}
  </li>`;
}

function FotoIzin({ id, label = 'Lihat foto' }) {
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState(null);
  const buka = async () => {
    setOpen(true);
    if (src) return;
    try { setSrc((await api('fotoIzin', { id })).dataUrl); } catch (e) { setErr(e.message); }
  };
  return html`<button type="button" class="btn sm" onClick=${buka}><${Icon} n="image" s=${16} /> ${label}</button>
    ${open ? html`<${Modal} title="Foto bukti izin" onClose=${() => setOpen(false)}>${err ? html`<${Alert} t="crit">${err}<//>` : src ? html`<img class="foto-full" src=${src} alt="Foto bukti izin" />` : html`<div class="center"><${Spinner} /></div>`}<//>` : null}`;
}

function AlasanModal({ title, info, label = 'Alasan penolakan', placeholder, tombol, onClose, onKirim }) {
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  return html`<${Modal} title=${title} onClose=${onClose}>
    <form class="stack" onSubmit=${async (e) => { e.preventDefault(); setBusy(true); try { await onKirim(t.trim()); } finally { setBusy(false); } }}>
      ${info ? html`<${Alert} t="warn">${info}<//>` : null}
      <label class="field"><span>${label}</span><textarea class="input" rows="3" maxlength="200" value=${t} onInput=${(e) => setT(e.target.value)} placeholder=${placeholder || ''} required></textarea></label>
      <button class="btn danger block" type="submit" disabled=${t.trim().length < 3 || busy}><${Icon} n="x" /> ${tombol}</button>
    </form>
  <//>`;
}

function IzinItem({ i, hariIni, pimpinan, lihat, onPutus, onBatal }) {
  return html`<li>
    <div class="row between"><span class="cell-main">${pimpinan ? `${i.pangkat} ${i.nama}` : i.kategori}</span>${izinBadge(i.status)}</div>
    ${pimpinan ? html`<div class="mt row" style=${{ gap: '6px' }}><span class="badge info">${i.kategori}</span><${KompiTag} k=${i.kompi} /></div>` : null}
    <div class="cell-sub mt">${rentang(i, hariIni)} · ${i.jumlah} apel${/^Ya/.test(i.keluar || '') ? ' · keluar asrama' : ''}</div>
    <p class="ket">${i.keterangan}</p>
    <div class="cell-sub">Diajukan ${String(i.diajukan || '').slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2')}${i.jarak !== '' ? ' · ' + fmtJarak(i.jarak) : ''}${i.lokasi ? html` · <a href=${i.lokasi} target="_blank" rel="noopener">lokasi</a>` : null}</div>
    ${i.status === 'DITOLAK' && i.catatan ? html`<div class="mt"><${Alert} t="crit">Ditolak ${i.oleh}: ${i.catatan}<//></div>` : null}
    ${i.status === 'DISETUJUI' && i.oleh ? html`<div class="cell-sub">Disetujui ${i.oleh}${i.diterapkan ? ' · ' + i.diterapkan : ''}</div>` : null}
    <div class="row mt">
      ${i.adaFoto ? html`<${FotoIzin} id=${i.id} />` : null}
      ${pimpinan && !lihat && i.status === 'MENUNGGU' ? html`<button class="btn sm primary" onClick=${() => onPutus(i, 'DISETUJUI')}><${Icon} n="check" s=${16} /> Setujui</button><button class="btn sm danger" onClick=${() => onPutus(i, 'DITOLAK')}><${Icon} n="x" s=${16} /> Tolak</button>` : null}
      ${!pimpinan && i.status === 'MENUNGGU' && onBatal ? html`<button class="btn sm ghost" onClick=${() => onBatal(i)}>Batalkan</button>` : null}
    </div>
  </li>`;
}

// Persetujuan izin (dipakai di Ringkasan & tab Izin pimpinan)
function useIzinPutus(reload) {
  const [tolak, setTolak] = useState(null);
  const putus = async (i, keputusan, catatan = '') => {
    if (keputusan === 'DITOLAK' && !catatan) { setTolak(i); return; }
    try {
      const r = await api('putusIzin', { id: i.id, keputusan, catatan });
      toast(keputusan === 'DISETUJUI' ? `${i.nama}: izin disetujui · ${r.diterapkan}` : `${i.nama}: izin ditolak`);
      setTolak(null); reload();
    } catch (e) { toast(e.message, 'err'); }
  };
  const modal = tolak ? html`<${AlasanModal} title=${'Tolak izin — ' + tolak.nama} info=${`${tolak.kategori}, ${tolak.jumlah} apel. Sel Absensi tidak diubah.`} placeholder="mis. tidak ada surat keterangan" tombol="Tolak izin" onClose=${() => setTolak(null)} onKirim=${(t) => putus(tolak, 'DITOLAK', t)} />` : null;
  return { putus, modal };
}

function IzinPimpinan({ semua, kompi, setKompi }) {
  const d = useData('izinList', [kompi], { kompi });
  const { putus, modal } = useIzinPutus(d.reload);
  if (d.loading && !d.data) return html`<div class="card"><div class="card-b"><div class="skeleton"></div></div></div>`;
  if (d.error && !d.data) return html`<${Alert} t="crit">${d.error.message}<//>`;
  const s = d.data;
  const [y, m] = s.bulan.split('-').map(Number);
  const max = Math.max(1, ...s.rekap.map((r) => r.n));
  const total = s.rekap.reduce((a, r) => a + r.n, 0);
  return html`
    ${semua ? html`<${KompiChips} list=${s.kompiList} kompi=${kompi} setKompi=${setKompi} />` : null}
    <div class="card"><div class="card-h"><span class="label">Rekap izin ${BULAN[m - 1]} ${y}${s.kompi ? ' · ' + s.kompi : ''}</span><span class="badge dark">${total} izin</span></div>
      <div class="card-b">${s.rekap.length ? html`<div class="bars">${s.rekap.map((r) => html`<div class="r" key=${r.kategori}><span>${r.kategori.replace(/^Izin /, '')}</span><div class="bg"><div class="t" style=${{ width: (r.n / max) * 100 + '%' }}></div></div><b>${r.n}</b></div>`)}</div>` : html`<div class="empty">Belum ada izin bulan ini.</div>`}
      <div class="hint mt">Dihitung dari izin yang diajukan untuk bulan ini, kecuali yang ditolak atau dibatalkan.</div></div></div>
    ${s.perAnggota.length ? html`<div class="card"><div class="card-h"><span class="label">Paling sering izin</span></div><ul class="list">${s.perAnggota.slice(0, 5).map((p) => html`<li key=${p.nrp} class="row between"><span>${p.pangkat} ${p.nama} ${!s.kompi ? html`<${KompiTag} k=${p.kompi} />` : null}</span><b>${p.n}×</b></li>`)}</ul></div>` : null}
    <div class="card"><div class="card-h"><span class="label">Semua pengajuan</span><button class="icon-btn" aria-label="Muat ulang" onClick=${d.reload}>${d.loading ? html`<${Spinner} />` : html`<${Icon} n="refresh" />`}</button></div>
      ${s.list.length ? html`<ul class="list">${s.list.map((i) => html`<${IzinItem} key=${i.id} i=${i} pimpinan lihat=${!!s.hanyaLihat} onPutus=${putus} />`)}</ul>` : html`<div class="empty">Belum ada pengajuan.</div>`}
    </div>
    ${modal}`;
}

// ---------------- Titik apel (banyak titik, dipilih per apel) ----------------
// Tempel koordinat dari Google Maps: "-6.917500, 107.619100" (juga menerima tautan maps ?q=lat,lon)
function parseKoordinat(t) {
  const m = String(t || '').match(/(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1].replace(',', '.')), lon = Number(m[2].replace(',', '.'));
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

function TitikForm({ awal, radiusDefault, onClose, onSaved }) {
  const [f, setF] = useState({ nama: awal ? awal.nama : '', koordinat: awal ? `${awal.lat}, ${awal.lon}` : '', radius: awal && awal.radius ? String(awal.radius) : '', ket: awal ? awal.ket || '' : '' });
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const k = parseKoordinat(f.koordinat);
  const gps = async () => {
    setErr(null); setBusy('gps');
    try {
      const p = await getPosition();
      if (p.akurasi > 50) throw new Error(`Akurasi GPS ±${p.akurasi} m terlalu rendah (target ≤ 50 m). Coba di area terbuka.`);
      setF({ ...f, koordinat: `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}` });
    } catch (e) { setErr(e.message); }
    finally { setBusy(null); }
  };
  const simpan = async (e) => {
    e.preventDefault();
    setErr(null);
    if (!k) return setErr('Koordinat belum benar. Tempel dari Google Maps, contoh: -6.917500, 107.619100');
    setBusy('simpan');
    try { onSaved(await api('simpanTitik', { nama: f.nama.trim(), lat: k.lat, lon: k.lon, radius: f.radius.trim(), ket: f.ket.trim(), namaLama: awal ? awal.nama : '' })); }
    catch (ex) { setErr(ex.message); }
    finally { setBusy(null); }
  };
  return html`<${Modal} title=${awal ? 'Ubah titik — ' + awal.nama : 'Tambah titik apel'} onClose=${onClose}>
    <form class="stack" onSubmit=${simpan}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <label class="field"><span>Nama titik</span><input class="input" value=${f.nama} onInput=${(e) => setF({ ...f, nama: e.target.value })} maxlength="40" placeholder="mis. Lapangan Batalyon, Aula, Lapangan Ki A" required /></label>
      <label class="field"><span>Koordinat (lintang, bujur)</span><input class="input mono" value=${f.koordinat} onInput=${(e) => setF({ ...f, koordinat: e.target.value })} placeholder="-6.917500, 107.619100" required /></label>
      <div class="hint">Google Maps → klik kanan tepat di titik apel → klik angka koordinat paling atas (tersalin) → tempel di sini.${k ? html` <a href=${`https://maps.google.com/?q=${k.lat},${k.lon}`} target="_blank" rel="noopener">Cek di peta</a>` : ''}</div>
      <button type="button" class="btn sm" disabled=${busy === 'gps'} onClick=${gps}>${busy === 'gps' ? html`<${Spinner} />` : html`<${Icon} n="locate" s=${16} />`} Isi dari lokasi saya sekarang (berdiri di titiknya)</button>
      <label class="field"><span>Radius (meter, opsional)</span><input class="input" type="number" min="10" max="2000" value=${f.radius} onInput=${(e) => setF({ ...f, radius: e.target.value })} placeholder=${'kosong = ' + radiusDefault + ' m'} /></label>
      <label class="field"><span>Keterangan (opsional)</span><input class="input" value=${f.ket} onInput=${(e) => setF({ ...f, ket: e.target.value })} maxlength="80" placeholder="mis. untuk apel malam saat hujan" /></label>
      <button class="btn primary block" type="submit" disabled=${!!busy}>${busy === 'simpan' ? html`<${Spinner} />` : html`<${Icon} n="pin" />`} Simpan titik</button>
    </form>
  <//>`;
}

function TitikApel({ semua }) {
  const d = useData('titikInfo');
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(null); // null | 'baru' | titik
  const [busy, setBusy] = useState(null);
  useEffect(() => { if (d.data) setInfo(d.data); }, [d.data]);
  if (!info) return d.error ? html`<${Alert} t="crit">${d.error.message}<//>` : html`<div class="card"><div class="card-b"><div class="skeleton"></div></div></div>`;
  const pilih = async (untuk, apel, titik) => {
    setBusy(untuk + apel);
    try { setInfo(await api('pilihTitik', { untuk, apel, titik })); toast(`Apel ${apel.toLowerCase()} ${untuk === info.semua ? 'semua kompi' : untuk}: ${titik || (untuk === info.semua ? 'titik utama' : 'ikut semua kompi')}`); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const aksi = async (action, t, pesan) => {
    if (action === 'hapusTitik' && !(await ask(`Hapus titik "${t.nama}"? Apel yang memakai titik ini kembali ke pilihan semua kompi / titik utama.`, 'Ya, hapus', true))) return;
    try { setInfo(await api(action, { nama: t.nama })); toast(pesan); } catch (e) { toast(e.message, 'err'); }
  };
  const nama = info.titik.map((t) => t.nama);
  const utama = info.titik[0];
  const Sel = ({ untuk, apel, value, kosong }) => html`<select class="input" aria-label=${'Titik apel ' + apel.toLowerCase() + ' ' + untuk} disabled=${busy === untuk + apel} value=${value} onChange=${(e) => pilih(untuk, apel, e.target.value)}>
    <option value="">${kosong}</option>${nama.map((n) => html`<option key=${n} value=${n}>${n}</option>`)}</select>`;
  const semuaRow = info.aktif[info.semua] || {};
  return html`
    ${!info.titik.length ? html`<${Alert} t="warn">Belum ada titik apel. ${semua ? 'Tambahkan dulu di bawah.' : 'Minta pimpinan menambahkan titik.'}<//>` : null}
    <div class="card mt"><div class="card-h"><span class="label">Titik untuk semua kompi</span>${semuaRow.oleh ? html`<span class="small muted">diubah ${semuaRow.oleh}</span>` : null}</div>
      <div class="card-b stack">
        ${APEL3.map((a) => html`<div key=${a} class="titik-row"><div><b>${a}</b><div class="cell-sub">${info.jadwal[a] || ''}</div></div>
          ${semua ? html`<${Sel} untuk=${info.semua} apel=${a} value=${semuaRow[a] || ''} kosong=${'Titik utama' + (utama ? ' (' + utama.nama + ')' : '')} />` : html`<div class="titik-val">${semuaRow[a] || (utama ? utama.nama + ' (utama)' : '–')}</div>`}</div>`)}
        <div class="hint">${semua ? 'Berlaku untuk semua kompi, kecuali kompi yang diganti oleh Danki-nya di bawah. Pilihan tetap berlaku sampai diganti.' : 'Diatur oleh pimpinan semua kompi. Anda bisa mengganti khusus untuk kompi Anda di bawah.'}</div>
      </div></div>
    ${info.kompiList.map((k) => {
      const row = info.aktif[k] || {}, ber = info.berlaku[k] || {};
      return html`<div class="card" key=${k}><div class="card-h"><span class="label">Khusus ${k}</span>${row.oleh ? html`<span class="small muted">diubah ${row.oleh}</span>` : null}</div>
        <div class="card-b stack">
          ${APEL3.map((a) => html`<div key=${a} class="titik-row"><div><b>${a}</b><div class="cell-sub">berlaku: ${ber[a] ? ber[a].nama : '–'}</div></div>
            <${Sel} untuk=${k} apel=${a} value=${row[a] || ''} kosong="Ikut semua kompi" /></div>`)}
        </div></div>`;
    })}
    <div class="card"><div class="card-h"><span class="label">Daftar titik (${info.titik.length})</span>${semua ? html`<button class="btn sm primary" onClick=${() => setForm('baru')}><${Icon} n="pin" s=${16} /> Tambah titik</button>` : null}</div>
      ${info.titik.length ? html`<ul class="list">${info.titik.map((t) => html`<li key=${t.nama}>
        <div class="row between"><span class="cell-main">${t.nama}</span>${t.utama ? html`<span class="badge dark">Utama</span>` : null}</div>
        <div class="cell-sub">Radius ${t.radiusBerlaku} m${t.radius ? '' : ' (bawaan)'} · <a href=${t.lokasi} target="_blank" rel="noopener">lihat di peta</a>${t.ket ? ' · ' + t.ket : ''}</div>
        ${semua ? html`<div class="row mt"><button class="btn sm" onClick=${() => setForm(t)}>Ubah</button>${!t.utama ? html`<button class="btn sm" onClick=${() => aksi('utamakanTitik', t, t.nama + ' jadi titik utama')}>Jadikan utama</button>` : null}<button class="btn sm danger" onClick=${() => aksi('hapusTitik', t, 'Titik dihapus')}>Hapus</button></div>` : null}
      </li>`)}</ul>` : html`<div class="empty">Belum ada titik.</div>`}
      <div class="card-b hint">Titik <b>utama</b> dipakai bila apel belum dipilih titiknya, dan sebagai pusat area asrama (${info.radiusAsrama} m) untuk lapor kembali.</div>
    </div>
    ${form ? html`<${TitikForm} awal=${form === 'baru' ? null : form} radiusDefault=${info.radiusDefault} onClose=${() => setForm(null)} onSaved=${(r) => { setInfo(r); setForm(null); toast('Titik tersimpan'); }} />` : null}`;
}

// ---------------- Pimpinan ----------------
const SC = { hadir: '#0ca30c', terlambat: '#fab219', ket: '#2a78d6', th: '#d03b3b', belum: '#d6d4cb' };
function Seg({ a }) {
  const parts = [
    { k: 'Hadir', v: a.H, c: SC.hadir }, { k: 'Terlambat', v: a.T, c: SC.terlambat, dk: 1 },
    { k: 'Berketerangan', v: a.I + a.S + a.C + a.DL + (a.DD || 0) + a.D, c: SC.ket }, { k: 'Tanpa ket.', v: a.TH, c: SC.th }, { k: 'Belum', v: a.total - a.tercatat, c: SC.belum, dk: 1 },
  ];
  return html`<div class="seg" role="img" aria-label=${parts.map((p) => p.k + ' ' + p.v).join(', ')}>${parts.filter((p) => p.v > 0).map((p) => html`<div key=${p.k} class=${p.dk ? 'dk' : ''} style=${{ width: (p.v / Math.max(1, a.total)) * 100 + '%', background: p.c }} title=${p.k + ': ' + p.v}>${p.v / a.total >= 0.1 ? p.v : ''}</div>`)}</div>`;
}

function Pimpinan({ me }) {
  const [tab, setTab] = useState('ringkasan');
  const [kompi, setKompi] = useState('');
  const pasi = me.peran === 'PASI';
  const semua = me.peran === 'PIMPINAN' || pasi;
  const tabs = pasi ? [['ringkasan', 'Ringkasan'], ['izin', 'Izin']] : [['ringkasan', 'Ringkasan'], ['izin', 'Izin'], ['titik', 'Titik'], ['akun', 'Akun'], ...(me.peran === 'PIMPINAN' ? [['setelan', 'Pengaturan']] : [])];
  return html`${pasi ? html`<div class="scope-band"><${Icon} n="lock" s=${16} /> ${(me.dataDiri && me.dataDiri.jabatan) || 'Pasi'} · <b>hanya melihat</b> semua kompi</div>` : !semua ? html`<div class="scope-band"><${Icon} n="shield" s=${16} /> Pimpinan kompi <b>${me.kompi}</b> · hanya data kompi ini</div>` : null}
    <div class="tabs">${tabs.map(([k, l]) => html`<button key=${k} class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${l}</button>`)}</div>
    ${tab === 'ringkasan' ? html`<${Ringkasan} semua=${semua} kompi=${kompi} setKompi=${setKompi} />` : tab === 'izin' ? html`<${IzinPimpinan} semua=${semua} kompi=${kompi} setKompi=${setKompi} />` : tab === 'titik' ? html`<${TitikApel} semua=${semua} />` : tab === 'akun' ? html`<${Akun} semua=${semua} />` : html`<${Setelan} />`}`;
}

// Pilihan kompi untuk pimpinan semua kompi
function KompiChips({ list, kompi, setKompi }) {
  if (!list || list.length < 2) return null;
  return html`<div class="tabs kompi-chips" role="tablist" aria-label="Pilih kompi">${['', ...list].map((k) => html`<button key=${k || 'semua'} role="tab" aria-selected=${kompi === k} class=${kompi === k ? 'on' : ''} onClick=${() => setKompi(k)}>${k || 'Semua kompi'}</button>`)}</div>`;
}
const KompiTag = ({ k }) => (k ? html`<span class="badge kompi">${k}</span>` : null);

function PerKompi({ rows, apel, setKompi }) {
  if (!rows || rows.length < 2) return null;
  return html`<div class="card"><div class="card-h"><span class="label">Per kompi${apel ? ' — apel ' + apel.toLowerCase() : ''}</span><span class="small muted">ketuk untuk detail</span></div>
    <ul class="list">${rows.map((r) => {
      const pct = r.total ? Math.round((r.hadir / r.total) * 100) : 0;
      return html`<li key=${r.kompi} class="kompi-row" role="button" tabindex="0" onClick=${() => setKompi(r.kompi)} onKeyDown=${(e) => e.key === 'Enter' && setKompi(r.kompi)}>
        <div class="row between"><b>${r.kompi || 'Tanpa kompi'}</b><span class="small"><b>${r.hadir}</b>/${r.total} hadir</span></div>
        <div class="bar"><div style=${{ width: pct + '%' }}></div></div>
        <div class="chips small">
          ${r.belum ? html`<span class="badge">${r.belum} belum</span>` : null}
          ${r.th ? html`<span class="badge crit">${r.th} tanpa ket.</span>` : null}
          ${r.terlambat ? html`<span class="badge warn">${r.terlambat} terlambat</span>` : null}
          ${r.diLuar ? html`<span class="badge warn">${r.diLuar} di luar${r.lewat ? ' · ' + r.lewat + ' lewat batas' : ''}</span>` : null}
          ${r.izin ? html`<span class="badge info">${r.izin} izin menunggu</span>` : null}
          ${r.verifikasi ? html`<span class="badge">${r.verifikasi} perlu verifikasi</span>` : null}
          ${!r.belum && !r.th && !r.diLuar && !r.izin && !r.verifikasi ? html`<span class="badge good">beres</span>` : null}
        </div>
      </li>`;
    })}</ul></div>`;
}

function Ringkasan({ semua, kompi, setKompi }) {
  const d = useData('ringkasan', [kompi], { kompi });
  const [busyRow, setBusyRow] = useState(null);
  const [tolak, setTolak] = useState(null);
  const [alasan, setAlasan] = useState('');
  const { putus, modal: izinModal } = useIzinPutus(d.reload);
  useEffect(() => { const i = setInterval(d.reload, 45000); return () => clearInterval(i); }, [d.reload]);
  if (d.loading && !d.data) return html`<div class="card"><div class="card-b stack"><div class="skeleton"></div><div class="skeleton"></div></div></div>`;
  if (d.error && !d.data) return html`<${Alert} t="crit">${d.error.message}<//>`;
  const s = d.data;
  const verif = async (v, keputusan, catatan = '') => {
    setBusyRow(v.logRow);
    try { await api('verifikasi', { logRow: v.logRow, keputusan, catatan }); toast(keputusan === 'TERVERIFIKASI' ? `${v.nama}: sah` : `${v.nama}: ditolak → TH`); setTolak(null); d.reload(); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusyRow(null); }
  };
  const semuaSah = async () => {
    for (const v of s.verifikasi) {
      try { await api('verifikasi', { logRow: v.logRow, keputusan: 'TERVERIFIKASI' }); } catch (e) { toast(e.message, 'err'); }
    }
    toast('Semua absen diverifikasi'); d.reload();
  };
  const konfirmasi = async (k) => {
    try { await api('konfirmasiKeluar', { kbRow: k.kbRow }); toast('Izin keluar dikonfirmasi'); d.reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const lewat = s.diLuar.filter((x) => /LEWAT/.test(x.status)).length;
  const lihat = !!s.hanyaLihat;
  return html`
    ${semua ? html`<${KompiChips} list=${s.kompiList} kompi=${kompi} setKompi=${setKompi} />` : null}
    <div class="row between" style=${{ marginBottom: '10px' }}><div><h1>${tglPanjang(s.hariIni)}</h1><div class="small muted">${s.kompi ? 'Kompi ' + s.kompi + ' · ' : semua ? 'Semua kompi · ' : ''}Diperbarui ${s.jam}${s.apelAktif ? ' · apel ' + s.apelAktif.toLowerCase() + ' berlangsung' : ''}</div></div><button class="icon-btn" aria-label="Muat ulang" onClick=${d.reload}>${d.loading ? html`<${Spinner} />` : html`<${Icon} n="refresh" />`}</button></div>
    ${!s.bulanCocok ? html`<div style=${{ marginBottom: '12px' }}><${Alert} t="warn">Tab Absensi belum untuk bulan ini.<//></div>` : null}
    <div class="kpis">
      <div class="kpi"><b>${s.belum.length}</b><span>Belum absen${s.apelFokus ? ' (' + s.apelFokus.toLowerCase() + ')' : ''}</span></div>
      <div class="kpi"><b style=${{ color: 'var(--warn-text)' }}>${s.diLuar.length}</b><span>Di luar asrama</span></div>
      <div class="kpi"><b style=${{ color: lewat ? 'var(--crit-text)' : '' }}>${lewat}</b><span>Lewat batas</span></div>
    </div>
    ${semua && !kompi ? html`<${PerKompi} rows=${s.perKompi} apel=${s.apelFokus} setKompi=${setKompi} />` : null}
    <div class="card"><div class="card-h"><span class="label">Apel hari ini${s.kompi ? ' · ' + s.kompi : ''}</span></div><div class="card-b stack">
      ${s.apel.map((a) => a.libur
        ? html`<div key=${a.apel} class="row between"><b class="muted">${a.apel}</b><span class="small muted">tidak ada apel · ${s.libur === 'Minggu' ? 'hari Minggu' : s.libur}</span></div>`
        : html`<div key=${a.apel}><div class="row between"><b>${a.apel}</b><span class="small muted">${a.hadir}/${a.total} hadir${a.T ? ' · ' + a.T + ' terlambat' : ''}${a.TH ? ' · ' + a.TH + ' tanpa ket.' : ''}</span></div><${Seg} a=${a} /></div>`)}
      <div class="legend"><span><i style=${{ background: SC.hadir }}></i>Hadir</span><span><i style=${{ background: SC.terlambat }}></i>Terlambat</span><span><i style=${{ background: SC.ket }}></i>Berketerangan</span><span><i style=${{ background: SC.th }}></i>Tanpa ket.</span><span><i style=${{ background: SC.belum }}></i>Belum</span></div>
    </div></div>

    ${s.izinMenunggu && s.izinMenunggu.length ? html`<div class="card"><div class="card-h"><span class="label">Pengajuan izin (${s.izinMenunggu.length})</span></div>
      <ul class="list">${s.izinMenunggu.map((i) => html`<${IzinItem} key=${i.id} i=${i} hariIni=${s.hariIni} pimpinan lihat=${lihat} onPutus=${putus} />`)}</ul></div>` : null}

    ${s.dinasLuar && s.dinasLuar.length ? html`<div class="card"><div class="card-h"><span class="label">Dinas luar (${s.dinasLuar.length})</span><span class="small muted">tercatat DL sampai kembali</span></div>
      <ul class="list">${s.dinasLuar.map((x) => html`<${DLItem} key=${x.id} x=${x} hariIni=${s.hariIni} staf lihat=${lihat} onDone=${d.reload} />`)}</ul></div>` : null}

    ${s.dinas && s.dinas.length ? html`<div class="card"><div class="card-h"><span class="label">Dinas dalam (${s.dinas.length})</span><span class="small muted">langsung tercatat DD</span></div>
      <ul class="list">${s.dinas.map((x) => html`<${DinasItem} key=${x.id} x=${x} hariIni=${s.hariIni} staf lihat=${lihat} onDone=${d.reload} />`)}</ul></div>` : null}

    <div class="card"><div class="card-h"><span class="label">Perlu verifikasi (${s.verifikasi.length})</span>${s.verifikasi.length > 1 && !lihat ? html`<button class="btn sm" onClick=${semuaSah}><${Icon} n="checks" s=${16} /> Sahkan semua</button>` : null}</div>
      ${s.verifikasi.length ? html`<ul class="list">${s.verifikasi.map((v) => html`<li key=${v.logRow}>
        <div class="row between"><span class="cell-main">${v.nama} ${semua && !kompi ? html`<${KompiTag} k=${v.kompi} />` : null}</span><${Code} k=${v.status} /></div>
        <div class="cell-sub">Apel ${v.apel.toLowerCase()} · ${v.waktu.slice(11, 16)} · ${v.jarak} m${v.titik ? ' dari ' + v.titik : ''} · GPS ±${v.akurasi} m · <a href=${v.lokasi} target="_blank" rel="noopener">lihat lokasi</a></div>
        ${lihat ? null : html`<div class="row mt"><button class="btn sm primary" disabled=${busyRow === v.logRow} onClick=${() => verif(v, 'TERVERIFIKASI')}><${Icon} n="check" s=${16} /> Sah</button><button class="btn sm danger" disabled=${busyRow === v.logRow} onClick=${() => { setAlasan(''); setTolak(v); }}><${Icon} n="x" s=${16} /> Tolak</button></div>`}
      </li>`)}</ul>` : html`<div class="empty">Tidak ada yang menunggu verifikasi.</div>`}
    </div>

    <div class="card"><div class="card-h"><span class="label">Di luar asrama (${s.diLuar.length})</span></div>
      ${s.diLuar.length ? html`<ul class="list">${s.diLuar.map((k) => html`<li key=${k.kbRow}>
        <div class="row between"><span class="cell-main">${k.pangkat} ${k.nama} ${semua && !kompi ? html`<${KompiTag} k=${k.kompi} />` : null}</span>${statusBadge(k.status)}</div>
        <div class="cell-sub">${k.jenis} — ${k.tujuan} · keluar ${k.keluar} · batas ${k.batas}</div>
        <div class="row mt">
          ${k.hp && k.hp.replace(/[^\d+]/g, '').length >= 8 ? html`<a class="btn sm" href=${'tel:' + k.hp.replace(/[^\d+]/g, '')}><${Icon} n="phone" s=${16} /> Telepon</a>` : null}
          ${/^https:\/\//.test(k.lokasi) ? html`<a class="btn sm" href=${k.lokasi} target="_blank" rel="noopener"><${Icon} n="pin" s=${16} /> Lokasi</a>` : null}
          ${!k.diizinkan ? (lihat ? html`<span class="small muted">Belum dikonfirmasi pimpinan</span>` : html`<button class="btn sm primary" onClick=${() => konfirmasi(k)}><${Icon} n="check" s=${16} /> Konfirmasi izin</button>`) : html`<span class="small muted">Diizinkan: ${k.diizinkan}</span>`}
        </div>
      </li>`)}</ul>` : html`<div class="empty">Semua di asrama.</div>`}
    </div>

    <div class="card"><div class="card-h"><span class="label">Belum absen${s.apelFokus ? ' — apel ' + s.apelFokus.toLowerCase() : ''} (${s.belum.length})</span></div>
      ${s.belum.length ? html`<ul class="list">${s.belum.map((b) => html`<li key=${b.nrp} class="row between"><span><span class="cell-main">${b.pangkat} ${b.nama}</span> ${semua && !kompi ? html`<${KompiTag} k=${b.kompi} />` : html`<span class="cell-sub">· ${b.nrp}</span>`}</span>${b.izin ? html`<span class=${'badge ' + (b.izin === 'izin disetujui' ? 'good' : 'warn')}>${b.izin}</span>` : null}</li>`)}</ul>` : html`<div class="empty">Semua sudah tercatat.</div>`}
    </div>
    ${tolak ? html`<${Modal} title=${'Tolak absen — ' + tolak.nama} onClose=${() => setTolak(null)}>
      <form class="stack" onSubmit=${(e) => { e.preventDefault(); verif(tolak, 'DITOLAK', alasan.trim()); }}>
        <${Alert} t="warn">Absen apel ${tolak.apel.toLowerCase()} pukul ${tolak.waktu.slice(11, 16)} akan diubah menjadi <b>TH</b> (tanpa keterangan) di spreadsheet.<//>
        <label class="field"><span>Alasan penolakan</span><textarea class="input" rows="3" maxlength="200" value=${alasan} onInput=${(e) => setAlasan(e.target.value)} placeholder="mis. tidak terlihat di barisan, titip absen" required></textarea></label>
        <button class="btn danger block" type="submit" disabled=${alasan.trim().length < 3 || busyRow === tolak.logRow}><${Icon} n="x" /> Tolak absen</button>
      </form>
    <//>` : null}
    ${izinModal}`;
}

function QR({ text }) {
  const src = (() => {
    try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(5, 2); } catch { return ''; }
  })();
  return src ? html`<img class="qr" src=${src} alt="Kode QR aktivasi" />` : null;
}

function KodeModal({ kode, onClose }) {
  const share = kode.link ? `Aktivasi aplikasi BSDP Bujangan untuk ${kode.nama}${kode.kompi ? ' (pimpinan ' + kode.kompi + ')' : kode.pasi ? ' (' + kode.pasi + ')' : ''}.\nBuka tautan ini di HP Anda, lalu buat PIN 6 angka:\n${kode.link}\n\nKode: ${kode.kode} (berlaku sampai ${kode.berlakuHingga}). Jangan bagikan ke orang lain.` : '';
  return html`<${Modal} title=${'Aktivasi — ' + kode.nama} onClose=${onClose}>
    <div class="stack center">
      ${kode.kompi ? html`<div><span class="badge dark">PIMPINAN KOMPI ${kode.kompi}</span></div>` : kode.pasi ? html`<div><span class="badge dark">${kode.pasi.toUpperCase()} · HANYA MELIHAT</span></div>` : null}
      ${kode.link ? html`<${QR} text=${kode.link} /><div class="small muted">Minta ${kode.nama} memindai QR ini dengan kamera HP-nya.</div>` : html`<${Alert} t="warn">QR & tautan belum tersedia: buka <b>Pimpinan → Pengaturan → Pakai alamat aplikasi ini</b>. Sementara itu, gunakan menu <b>Aktivasi akun baru</b> dengan kode di bawah.<//>`}
      <div><div class="label">Kode aktivasi</div><div class="code-big">${kode.kode}</div><div class="small muted">NRP ${kode.nrp} · berlaku sampai ${kode.berlakuHingga} · sekali pakai</div></div>
      ${kode.link ? html`<div class="row" style=${{ justifyContent: 'center' }}>
        <button class="btn sm" onClick=${() => navigator.clipboard && navigator.clipboard.writeText(share).then(() => toast('Pesan aktivasi disalin'))}><${Icon} n="copy" s=${16} /> Salin pesan</button>
        <a class="btn sm" href=${'https://wa.me/?text=' + encodeURIComponent(share)} target="_blank" rel="noopener"><${Icon} n="chat" s=${16} /> Kirim WhatsApp</a>
      </div>` : null}
    </div>
  <//>`;
}

const PERAN_LABEL = { PIMPINAN: 'Pimpinan semua', DANKI: 'Pimpinan kompi', PASI: 'Pasi' };
function Akun({ semua }) {
  const d = useData('akunList');
  const [kode, setKode] = useState(null);
  const [busy, setBusy] = useState(null);
  const [q, setQ] = useState('');
  const [fk, setFk] = useState('');
  const [sub, setSub] = useState('anggota');
  const [tambah, setTambah] = useState(null);
  const [tambahPasi, setTambahPasi] = useState(null);
  const buat = async (a) => {
    if (a.akun === 'AKTIF' && !(await ask(`${a.nama} sudah aktif. Kode baru akan mengeluarkan akunnya dari semua HP dan PIN harus dibuat ulang.`, 'Ya, reset akun', true))) return;
    setBusy(a.nrp);
    try { setKode(await api('buatKode', { nrp: a.nrp })); d.reload(); } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  if (d.loading && !d.data) return html`<div class="card"><div class="card-b"><div class="skeleton"></div></div></div>`;
  if (d.error && !d.data) return html`<${Alert} t="crit">${d.error.message}<//>`;
  const A = d.data;
  const list = A.anggota.filter((a) => (!fk || a.kompi === fk) && (!q || (a.nama + a.nrp).toLowerCase().includes(q.toLowerCase())));
  const aktif = A.anggota.filter((a) => a.akun === 'AKTIF').length;
  return html`
    ${semua ? html`<div class="seg-tabs" style=${{ gridTemplateColumns: '1fr 1.4fr 0.8fr' }}><button class=${sub === 'anggota' ? 'on' : ''} onClick=${() => setSub('anggota')}>Anggota</button><button class=${sub === 'staf' ? 'on' : ''} onClick=${() => setSub('staf')}>Pimpinan kompi</button><button class=${sub === 'pasi' ? 'on' : ''} onClick=${() => setSub('pasi')}>Pasi</button></div>` : null}
    ${sub === 'staf' && semua
      ? html`<${StafKompi} data=${A} reload=${d.reload} setKode=${setKode} setTambah=${setTambah} />`
      : sub === 'pasi' && semua
      ? html`<${PasiSlots} data=${A} reload=${d.reload} setKode=${setKode} setTambah=${setTambahPasi} />`
      : html`
        <${Alert}>${aktif} dari ${A.anggota.length} anggota${semua ? '' : ' ' + (A.kompiList[0] || '')} sudah aktif. Berikan kode aktivasi secara pribadi — sebaiknya tatap muka dengan memindai QR.<//>
        ${semua ? html`<div class="mt"><${KompiChips} list=${A.kompiList} kompi=${fk} setKompi=${setFk} /></div>` : null}
        <input class="input mt" placeholder="Cari nama / NRP" value=${q} onInput=${(e) => setQ(e.target.value)} />
        <div class="card mt"><ul class="list">${list.map((a) => html`<li key=${a.nrp}>
          <div class="row between"><div class="grow"><div class="cell-main">${a.pangkat} ${a.nama}</div><div class="cell-sub">${a.nrp}${a.peleton ? ' · ' + a.peleton : ''}${a.loginTerakhir ? ' · masuk ' + a.loginTerakhir : ''}</div></div>
            <span class=${'badge ' + (PERAN_LABEL[a.peran] && a.akun !== 'DICABUT' ? 'dark' : a.akun === 'AKTIF' ? 'good' : a.akun === 'MENUNGGU AKTIVASI' ? 'warn' : '')}>${PERAN_LABEL[a.peran] && a.akun !== 'DICABUT' ? PERAN_LABEL[a.peran] : a.akun === 'BELUM ADA' || a.akun === 'DICABUT' ? 'Belum ada akun' : a.akun === 'MENUNGGU AKTIVASI' ? 'Menunggu' : 'Aktif'}</span></div>
          ${PERAN_LABEL[a.peran] && a.akun !== 'DICABUT' ? null : html`<button class="btn sm mt" disabled=${busy === a.nrp} onClick=${() => buat(a)}><${Icon} n="qr" s=${16} /> ${a.akun === 'AKTIF' ? 'Reset (HP hilang / lupa PIN)' : 'Buat kode aktivasi'}</button>`}
        </li>`)}</ul>${list.length ? null : html`<div class="empty">Tidak ada yang cocok.</div>`}</div>`}
    ${tambah ? html`<${TambahStaf} kompi=${tambah} onClose=${() => setTambah(null)} onDone=${(k) => { setTambah(null); setKode(k); d.reload(); }} />` : null}
    ${tambahPasi ? html`<${TambahPasi} slot=${tambahPasi} onClose=${() => setTambahPasi(null)} onDone=${(k) => { setTambahPasi(null); setKode(k); d.reload(); }} />` : null}
    ${kode ? html`<${KodeModal} kode=${kode} onClose=${() => setKode(null)} />` : null}`;
}

// Akun pimpinan kompi: maks 2 per kompi, dibuat & dicabut oleh pimpinan semua kompi
function StafKompi({ data, reload, setKode, setTambah }) {
  const [busy, setBusy] = useState(null);
  const staf = data.staf || [];
  const reset = async (x) => {
    if (!(await ask(`Buat kode baru untuk ${x.nama}? Akunnya keluar dari semua HP dan PIN harus dibuat ulang.`, 'Ya, buat kode baru', true))) return;
    setBusy(x.nrp);
    try { setKode(await api('buatKodeStaf', { nrp: x.nrp, kompi: x.kompi, nama: x.nama })); reload(); } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const cabut = async (x) => {
    if (!(await ask(`Cabut akses ${x.nama} sebagai pimpinan ${x.kompi}? Ia langsung keluar dari aplikasi.`, 'Ya, cabut akses', true))) return;
    setBusy(x.nrp);
    try { await api('cabutAkses', { nrp: x.nrp }); toast('Akses dicabut'); reload(); } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const pim = staf.filter((x) => x.peran === 'PIMPINAN');
  return html`
    <${Alert}>Setiap kompi boleh punya <b>${data.maxPerKompi} akun pimpinan</b> (mis. Danki dan wakilnya). Mereka hanya melihat dan mengurus anggota kompinya sendiri.<//>
    ${data.kompiList.map((k) => {
      const isi = staf.filter((x) => x.peran === 'DANKI' && x.kompi === k);
      return html`<div class="card mt" key=${k}><div class="card-h"><span class="label">${k}</span><span class=${'badge ' + (isi.length >= data.maxPerKompi ? 'good' : isi.length ? 'warn' : '')}>${isi.length}/${data.maxPerKompi}</span></div>
        <ul class="list">${isi.map((x) => html`<li key=${x.nrp}>
          <div class="row between"><div class="grow"><div class="cell-main">${x.nama}</div><div class="cell-sub">${x.nrp}${x.loginTerakhir ? ' · masuk ' + x.loginTerakhir : ''}</div></div><span class=${'badge ' + (x.status === 'AKTIF' ? 'good' : 'warn')}>${x.status === 'AKTIF' ? 'Aktif' : 'Menunggu'}</span></div>
          <div class="row mt"><button class="btn sm" disabled=${busy === x.nrp} onClick=${() => reset(x)}><${Icon} n="qr" s=${16} /> Kode baru</button><button class="btn sm danger" disabled=${busy === x.nrp} onClick=${() => cabut(x)}><${Icon} n="x" s=${16} /> Cabut akses</button></div>
        </li>`)}</ul>
        ${isi.length < data.maxPerKompi ? html`<div class="card-b"><button class="btn block" onClick=${() => setTambah(k)}><${Icon} n="user" /> Tambah pimpinan ${k}</button></div>` : null}
      </div>`;
    })}
    <div class="card mt"><div class="card-h"><span class="label">Pimpinan semua kompi</span><span class=${'badge ' + (pim.length >= (data.maxPimpinan || 3) ? 'good' : '')}>${pim.length}/${data.maxPimpinan || 3}</span></div>
      <ul class="list">${pim.map((x) => html`<li key=${x.nrp} class="row between"><span><span class="cell-main">${x.nama}</span> <span class="cell-sub">· ${x.nrp}</span></span><span class=${'badge ' + (x.status === 'AKTIF' ? 'good' : 'warn')}>${x.status === 'AKTIF' ? 'Aktif' : 'Menunggu'}</span></li>`)}</ul>
      <div class="card-b small muted">Maksimal ${data.maxPimpinan || 3} akun (Anda, Komandan, Wadan). Dibuat dan dicabut hanya dari spreadsheet: menu BSDP → 2. Buat kode aktivasi akun / Cabut akses akun.</div></div>`;
}

function TambahStaf({ kompi, onClose, onDone }) {
  const [f, setF] = useState({ nrp: '', nama: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try { onDone(await api('buatKodeStaf', { nrp: f.nrp.trim(), nama: f.nama.trim(), kompi })); }
    catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title=${'Tambah pimpinan ' + kompi} onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <label class="field"><span>NRP</span><input class="input" inputmode="numeric" value=${f.nrp} onInput=${(e) => setF({ ...f, nrp: e.target.value })} required /></label>
      <label class="field"><span>Pangkat & nama</span><input class="input" value=${f.nama} onInput=${(e) => setF({ ...f, nama: e.target.value })} maxlength="60" placeholder="mis. Lettu Czi Andika Pratama" /></label>
      <div class="hint">Bila NRP ada di Biodata, nama diambil otomatis dari sana.</div>
      <${Alert}>Akun ini hanya bisa melihat absensi, izin, keterangan, dan keberadaan anggota <b>${kompi}</b>.<//>
      <button class="btn primary block" type="submit" disabled=${busy || f.nrp.trim().length < 4}>${busy ? html`<${Spinner} />` : html`<${Icon} n="qr" />`} Buat kode aktivasi</button>
    </form>
  <//>`;
}

// Akun Pasi: satu per jabatan, hanya melihat semua kompi (tanpa verifikasi, persetujuan, atau pengaturan)
function PasiSlots({ data, reload, setKode, setTambah }) {
  const [busy, setBusy] = useState(null);
  const slots = data.pasi || [];
  const reset = async (x) => {
    if (!(await ask(`Buat kode baru untuk ${x.akun.nama}? Akunnya keluar dari semua HP dan PIN harus dibuat ulang.`, 'Ya, buat kode baru', true))) return;
    setBusy(x.slot);
    try { setKode(await api('buatKodePasi', { nrp: x.akun.nrp, nama: x.akun.nama, slot: x.slot })); reload(); } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const cabut = async (x) => {
    if (!(await ask(`Cabut akses ${x.akun.nama} sebagai ${x.slot}? Ia langsung keluar dari aplikasi.`, 'Ya, cabut akses', true))) return;
    setBusy(x.slot);
    try { await api('cabutAkses', { nrp: x.akun.nrp }); toast('Akses dicabut'); reload(); } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const isi = slots.filter((x) => x.akun).length;
  return html`
    <${Alert}><b>Akun Pasi hanya melihat</b> rekap absensi, izin (beserta foto), dan keberadaan anggota <b>semua kompi</b>. Pasi tidak bisa memverifikasi absen, menyetujui izin, membuat kode, atau mengubah pengaturan.<//>
    <div class="card mt"><div class="card-h"><span class="label">Slot Pasi</span><span class=${'badge ' + (isi === slots.length ? 'good' : isi ? 'warn' : '')}>${isi}/${slots.length}</span></div>
      <ul class="list">${slots.map((x) => html`<li key=${x.slot}>
        <div class="row between"><div class="grow"><div class="cell-main">${x.slot}</div><div class="cell-sub">${x.akun ? x.akun.nama + ' · ' + x.akun.nrp + (x.akun.loginTerakhir ? ' · masuk ' + x.akun.loginTerakhir : '') : 'Belum diisi'}</div></div>
          ${x.akun ? html`<span class=${'badge ' + (x.akun.status === 'AKTIF' ? 'good' : 'warn')}>${x.akun.status === 'AKTIF' ? 'Aktif' : 'Menunggu'}</span>` : html`<span class="badge">Kosong</span>`}</div>
        <div class="row mt">${x.akun
          ? html`<button class="btn sm" disabled=${busy === x.slot} onClick=${() => reset(x)}><${Icon} n="qr" s=${16} /> Kode baru</button><button class="btn sm danger" disabled=${busy === x.slot} onClick=${() => cabut(x)}><${Icon} n="x" s=${16} /> Cabut akses</button>`
          : html`<button class="btn sm" onClick=${() => setTambah(x.slot)}><${Icon} n="user" s=${16} /> Tambah ${x.slot}</button>`}</div>
      </li>`)}</ul></div>`;
}

function TambahPasi({ slot, onClose, onDone }) {
  const [f, setF] = useState({ nrp: '', nama: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const kirim = async (e) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try { onDone(await api('buatKodePasi', { nrp: f.nrp.trim(), nama: f.nama.trim(), slot })); }
    catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title=${'Tambah ' + slot} onClose=${onClose}>
    <form class="stack" onSubmit=${kirim}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <label class="field"><span>NRP</span><input class="input" inputmode="numeric" value=${f.nrp} onInput=${(e) => setF({ ...f, nrp: e.target.value })} required /></label>
      <label class="field"><span>Pangkat & nama</span><input class="input" value=${f.nama} onInput=${(e) => setF({ ...f, nama: e.target.value })} maxlength="60" placeholder="mis. Kapten Czi Budi Santoso" /></label>
      <div class="hint">Bila NRP ada di Biodata, nama diambil otomatis dari sana.</div>
      <${Alert}>Akun ini <b>hanya melihat</b> data semua kompi, tanpa wewenang mengubah atau menyetujui.<//>
      <button class="btn primary block" type="submit" disabled=${busy || f.nrp.trim().length < 4}>${busy ? html`<${Spinner} />` : html`<${Icon} n="qr" />`} Buat kode aktivasi</button>
    </form>
  <//>`;
}

function Setelan() {
  const d = useData('setelan');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(null);
  const [nama, setNama] = useState('');
  const [kat, setKat] = useState('');
  const [jd, setJd] = useState('');
  const [lib, setLib] = useState('');
  const [apl, setApl] = useState(['Malam']);
  useEffect(() => {
    if (!d.data) return;
    const s = d.data.setelan;
    const hm = (m) => (m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
    setF({ jam_pagi: hm(s.jadwal.Pagi), jam_siang: hm(s.jadwal.Siang), jam_malam: hm(s.jadwal.Malam), radius_m: s.radius, radius_asrama_m: s.radiusAsrama, akurasi_maks_m: s.akurasiMaks, buka_menit_sebelum: s.buka, tutup_menit_sesudah: s.tutup, toleransi_menit: s.toleransi, batas_kembali_default: hm(s.batasDefault) });
    setNama(s.titikNama || '');
    setKat((s.kategoriIzin || []).join('\n'));
    setJd((s.jenisDinas || []).join('\n'));
    setLib(Object.keys(s.libur || {}).sort().map((k) => k + ' ' + s.libur[k]).join('\n'));
    setApl(s.apelLibur || ['Malam']);
  }, [d.data]);
  if (!f) return html`<div class="card"><div class="card-b"><div class="skeleton"></div></div></div>`;
  const s = d.data.setelan;
  const titik = async () => {
    if (!(await ask('Jadikan posisi Anda sekarang sebagai titik apel? Lakukan ini sambil berdiri di tengah lapangan apel.', 'Ya, pakai lokasi ini'))) return;
    setBusy('titik');
    try { const pos = await getPosition(); await api('setTitik', { ...pos, nama }); toast('Titik apel diperbarui'); d.reload(); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const simpan = async () => {
    setBusy('simpan');
    try { await api('simpanSetelan', { data: f }); toast('Pengaturan tersimpan'); d.reload(); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const bulanBaru = async () => {
    if (!(await ask('Arsipkan tab Absensi bulan lalu (disalin sebagai tab arsip) lalu kosongkan untuk bulan ini?', 'Ya, mulai bulan baru'))) return;
    try { const r = await api('mulaiBulanBaru'); toast('Arsip dibuat: ' + r.arsip); d.reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const appHere = location.href.replace(/[#?].*$/, '').replace(/index\.html$/, '');
  const pasangUrl = async () => {
    setBusy('url');
    try { await api('simpanSetelan', { data: { app_url: appHere } }); toast('Alamat aplikasi tersimpan'); d.reload(); }
    catch (e) { toast(e.message, 'err'); }
    finally { setBusy(null); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const F = (k, label, type = 'number') => html`<label class="field"><span>${label}</span><input class="input" type=${type} value=${f[k]} onInput=${set(k)} /></label>`;
  return html`
    <div class="card"><div class="card-h"><span class="label">Titik apel</span>${s.lat != null ? html`<span class="badge good">Sudah diatur</span>` : html`<span class="badge crit">Belum diatur</span>`}</div>
      <div class="card-b small">${s.lat != null ? html`Titik utama: <b>${s.titikNama}</b> · <a href=${'https://maps.google.com/?q=' + s.lat + ',' + s.lon} target="_blank" rel="noopener">lihat di peta</a>. ` : ''}Daftar titik dan pilihan titik per apel diatur di tab <b>Titik</b>.</div></div>
    <div class="card"><div class="card-h"><span class="label">Alamat aplikasi</span>${s.appUrl ? html`<span class="badge good">Sudah diatur</span>` : html`<span class="badge crit">Belum diatur</span>`}</div>
      <div class="card-b stack">
        <div class="small">${s.appUrl ? html`Tautan & QR aktivasi memakai <b style=${{ wordBreak: 'break-all' }}>${s.appUrl}</b>` : 'Tautan & QR aktivasi belum bisa dibuat sampai alamat aplikasi diatur.'}</div>
        ${s.appUrl !== appHere && /^https:/.test(appHere) ? html`<button class="btn block" disabled=${busy === 'url'} onClick=${pasangUrl}><${Icon} n="share" /> Pakai alamat aplikasi ini</button>` : null}
      </div></div>
    <div class="card"><div class="card-h"><span class="label">Jadwal & aturan</span></div><div class="card-b stack">
      <div class="label">Jam apel</div>
      <div class="grid3">${F('jam_pagi', 'Pagi', 'time')}${F('jam_siang', 'Siang', 'time')}${F('jam_malam', 'Malam', 'time')}</div>
      <div class="label mt">Jendela absen (menit)</div>
      <div class="grid3">${F('buka_menit_sebelum', 'Buka')}${F('toleransi_menit', 'Toleransi')}${F('tutup_menit_sesudah', 'Tutup')}</div>
      <div class="hint">Buka X menit sebelum jam apel · lewat toleransi = Terlambat · ditutup X menit sesudah jam apel.</div>
      <div class="label mt">Jarak (meter)</div>
      <div class="grid3">${F('radius_m', 'Area apel')}${F('radius_asrama_m', 'Area asrama')}${F('akurasi_maks_m', 'Akurasi GPS')}</div>
      <div class="hint">Area asrama dipakai untuk lapor kembali. Akurasi GPS = batas terburuk yang diterima.</div>
      ${F('batas_kembali_default', 'Batas kembali pesiar bawaan', 'time')}
      <button class="btn primary block" disabled=${busy === 'simpan'} onClick=${simpan}>${busy === 'simpan' ? html`<${Spinner} />` : null} Simpan pengaturan</button>
    </div></div>
    <div class="card"><div class="card-h"><span class="label">Jenis izin</span><span class="badge">${kat.split('\n').filter((x) => x.trim()).length} jenis</span></div><div class="card-b stack">
      <label class="field"><span>Satu jenis per baris</span><textarea class="input" rows="8" value=${kat} onInput=${(e) => setKat(e.target.value)}></textarea></label>
      <div class="hint">Muncul sebagai pilihan saat anggota mengajukan izin. Izin lama tidak berubah. Jenis yang memuat kata "dinas dalam" otomatis pindah ke menu Dinas dalam.</div>
      <button class="btn primary block" disabled=${busy === 'kat'} onClick=${async () => { setBusy('kat'); try { await api('simpanSetelan', { data: { kategori_izin: kat } }); toast('Jenis izin tersimpan'); d.reload(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(null); } }}>Simpan jenis izin</button>
    </div></div>
    <div class="card"><div class="card-h"><span class="label">Jenis dinas dalam</span><span class="badge dd">${jd.split('\n').filter((x) => x.trim()).length} jenis · kode DD</span></div><div class="card-b stack">
      <label class="field"><span>Satu jenis per baris</span><textarea class="input" rows="5" value=${jd} onInput=${(e) => setJd(e.target.value)}></textarea></label>
      <div class="hint">Dilaporkan anggota lewat tombol Dinas dalam: langsung tercatat DD, tanpa foto dan tanpa persetujuan.</div>
      <button class="btn primary block" disabled=${busy === 'jd'} onClick=${async () => { setBusy('jd'); try { await api('simpanSetelan', { data: { jenis_dinas: jd } }); toast('Jenis dinas dalam tersimpan'); d.reload(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(null); } }}>Simpan jenis dinas dalam</button>
    </div></div>
    <div class="card"><div class="card-h"><span class="label">Hari Minggu & libur nasional</span><span class="badge">${lib.split('\n').filter((x) => x.trim()).length} tanggal</span></div><div class="card-b stack">
      <div class="field"><span>Apel yang tetap dilaksanakan</span>
        <div class="row" style=${{ gap: '14px' }}>${APEL3.map((a) => html`<label key=${a} class="check-row"><input type="checkbox" checked=${apl.includes(a)} onChange=${(e) => setApl(e.target.checked ? APEL3.filter((x) => x === a || apl.includes(x)) : apl.filter((x) => x !== a))} /> ${a}</label>`)}</div></div>
      <label class="field"><span>Tanggal libur nasional (satu per baris: YYYY-MM-DD Nama)</span><textarea class="input mono" rows="8" value=${lib} onInput=${(e) => setLib(e.target.value)}></textarea></label>
      <div class="hint">Hari Minggu otomatis libur. Pada hari libur, apel yang tidak dicentang tidak dibuka, tidak masuk daftar belum absen, dan dilewati saat izin atau dinas dalam diterapkan. Cuti bersama tidak termasuk; tambahkan bila satuan juga meniadakan apel.</div>
      <button class="btn primary block" disabled=${busy === 'lib'} onClick=${async () => { setBusy('lib'); try { await api('simpanSetelan', { data: { hari_libur: lib, apel_hari_libur: apl.join(', ') } }); toast('Hari libur tersimpan'); d.reload(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(null); } }}>Simpan hari libur</button>
    </div></div>
    <div class="card"><div class="card-b stack">
      <div class="small muted">Bulan Absensi di spreadsheet: <b>${d.data.bulanAbsensi || '–'}</b>. Pergantian bulan juga berjalan otomatis saat absen pertama di bulan baru.</div>
      <button class="btn block" onClick=${bulanBaru}><${Icon} n="calendar" /> Mulai bulan baru sekarang</button>
    </div></div>`;
}

// ---------------- Profil ----------------
// Pangkat & korps TNI AD untuk saran isian (boleh diketik bebas)
const PANGKAT = ['Prada', 'Pratu', 'Praka', 'Kopda', 'Koptu', 'Kopka', 'Serda', 'Sertu', 'Serka', 'Serma', 'Pelda', 'Peltu', 'Letda', 'Lettu', 'Kapten', 'Mayor', 'Letkol', 'Kolonel', 'Brigjen', 'Mayjen', 'Letjen', 'Jenderal'];
const KORPS = ['Inf', 'Kav', 'Arm', 'Arh', 'Czi', 'Chb', 'Cpl', 'Cpm', 'Cba', 'Ckm', 'Cku', 'Ctp', 'Caj', 'Chk', 'Cpn'];
// "Kapten Czi Budi Santoso" → { pangkat: 'Kapten', korps: 'Czi', nama: 'Budi Santoso' }
function pecahNama(s) {
  const w = String(s || '').trim().split(/\s+/).filter(Boolean);
  const cari = (list, x) => list.find((p) => p.toLowerCase() === String(x || '').toLowerCase());
  const pangkat = cari(PANGKAT, w[0]) || '';
  if (pangkat) w.shift();
  const korps = pangkat ? cari(KORPS, w[0]) || '' : '';
  if (korps) w.shift();
  return { pangkat, korps, nama: w.join(' ') };
}

function DataDiriForm({ me, onClose, onSaved }) {
  const d = me.dataDiri || {};
  const [f, setF] = useState(() => (d.pangkat || d.korps ? { pangkat: d.pangkat, korps: d.korps, nama: d.nama, jabatan: d.jabatan || '' } : { ...pecahNama(d.nama || me.nama), jabatan: d.jabatan || '' }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const tampil = [f.pangkat, f.korps, f.nama].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
  const simpan = async (e) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try { onSaved(await api('ubahDataDiri', { pangkat: f.pangkat.trim(), korps: f.korps.trim(), nama: f.nama.trim(), jabatan: f.jabatan.trim() })); }
    catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };
  return html`<${Modal} title="Ubah data saya" onClose=${onClose}>
    <form class="stack" onSubmit=${simpan}>
      ${err ? html`<${Alert} t="crit">${err}<//>` : null}
      <div class="grid2">
        <label class="field"><span>Pangkat</span><input class="input" list="dl-pangkat" value=${f.pangkat} onInput=${set('pangkat')} maxlength="20" placeholder="mis. Kapten" /></label>
        <label class="field"><span>Korps</span><input class="input" list="dl-korps" value=${f.korps} onInput=${set('korps')} maxlength="20" placeholder="mis. Czi" /></label>
      </div>
      <datalist id="dl-pangkat">${PANGKAT.map((p) => html`<option key=${p} value=${p} />`)}</datalist>
      <datalist id="dl-korps">${KORPS.map((p) => html`<option key=${p} value=${p} />`)}</datalist>
      <label class="field"><span>Nama (tanpa pangkat)</span><input class="input" value=${f.nama} onInput=${set('nama')} maxlength="60" required /></label>
      <label class="field"><span>Jabatan</span><input class="input" value=${f.jabatan} onInput=${set('jabatan')} maxlength="60" placeholder="mis. Danyon, Pasi Ops, Danki A" /></label>
      <div class="hint">Tampil sebagai: <b>${tampil || '–'}</b> — di kartu, daftar akun, dan catatan verifikasi.</div>
      <button class="btn primary block" type="submit" disabled=${busy || f.nama.trim().length < 2}>${busy ? html`<${Spinner} />` : html`<${Icon} n="check" />`} Simpan data diri</button>
    </form>
  <//>`;
}

function Profil({ me, onLogout, reloadMe }) {
  const [f, setF] = useState({ lama: '', baru: '', ulang: '' });
  const [busy, setBusy] = useState(false);
  const [ubah, setUbah] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 6) });
  const ganti = async (e) => {
    e.preventDefault();
    if (f.baru !== f.ulang) return toast('Ulangi PIN tidak sama', 'err');
    setBusy(true);
    try { await api('gantiPin', { pinLama: f.lama, pinBaru: f.baru }); toast('PIN diganti'); setF({ lama: '', baru: '', ulang: '' }); }
    catch (ex) { toast(ex.message, 'err'); }
    finally { setBusy(false); }
  };
  const b = me && me.bio;
  const dd = me && me.dataDiri;
  const baris = dd
    ? [['Nama', me.nama], ['NRP', me.nrp], ['Pangkat / korps', [dd.pangkat, dd.korps].filter(Boolean).join(' ')], ['Jabatan', dd.jabatan], ['Peran', me.peran === 'PIMPINAN' ? 'Pimpinan semua kompi' : me.peran === 'DANKI' ? 'Pimpinan ' + me.kompi : me.peran === 'PASI' ? 'Pasi · hanya melihat' : 'Anggota']]
    : [['Nama', me && me.nama], ['NRP', me && me.nrp], ['Pangkat / korps', b && [b.pangkat, b.korps].filter(Boolean).join(' ')], ['Jabatan', b && b.jabatan], ['Kompi / peleton', b && (b.peleton || b.kompi)], ['Kamar', b && b.kamar]];
  return html`
    <div class="card"><div class="card-h"><span class="label">Data saya</span></div><ul class="list">
      ${baris.map(([k, v]) => html`<li key=${k} class="row between"><span class="muted">${k}</span><b>${v || '–'}</b></li>`)}
    </ul>${dd
      ? html`<div class="card-b"><button class="btn block" onClick=${() => setUbah(true)}><${Icon} n="user" /> Ubah data saya</button></div>`
      : html`<div class="card-b small muted">Data diri diambil dari Biodata di spreadsheet. Laporkan ke pimpinan bila ada yang salah.</div>`}</div>
    ${ubah ? html`<${DataDiriForm} me=${me} onClose=${() => setUbah(false)} onSaved=${() => { setUbah(false); toast('Data diri tersimpan'); reloadMe(); }} />` : null}
    <${PasangApp} mb="12px" />
    <div class="card"><div class="card-h"><span class="label">Ganti PIN</span></div><form class="card-b stack" onSubmit=${ganti}>
      <label class="field"><span>PIN lama</span><input class="input pin" type="password" inputmode="numeric" value=${f.lama} onInput=${set('lama')} /></label>
      <label class="field"><span>PIN baru</span><input class="input pin" type="password" inputmode="numeric" value=${f.baru} onInput=${set('baru')} /></label>
      <label class="field"><span>Ulangi PIN baru</span><input class="input pin" type="password" inputmode="numeric" value=${f.ulang} onInput=${set('ulang')} /></label>
      <button class="btn primary block" disabled=${busy || f.baru.length !== 6 || f.lama.length !== 6}>${busy ? html`<${Spinner} />` : null} Simpan PIN baru</button>
    </form></div>
    <button class="btn danger block" onClick=${onLogout}><${Icon} n="logout" /> Keluar dari aplikasi</button>
    <p class="small muted center mt-lg">BSDP Bujangan v${VERSION} · ${isDemo() ? 'mode demo' : 'tersambung ke spreadsheet'}</p>`;
}

// ---------------- Aplikasi ----------------
function App() {
  const [token, setToken] = useState(LS.get('token'));
  const [tab, setTab] = useState('beranda');
  const [me, setMe] = useState(null);
  const [meErr, setMeErr] = useState(null);
  onExpired = () => { LS.set('token', null); setToken(null); setMe(null); };
  const loadMe = useCallback(async () => {
    try { setMe(await api('beranda')); setMeErr(null); } catch (e) { setMeErr(e.message); }
  }, []);
  useEffect(() => { if (token) loadMe(); }, [token]);
  useEffect(() => {
    const v = () => document.visibilityState === 'visible' && token && loadMe();
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [token]);
  const logout = async () => {
    try { await api('logout'); } catch { /* abaikan */ }
    LS.set('token', null); setToken(null); setMe(null); setTab('beranda');
  };
  if (!token) return html`<${Auth} onIn=${() => setToken(LS.get('token'))} /><${Toasts} />`;
  const pimpinan = me && (me.peran === 'PIMPINAN' || me.peran === 'DANKI' || me.peran === 'PASI');
  const tabs = [['beranda', 'Beranda', 'home'], ['riwayat', 'Riwayat', 'history'], ...(pimpinan ? [['pimpinan', menuPantau(me.peran), me.peran === 'PASI' ? 'chart' : 'shield']] : []), ['profil', 'Profil', 'user']];
  return html`
    <header class="top"><${Mark} /><div><div class="t1">BSDP BUJANGAN</div><div class="t2">${me ? me.nama : 'Memuat…'}</div></div><span class="sp"></span>
      <button class="icon-btn" aria-label="Muat ulang" onClick=${loadMe}><${Icon} n="refresh" /></button></header>
    ${isDemo() ? html`<div class="demo-band">MODE DEMO — DATA FIKTIF</div>` : null}
    <main class="main">
      ${meErr && !me ? html`<${Alert} t="crit">${meErr} <button class="btn sm" onClick=${loadMe}>Coba lagi</button><//>` : null}
      ${tab === 'beranda' ? html`<${Beranda} me=${me} reloadMe=${loadMe} />` : null}
      ${tab === 'riwayat' ? html`<${Riwayat} />` : null}
      ${tab === 'pimpinan' && pimpinan ? html`<${Pimpinan} me=${me} />` : null}
      ${tab === 'profil' ? html`<${Profil} me=${me} onLogout=${logout} reloadMe=${loadMe} />` : null}
    </main>
    <nav class="nav" aria-label="Navigasi">${tabs.map(([k, l, i]) => html`<button key=${k} class=${tab === k ? 'on' : ''} onClick=${() => { setTab(k); window.scrollTo(0, 0); }}><${Icon} n=${i} s=${22} />${l}</button>`)}</nav>
    <${Toasts} /><${Asker} />`;
}

render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
