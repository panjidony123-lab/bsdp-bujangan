// Mode demo: meniru API Apps Script di dalam browser dengan data fiktif.
// Aktif otomatis bila aplikasi belum diberi alamat API (config.js / tautan aktivasi).
export const DEMO_TITIK = { lat: -6.9175, lon: 107.6191 }; // titik contoh (bukan lokasi satuan)
const ZONA = 'Asia/Jayapura';

const APEL = ['Pagi', 'Siang', 'Malam'];
const CODES = ['H', 'T', 'TH', 'I', 'S', 'C', 'DL', 'DD', 'D'];
const ARTI = { H: 'Hadir', T: 'Terlambat', TH: 'Tanpa keterangan', I: 'Izin', S: 'Sakit', C: 'Cuti', DL: 'Dinas / tugas luar', DD: 'Dinas dalam', D: 'Dispensasi' };
const PIN = '482913';
const PIMPINAN = { nrp: '99990001', nama: 'Mayor Czi Komandan (demo)' };
const KOMPI_LIST = ['Ki A', 'Ki B', 'Ki C'];
const SEMUA = 'Semua kompi';
// Titik apel contoh (demo): baris pertama = titik utama
const TITIK = [
  { nama: 'Lapangan Batalyon', lat: DEMO_TITIK.lat, lon: DEMO_TITIK.lon, radius: null, ket: '' },
  { nama: 'Aula Batalyon', lat: DEMO_TITIK.lat - 0.0021, lon: DEMO_TITIK.lon + 0.0012, radius: 40, ket: 'apel malam / hujan' },
  { nama: 'Lapangan Ki A', lat: DEMO_TITIK.lat + 0.0016, lon: DEMO_TITIK.lon - 0.0009, radius: null, ket: '' },
];
const TAKTIF = { [SEMUA]: { Pagi: 'Lapangan Batalyon', Siang: '', Malam: 'Aula Batalyon', oleh: 'Mayor Czi Komandan (demo)' }, 'Ki A': { Pagi: 'Lapangan Ki A', Siang: '', Malam: '', oleh: 'Lettu Czi Andika Pratama' } };
const STAF = [
  { nrp: '99990002', nama: 'Lettu Czi Andika Pratama', peran: 'DANKI', kompi: 'Ki A', status: 'AKTIF' },
  { nrp: '99990003', nama: 'Kapten Czi Bima Saputro', peran: 'DANKI', kompi: 'Ki B', status: 'MENUNGGU AKTIVASI' },
];
// Pasi: hanya melihat semua kompi, satu akun per jabatan
const PASI_SLOT = ['Pasi Intel', 'Pasiops', 'Pasipers', 'Pasilog'];
const PASI = [{ nrp: '99990004', nama: 'Kapten Czi Budi Santoso', slot: 'Pasi Intel', status: 'AKTIF' }];
const ANGGOTA = [
  ['31190101', 'Andi Saputra', 'Prada', 'Inf', 'Ta Ton 1', 'Ki A', 'A-01', '081234500101'],
  ['31190102', 'Bayu Pratama', 'Prada', 'Inf', 'Ta Ton 1', 'Ki A', 'A-01', '081234500102'],
  ['31180233', 'Cahyo Nugroho', 'Pratu', 'Inf', 'Ta Ton 2', 'Ki B', 'A-02', '081234500233'],
  ['31180234', 'Dimas Hidayat', 'Pratu', 'Inf', 'Ta Ton 2', 'Ki B', 'A-02', '081234500234'],
  ['31170315', 'Eko Santoso', 'Praka', 'Inf', 'Ta Ton 3', 'Ki C', 'A-03', '081234500315'],
  ['31170316', 'Fajar Kurniawan', 'Praka', 'Inf', 'Ta Ton 3', 'Ki C', 'A-03', '081234500316'],
  ['31200417', 'Gilang Ramadhan', 'Prada', 'Inf', 'Ta Ton 1', 'Ki A', 'B-01', '081234500417'],
  ['31160418', 'Hendra Siregar', 'Kopda', 'Inf', 'Danru 2', 'Ki B', 'B-01', '081234500418'],
  ['31200519', 'Imam Wibowo', 'Prada', 'Inf', 'Ta Ton 2', 'Ki B', 'B-02', '081234500519'],
  ['31190520', 'Joko Purnomo', 'Prada', 'Inf', 'Ta Ton 3', 'Ki C', 'B-02', '081234500520'],
  ['31180621', 'Kurnia Gunawan', 'Pratu', 'Inf', 'Ta Ton 1', 'Ki A', 'B-03', '081234500621'],
  ['31170622', 'Lukman Harahap', 'Praka', 'Inf', 'Ta Ton 3', 'Ki C', 'B-03', '081234500622'],
].map(([nrp, nama, pangkat, korps, jabatan, kompi, kamar, hp]) => ({ nrp, nama, pangkat, korps, jabatan, kompi, kamar, hp }));

const st = {
  appUrl: '', titikNama: 'Lapangan Apel Batalyon', lat: DEMO_TITIK.lat, lon: DEMO_TITIK.lon,
  radius: 100, radiusAsrama: 300, akurasiMaks: 100, jadwal: { Pagi: 420, Siang: 780, Malam: 1140 },
  buka: 30, tutup: 90, toleransi: 10, batasDefault: 1290,
  kategoriIzin: ['Sakit', 'Izin berobat', 'Izin antar anak sekolah', 'Izin antar istri', 'Izin ke pelabuhan', 'Izin ke bandara', 'Izin acara keluarga', 'Izin ambil paket', 'Izin beli makan', 'Izin dalam perjalanan', 'Izin terjebak hujan', 'Izin kedukaan', 'Izin belanja', 'Cuti', 'Izin luar biasa'],
  jenisDinas: ['Persiapan naik dinas dalam', 'Dinas dalam', 'Piket', 'Dinas dalam jaga gudang munisi', 'Istirahat dinas dalam'],
  libur: { '2026-12-25': 'Natal', '2027-01-01': 'Tahun Baru Masehi' },
  apelLibur: ['Malam'],
};

const pad = (n) => String(n).padStart(2, '0');
const hm = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const parseHM = (v) => { const x = String(v || '').replace('.', ':').match(/^(\d{1,2}):(\d{2})/); return x && +x[1] < 24 && +x[2] < 60 ? +x[1] * 60 + +x[2] : null; };
function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const ymd = `${p.year}-${p.month}-${p.day}`;
  return { ymd, ym: ymd.slice(0, 7), day: +p.day, minutes: +p.hour * 60 + +p.minute, hm: `${p.hour}:${p.minute}`, dmy: `${p.day}/${p.month}/${p.year}` };
}
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const dist = (a, b, c, d) => { const r = Math.PI / 180; const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return Math.round(2 * 6371008.8 * Math.asin(Math.sqrt(x))); };
const maps = (lat, lon) => `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`;

// Apel berjalan. Di mode demo absen selalu dibuka (apel terdekat dengan jam sekarang) agar alurnya bisa dicoba kapan saja.
function apelNow(n) {
  for (let k = 0; k < 3; k++) { const j = st.jadwal[APEL[k]]; if (n.minutes >= j - st.buka && n.minutes <= j + st.tutup) return { k, nama: APEL[k], jam: j }; }
  const k = n.minutes < 600 ? 0 : n.minutes < 990 ? 1 : 2;
  return { k, nama: APEL[k], jam: st.jadwal[APEL[k]], paksa: true };
}

