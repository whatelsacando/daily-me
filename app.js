// Semua data disimpan di perangkat ini (localStorage). Tidak ada server.
// API key Jarvis disimpan terpisah dari data backup dan tidak pernah masuk ke repo atau file ekspor.
const AI_NAME = 'Jarvis';
const KEY = 'dashboard-data-v1';
const API_KEY_STORAGE = 'dashboard-jarvis-key';
const MODEL_STORAGE = 'dashboard-jarvis-model';
const DEFAULT_MODEL = 'gemini-2.5-flash';

const COLORS = {
  k: { hex: '#2f5d46', soft: '#e6efe9', label: 'Hijau forest' },
  m: { hex: '#3b5b9d', soft: '#e7edf8', label: 'Biru tenang' },
  s: { hex: '#b45309', soft: '#faecd8', label: 'Oranye hangat' },
  p: { hex: '#6d4c9c', soft: '#efe9f7', label: 'Ungu lembut' }
};
const COLS = ['Disiapkan', 'Terkirim', 'Interview', 'Hasil'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const todayDate = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const iso = () => toISO(todayDate());
const parseISO = s => { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); };
const daysSince = d => { const dt = parseISO(d); if (!dt) return null; return Math.round((todayDate() - dt) / 864e5); };
const formatShortDate = s => { const d = parseISO(s); return d ? `${HARI_PENDEK[d.getDay()]}, ${d.getDate()} ${BULAN_PENDEK[d.getMonth()]}` : 'Tanpa tanggal'; };

const greeting = name => {
  const h = new Date().getHours();
  const salam = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
  return `${salam}${name ? ', ' + esc(name) : ''}.`;
};

const blank = () => ({
  v: 2,
  name: '',
  brainDump: '',
  lastBackup: null,
  agendas: [],
  lanes: [
    { id: uid(), name: 'Karier', goal: 'Target utama jalur karier', color: 'k', steps: [] },
    { id: uid(), name: 'Mentoring skripsi', goal: 'Target klien dan bimbingan', color: 'm', steps: [] },
    { id: uid(), name: 'Soriasi', goal: 'Onboarding dan proyek kerja', color: 's', steps: [] }
  ],
  apps: [],
  notes: []
});

const normalizeData = d => {
  if (!d || typeof d !== 'object') return null;
  if (!Array.isArray(d.lanes) || !Array.isArray(d.apps) || !Array.isArray(d.notes)) return null;
  const rawAgendas = Array.isArray(d.agendas) ? d.agendas : Array.isArray(d.agenda) ? d.agenda : [];
  return {
    v: 2,
    name: String(d.name || ''),
    brainDump: String(d.brainDump || ''),
    lastBackup: d.lastBackup || null,
    agendas: rawAgendas.map(a => ({
      id: a.id || uid(),
      title: String(a.title || a.kegiatan || '').trim(),
      date: parseISO(a.date || a.tanggal) ? (a.date || a.tanggal) : iso(),
      time: String(a.time || a.jam || '').trim(),
      place: String(a.place || a.tempat || '').trim(),
      with: String(a.with || a.dengan || '').trim(),
      done: Boolean(a.done ?? a.d)
    })).filter(a => a.title),
    lanes: d.lanes.map(l => ({
      id: l.id || uid(),
      name: String(l.name || 'Jalur'),
      goal: String(l.goal || ''),
      color: COLORS[l.color] ? l.color : 'k',
      steps: Array.isArray(l.steps) ? l.steps.map(s => ({ t: String(s.t || ''), d: Boolean(s.d) })).filter(s => s.t) : []
    })),
    apps: d.apps.map(a => ({
      id: a.id || uid(),
      co: String(a.co || '').trim(),
      role: String(a.role || '').trim(),
      c: Math.max(0, Math.min(3, +a.c || 0)),
      sent: String(a.sent || ''),
      note: String(a.note || '')
    })).filter(a => a.co),
    notes: d.notes.map(n => ({
      id: n.id || uid(),
      title: String(n.title || 'Tanpa judul'),
      body: String(n.body || '')
    }))
  };
};

let S = null;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) S = normalizeData(JSON.parse(raw));
} catch (e) { S = null; }

// UI State
let tab = 'today';
let selectedDate = iso();
let hideDoneAgenda = false;
let openLanes = new Set();
let editLane = null;
let pickColor = null;
let col = 1;
let addingApp = false;
let editNote = null;
let noteQuery = '';
let wipeArmed = false;

// Jarvis State
let jarvisBusy = false;
let jarvisSentMark = false;
let previewData = null;
let agendaModal = null;

const getApiKey = () => localStorage.getItem(API_KEY_STORAGE) || '';
const getModel = () => localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL;

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Gagal menyimpan. Memori HP mungkin penuh.'); }
};

let tt = null;
const toast = msg => {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => { t.hidden = true; }, 2400);
};

const loadJSON = text => {
  let d;
  try { d = JSON.parse(text); } catch (e) { toast('Isi file bukan format JSON yang benar.'); return false; }
  const clean = normalizeData(d);
  if (!clean) { toast('Format data dashboard tidak dikenali.'); return false; }
  S = clean;
  save();
  return true;
};