// ---------- izin ----------
const addDays = (ymd, k) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10); };
const parseSlot = (v) => { const m = /^(\d{4}-\d{2}-\d{2}) (Pagi|Siang|Malam)$/.exec(v || ''); return m ? { ymd: m[1], k: APEL.indexOf(m[2]) } : null; };
const cmpSlot = (a, b) => (a.ymd < b.ymd ? -1 : a.ymd > b.ymd ? 1 : a.k - b.k);
const slotsBetween = (a, b) => { const out = []; let c = { ...a }; while (cmpSlot(c, b) <= 0 && out.length < 400) { out.push(c); c = c.k < 2 ? { ymd: c.ymd, k: c.k + 1 } : { ymd: addDays(c.ymd, 1), k: 0 }; } return out; };
const izin = [];
let izinSeq = 1;
function izinBaru(m, kategori, keterangan, mulai, sampai, status, extra = {}) {
  const a = parseSlot(mulai), b = parseSlot(sampai);
  const r = { id: `IZ-DEMO-${izinSeq++}`, diajukan: `${n0.ymd} ${hm(Math.max(0, n0.minutes - 40 + izinSeq * 3))}:00`, nrp: m.nrp, nama: m.nama, pangkat: m.pangkat, kategori, keterangan, mulai, sampai, jumlah: String(slotsBetween(a, b).length), keluar: 'Ya', lokasi: maps(DEMO_TITIK.lat + 0.01, DEMO_TITIK.lon + 0.02), jarak: '2480', status, oleh: '', waktuPutus: '', catatan: '', diterapkan: '', adaFoto: true, foto: null, ...extra };
  izin.push(r);
  return r;
}
function terapkan(r) {
  let n = 0;
  const kode = /\bcuti\b/i.test(r.kategori || '') ? 'C' : /^\s*sakit\b/i.test(r.kategori || '') ? 'S' : 'I';
  slotsBetween(parseSlot(r.mulai), parseSlot(r.sampai)).forEach((sl) => {
    if (sl.ymd.slice(0, 7) !== now().ym) return;
    const g = grid[r.nrp]; if (!g) return;
    const cur = g[+sl.ymd.slice(8) - 1][sl.k];
    if (!cur || cur === 'TH') { g[+sl.ymd.slice(8) - 1][sl.k] = kode; n++; }
  });
  return `${n} apel diisi ${kode}`;
}
// ---------- dinas dalam (DD: langsung tercatat) ----------
const dinas = [];
let dinasSeq = 1;
function terapkanDinas(r) {
  let n = 0, skip = 0, luar = 0;
  slotsBetween(parseSlot(r.mulai), parseSlot(r.sampai)).forEach((sl) => {
    if (sl.ymd.slice(0, 7) !== now().ym) { luar++; return; }
    const g = grid[r.nrp]; if (!g) return;
    const cur = g[+sl.ymd.slice(8) - 1][sl.k];
    if (!cur || cur === 'TH') { g[+sl.ymd.slice(8) - 1][sl.k] = 'DD'; n++; } else skip++;
  });
  return `${n} apel diisi DD` + (skip ? `, ${skip} sudah terisi` : '') + (luar ? `, ${luar} di bulan lain` : '');
}
function dinasBaru(m, jenis, keterangan, mulai, sampai) {
  const r = { id: `DD-DEMO-${dinasSeq++}`, dilaporkan: `${now().ymd} ${now().hm}:00`, nrp: m.nrp, nama: m.nama, pangkat: m.pangkat, jenis, keterangan, mulai, sampai, jumlah: slotsBetween(parseSlot(mulai), parseSlot(sampai)).length, status: 'TERCATAT', diterapkan: '', dibatalkanOleh: '', waktuBatal: '', alasanBatal: '' };
  r.diterapkan = terapkanDinas(r);
  dinas.push(r);
  return r;
}
// ---------- dinas luar (DL: berjalan sampai diakhiri) ----------
const dinasLuar = [];
let dlSeq = 1;
const akhirBulan = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };
function terapkanDL(r) {
  const n = now(), g = grid[r.nrp]; let c = 0;
  if (!g) return '0 apel diisi DL';
  const ujung = r.sampai ? parseSlot(r.sampai) : { ymd: akhirBulan(n.ym), k: 2 };
  slotsBetween(parseSlot(r.mulai), ujung).forEach((sl) => {
    if (sl.ymd.slice(0, 7) !== n.ym) return;
    const cur = g[+sl.ymd.slice(8) - 1][sl.k];
    if (!cur || cur === 'TH') { g[+sl.ymd.slice(8) - 1][sl.k] = 'DL'; c++; }
  });
  return `${c} apel diisi DL (berlanjut otomatis sampai diakhiri)`;
}
function kosongkanDL(r, setelah) {
  const n = now(), g = grid[r.nrp]; let c = 0;
  if (!g) return 0;
  slotsBetween(parseSlot(r.mulai), { ymd: akhirBulan(n.ym), k: 2 }).forEach((sl) => {
    if (sl.ymd.slice(0, 7) !== n.ym || (setelah && cmpSlot(sl, setelah) <= 0)) return;
    if (g[+sl.ymd.slice(8) - 1][sl.k] === 'DL') { g[+sl.ymd.slice(8) - 1][sl.k] = ''; c++; }
  });
  return c;
}
const dlOut = (r) => ({ ...r, hari: r.status === 'BERJALAN' ? Math.max(1, Math.round((Date.parse(now().ymd) - Date.parse(r.mulai.slice(0, 10))) / 864e5) + 1) : '' });
function fotoContoh(r) {
  const c = document.createElement('canvas'); c.width = 960; c.height = 720;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 720); gr.addColorStop(0, '#8fa7bf'); gr.addColorStop(0.6, '#cfd9e2'); gr.addColorStop(0.61, '#5f7346'); gr.addColorStop(1, '#33401f');
  g.fillStyle = gr; g.fillRect(0, 0, 960, 720);
  g.fillStyle = '#e9e1c7'; g.fillRect(300, 250, 360, 190); g.fillStyle = '#4b5320'; g.fillRect(340, 320, 90, 120);
  g.fillStyle = 'rgba(10,12,8,0.66)'; g.fillRect(0, 590, 960, 130); g.fillStyle = '#c2b280'; g.fillRect(0, 590, 12, 130);
  g.fillStyle = '#fff'; g.font = '700 30px system-ui, sans-serif'; g.fillText('BUKTI ' + r.kategori.toUpperCase(), 32, 630);
  g.fillStyle = '#e9e1c7'; g.font = '26px system-ui, sans-serif'; g.fillText(`${r.nama} · NRP ${r.nrp} · ${r.diajukan.slice(11, 16)} WIT (foto contoh demo)`, 32, 674);
  return c.toDataURL('image/jpeg', 0.8);
}

// ---------- data contoh ----------
const n0 = now();
const grid = {}; // nrp -> [31][3]
const logs = []; // { logRow, waktu, nrp, nama, apel, status, jarak, akurasi, lokasi, verifikasi }
let logSeq = 2;
const apel0 = apelNow(n0);
ANGGOTA.forEach((a, idx) => {
  const g = Array.from({ length: 31 }, () => ['', '', '']);
  for (let d = 1; d <= n0.day; d++) {
    for (let k = 0; k < 3; k++) {
      if (d === n0.day && k >= apel0.k) continue;
      const r = hash(a.nrp + d + k);
      g[d - 1][k] = r < 0.86 ? 'H' : r < 0.92 ? 'T' : r < 0.95 ? 'I' : r < 0.97 ? 'S' : r < 0.985 ? 'DL' : 'TH';
    }
  }
  // apel berjalan: sebagian anggota sudah absen sendiri (menunggu verifikasi)
  if (idx >= 2 && idx <= 8) {
    const code = idx === 5 ? 'T' : 'H';
    g[n0.day - 1][apel0.k] = code;
    const mnt = Math.max(0, apel0.jam - 12 + idx * 2 + (code === 'T' ? 14 : 0));
    const lat = DEMO_TITIK.lat + (hash(a.nrp) - 0.5) * 0.0008, lon = DEMO_TITIK.lon + (hash(a.nama) - 0.5) * 0.0008;
    logs.push({ logRow: logSeq++, waktu: `${n0.ymd} ${hm(mnt)}:${pad(idx * 7)}`, nrp: a.nrp, nama: a.nama, apel: apel0.nama, status: code, jarak: dist(lat, lon, st.lat, st.lon), akurasi: 8 + idx * 2, lokasi: maps(lat, lon), verifikasi: 'MENUNGGU' });
  }
  grid[a.nrp] = g;
});
const kb = [ // keberadaan
  { kbRow: 6, nrp: '31190101', jenis: 'Pesiar', tujuan: 'Pusat kota', keluar: `${n0.dmy.replace(/^\d+/, pad(Math.max(1, n0.day - 2)))} 09:10`, batas: '21:30', kembali: '21:05', status: 'Kembali tepat waktu' },
  { kbRow: 7, nrp: '31170316', jenis: 'Izin bermalam', tujuan: 'Rumah saudara, Cimahi', keluarMin: 600, batasTxt: 'besok 17:00', lewat: false },
  { kbRow: 8, nrp: '31160418', jenis: 'Pesiar', tujuan: 'Alun-alun', keluarMin: Math.max(0, n0.minutes - 300), batasMin: Math.max(0, n0.minutes - 25), lewat: true },
  { kbRow: 9, nrp: '31190520', jenis: 'Izin keluar', tujuan: 'Klinik gigi', keluarMin: Math.max(0, n0.minutes - 60), batasMin: Math.min(1439, n0.minutes + 90), lewat: false },
].map((k) => {
  if (k.status) return k;
  return { ...k, keluar: `${n0.dmy} ${hm(k.keluarMin)}`, batas: k.batasTxt || hm(k.batasMin), kembali: '', diizinkan: k.lewat ? PIMPINAN.nama : '', lokasi: maps(DEMO_TITIK.lat + 0.004, DEMO_TITIK.lon + 0.006) };
});
const kbStatus = (k) => {
  if (k.kembali) return k.status;
  if (k.batasMin != null) return now().minutes > k.batasMin ? 'LEWAT BATAS' : 'Di luar';
  return 'Di luar';
};
// contoh pengajuan izin
{
  const slotNow = `${n0.ymd} ${apel0.nama}`;
  izinBaru(byNrpInit('31190520'), 'Izin ambil paket', 'Ambil paket kiriman orang tua di agen ekspedisi, kembali sebelum apel malam.', slotNow, slotNow, 'MENUNGGU');
  izinBaru(byNrpInit('31170622'), 'Izin berobat', 'Kontrol gigi di RSUD, antrean nomor 23.', slotNow, `${addDays(n0.ymd, 1)} Pagi`, 'MENUNGGU', { jarak: '5120' });
  const c = izinBaru(byNrpInit('31180233'), 'Izin acara keluarga', 'Pernikahan kakak di kampung halaman.', `${n0.ymd} Pagi`, `${n0.ymd} Pagi`, 'DISETUJUI', { oleh: 'Letda Inf Arief Wicaksono' });
  c.diterapkan = terapkan(c);
 dinasLuar.push({ id: `DL-DEMO-${dlSeq++}`, dilaporkan: `${addDays(n0.ymd, -3)} 05:10:00`, nrp: '31160418', nama: byNrpInit('31160418') ? byNrpInit('31160418').nama : 'Anggota', pangkat: byNrpInit('31160418') ? byNrpInit('31160418').pangkat : '', keterangan: 'Jayapura, ambil materiil di gudang Kodam', mulai: `${addDays(n0.ymd, -3)} Pagi`, sampai: '', status: 'BERJALAN', diakhiriOleh: '', waktuAkhir: '', dibatalkanOleh: '', alasanBatal: '' });
  terapkanDL(dinasLuar[0]);
  dinasBaru(byNrpInit('31190102'), 'Dinas dalam jaga gudang munisi', 'Jaga gudang munisi ronde 1', slotNow, `${addDays(n0.ymd, 1)} Pagi`);
  izinBaru(byNrpInit('31190101'), 'Izin beli makan', 'Beli makan di warung depan.', `${addDays(n0.ymd, -2)} Malam`, `${addDays(n0.ymd, -2)} Malam`, 'DITOLAK', { oleh: 'Letda Inf Arief Wicaksono', catatan: 'Jam makan sudah disediakan di dapur kompi.', keluar: 'Tidak' });
}
function byNrpInit(nrp) { return ANGGOTA.find((a) => a.nrp === nrp); }
const akun = Object.fromEntries(ANGGOTA.map((a, i) => [a.nrp, i < 9 ? 'AKTIF' : i === 9 ? 'MENUNGGU AKTIVASI' : 'BELUM ADA']));
akun[PIMPINAN.nrp] = 'AKTIF';
STAF.forEach((x) => { akun[x.nrp] = x.status; });
PASI.forEach((x) => { akun[x.nrp] = x.status; });
const penekanan = { tanggal: n0.dmy, hari: '', apel: apel0.k > 0 ? APEL[apel0.k - 1] : 'Malam', pimpinan: PIMPINAN.nama, teks: '1. Jaga kebersihan barak dan kamar mandi, piket diperiksa pukul 16.00.\n2. Pesiar wajib lapor keluar & kembali lewat aplikasi; batas kembali 21.30.\n3. Persiapan kerja bakti hari Sabtu, bawa alat masing-masing.' };

// ---------- API ----------
const ok = (data) => ({ ok: true, data });
const err = (error) => ({ ok: false, error });
const byNrp = (nrp) => ANGGOTA.find((a) => a.nrp === nrp);
const titikBy = (nama) => TITIK.find((t) => t.nama.toLowerCase() === String(nama || '').trim().toLowerCase()) || null;
function titikUntuk(kompi, k) {
  const a = APEL[k];
  let t = null, sumber = '';
  if (kompi && TAKTIF[kompi] && (t = titikBy(TAKTIF[kompi][a]))) sumber = 'kompi';
  else if (TAKTIF[SEMUA] && (t = titikBy(TAKTIF[SEMUA][a]))) sumber = 'semua';
  else { t = TITIK[0] || { nama: st.titikNama, lat: st.lat, lon: st.lon, radius: null }; sumber = 'utama'; }
  return { nama: t.nama, lat: t.lat, lon: t.lon, radius: t.radius || st.radius, sumber };
}
const pub = () => ({ titikNama: st.titikNama, titikSiap: st.lat != null, radius: st.radius, jadwal: Object.fromEntries(APEL.map((a) => [a, hm(st.jadwal[a])])), buka: st.buka, tutup: st.tutup, toleransi: st.toleransi, batasDefault: hm(st.batasDefault), kategoriIzin: st.kategoriIzin.filter((k) => !/dinas dalam/i.test(k)), jenisDinas: st.jenisDinas, libur: st.libur, apelLibur: st.apelLibur });

const tok = (nrp) => `demo-${nrp}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}${'x'.repeat(30)}`;
function user(token) {
  const m = /^demo-([^-]+)-/.exec(token || '');
  if (!m || !akun[m[1]] || akun[m[1]] !== 'AKTIF') return null;
  if (m[1] === PIMPINAN.nrp) return { nrp: PIMPINAN.nrp, nama: PIMPINAN.nama, peran: 'PIMPINAN', kompi: '', bio: null };
  const sf = STAF.find((x) => x.nrp === m[1]);
  if (sf) return { nrp: sf.nrp, nama: sf.nama, peran: 'DANKI', kompi: sf.kompi, bio: null };
  const ps = PASI.find((x) => x.nrp === m[1] && x.status !== 'DICABUT');
  if (ps) return { nrp: ps.nrp, nama: ps.nama, peran: 'PASI', kompi: '', slot: ps.slot, bio: null };
  const b = byNrp(m[1]);
  return { nrp: b.nrp, nama: b.nama, peran: 'ANGGOTA', kompi: b.kompi, bio: b };
}
// Data diri akun di luar Biodata (pimpinan): diisi sendiri dari Profil
const DIRI = {};
const diriOf = (u) => (u.bio ? null : DIRI[u.nrp] || { pangkat: '', korps: '', jabatan: u.slot || '', nama: u.nama });
function izinOut(r) { const { foto, ...rest } = r; return { ...rest, adaFoto: true }; }
function checkPin(pin) {
  if (!/^\d{6}$/.test(pin || '')) return 'PIN harus 6 digit angka.';
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'PIN terlalu mudah ditebak. Hindari angka berulang atau berurutan.';
  return null;
}