/* ---------- Ekspor Kalender (.ics) ---------- */
const icsEscape = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const exportICS = ag => {
  const d = parseISO(ag.date) || todayDate();
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  let dtStart, dtEnd;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(ag.time || '');
  if (tm) {
    const hh = Math.min(23, +tm[1]), mm = Math.min(59, +tm[2]);
    const endDate = new Date(y, d.getMonth(), d.getDate(), hh + 1, mm);
    dtStart = `DTSTART:${y}${m}${dd}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
    dtEnd = `DTEND:${endDate.getFullYear()}${String(endDate.getMonth() + 1).padStart(2, '0')}${String(endDate.getDate()).padStart(2, '0')}T${String(endDate.getHours()).padStart(2, '0')}${String(endDate.getMinutes()).padStart(2, '0')}00`;
  } else {
    const next = new Date(y, d.getMonth(), d.getDate() + 1);
    dtStart = `DTSTART;VALUE=DATE:${y}${m}${dd}`;
    dtEnd = `DTEND;VALUE=DATE:${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`;
  }
  const desc = ag.with ? `Dengan: ${ag.with}` : '';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Dashboard//ID',
    'BEGIN:VEVENT',
    `UID:${ag.id}@dashboard.local`,
    dtStart,
    dtEnd,
    `SUMMARY:${icsEscape(ag.title)}`,
    ag.place ? `LOCATION:${icsEscape(ag.place)}` : null,
    desc ? `DESCRIPTION:${icsEscape(desc)}` : null,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(ag.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].filter(Boolean).join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const file = new File([blob], `agenda-${ag.date || iso()}.ics`, { type: 'text/calendar' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: ag.title }).catch(() => {});
  } else {
    const u = URL.createObjectURL(blob);
    const l = document.createElement('a');
    l.href = u;
    l.download = file.name;
    document.body.appendChild(l);
    l.click();
    l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
};

/* ---------- Jarvis (Gemini API Sorter) ---------- */
const buildJarvisPrompt = () => {
  const t = todayDate();
  const laneNames = S.lanes.map(l => l.name);
  const appNames = S.apps.map(a => `${a.co}${a.role ? ' (' + a.role + ')' : ''}`);
  return `Kamu adalah mesin penyortir catatan pribadi bernama ${AI_NAME}, BUKAN asisten percakapan.
Jangan memberi saran, komentar, motivasi, atau sapaan.
Tugasmu hanya memecah teks bebas (brain dump) Bahasa Indonesia ke JSON sesuai struktur berikut:
{
  "agendas": [
    { "title": "string", "date": "YYYY-MM-DD", "time": "HH:MM atau kosong", "place": "string", "with": "string", "review": false }
  ],
  "steps": [
    { "lane": "nama jalur", "text": "string", "review": false }
  ],
  "apps": [
    { "co": "nama perusahaan", "role": "posisi", "stage": 0, "note": "string", "review": false }
  ],
  "notes": [
    { "title": "judul singkat", "body": "isi lengkap", "review": false }
  ]
}
Konteks hari ini: ${HARI[t.getDay()]}, ${iso()}.
Jalur kerja yang sudah ada: ${JSON.stringify(laneNames)}.
Lamaran yang sudah tercatat: ${JSON.stringify(appNames)}.

Aturan ketat:
1. Masukan pengguna sering berisi typo, huruf tertukar, atau singkatan chat Indonesia (mis. bsk=besok, lusa, jm=jam, mtg=meeting, fup=follow up, tgl=tanggal, dgn=dengan, bmb=bimbingan). Pahami maksudnya dan tulis ulang dengan ejaan rapi yang natural.
2. Ubah waktu relatif ("hari ini", "besok", "lusa", nama hari terdekat) ke tanggal YYYY-MM-DD berdasarkan konteks hari ini. Jika kegiatan/agenda tidak menyebut tanggal pasti, gunakan "${iso()}" dan set "review": true.
3. Jangan menebak nama orang, nama perusahaan, nominal, atau jam yang tidak yakin. Pertahankan teks aslinya dan set "review": true.
4. Untuk "steps", cocokkan nama jalur yang paling mendekati daftar jalur yang sudah ada (walau typo).
5. Untuk "apps", cocokkan nama perusahaan jika sudah ada di daftar lamaran. stage: 0=Disiapkan, 1=Terkirim, 2=Interview, 3=Hasil.
6. Masukkan ide, prompt AI, referensi, atau catatan umum ke "notes". Pertahankan isi penting prompt secara utuh.
7. Kembalikan HANYA JSON valid dengan keempat array di atas (boleh kosong []).`;
};

const callJarvis = async text => {
  const apiKey = getApiKey().trim();
  if (!apiKey) {
    toast(`Masukkan API key ${AI_NAME} dulu di tab Lainnya.`);
    tab = 'more';
    render();
    return;
  }
  if (!navigator.onLine) {
    toast('Sedang offline. Catatan brain dump tetap tersimpan aman.');
    return;
  }

  jarvisBusy = true;
  render();

  try {
    const model = getModel().trim() || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildJarvisPrompt() }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      let detail = `Status ${res.status}`;
      try { const err = await res.json(); if (err?.error?.message) detail = err.error.message; } catch (_) {}
      throw new Error(detail);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    const items = [];
    (parsed.agendas || []).forEach(a => {
      if (!a.title) return;
      items.push({
        id: uid(), kind: 'agenda', checked: true, review: Boolean(a.review),
        data: {
          title: String(a.title).trim(),
          date: parseISO(a.date) ? a.date : iso(),
          time: String(a.time || '').trim(),
          place: String(a.place || '').trim(),
          with: String(a.with || '').trim()
        }
      });
    });
    (parsed.steps || []).forEach(st => {
      if (!st.text) return;
      const matchedLane = S.lanes.find(l => l.name.toLowerCase() === String(st.lane || '').toLowerCase()) || S.lanes[0];
      items.push({
        id: uid(), kind: 'step', checked: true, review: Boolean(st.review),
        data: {
          laneId: matchedLane ? matchedLane.id : null,
          laneName: matchedLane ? matchedLane.name : (st.lane || 'Jalur 1'),
          text: String(st.text).trim()
        }
      });
    });
    (parsed.apps || []).forEach(ap => {
      if (!ap.co) return;
      const existing = S.apps.find(x => x.co.toLowerCase() === String(ap.co).toLowerCase());
      items.push({
        id: uid(), kind: 'app', checked: true, review: Boolean(ap.review),
        data: {
          existingId: existing ? existing.id : null,
          co: existing ? existing.co : String(ap.co).trim(),
          role: String(ap.role || (existing ? existing.role : '')).trim(),
          stage: Math.max(0, Math.min(3, Number.isFinite(+ap.stage) ? +ap.stage : (existing ? existing.c : 0))),
          note: String(ap.note || '').trim()
        }
      });
    });
    (parsed.notes || []).forEach(nt => {
      if (!nt.title && !nt.body) return;
      items.push({
        id: uid(), kind: 'note', checked: true, review: Boolean(nt.review),
        data: {
          title: String(nt.title || 'Catatan').trim(),
          body: String(nt.body || '').trim()
        }
      });
    });

    if (!items.length) {
      toast(`${AI_NAME} tidak menemukan item untuk dipisahkan.`);
    } else {
      previewData = { items };
    }
  } catch (e) {
    toast(`Gagal terhubung ke ${AI_NAME}: ${e.message.slice(0, 70)}`);
  } finally {
    jarvisBusy = false;
    render();
  }
};

const applyPreview = () => {
  if (!previewData) return;
  let count = 0;
  previewData.items.filter(x => x.checked).forEach(x => {
    count++;
    if (x.kind === 'agenda') {
      S.agendas.push({ id: uid(), ...x.data, done: false });
    } else if (x.kind === 'step') {
      const target = S.lanes.find(l => l.id === x.data.laneId) || S.lanes[0];
      if (target) target.steps.push({ t: x.data.text, d: false });
    } else if (x.kind === 'app') {
      const existing = x.data.existingId ? S.apps.find(a => a.id === x.data.existingId) : null;
      if (existing) {
        if (x.data.role && !existing.role) existing.role = x.data.role;
        if (x.data.note) existing.note = existing.note ? `${existing.note} · ${x.data.note}` : x.data.note;
        if (x.data.stage > existing.c) {
          existing.c = x.data.stage;
          if (existing.c === 1 && !existing.sent) existing.sent = iso();
        }
      } else {
        S.apps.push({
          id: uid(),
          co: x.data.co,
          role: x.data.role,
          c: x.data.stage,
          sent: x.data.stage >= 1 ? iso() : '',
          note: x.data.note
        });
      }
    } else if (x.kind === 'note') {
      S.notes.unshift({ id: uid(), title: x.data.title, body: x.data.body });
    }
  });

  S.brainDump = '';
  previewData = null;
  jarvisSentMark = true;
  save();
  toast(`${count} item dirapikan oleh ${AI_NAME}.`);
  setTimeout(() => {
    jarvisSentMark = false;
    const btn = document.querySelector('[data-a="send-jarvis"]');
    if (btn && !jarvisBusy) {
      btn.classList.remove('is-sent');
      btn.textContent = `Send to ${AI_NAME}`;
    }
  }, 2500);
  render();
};

const testJarvisKey = async () => {
  const apiKey = getApiKey().trim();
  if (!apiKey) { toast('Simpan API key terlebih dulu.'); return; }
  if (!navigator.onLine) { toast('Perlu koneksi internet untuk tes.'); return; }
  toast(`Mengecek koneksi ${AI_NAME}…`);
  try {
    const model = getModel().trim() || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Balas hanya kata OK' }] }] })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    toast(`${AI_NAME} siap dipakai.`);
  } catch (e) {
    toast(`Key atau model bermasalah (${e.message}).`);
  }
};

/* ---------- Views ---------- */
const welcomeView = () => `
<div style="padding-top:24px">
  <h1>Ruang tenangmu.</h1>
  <p class="sub">Satu tempat di HP untuk agenda harian, tumpahan pikiran, jalur kerja, dan catatan. Semua data hanya tinggal di HP ini.</p>
  <div style="margin-top:24px">
    <button class="btn full" data-a="fresh">Mulai baru</button>
  </div>
  <details class="onb">
    <summary>Sudah punya cadangan data?</summary>
    <div style="padding-bottom:16px">
      <div class="field">Pilih file (.json) dari Files
        <input type="file" id="file" accept=".json,application/json">
      </div>
      <div class="field">Atau tempel teks cadangan
        <textarea id="paste" placeholder="Tempel isi file JSON di sini" style="min-height:96px"></textarea>
      </div>
      <button class="btn ghost full" data-a="paste">Impor data</button>
    </div>
  </details>
</div>`;

const stripHTML = () => {
  const base = todayDate();
  const datesWithAgenda = new Set(S.agendas.filter(a => !a.done).map(a => a.date));
  return `<div class="strip" role="group" aria-label="Pilih tanggal 7 hari ke depan">${
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const key = toISO(d);
      const has = datesWithAgenda.has(key);
      return `<button type="button" class="day${has ? ' has' : ''}" data-a="pick-date" data-d="${key}" aria-pressed="${selectedDate === key}">
        <small>${HARI_PENDEK[d.getDay()]}</small>
        <b>${d.getDate()}</b>
        <span class="dot" aria-hidden="true"></span>
      </button>`;
    }).join('')
  }</div>`;
};

const agendaRowHTML = a => {
  const metaParts = [a.time, a.place, a.with].filter(Boolean);
  return `<div class="item${a.done ? ' done' : ''}">
    <button type="button" class="chk-btn" data-a="ag-toggle" data-id="${a.id}" aria-pressed="${a.done}" aria-label="Tandai ${esc(a.title)}">
      <span class="chk-ring"><svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg></span>
    </button>
    <div class="item-body" role="button" tabindex="0" data-a="ag-open" data-id="${a.id}">
      <div class="item-title">${esc(a.title)}</div>
      ${metaParts.length ? `<div class="item-meta">${metaParts.map(m => `<span>${esc(m)}</span>`).join(' · ')}</div>` : ''}
    </div>
  </div>`;
};

const laneHTML = l => {
  const done = l.steps.filter(s => s.d).length;
  const total = l.steps.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const colObj = COLORS[l.color] || COLORS.k;
  const initial = (l.name.trim()[0] || 'J').toUpperCase();

  if (editLane === l.id) {
    return `<article class="lane" style="padding:16px">
      <div class="field">Nama jalur<input id="el-name" value="${esc(l.name)}"></div>
      <div class="field">Target singkat<input id="el-goal" value="${esc(l.goal)}"></div>
      <div class="field">Warna
        <div class="colors">${Object.entries(COLORS).map(([k, v]) =>
          `<button type="button" data-a="lane-color" data-c="${k}" aria-label="${v.label}" aria-pressed="${pickColor === k}" style="background:${v.hex}"></button>`
        ).join('')}</div>
      </div>
      <div class="row">
        <button class="btn" data-a="lane-save" data-id="${l.id}">Simpan</button>
        <button class="btn ghost" data-a="lane-cancel">Batal</button>
      </div>
      <div class="row"><button class="btn danger" data-a="lane-del" data-id="${l.id}">Hapus jalur ini</button></div>
    </article>`;
  }

  const isOpen = openLanes.has(l.id);
  return `<article class="lane">
    <button type="button" class="lane-head" data-a="lane-toggle" data-id="${l.id}" aria-expanded="${isOpen}">
      <div class="lane-row">
        <div class="lane-ic" style="background:${colObj.soft};color:${colObj.hex}">${esc(initial)}</div>
        <div class="lane-info">
          <div class="lane-name">${esc(l.name)}</div>
          ${l.goal ? `<div class="lane-goal">${esc(l.goal)}</div>` : ''}
        </div>
        <span class="lane-right"><span class="lane-cnt">${done}/${total}</span><svg class="lane-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></span>
      </div>
      <div class="track"><i style="width:${pct}%;background:${colObj.hex}"></i></div>
    </button>
    ${isOpen ? `<div class="lane-body">
      ${l.steps.length ? l.steps.map((s, i) => `
        <div class="item${s.d ? ' done' : ''}">
          <button type="button" class="chk-btn" data-a="step-toggle" data-id="${l.id}" data-i="${i}" aria-pressed="${s.d}" aria-label="Tandai ${esc(s.t)}">
            <span class="chk-ring"><svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg></span>
          </button>
          <div class="item-body"><div class="item-title">${esc(s.t)}</div></div>
          <button type="button" class="del-x" data-a="step-del" data-id="${l.id}" data-i="${i}" aria-label="Hapus langkah">×</button>
        </div>`).join('') : '<p class="empty" style="padding:12px 0">Belum ada langkah.</p>'}
      <form class="quick-add" data-form="step" data-id="${l.id}">
        <input placeholder="Tambah langkah…" aria-label="Tambah langkah">
        <button class="btn ghost" type="submit">Tambah</button>
      </form>
      <div class="lane-tools">
        <button type="button" class="btn text" data-a="lane-edit" data-id="${l.id}">Ubah jalur</button>
      </div>
    </div>` : ''}
  </article>`;
};

const todayView = () => {
  const t = todayDate();
  const isToday = selectedDate === iso();
  const dayAgendas = S.agendas
    .filter(a => a.date === selectedDate)
    .sort((a, b) => (a.done - b.done) || (a.time || '99:99').localeCompare(b.time || '99:99'));
  const doneCount = dayAgendas.filter(a => a.done).length;
  const visibleAgendas = hideDoneAgenda ? dayAgendas.filter(a => !a.done) : dayAgendas;
  const agendaHeading = isToday ? 'Agenda hari ini' : `Agenda ${formatShortDate(selectedDate)}`;
  const hasKey = Boolean(getApiKey().trim());

  return `
  <header class="head">
    <h1>${HARI[t.getDay()]}, ${t.getDate()} ${BULAN_PENDEK[t.getMonth()]}</h1>
    <p class="sub">${greeting(S.name)}</p>
  </header>

  <section class="card dump-card" aria-label="Brain dump">
    <div class="dump-head">
      <span class="dump-title">Brain dump</span>
      <span class="dump-status">${!navigator.onLine ? 'Offline · tersimpan' : S.brainDump.trim() ? 'Draft tersimpan' : 'Tulis bebas'}</span>
    </div>
    <textarea id="brain-dump" placeholder="Tumpahkan apa aja yang lagi kepikiran… (typo santai, mis. bsk jm 10 mtg pak Jayandi, fup lamaran X, simpan prompt...)">${esc(S.brainDump)}</textarea>
    <div class="dump-foot">
      ${hasKey ? '<span class="dump-hint">Otomatis masuk ke kolom</span>' : '<button type="button" class="dump-link" data-a="go-jarvis-cfg">Atur API key →</button>'}
      <button type="button" class="btn send-btn${jarvisBusy ? ' is-busy' : jarvisSentMark ? ' is-sent' : ''}" data-a="send-jarvis" ${jarvisBusy || !S.brainDump.trim() ? 'disabled' : ''}>
        ${jarvisBusy ? 'Merapikan…' : jarvisSentMark ? `Sent to ${AI_NAME} ✓` : `Send to ${AI_NAME}`}
      </button>
    </div>
  </section>

  ${stripHTML()}

  <div class="sec-head">
    <h2>${agendaHeading}</h2>
    ${doneCount ? `<button type="button" class="btn text" data-a="toggle-done">${hideDoneAgenda ? `Tampilkan (${doneCount})` : 'Sembunyikan selesai'}</button>` : '<button type="button" class="btn text" data-a="ag-new">+ Detail</button>'}
  </div>
  <section class="card tight">
    ${visibleAgendas.length ? visibleAgendas.map(agendaRowHTML).join('') : `<p class="empty">${isToday ? 'Belum ada agenda hari ini.' : 'Belum ada agenda di tanggal ini.'}</p>`}
    <form class="quick-add" data-form="quick-agenda">
      <input id="qa-input" placeholder="Tambah cepat untuk ${isToday ? 'hari ini' : formatShortDate(selectedDate)}…" aria-label="Tambah agenda cepat">
      <button class="btn ghost" type="submit">Tambah</button>
    </form>
  </section>

  <div class="sec-head">
    <h2>Jalur kerja</h2>
    <button type="button" class="btn text" data-a="lane-add">+ Jalur</button>
  </div>
  ${S.lanes.map(laneHTML).join('')}`;
};

const appCardHTML = a => {
  const n = daysSince(a.sent);
  const sent = a.c >= 1 && n !== null
    ? `<div class="app-meta">Terkirim ${n === 0 ? 'hari ini' : `${n} hari lalu`}${a.c === 1 && n >= 14 ? ' · <span class="fu">Waktunya follow up</span>' : ''}</div>`
    : '';
  return `<article class="card">
    <div class="app-co">${esc(a.co)}</div>
    ${a.role ? `<div class="app-role">${esc(a.role)}</div>` : ''}
    ${sent}
    ${a.note ? `<div class="app-meta selectable">${esc(a.note)}</div>` : ''}
    <div class="mv">
      ${a.c > 0 ? `<button type="button" data-a="left" data-id="${a.id}">← ${COLS[a.c - 1]}</button>` : ''}
      ${a.c < 3 ? `<button type="button" data-a="right" data-id="${a.id}">${COLS[a.c + 1]} →</button>` : ''}
    </div>
    <div class="mv">
      <button type="button" data-a="app-note" data-id="${a.id}">Ubah catatan</button>
      <button type="button" data-a="app-del" data-id="${a.id}" style="color:var(--danger)">Hapus</button>
    </div>
  </article>`;
};

const appsView = () => {
  const list = S.apps.filter(a => a.c === col);
  const fuCount = S.apps.filter(a => a.c === 1 && (daysSince(a.sent) ?? 0) >= 14).length;
  return `
  <header class="head">
    <h1>Lamaran</h1>
    <p class="sub">Pindahkan tahap lamaran kalau ada kabar.</p>
  </header>
  ${fuCount && col !== 1 ? `<div class="banner"><span>${fuCount} lamaran sudah ≥14 hari tanpa kabar.</span><button type="button" class="btn sm" data-a="col" data-c="1">Lihat</button></div>` : ''}
  <div class="seg" role="group" aria-label="Tahap lamaran">
    ${COLS.map((c, i) => `<button type="button" data-a="col" data-c="${i}" aria-pressed="${i === col}">${c}<span>${S.apps.filter(a => a.c === i).length}</span></button>`).join('')}
  </div>
  ${addingApp ? `<form class="card" data-form="app">
    <h3 style="margin-bottom:12px">Lamaran baru</h3>
    <div class="field">Perusahaan<input id="na-co" required placeholder="Contoh: PT Soriasi"></div>
    <div class="field">Posisi<input id="na-role" placeholder="Contoh: Business Solution Engineer"></div>
    <div class="field">Catatan<input id="na-note" placeholder="Link lowongan, nama HR, dsb."></div>
    <div class="row">
      <button class="btn" type="submit">Simpan</button>
      <button class="btn ghost" type="button" data-a="app-cancel">Batal</button>
    </div>
  </form>` : ''}
  ${list.map(appCardHTML).join('') || '<div class="card"><p class="empty">Belum ada lamaran di tahap ini.</p></div>'}`;
};

const notesListHTML = () => {
  const q = noteQuery.trim().toLowerCase();
  const list = q
    ? S.notes.filter(n => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
    : S.notes;
  return list.map(n => editNote === n.id ? `<div class="card">
    <div class="field">Judul<input id="en-title" value="${esc(n.title)}"></div>
    <div class="field">Isi<textarea id="en-body">${esc(n.body)}</textarea></div>
    <div class="row">
      <button class="btn" data-a="note-save" data-id="${n.id}">Simpan</button>
      <button class="btn ghost" data-a="note-cancel">Batal</button>
    </div>
    <div class="row"><button class="btn danger" data-a="note-del" data-id="${n.id}">Hapus catatan</button></div>
  </div>` : `<details class="note">
    <summary><span>${esc(n.title)}</span></summary>
    <div class="note-body selectable">${esc(n.body)}</div>
    <div class="row" style="padding-bottom:14px;margin-top:0">
      <button type="button" class="btn sm" data-a="note-copy" data-id="${n.id}">Salin isi</button>
      <button type="button" class="btn sm ghost" data-a="note-edit" data-id="${n.id}">Ubah</button>
    </div>
  </details>`).join('') || `<div class="card"><p class="empty">${q ? 'Tidak ada catatan yang cocok.' : 'Belum ada catatan.'}</p></div>`;
};

const notesView = () => `
  <header class="head">
    <h1>Catatan</h1>
    <p class="sub">Prompt AI, ide, dan catatan kerja. Jangan simpan password di sini.</p>
  </header>
  ${S.notes.length >= 4 ? `<div style="margin-bottom:14px"><input type="search" id="note-search" value="${esc(noteQuery)}" placeholder="Cari catatan atau prompt…" aria-label="Cari catatan"></div>` : ''}
  <div id="notes-list">${notesListHTML()}</div>`;

const moreView = () => {
  const backupAge = daysSince(S.lastBackup);
  const needBackup = (S.agendas.length + S.apps.length + S.notes.length) > 0 && (backupAge === null || backupAge >= 7);
  const keyVal = getApiKey();
  const modelVal = getModel();
  const presets = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

  return `
  <header class="head">
    <h1>Lainnya</h1>
    <p class="sub">Semua data disimpan lokal di HP ini.</p>
  </header>

  ${needBackup ? `<div class="banner"><span>${backupAge === null ? 'Belum pernah cadangkan data.' : `Terakhir cadangkan ${backupAge} hari lalu.`}</span><button type="button" class="btn sm" data-a="export">Cadangkan</button></div>` : ''}

  <section class="card">
    <h3 style="margin-bottom:6px">${AI_NAME} (Gemini API)</h3>
    <p class="sub" style="margin:0 0 12px;font-size:.875rem">Dipakai khusus untuk merapikan Brain dump. Key hanya disimpan di HP ini dan tidak ikut masuk file cadangan.</p>
    <form data-form="jarvis-cfg">
      <div class="field">Gemini API Key
        <input type="password" id="jk-input" value="${esc(keyVal)}" placeholder="AIza…" autocomplete="off">
      </div>
      <div class="field">Model Gemini
        <input id="jm-input" list="jm-list" value="${esc(modelVal)}" placeholder="${DEFAULT_MODEL}">
        <datalist id="jm-list">${presets.map(p => `<option value="${p}">`).join('')}</datalist>
      </div>
      <div class="row wrap">
        <button class="btn sm" type="submit">Simpan key</button>
        <button class="btn sm ghost" type="button" data-a="jarvis-test">Tes koneksi</button>
        ${keyVal ? `<button class="btn sm danger" type="button" data-a="jarvis-clear">Hapus key</button>` : ''}
      </div>
    </form>
  </section>

  <section class="card">
    <h3 style="margin-bottom:10px">Nama panggilan</h3>
    <form class="row" data-form="name" style="margin-top:0">
      <input id="nm" value="${esc(S.name)}" placeholder="Nama panggilan">
      <button class="btn" type="submit">Simpan</button>
    </form>
  </section>

  <section class="card">
    <h3 style="margin-bottom:6px">Cadangkan data</h3>
    <p class="sub" style="margin:0 0 12px;font-size:.875rem">Simpan file JSON ke Files atau iCloud secara berkala${S.lastBackup ? ` · terakhir ${formatShortDate(S.lastBackup)}` : ''}.</p>
    <div class="row wrap" style="margin-top:0">
      <button class="btn sm" data-a="export">Simpan file cadangan</button>
      <button class="btn sm ghost" data-a="copy">Salin teks JSON</button>
    </div>
  </section>

  <section class="card">
    <h3 style="margin-bottom:6px">Impor data</h3>
    <p class="sub" style="margin:0 0 12px;font-size:.875rem">Menimpa data saat ini di HP ini (API key ${AI_NAME} tetap aman).</p>
    <input type="file" id="file" accept=".json,application/json">
    <textarea id="paste" placeholder="Atau tempel teks JSON di sini" style="margin-top:10px;min-height:92px"></textarea>
    <div class="row"><button class="btn sm ghost" data-a="paste">Impor dari teks</button></div>
  </section>

  <section class="card">
    <h3 style="margin-bottom:6px">Hapus semua data</h3>
    <p class="sub" style="margin:0 0 10px;font-size:.875rem">Tindakan ini tidak bisa dibatalkan.</p>
    <button class="btn danger" data-a="wipe">Hapus semua data</button>
  </section>`;
};

/* ---------- Modals ---------- */
const renderModal = () => {
  const mr = $('#modal-root');
  if (previewData) {
    const groups = [
      { k: 'agenda', label: 'Agenda' },
      { k: 'step', label: 'Langkah jalur kerja' },
      { k: 'app', label: 'Lamaran' },
      { k: 'note', label: 'Catatan' }
    ];
    const selectedCount = previewData.items.filter(x => x.checked).length;
    mr.innerHTML = `<div class="backdrop" data-a="modal-close-bg">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Pratinjau ${AI_NAME}">
        <div class="modal-head">
          <h2>Hasil rapihan ${AI_NAME}</h2>
          <button type="button" class="btn text" data-a="prev-cancel">Tutup</button>
        </div>
        <p class="sub" style="margin-top:-6px;margin-bottom:12px">Cek sekilas. Hilangkan centang jika ada yang tidak ingin disimpan.</p>
        ${groups.map(g => {
          const items = previewData.items.filter(x => x.kind === g.k);
          if (!items.length) return '';
          return `<div class="prev-group">${g.label}</div>` + items.map(x => {
            let title = '', sub = '';
            if (x.kind === 'agenda') {
              title = x.data.title;
              sub = [formatShortDate(x.data.date), x.data.time, x.data.place, x.data.with].filter(Boolean).join(' · ');
            } else if (x.kind === 'step') {
              title = x.data.text;
              sub = `Masuk ke jalur: ${x.data.laneName}`;
            } else if (x.kind === 'app') {
              title = x.data.co + (x.data.role ? ` — ${x.data.role}` : '');
              sub = `${x.data.existingId ? 'Update' : 'Baru'} · ${COLS[x.data.stage]}${x.data.note ? ' · ' + x.data.note : ''}`;
            } else {
              title = x.data.title;
              sub = x.data.body.slice(0, 100) + (x.data.body.length > 100 ? '…' : '');
            }
            return `<label class="prev-card">
              <input type="checkbox" data-a="prev-toggle" data-id="${x.id}" ${x.checked ? 'checked' : ''}>
              <div class="prev-info">
                <b>${esc(title)} ${x.review ? '<span class="pill warn">? Cek lagi</span>' : ''}</b>
                <small>${esc(sub)}</small>
              </div>
            </label>`;
          }).join('');
        }).join('')}
        <div class="row" style="margin-top:16px">
          <button type="button" class="btn full" data-a="prev-apply" ${selectedCount ? '' : 'disabled'}>Masukkan ${selectedCount} item</button>
        </div>
      </div>
    </div>`;
    return;
  }

  if (agendaModal) {
    const { mode, item } = agendaModal;
    mr.innerHTML = `<div class="backdrop" data-a="modal-close-bg">
      <div class="modal" role="dialog" aria-modal="true" aria-label="${mode === 'edit' ? 'Detail agenda' : 'Agenda baru'}">
        <div class="modal-head">
          <h2>${mode === 'edit' ? 'Detail agenda' : 'Agenda baru'}</h2>
          <button type="button" class="btn text" data-a="ag-close">Tutup</button>
        </div>
        <form data-form="agenda-modal">
          <div class="field">Kegiatan<input id="am-title" required value="${esc(item.title)}" placeholder="Contoh: Meeting tim sales"></div>
          <div class="row" style="margin-top:0">
            <div class="field" style="flex:1">Tanggal<input type="date" id="am-date" value="${esc(item.date)}"></div>
            <div class="field" style="flex:1">Jam (opsional)<input type="time" id="am-time" value="${esc(item.time)}"></div>
          </div>
          <div class="field">Tempat (opsional)<input id="am-place" value="${esc(item.place)}" placeholder="Kantor / Online"></div>
          <div class="field">Dengan siapa (opsional)<input id="am-with" value="${esc(item.with)}" placeholder="Nama orang"></div>
          <div class="row">
            <button class="btn full" type="submit">Simpan</button>
          </div>
        </form>
        ${mode === 'edit' ? `<div class="row" style="margin-top:12px">
          <button type="button" class="btn ghost full" data-a="ag-ics" data-id="${item.id}">Kirim ke Kalender (.ics)</button>
          <button type="button" class="btn danger" data-a="ag-del" data-id="${item.id}">Hapus</button>
        </div>` : ''}
      </div>
    </div>`;
    return;
  }

  mr.innerHTML = '';
};

let fabTucked = false;
let lastScrollY = 0;

const updateBadge = () => {
  const b = $('#apps-badge');
  if (!b || !S) return;
  const fu = S.apps.filter(a => a.c === 1 && (daysSince(a.sent) ?? 0) >= 14).length;
  b.textContent = fu > 9 ? '9+' : String(fu);
  b.hidden = fu === 0;
};

const updateFab = () => {
  const fab = $('#fab');
  if (!fab) return;
  const show = Boolean(S) && !previewData && !agendaModal && tab !== 'more';
  fab.hidden = !show;
  if (!show) return;
  const labels = { today: 'Tambah agenda', apps: 'Tambah lamaran', notes: 'Tambah catatan' };
  fab.setAttribute('aria-label', labels[tab] || 'Tambah');
  fab.classList.toggle('tucked', fabTucked);
};

const render = () => {
  const scrollY = window.scrollY;
  document.querySelectorAll('.tabbar button').forEach(b => {
    if (b.dataset.tab === tab && S) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('.tabbar').style.display = S ? '' : 'none';
  $('#root').innerHTML = !S
    ? welcomeView()
    : tab === 'apps' ? appsView()
    : tab === 'notes' ? notesView()
    : tab === 'more' ? moreView()
    : todayView();
  updateBadge();
  renderModal();
  updateFab();
  if (S) window.scrollTo(0, scrollY);
};

/* ---------- Events ---------- */
const laneById = id => S.lanes.find(l => l.id === id);
const appById = id => S.apps.find(a => a.id === id);
const agendaById = id => S.agendas.find(a => a.id === id);

document.addEventListener('input', e => {
  if (e.target.id === 'brain-dump' && S) {
    S.brainDump = e.target.value;
    save();
    const btn = document.querySelector('[data-a="send-jarvis"]');
    if (btn && !jarvisBusy) {
      btn.disabled = !S.brainDump.trim();
      if (S.brainDump.trim() && jarvisSentMark) {
        jarvisSentMark = false;
        btn.classList.remove('is-sent');
        btn.textContent = `Send to ${AI_NAME}`;
      }
    }
    const st = document.querySelector('.dump-status');
    if (st && navigator.onLine) st.textContent = S.brainDump.trim() ? 'Draft tersimpan' : 'Tulis bebas';
  } else if (e.target.id === 'note-search') {
    noteQuery = e.target.value;
    const box = $('#notes-list');
    if (box) box.innerHTML = notesListHTML();
  }
});

document.addEventListener('click', e => {
  const tb = e.target.closest('[data-tab]');
  if (tb) {
    tab = tb.dataset.tab;
    editLane = editNote = null;
    addingApp = false;
    wipeArmed = false;
    fabTucked = false;
    lastScrollY = 0;
    render();
    window.scrollTo(0, 0);
    return;
  }

  if (e.target.matches('[data-a="modal-close-bg"]')) {
    previewData = null;
    agendaModal = null;
    renderModal();
    updateFab();
    return;
  }

  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;

  switch (a) {
    case 'fresh':
      S = blank(); save(); tab = 'today'; break;
    case 'paste': {
      const t = $('#paste')?.value.trim();
      if (!t) return;
      if (!loadJSON(t)) return;
      toast('Data berhasil diimpor.'); tab = 'today'; break;
    }
    case 'send-jarvis':
      if (!S.brainDump.trim() || jarvisBusy) return;
      callJarvis(S.brainDump.trim());
      return;
    case 'prev-cancel':
      previewData = null; renderModal(); updateFab(); return;
    case 'prev-apply':
      applyPreview(); return;
    case 'pick-date':
      selectedDate = b.dataset.d; break;
    case 'toggle-done':
      hideDoneAgenda = !hideDoneAgenda; break;
    case 'ag-toggle': {
      const ag = agendaById(id);
      if (ag) { ag.done = !ag.done; save(); }
      break;
    }
    case 'fab':
      if (tab === 'today') {
        agendaModal = { mode: 'add', item: { id: uid(), title: '', date: selectedDate, time: '', place: '', with: '' } };
        renderModal();
        updateFab();
        setTimeout(() => $('#am-title')?.focus(), 60);
      } else if (tab === 'apps') {
        addingApp = true;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => $('#na-co')?.focus(), 120);
      } else if (tab === 'notes') {
        const n = { id: uid(), title: 'Catatan baru', body: '' };
        S.notes.unshift(n); editNote = n.id; save(); render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => $('#en-title')?.focus(), 120);
      }
      return;
    case 'go-jarvis-cfg':
      tab = 'more';
      fabTucked = false;
      render();
      setTimeout(() => { $('#jk-input')?.scrollIntoView({ block: 'center' }); $('#jk-input')?.focus(); }, 60);
      return;
    case 'ag-new':
      agendaModal = { mode: 'add', item: { id: uid(), title: '', date: selectedDate, time: '', place: '', with: '' } };
      renderModal();
      updateFab();
      setTimeout(() => $('#am-title')?.focus(), 50);
      return;
    case 'ag-open': {
      const ag = agendaById(id);
      if (!ag) return;
      agendaModal = { mode: 'edit', item: { ...ag } };
      renderModal();
      updateFab();
      return;
    }
    case 'ag-close':
      agendaModal = null; renderModal(); updateFab(); return;
    case 'ag-ics': {
      const ag = agendaById(id);
      if (ag) exportICS(ag);
      return;
    }
    case 'ag-del':
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Ketuk lagi'; return; }
      S.agendas = S.agendas.filter(x => x.id !== id);
      agendaModal = null; save(); toast('Agenda dihapus.'); break;
    case 'lane-toggle':
      if (openLanes.has(id)) openLanes.delete(id); else openLanes.add(id);
      break;
    case 'lane-edit':
      editLane = id; pickColor = laneById(id)?.color || 'k'; openLanes.add(id); break;
    case 'lane-cancel':
      editLane = null; break;
    case 'lane-color':
      pickColor = b.dataset.c;
      document.querySelectorAll('[data-a="lane-color"]').forEach(x => x.setAttribute('aria-pressed', x === b));
      return;
    case 'lane-save': {
      const l = laneById(id);
      if (l) {
        l.name = $('#el-name').value.trim() || l.name;
        l.goal = $('#el-goal').value.trim();
        l.color = pickColor || l.color;
      }
      editLane = null; save(); break;
    }
    case 'lane-del':
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yakin? Ketuk lagi'; return; }
      S.lanes = S.lanes.filter(l => l.id !== id); editLane = null; openLanes.delete(id); save(); break;
    case 'lane-add': {
      const l = { id: uid(), name: 'Jalur baru', goal: '', color: 'p', steps: [] };
      S.lanes.push(l); editLane = l.id; pickColor = 'p'; openLanes.add(l.id); save(); break;
    }
    case 'step-toggle': {
      const l = laneById(id), i = +b.dataset.i;
      if (l && l.steps[i]) { l.steps[i].d = !l.steps[i].d; save(); }
      break;
    }
    case 'step-del': {
      const l = laneById(id);
      if (l) { l.steps.splice(+b.dataset.i, 1); save(); }
      break;
    }
    case 'col':
      col = +b.dataset.c; break;
    case 'left':
    case 'right': {
      const x = appById(id);
      if (!x) return;
      x.c = Math.max(0, Math.min(3, x.c + (a === 'right' ? 1 : -1)));
      if (x.c === 1 && !x.sent) x.sent = iso();
      save();
      toast(`Dipindah ke ${COLS[x.c]}.`);
      break;
    }
    case 'app-add':
      addingApp = !addingApp; break;
    case 'app-cancel':
      addingApp = false; break;
    case 'app-note': {
      const x = appById(id);
      const card = b.closest('.card');
      if (!x || !card) return;
      card.querySelector('.mv').insertAdjacentHTML('beforebegin', `<form class="row" data-form="app-note" data-id="${x.id}"><input value="${esc(x.note)}" aria-label="Catatan lamaran"><button class="btn sm" type="submit">Simpan</button></form>`);
      b.disabled = true;
      card.querySelector('[data-form="app-note"] input').focus();
      return;
    }
    case 'app-del':
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Ketuk lagi'; return; }
      S.apps = S.apps.filter(x => x.id !== id); save(); break;
    case 'note-add': {
      const n = { id: uid(), title: 'Catatan baru', body: '' };
      S.notes.unshift(n); editNote = n.id; save(); break;
    }
    case 'note-edit':
      editNote = id; break;
    case 'note-cancel':
      editNote = null; break;
    case 'note-save': {
      const n = S.notes.find(x => x.id === id);
      if (n) {
        n.title = $('#en-title').value.trim() || 'Tanpa judul';
        n.body = $('#en-body').value;
      }
      editNote = null; save(); break;
    }
    case 'note-del':
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yakin? Ketuk lagi'; return; }
      S.notes = S.notes.filter(x => x.id !== id); editNote = null; save(); break;
    case 'note-copy': {
      const n = S.notes.find(x => x.id === id);
      if (!n) return;
      navigator.clipboard.writeText(n.body || n.title).then(() => toast('Isi catatan disalin.'), () => toast('Gagal menyalin.'));
      return;
    }
    case 'jarvis-test':
      testJarvisKey(); return;
    case 'jarvis-clear':
      localStorage.removeItem(API_KEY_STORAGE);
      toast(`API key ${AI_NAME} dihapus.`);
      break;
    case 'export': {
      S.lastBackup = iso();
      save();
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const file = new File([blob], `dashboard-cadangan-${iso()}.json`, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(() => {});
      } else {
        const u = URL.createObjectURL(blob);
        const l = document.createElement('a');
        l.href = u; l.download = file.name;
        document.body.appendChild(l); l.click(); l.remove();
        setTimeout(() => URL.revokeObjectURL(u), 4000);
      }
      render();
      return;
    }
    case 'copy':
      S.lastBackup = iso();
      save();
      navigator.clipboard.writeText(JSON.stringify(S)).then(() => { toast('Data JSON disalin (tanpa API key).'); render(); }, () => toast('Gagal menyalin.'));
      return;
    case 'wipe':
      if (!wipeArmed) { wipeArmed = true; b.textContent = 'Yakin? Ketuk lagi untuk hapus semua'; return; }
      localStorage.removeItem(KEY);
      S = null; wipeArmed = false; tab = 'today'; break;
    default:
      return;
  }
  render();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.a === 'prev-toggle' && previewData) {
    const item = previewData.items.find(x => x.id === t.dataset.id);
    if (item) { item.checked = t.checked; renderModal(); }
    return;
  }
  if (t.id === 'file' && t.files[0]) {
    t.files[0].text().then(txt => {
      if (loadJSON(txt)) { toast('Data berhasil diimpor.'); tab = 'today'; render(); }
    });
  }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form;
  if (kind === 'quick-agenda') {
    const inp = f.querySelector('input');
    const title = inp.value.trim();
    if (!title) return;
    S.agendas.push({ id: uid(), title, date: selectedDate, time: '', place: '', with: '', done: false });
  } else if (kind === 'agenda-modal' && agendaModal) {
    const title = $('#am-title').value.trim();
    if (!title) return;
    const payload = {
      id: agendaModal.item.id,
      title,
      date: $('#am-date').value || selectedDate,
      time: $('#am-time').value || '',
      place: $('#am-place').value.trim(),
      with: $('#am-with').value.trim()
    };
    if (agendaModal.mode === 'edit') {
      const target = agendaById(payload.id);
      if (target) Object.assign(target, payload);
    } else {
      S.agendas.push({ ...payload, done: false });
      selectedDate = payload.date;
    }
    agendaModal = null;
  } else if (kind === 'step') {
    const inp = f.querySelector('input');
    const v = inp.value.trim();
    if (!v) return;
    laneById(f.dataset.id)?.steps.push({ t: v, d: false });
  } else if (kind === 'app') {
    const co = $('#na-co').value.trim();
    if (!co) return;
    S.apps.push({ id: uid(), co, role: $('#na-role').value.trim(), c: 0, sent: '', note: $('#na-note').value.trim() });
    addingApp = false; col = 0;
  } else if (kind === 'app-note') {
    const x = appById(f.dataset.id);
    if (x) x.note = f.querySelector('input').value.trim();
  } else if (kind === 'name') {
    S.name = $('#nm').value.trim();
    toast('Nama panggilan tersimpan.');
  } else if (kind === 'jarvis-cfg') {
    const k = $('#jk-input').value.trim();
    const m = $('#jm-input').value.trim() || DEFAULT_MODEL;
    if (k) localStorage.setItem(API_KEY_STORAGE, k); else localStorage.removeItem(API_KEY_STORAGE);
    localStorage.setItem(MODEL_STORAGE, m);
    toast(`Pengaturan ${AI_NAME} tersimpan.`);
  } else {
    return;
  }
  save();
  render();
});

document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-a]')) {
    e.preventDefault();
    e.target.click();
  }
});

window.addEventListener('scroll', () => {
  const fab = $('#fab');
  if (!fab || fab.hidden) return;
  const y = Math.max(0, window.scrollY);
  const nearBottom = (y + window.innerHeight) >= (document.documentElement.scrollHeight - 60);
  if (y <= 40 || nearBottom) {
    fabTucked = false;
  } else if (y - lastScrollY > 10) {
    fabTucked = true;
  } else if (lastScrollY - y > 6) {
    fabTucked = false;
  }
  fab.classList.toggle('tucked', fabTucked);
  lastScrollY = y;
}, { passive: true });

window.addEventListener('online', () => { if (S && tab === 'today') render(); });
window.addEventListener('offline', () => { if (S && tab === 'today') render(); });

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