export function demoApi(action, b) {
  const n = now();
  if (action === 'login') {
    const nrp = String(b.nrp || '').trim();
    if (!akun[nrp] || akun[nrp] !== 'AKTIF' || b.pin !== PIN) return err('NRP atau PIN salah.' + (akun[nrp] ? ' (Demo: PIN ' + PIN + ')' : ''));
    return ok({ token: tok(nrp) });
  }
  if (action === 'aktivasi') {
    const nrp = String(b.nrp || '').trim();
    const sf = STAF.find((x) => x.nrp === nrp && x.status !== 'DICABUT') || PASI.find((x) => x.nrp === nrp && x.status !== 'DICABUT');
    if (!(byNrp(nrp) || sf) || String(b.kode || '').replace(/[^A-Za-z0-9]/g, '').length !== 8) return err('NRP atau kode aktivasi salah, atau kodenya sudah kedaluwarsa. Minta kode baru ke pimpinan.');
    const e = checkPin(b.pin); if (e) return err(e);
    akun[nrp] = 'AKTIF';
    if (sf) sf.status = 'AKTIF';
    return ok({ token: tok(nrp) });
  }
  if (action === 'ping') return ok({ waktu: n.ymd });
  const u = user(b.token);
  if (!u) return err('SESI_HABIS');
  const pasi = u.peran === 'PASI';
  const pim = u.peran === 'PIMPINAN' || u.peran === 'DANKI' || pasi;
  const admin = u.peran === 'PIMPINAN';
  if (pasi && ['batalDinas', 'laporDinasLuar', 'akhiriDinasLuar', 'batalDinasLuar', 'verifikasi', 'konfirmasiKeluar', 'akunList', 'buatKode', 'setTitik', 'setelan', 'simpanSetelan', 'mulaiBulanBaru', 'putusIzin', 'buatKodeStaf', 'buatKodePasi', 'cabutAkses', 'titikInfo', 'pilihTitik', 'simpanTitik', 'hapusTitik', 'utamakanTitik'].includes(action)) return err('Akun Pasi hanya bisa melihat, tidak bisa mengubah atau memutuskan.');
  if (['ringkasan', 'verifikasi', 'konfirmasiKeluar', 'akunList', 'buatKode', 'setTitik', 'setelan', 'simpanSetelan', 'mulaiBulanBaru', 'putusIzin', 'izinList', 'buatKodeStaf', 'cabutAkses', 'titikInfo', 'pilihTitik', 'simpanTitik', 'hapusTitik', 'utamakanTitik'].includes(action) && !pim) return err('Fitur ini khusus pimpinan.');
  if (['setTitik', 'setelan', 'simpanSetelan', 'mulaiBulanBaru', 'buatKodeStaf', 'buatKodePasi', 'cabutAkses', 'simpanTitik', 'hapusTitik', 'utamakanTitik'].includes(action) && !admin) return err('Fitur ini hanya untuk pimpinan semua kompi.');
  const boleh = (k) => admin || pasi || (u.peran === 'DANKI' && k === u.kompi);
  const kompiOf = (nrp) => (byNrp(nrp) || {}).kompi || '';
  const scope = u.peran === 'DANKI' ? u.kompi : String(b.kompi || '');
  const lihat = (k) => boleh(k) && (!scope || k === scope);
  const bukan = () => err('Personel ini bukan dari kompi Anda.');
  const titikInfo = () => {
    const kl = admin ? KOMPI_LIST : [u.kompi];
    const pick = (k) => ({ Pagi: '', Siang: '', Malam: '', oleh: '', ...(TAKTIF[k] || {}) });
    const aktif = { [SEMUA]: pick(SEMUA) };
    const berlaku = {};
    kl.forEach((k) => { aktif[k] = pick(k); berlaku[k] = Object.fromEntries(APEL.map((a, i) => { const t = titikUntuk(k, i); return [a, { nama: t.nama, sumber: t.sumber }]; })); });
    return { titik: TITIK.map((t, i) => ({ ...t, radiusBerlaku: t.radius || st.radius, utama: i === 0, lokasi: maps(t.lat, t.lon) })), aktif, berlaku, kompiList: kl, semua: SEMUA, radiusDefault: st.radius, radiusAsrama: st.radiusAsrama, jadwal: pub().jadwal, bisaUbahSemua: admin, bisaKelolaTitik: admin };
  };
  const ap = apelNow(n);

  switch (action) {
    case 'logout': return ok({ ok: true });
    case 'beranda': {
      const g = grid[u.nrp];
      const open = kb.find((k) => k.nrp === u.nrp && !k.kembali);
      return ok({
        nama: u.nama, nrp: u.nrp, peran: u.peran, kompi: u.kompi, bio: u.bio ? { ...u.bio, peleton: u.bio.kompi } : null, dataDiri: diriOf(u), setelan: pub(), hariIni: n.ymd, jam: n.hm, zona: ZONA, bulanCocok: true, bisaAbsen: !!g,
        apelSekarang: { nama: ap.nama, jam: hm(ap.jam), tutup: hm(Math.min(1439, ap.jam + st.tutup)), terlambatSetelah: hm(ap.jam + st.toleransi) },
        apelBerikut: null,
        catatan: APEL.map((a, k) => ({ apel: a, kode: g ? g[n.day - 1][k] : '' })),
        keberadaan: open ? { row: open.kbRow, keluar: open.keluar, jenis: open.jenis, tujuan: open.tujuan, batas: open.batas, status: kbStatus(open) } : null,
        penekanan,
        titikApel: (() => { const t = titikUntuk(u.kompi, ap.k); return { nama: t.nama, radius: t.radius, lokasi: maps(t.lat, t.lon) }; })(),
        izin: izin.filter((r) => r.nrp === u.nrp && (r.status === 'MENUNGGU' || (r.status === 'DISETUJUI' && r.sampai.slice(0, 10) >= n.ymd))).slice(-3).reverse().map(izinOut),
        dinas: dinas.filter((r) => r.nrp === u.nrp && r.status === 'TERCATAT' && r.sampai.slice(0, 10) >= n.ymd).slice(-3).reverse(),
        dinasLuar: (() => { const x = dinasLuar.find((r) => r.nrp === u.nrp && r.status === 'BERJALAN'); return x ? dlOut(x) : null; })(),
      });
    }
    case 'absen': {
      const g = grid[u.nrp];
      if (!g) return err('Nama Anda tidak ditemukan di tab Absensi. Hubungi pimpinan.');
      const lat = +b.lat, lon = +b.lon, acc = Math.round(+b.akurasi);
      const t = titikUntuk(u.kompi, ap.k);
      // demo: posisi simulasi dianggap berada di titik apel yang berlaku
      const jarak = b.simulasi ? 8 + Math.round(Math.random() * 30) : dist(lat, lon, t.lat, t.lon);
      const ex = g[n.day - 1][ap.k];
      if (ex) return err(`Anda sudah tercatat untuk apel ${ap.nama.toLowerCase()}: ${ARTI[ex] || ex}.`);
      if (acc > st.akurasiMaks) return err(`Sinyal GPS kurang akurat (±${acc} m). Pindah ke area terbuka lalu coba lagi.`);
      if (jarak > t.radius) return err(`Anda berada di luar area apel (${jarak} m dari ${t.nama}, batas ${t.radius} m). Apel ${ap.nama.toLowerCase()} kompi Anda di ${t.nama}.`);
      const status = !ap.paksa && n.minutes > ap.jam + st.toleransi ? 'T' : 'H';
      g[n.day - 1][ap.k] = status;
      logs.push({ logRow: logSeq++, waktu: `${n.ymd} ${n.hm}:00`, nrp: u.nrp, nama: u.nama, apel: ap.nama, status, jarak, akurasi: acc, lokasi: maps(lat, lon), verifikasi: 'MENUNGGU', titik: t.nama });
      return ok({ apel: ap.nama, status, statusTeks: status === 'H' ? 'Hadir' : 'Terlambat', jarak, waktu: n.hm, titik: t.nama });
    }
    case 'keluar': {
      if (!u.bio) return err('Nama Anda tidak ditemukan di Biodata. Hubungi pimpinan.');
      if (kb.find((k) => k.nrp === u.nrp && !k.kembali)) return err('Anda masih tercatat di luar asrama. Lapor kembali dulu.');
      if (String(b.tujuan || '').trim().length < 3) return err('Isi tujuan / lokasi yang akan dituju.');
      const bj = parseHM(b.batasJam); if (bj == null) return err('Isi jam batas kembali.');
      const lain = b.batasTgl && b.batasTgl !== n.ymd;
      const row = { kbRow: 10 + kb.length, nrp: u.nrp, jenis: b.jenis, tujuan: String(b.tujuan).slice(0, 120), keluar: `${n.dmy} ${n.hm}`, keluarMin: n.minutes, batas: (lain ? b.batasTgl.split('-').reverse().join('/') + ' ' : '') + hm(bj), batasMin: lain ? null : bj, kembali: '', diizinkan: '', lokasi: maps(+b.lat, +b.lon) };
      kb.push(row);
      return ok({ row: row.kbRow, jenis: row.jenis, tujuan: row.tujuan, keluar: n.hm, batas: row.batas });
    }
    case 'kembali': {
      const open = kb.find((k) => k.nrp === u.nrp && !k.kembali);
      if (!open) return err('Anda tidak tercatat sedang di luar asrama.');
      const jarak = dist(+b.lat, +b.lon, st.lat, st.lon);
      if (jarak > st.radiusAsrama) return err(`Lapor kembali hanya bisa di area asrama. Posisi Anda ${jarak} m dari titik apel (batas ${st.radiusAsrama} m).`);
      open.kembali = n.hm;
      open.status = open.batasMin != null && n.minutes > open.batasMin ? 'Kembali terlambat' : 'Kembali tepat waktu';
      return ok({ kembali: n.hm, status: open.status });
    }
    case 'riwayat': {
      const g = grid[u.nrp] || [];
      const flat = g.flat();
      return ok({
        bulan: n.ym, hariIni: n.day, kode: g,
        rekap: Object.fromEntries(CODES.map((c) => [c, flat.filter((x) => x === c).length])),
        keberadaan: kb.filter((k) => k.nrp === u.nrp).reverse().map((k) => ({ keluar: k.keluar, jenis: k.jenis, tujuan: k.tujuan, batas: k.batas, kembali: k.kembali, status: kbStatus(k) })),
        bulanSekarang: n.ym,
        izin: izin.filter((r) => r.nrp === u.nrp).slice().reverse().map(izinOut),
        dinas: dinas.filter((r) => r.nrp === u.nrp).slice().reverse(),
        dinasLuar: dinasLuar.filter((r) => r.nrp === u.nrp).slice().reverse().map(dlOut),
      });
    }
    case 'ubahDataDiri': {
      if (u.bio) return err('Data Anda diambil dari Biodata di spreadsheet. Laporkan ke pimpinan bila ada yang salah.');
      const t = (v, m) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, m);
      const pangkat = t(b.pangkat, 20), korps = t(b.korps, 20), jabatan = t(b.jabatan, 60);
      let nama = t(b.nama, 60).replace(/\s+/g, ' ');
      const depan = [pangkat, korps].filter(Boolean).join(' ').toLowerCase();
      if (depan && (nama.toLowerCase() === depan || nama.toLowerCase() === pangkat.toLowerCase())) nama = '';
      else if (depan && nama.toLowerCase().startsWith(depan + ' ')) nama = nama.slice(depan.length + 1).trim();
      else if (pangkat && nama.toLowerCase().startsWith(pangkat.toLowerCase() + ' ')) nama = nama.slice(pangkat.length + 1).trim();
      if (nama.length < 2) return err('Nama wajib diisi.');
      const tampil = [pangkat, korps, nama].filter(Boolean).join(' ').slice(0, 80);
      DIRI[u.nrp] = { pangkat, korps, jabatan, nama };
      if (u.nrp === PIMPINAN.nrp) PIMPINAN.nama = tampil;
      const sf = STAF.find((x) => x.nrp === u.nrp); if (sf) sf.nama = tampil;
      return ok({ nama: tampil, dataDiri: DIRI[u.nrp] });
    }
    case 'gantiPin': {
      if (b.pinLama !== PIN) return err('PIN lama salah. (Demo: ' + PIN + ')');
      const e = checkPin(b.pinBaru); if (e) return err(e);
      return ok({ ok: true });
    }
    case 'ringkasan': {
      const sl = { ymd: n.ymd, k: ap.k };
      const izinNow = (nrp) => izin.find((r) => r.nrp === nrp && (r.status === 'MENUNGGU' || r.status === 'DISETUJUI') && cmpSlot(sl, parseSlot(r.mulai)) >= 0 && cmpSlot(sl, parseSlot(r.sampai)) <= 0);
      const anggota = ANGGOTA.filter((m) => lihat(m.kompi));
      const apel = APEL.map((a, k) => {
        const c = { apel: a, total: anggota.length, tercatat: 0 };
        CODES.forEach((x) => { c[x] = 0; });
        anggota.forEach((m) => { const v = grid[m.nrp][n.day - 1][k]; if (v) { c[v]++; c.tercatat++; } });
        c.hadir = c.H + c.T;
        return c;
      });
      const perKompi = KOMPI_LIST.filter(boleh).map((k) => {
        const ms = ANGGOTA.filter((m) => m.kompi === k);
        const codes = ms.map((m) => grid[m.nrp][n.day - 1][ap.k]);
        const luar = kb.filter((x) => !x.kembali && kompiOf(x.nrp) === k);
        return { kompi: k, total: ms.length, hadir: codes.filter((c) => c === 'H' || c === 'T').length, terlambat: codes.filter((c) => c === 'T').length, th: codes.filter((c) => c === 'TH').length,
          belum: codes.filter((c) => !c).length, diLuar: luar.length, lewat: luar.filter((x) => kbStatus(x) === 'LEWAT BATAS').length,
          izin: izin.filter((r) => r.status === 'MENUNGGU' && kompiOf(r.nrp) === k).length, verifikasi: logs.filter((l) => l.verifikasi === 'MENUNGGU' && kompiOf(l.nrp) === k).length };
      });
      return ok({
        hariIni: n.ymd, jam: n.hm, bulanCocok: true, apel, apelAktif: ap.nama, apelFokus: ap.nama, peran: u.peran, hanyaLihat: pasi, kompi: scope, kompiList: admin || pasi ? KOMPI_LIST : [u.kompi], perKompi,
        belum: anggota.filter((m) => !grid[m.nrp][n.day - 1][ap.k]).map((m) => {
          const iz = izinNow(m.nrp);
          return { nama: m.nama, pangkat: m.pangkat, nrp: m.nrp, kompi: m.kompi, apel: ap.nama, ...(iz ? { izin: iz.status === 'MENUNGGU' ? 'izin diajukan' : 'izin disetujui' } : {}) };
        }),
        izinMenunggu: izin.filter((r) => r.status === 'MENUNGGU' && lihat(kompiOf(r.nrp))).slice().reverse().map((r) => ({ ...izinOut(r), kompi: kompiOf(r.nrp) })),
        verifikasi: logs.filter((l) => l.verifikasi === 'MENUNGGU' && lihat(kompiOf(l.nrp))).slice().reverse().map((l) => ({ ...l, kompi: kompiOf(l.nrp) })),
        dinas: dinas.filter((r) => r.status === 'TERCATAT' && r.sampai.slice(0, 10) >= n.ymd && lihat(kompiOf(r.nrp))).slice().reverse().map((r) => ({ ...r, kompi: kompiOf(r.nrp) })),
        dinasLuar: dinasLuar.filter((r) => r.status === 'BERJALAN' && lihat(kompiOf(r.nrp))).slice().reverse().map((r) => ({ ...dlOut(r), kompi: kompiOf(r.nrp) })),
        diLuar: kb.filter((k) => !k.kembali && lihat(kompiOf(k.nrp))).map((k) => { const m = byNrp(k.nrp); return { kbRow: k.kbRow, nama: m.nama, nrp: m.nrp, pangkat: m.pangkat, kompi: m.kompi, keluar: k.keluar, jenis: k.jenis, tujuan: k.tujuan, lokasi: k.lokasi, hp: m.hp, batas: k.batas, status: kbStatus(k), diizinkan: k.diizinkan }; }),
      });
    }
    case 'verifikasi': {
      const l = logs.find((x) => x.logRow === Number(b.logRow));
      if (!l) return err('Data tidak ditemukan.');
      if (l.verifikasi !== 'MENUNGGU') return err('Absensi ini sudah diverifikasi.');
      if (!boleh(kompiOf(l.nrp))) return bukan();
      if (b.keputusan === 'DITOLAK' && String(b.catatan || '').trim().length < 3) return err('Tulis alasan penolakan.');
      l.verifikasi = b.keputusan;
      if (b.keputusan === 'DITOLAK') { const k = APEL.indexOf(l.apel); const d = +l.waktu.slice(8, 10); if (grid[l.nrp][d - 1][k] === l.status) grid[l.nrp][d - 1][k] = 'TH'; }
      return ok({ ok: true });
    }
    case 'konfirmasiKeluar': {
      const k = kb.find((x) => x.kbRow === Number(b.kbRow));
      if (!k) return err('Data tidak ditemukan.');
      if (!boleh(kompiOf(k.nrp))) return bukan();
      k.diizinkan = u.nama;
      return ok({ ok: true });
    }
    case 'akunList':
      return ok({
        anggota: ANGGOTA.filter((m) => boleh(m.kompi)).map((m, i) => ({ nrp: m.nrp, nama: m.nama, pangkat: m.pangkat, kompi: m.kompi, peleton: m.kompi, statusPersonel: 'Aktif', akun: akun[m.nrp], peran: akun[m.nrp] === 'BELUM ADA' ? '' : 'ANGGOTA', loginTerakhir: akun[m.nrp] === 'AKTIF' ? `${pad(n.day)}/${n.ym.slice(5)} ${pad(6 + (i % 5))}:${pad((i * 7) % 60)}` : '' })),
        kompiList: admin ? KOMPI_LIST : [u.kompi], maxPerKompi: 2,
        ...(admin ? { maxPimpinan: 3, pasi: PASI_SLOT.map((slot) => { const x = PASI.find((y) => y.slot === slot && y.status !== 'DICABUT'); return { slot, akun: x ? { nrp: x.nrp, nama: x.nama, status: akun[x.nrp], loginTerakhir: '' } : null }; }), staf: [{ nrp: PIMPINAN.nrp, nama: PIMPINAN.nama, peran: 'PIMPINAN', kompi: '', status: 'AKTIF', loginTerakhir: '' }, ...STAF.filter((x) => x.status !== 'DICABUT').map((x) => ({ ...x, status: akun[x.nrp], loginTerakhir: '' }))] } : {}),
      });
    case 'buatKodeStaf': {
      const k = String(b.kompi || '').split('/')[0].trim();
      if (!KOMPI_LIST.includes(k)) return err('Pilih kompi yang ada di Biodata.');
      const nrp = String(b.nrp || '').trim();
      if (!/^[0-9A-Za-z./-]{4,30}$/.test(nrp)) return err('NRP tidak valid.');
      const m = byNrp(nrp);
      const nama = m ? `${m.pangkat} ${m.nama}` : String(b.nama || '').trim();
      if (nama.length < 3) return err('Tulis pangkat dan nama pimpinan kompi.');
      if (STAF.filter((x) => x.kompi === k && x.nrp !== nrp && x.status !== 'DICABUT').length >= 2) return err(`${k} sudah punya 2 akun pimpinan. Cabut salah satu dulu.`);
      let x = STAF.find((y) => y.nrp === nrp);
      if (!x) { x = { nrp, nama, peran: 'DANKI', kompi: k }; STAF.push(x); }
      x.status = 'MENUNGGU AKTIVASI'; x.kompi = k; akun[nrp] = 'MENUNGGU AKTIVASI';
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const kode = Array.from({ length: 8 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      const base = st.appUrl || location.href.replace(/[#?].*$/, '');
      return ok({ nrp, nama, kompi: k, kode, berlakuHingga: '3 hari lagi', link: `${base}#aktivasi?nrp=${nrp}&kode=${kode}` });
    }
    case 'buatKodePasi': {
      const slot = String(b.slot || '');
      if (!PASI_SLOT.includes(slot)) return err('Pilih jabatan: ' + PASI_SLOT.join(', ') + '.');
      const nrp = String(b.nrp || '').trim();
      if (!/^[0-9A-Za-z./-]{4,30}$/.test(nrp)) return err('NRP tidak valid.');
      const m = byNrp(nrp);
      const nama = m ? `${m.pangkat} ${m.nama}` : String(b.nama || '').trim();
      if (nama.length < 3) return err('Tulis pangkat dan nama ' + slot + '.');
      if (PASI.some((x) => x.slot === slot && x.nrp !== nrp && x.status !== 'DICABUT')) return err('Slot ' + slot + ' sudah terisi. Cabut akun lamanya dulu.');
      let x = PASI.find((y) => y.nrp === nrp);
      if (!x) { x = { nrp, nama, slot }; PASI.push(x); }
      x.status = 'MENUNGGU AKTIVASI'; x.slot = slot; akun[nrp] = 'MENUNGGU AKTIVASI';
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const kode = Array.from({ length: 8 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      const base = st.appUrl || location.href.replace(/[#?].*$/, '');
      return ok({ nrp, nama, pasi: slot, kode, berlakuHingga: '3 hari lagi', link: `${base}#aktivasi?nrp=${nrp}&kode=${kode}` });
    }
    case 'cabutAkses': {
      const x = STAF.find((y) => y.nrp === String(b.nrp)) || PASI.find((y) => y.nrp === String(b.nrp));
      if (!x) return err('Hanya akun pimpinan kompi dan Pasi yang bisa dicabut dari aplikasi.');
      x.status = 'DICABUT'; akun[x.nrp] = 'DICABUT';
      return ok({ ok: true });
    }
    case 'buatKode': {
      const m = byNrp(String(b.nrp));
      if (!m) return err('NRP tidak ada di tab Biodata.');
      if (!boleh(m.kompi)) return bukan();
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const kode = Array.from({ length: 8 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      akun[m.nrp] = 'MENUNGGU AKTIVASI';
      const until = new Date(Date.now() + 72 * 3600e3);
      const base = st.appUrl || location.href.replace(/[#?].*$/, '');
      return ok({ nrp: m.nrp, nama: m.nama, kode, berlakuHingga: `${pad(until.getDate())}/${pad(until.getMonth() + 1)}/${until.getFullYear()} ${pad(until.getHours())}:${pad(until.getMinutes())}`, link: `${base}#aktivasi?nrp=${m.nrp}&kode=${kode}` });
    }
    case 'setelan': return ok({ setelan: { ...st }, bulanAbsensi: n.ym });
    case 'titikInfo': return ok(titikInfo());
    case 'pilihTitik': {
      const apel = String(b.apel || ''), untuk = String(b.untuk || '');
      if (!APEL.includes(apel)) return err('Pilih apel pagi, siang, atau malam.');
      if (untuk === SEMUA) { if (!admin) return err('Titik untuk semua kompi hanya diatur pimpinan semua kompi.'); }
      else if (!boleh(untuk)) return err('Anda hanya bisa mengatur titik untuk kompi Anda.');
      if (b.titik && !titikBy(b.titik)) return err(`Titik "${b.titik}" tidak ada di daftar.`);
      TAKTIF[untuk] = { ...(TAKTIF[untuk] || {}), [apel]: b.titik ? titikBy(b.titik).nama : '', oleh: u.nama };
      return ok(titikInfo());
    }
    case 'simpanTitik': {
      const nama = String(b.nama || '').trim().slice(0, 40);
      if (nama.length < 2) return err('Tulis nama titik (mis. Lapangan Batalyon, Aula).');
      if (!(Math.abs(+b.lat) <= 90 && Math.abs(+b.lon) <= 180)) return err('Nilai lintang tidak valid.');
      const lama = b.namaLama ? titikBy(b.namaLama) : null;
      const dupe = titikBy(nama);
      if (dupe && dupe !== lama) return err(`Nama titik "${nama}" sudah dipakai.`);
      const t = lama || {};
      if (lama && lama.nama !== nama) Object.values(TAKTIF).forEach((r) => APEL.forEach((a) => { if (r[a] === lama.nama) r[a] = nama; }));
      Object.assign(t, { nama, lat: +b.lat, lon: +b.lon, radius: b.radius ? Math.round(+b.radius) : null, ket: String(b.ket || '') });
      if (!lama) TITIK.push(t);
      return ok(titikInfo());
    }
    case 'hapusTitik': {
      const t = titikBy(b.nama); if (!t) return err('Titik tidak ditemukan.');
      TITIK.splice(TITIK.indexOf(t), 1);
      Object.values(TAKTIF).forEach((r) => APEL.forEach((a) => { if (r[a] === t.nama) r[a] = ''; }));
      return ok(titikInfo());
    }
    case 'utamakanTitik': {
      const t = titikBy(b.nama); if (!t) return err('Titik tidak ditemukan.');
      TITIK.splice(TITIK.indexOf(t), 1); TITIK.unshift(t);
      return ok(titikInfo());
    }
    case 'setTitik': {
      // Demo: titik tetap di lokasi contoh supaya alur absen tetap bisa dicoba.
      if (b.nama) st.titikNama = String(b.nama).slice(0, 60);
      return ok({ setelan: pub() });
    }
    case 'simpanSetelan': {
      const d = b.data || {};
      for (const k of Object.keys(d)) {
        const v = d[k];
        if (k === 'kategori_izin') { const it = String(v).split(/[;\n]/).map((x) => x.trim()).filter(Boolean); if (!it.length) return err('Kategori izin harus 1 sampai 30 baris.'); st.kategoriIzin = it; continue; }
        if (k === 'hari_libur') { const m = {}; for (const x of String(v).split(/[;\n]/).map((y) => y.trim()).filter(Boolean)) { const g = /^(\d{4}-\d{2}-\d{2})\s*(.*)$/.exec(x); if (!g) return err('Format hari libur salah: "' + x + '". Tulis YYYY-MM-DD lalu nama.'); m[g[1]] = g[2] || 'Libur nasional'; } st.libur = m; continue; }
        if (k === 'apel_hari_libur') { st.apelLibur = APEL.filter((a) => String(v).toLowerCase().includes(a.toLowerCase())); continue; }
        if (k === 'jenis_dinas') { const it = String(v).split(/[;\n]/).map((x) => x.trim()).filter(Boolean); if (!it.length) return err('Jenis dinas dalam harus 1 sampai 30 baris.'); st.jenisDinas = it; continue; }
        if (k === 'app_url') { if (!/^https:\/\//.test(v)) return err('Alamat aplikasi harus berupa tautan https:// yang valid.'); st.appUrl = String(v); continue; }
        if (/^jam_|batas_kembali/.test(k)) { const m = parseHM(v); if (m == null) return err(`Format jam salah untuk ${k} (HH:MM).`); if (k === 'batas_kembali_default') st.batasDefault = m; else st.jadwal[k === 'jam_pagi' ? 'Pagi' : k === 'jam_siang' ? 'Siang' : 'Malam'] = m; continue; }
        const map = { radius_m: 'radius', radius_asrama_m: 'radiusAsrama', akurasi_maks_m: 'akurasiMaks', buka_menit_sebelum: 'buka', tutup_menit_sesudah: 'tutup', toleransi_menit: 'toleransi' };
        if (!map[k]) return err('Pengaturan tidak dikenal: ' + k);
        if (!isFinite(+v) || +v < 0) return err(`Nilai ${k} tidak valid.`);
        st[map[k]] = Math.round(+v);
      }
      return ok({ setelan: pub() });
    }
    case 'mulaiBulanBaru': return err('Tab Absensi sudah untuk bulan ini.');
    case 'ajukanIzin': {
      if (!u.bio) return err('Nama Anda tidak ditemukan di Biodata. Hubungi pimpinan.');
      if (!st.kategoriIzin.includes(b.kategori)) return err('Pilih kategori izin.');
      if (String(b.keterangan || '').trim().length < 5) return err('Tulis keterangan izin (minimal 5 huruf).');
      const a = parseSlot(b.mulai), z = parseSlot(b.sampai);
      if (!a || !z) return err('Pilih apel yang diizinkan.');
      if (cmpSlot(z, a) < 0) return err('Apel "sampai" tidak boleh sebelum apel "mulai".');
      if (!/^data:image\/jpeg;base64,/.test(b.foto || '')) return err('Foto bukti wajib diambil dari kamera.');
      if (izin.some((r) => r.nrp === u.nrp && (r.status === 'MENUNGGU' || r.status === 'DISETUJUI') && cmpSlot(a, parseSlot(r.sampai)) <= 0 && cmpSlot(parseSlot(r.mulai), z) <= 0)) return err('Sudah ada izin Anda untuk apel di rentang itu. Batalkan izin lama dulu bila ingin mengubah.');
      let keluar = 'Tidak';
      if (b.keluar) {
        if (kb.find((k) => k.nrp === u.nrp && !k.kembali)) keluar = 'Sudah di luar';
        else {
          const bj = parseHM(b.batasJam); if (bj == null) return err('Isi jam batas kembali ke asrama.');
          const lain = b.batasTgl && b.batasTgl !== n.ymd;
          kb.push({ kbRow: 10 + kb.length, nrp: u.nrp, jenis: 'Izin keluar', tujuan: `${b.kategori}: ${String(b.keterangan).slice(0, 100)}`, keluar: `${n.dmy} ${n.hm}`, keluarMin: n.minutes, batas: (lain ? b.batasTgl.split('-').reverse().join('/') + ' ' : '') + hm(bj), batasMin: lain ? null : bj, kembali: '', diizinkan: '', lokasi: maps(+b.lat, +b.lon) });
          keluar = 'Ya (Keberadaan baris ' + (9 + kb.length) + ')';
        }
      }
      const r = izinBaru(u.bio, b.kategori, String(b.keterangan).trim(), b.mulai, b.sampai, 'MENUNGGU', { diajukan: `${n.ymd} ${n.hm}:00`, keluar, foto: b.foto, lokasi: maps(+b.lat, +b.lon), jarak: String(dist(+b.lat, +b.lon, st.lat, st.lon)) });
      return ok({ id: r.id, status: 'MENUNGGU', jumlah: +r.jumlah, keluar });
    }
    case 'laporDinas': {
      if (!u.bio || !grid[u.nrp]) return err('Nama Anda tidak ditemukan di Biodata/Absensi. Hubungi pimpinan.');
      if (!st.jenisDinas.includes(b.jenis)) return err('Pilih jenis dinas dalam.');
      const a = parseSlot(b.mulai), z = parseSlot(b.sampai);
      if (!a || !z) return err('Pilih apel mulai dan sampai.');
      if (cmpSlot(z, a) < 0) return err('Apel "sampai" tidak boleh sebelum apel "mulai".');
      if (a.ymd < n.ymd || a.ymd > addDays(n.ymd, 7)) return err('Dinas dalam bisa dilaporkan untuk apel hari ini sampai 7 hari ke depan.');
      const maks = /gudang\s*munisi/i.test(b.jenis) ? 30 : 21;
      if (slotsBetween(a, z).length > maks) return err('Lapor ' + b.jenis.toLowerCase() + ' paling lama ' + maks / 3 + ' hari sekaligus.');
      if (dinas.some((r) => r.nrp === u.nrp && r.status === 'TERCATAT' && cmpSlot(parseSlot(r.mulai), z) <= 0 && cmpSlot(a, parseSlot(r.sampai)) <= 0)) return err('Sudah ada laporan dinas dalam Anda di rentang itu. Batalkan yang lama dulu bila ingin mengubah.');
      const r = dinasBaru({ nrp: u.nrp, nama: u.nama, pangkat: u.bio.pangkat || '' }, b.jenis, String(b.keterangan || '').trim().slice(0, 200), b.mulai, b.sampai);
      return ok({ id: r.id, status: r.status, jumlah: r.jumlah, diterapkan: r.diterapkan });
    }
    case 'laporDinasLuar': {
      if (!u.bio || !grid[u.nrp]) return err('Nama Anda tidak ditemukan di Biodata/Absensi. Hubungi pimpinan.');
      const ket = String(b.keterangan || '').trim().slice(0, 200);
      if (ket.length < 5) return err('Tulis tempat dan tugas dinas luar (minimal 5 huruf).');
      const a = parseSlot(b.mulai);
      if (!a) return err('Pilih apel mulai.');
      if (a.ymd < addDays(n.ymd, -7) || a.ymd > addDays(n.ymd, 7)) return err('Apel mulai dinas luar paling jauh 7 hari ke belakang atau ke depan.');
      if (dinasLuar.some((r) => r.nrp === u.nrp && r.status === 'BERJALAN')) return err('Anda masih tercatat dinas luar. Akhiri dulu yang lama dengan "Saya sudah kembali".');
      const r = { id: `DL-DEMO-${dlSeq++}`, dilaporkan: `${n.ymd} ${n.hm}:00`, nrp: u.nrp, nama: u.nama, pangkat: u.bio.pangkat || '', keterangan: ket, mulai: b.mulai, sampai: '', status: 'BERJALAN', diakhiriOleh: '', waktuAkhir: '', dibatalkanOleh: '', alasanBatal: '' };
      const diterapkan = terapkanDL(r);
      dinasLuar.push(r);
      return ok({ id: r.id, status: r.status, diterapkan });
    }
    case 'akhiriDinasLuar': {
      const r = dinasLuar.find((x) => x.id === b.id);
      if (!r) return err('Data dinas luar tidak ditemukan.');
      if (r.nrp !== u.nrp) { if (!pim) return err('Data dinas luar tidak ditemukan.'); if (!boleh(kompiOf(r.nrp))) return bukan(); }
      else if (b.lat != null && dist(b.lat, b.lon, DEMO_TITIK.lat, DEMO_TITIK.lon) > st.radiusAsrama) return err('Akhiri dinas luar hanya bisa di area asrama. Tekan lagi setelah tiba.');
      if (r.status !== 'BERJALAN') return err('Dinas luar ini sudah diakhiri.');
      let akhir = null;
      slotsBetween(parseSlot(r.mulai), { ymd: n.ymd, k: 2 }).forEach((sl) => { if (sl.ymd < n.ymd || st.jadwal[APEL[sl.k]] <= n.minutes) akhir = sl; });
      const c = kosongkanDL(r, akhir);
      Object.assign(r, akhir ? { status: 'SELESAI', sampai: `${akhir.ymd} ${APEL[akhir.k]}`, diakhiriOleh: u.nama, waktuAkhir: `${n.ymd} ${n.hm}:00` } : { status: 'DIBATALKAN', dibatalkanOleh: u.nama, alasanBatal: 'Diakhiri sebelum apel pertama' });
      return ok({ status: r.status, sampai: r.sampai, dikosongkan: c });
    }
    case 'batalDinasLuar': {
      const r = dinasLuar.find((x) => x.id === b.id);
      if (!r) return err('Data dinas luar tidak ditemukan.');
      if (r.nrp !== u.nrp) { if (!pim) return err('Data dinas luar tidak ditemukan.'); if (!boleh(kompiOf(r.nrp))) return bukan(); if (String(b.alasan || '').trim().length < 3) return err('Tulis alasan pembatalan.'); }
      if (r.status !== 'BERJALAN') return err('Dinas luar ini sudah diakhiri.');
      const c = kosongkanDL(r, null);
      Object.assign(r, { status: 'DIBATALKAN', dibatalkanOleh: u.nama, alasanBatal: String(b.alasan || '').trim() || 'Dibatalkan pelapor' });
      return ok({ ok: true, dikosongkan: c });
    }
    case 'batalDinas': {
      const r = dinas.find((x) => x.id === b.id);
      if (!r) return err('Data dinas dalam tidak ditemukan.');
      const sendiri = r.nrp === u.nrp;
      if (!sendiri) {
        if (!pim) return err('Data dinas dalam tidak ditemukan.');
        if (!boleh(kompiOf(r.nrp))) return bukan();
        if (String(b.alasan || '').trim().length < 3) return err('Tulis alasan pembatalan.');
      }
      if (r.status !== 'TERCATAT') return err('Laporan ini sudah dibatalkan.');
      let n2 = 0;
      slotsBetween(parseSlot(r.mulai), parseSlot(r.sampai)).forEach((sl) => {
        if (sl.ymd.slice(0, 7) !== n.ym) return;
        const g = grid[r.nrp]; if (g && g[+sl.ymd.slice(8) - 1][sl.k] === 'DD') { g[+sl.ymd.slice(8) - 1][sl.k] = ''; n2++; }
      });
      Object.assign(r, { status: 'DIBATALKAN', dibatalkanOleh: u.nama, waktuBatal: `${n.ymd} ${n.hm}:00`, alasanBatal: String(b.alasan || '').trim() });
      return ok({ ok: true, dikosongkan: n2 });
    }
    case 'batalkanIzin': {
      const r = izin.find((x) => x.id === b.id && x.nrp === u.nrp);
      if (!r) return err('Data izin tidak ditemukan.');
      if (r.status !== 'MENUNGGU') return err('Izin yang sudah diputuskan tidak bisa dibatalkan. Hubungi pimpinan.');
      r.status = 'DIBATALKAN';
      return ok({ ok: true });
    }
    case 'fotoIzin': {
      const r = izin.find((x) => x.id === b.id);
      if (!r || (r.nrp !== u.nrp && !(pim && boleh(kompiOf(r.nrp))))) return err('Foto tidak ditemukan.');
      return ok({ dataUrl: r.foto || fotoContoh(r) });
    }
    case 'putusIzin': {
      const r = izin.find((x) => x.id === b.id);
      if (!r) return err('Data izin tidak ditemukan.');
      if (r.status !== 'MENUNGGU') return err('Izin ini sudah ' + r.status.toLowerCase() + '.');
      if (!boleh(kompiOf(r.nrp))) return bukan();
      if (b.keputusan === 'DITOLAK' && String(b.catatan || '').trim().length < 3) return err('Tulis alasan penolakan.');
      r.status = b.keputusan; r.oleh = u.nama; r.catatan = b.catatan || '';
      r.diterapkan = b.keputusan === 'DISETUJUI' ? terapkan(r) : '';
      return ok({ ok: true, diterapkan: r.diterapkan });
    }
    case 'izinList': {
      const rek = {}, org = {};
      const rows = izin.filter((r) => lihat(kompiOf(r.nrp)));
      rows.forEach((r) => {
        if (r.mulai.slice(0, 7) !== n.ym || r.status === 'DITOLAK' || r.status === 'DIBATALKAN') return;
        rek[r.kategori] = (rek[r.kategori] || 0) + 1;
        org[r.nrp] = org[r.nrp] || { nrp: r.nrp, nama: r.nama, pangkat: r.pangkat, kompi: kompiOf(r.nrp), n: 0 }; org[r.nrp].n++;
      });
      const byN = (x, y) => y.n - x.n;
      return ok({ bulan: n.ym, kompi: scope, hanyaLihat: pasi, kompiList: admin || pasi ? KOMPI_LIST : [u.kompi], rekap: Object.entries(rek).map(([kategori, c]) => ({ kategori, n: c })).sort(byN), perAnggota: Object.values(org).sort(byN), list: rows.slice().reverse().map((r) => ({ ...izinOut(r), kompi: kompiOf(r.nrp) })) });
    }
  }
  return err('Aksi tidak dikenal.');
}
