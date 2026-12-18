{
// Semua data hanya disimpan di perangkat ini (localStorage). Tidak ada server.
const KEY = 'dashboard-data-v1';
const COLORS = { k: '#00463c', m: '#1f4fd8', s: '#c2410c', p: '#7c3aed' };
const COLS = ['Disiapkan', 'Terkirim', 'Interview', 'Hasil'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const todayDate = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const iso = () => { const t = todayDate(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const daysSince = d => { if (!d) return null; const [y, m, dd] = d.split('-').map(Number); return Math.round((todayDate() - new Date(y, m - 1, dd)) / 864e5); };

const blank = () => ({
  v: 1, name: '',
  lanes: [
    { id: uid(), name: 'Jalur 1', goal: 'Tulis target jalur ini', color: 'k', steps: [] },
    { id: uid(), name: 'Jalur 2', goal: 'Tulis target jalur ini', color: 'm', steps: [] },
    { id: uid(), name: 'Jalur 3', goal: 'Tulis target jalur ini', color: 's', steps: [] }
  ],
  apps: [], notes: []
});

let S = null;
try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
let tab = 'today', col = 1, editLane = null, editNote = null, adding = false;

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Gagal menyimpan. Memori HP mungkin penuh.'); }
};
let tt = null;
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2200); };

const valid = d => d && Array.isArray(d.lanes) && Array.isArray(d.apps) && Array.isArray(d.notes);
const load = text => {
  let d; try { d = JSON.parse(text); } catch (e) { toast('Isi file bukan data yang benar'); return false; }
  if (!valid(d)) { toast('Format data tidak dikenali'); return false; }
  d.lanes.forEach(l => { l.id = l.id || uid(); l.steps = l.steps || []; l.color = COLORS[l.color] ? l.color : 'k'; });
  d.apps.forEach(a => { a.id = a.id || uid(); a.c = Math.max(0, Math.min(3, +a.c || 0)); });
  d.notes.forEach(n => { n.id = n.id || uid(); });
  S = d; save(); return true;
};

/* ---------- Tampilan ---------- */
const welcome = () => `
<h1>Selamat datang</h1>
<p class="sub">Belum ada data di HP ini. Pilih salah satu.</p>
<div class="sheet"><h3>Impor file data</h3><p>Kalau kamu punya file data (.json), pilih dari Files.</p>
<input type="file" id="file" accept=".json,application/json"></div>
<div class="sheet"><h3>Tempel teks data</h3><textarea id="paste" placeholder="Tempel isi file data di sini"></textarea>
<div class="row"><button class="btn" data-a="paste">Impor</button></div></div>
<button class="btn ghost" data-a="fresh">Mulai dari kosong</button>`;

const laneHTML = l => {
  const done = l.steps.filter(s => s.d).length, total = l.steps.length;
  const pct = total ? Math.round(done / total * 100) : 0;
  if (editLane === l.id) return `<article class="lane"><div class="steps" style="padding-top:16px">
<div class="field">Nama jalur<input id="el-name" value="${esc(l.name)}"></div>
<div class="field">Target<input id="el-goal" value="${esc(l.goal)}"></div>
<div class="field">Warna<div class="colors">${Object.entries(COLORS).map(([k, v]) => `<button type="button" data-a="lane-color" data-c="${k}" aria-label="Warna ${k}" aria-pressed="${l.color === k}" style="background:${v}"></button>`).join('')}</div></div>
<div class="row"><button class="btn" data-a="lane-save" data-id="${l.id}">Simpan</button><button class="btn ghost" data-a="lane-cancel">Batal</button></div>
<div class="row"><button class="btn danger" data-a="lane-del" data-id="${l.id}">Hapus jalur ini</button></div></div></article>`;
  return `<article class="lane"><div class="top" style="background:${COLORS[l.color]}">
<small><span>${esc(l.name)}</span><button type="button" data-a="lane-edit" data-id="${l.id}">Ubah</button></small>
<div class="goal">${esc(l.goal)}</div>
<div class="num"><b>${done}/${total}</b><span>langkah selesai</span></div>
<div class="track"><i style="width:${pct}%"></i></div></div>
<div class="steps">${l.steps.map((s, i) => `<div class="step"><label><input type="checkbox" data-a="step" data-id="${l.id}" data-i="${i}" ${s.d ? 'checked' : ''} style="accent-color:${COLORS[l.color]}"><span>${esc(s.t)}</span></label><button type="button" class="x" data-a="step-del" data-id="${l.id}" data-i="${i}" aria-label="Hapus langkah">×</button></div>`).join('')}
<form class="row" data-form="step" data-id="${l.id}"><input placeholder="Tambah langkah" aria-label="Tambah langkah"><button class="btn" type="submit">Tambah</button></form></div></article>`;
};

const today = () => {
  const t = todayDate();
  const wait = S.apps.filter(a => a.c === 1).length;
  const fu = S.apps.filter(a => a.c === 1 && daysSince(a.sent) >= 14).length;
  return `<h1>Halo${S.name ? ', ' + esc(S.name) : ''}.</h1>
<p class="sub">${HARI[t.getDay()]}, ${t.getDate()} ${BULAN[t.getMonth()]}. ${wait} lamaran menunggu kabar${fu ? `, ${fu} sudah waktunya di-follow up` : ''}.</p>
${S.lanes.map(laneHTML).join('')}
<button class="btn ghost" data-a="lane-add">Tambah jalur</button>`;
};

const cardHTML = a => {
  const n = daysSince(a.sent);
  const sent = a.c >= 1 && n !== null ? `<div class="d">Terkirim ${n} hari lalu${a.c === 1 && n >= 14 ? ' · <span class="fu">waktunya follow up</span>' : ''}</div>` : '';
  return `<div class="card"><b>${esc(a.co)}</b><span class="r">${esc(a.role)}</span>${sent}${a.note ? `<div class="d r">${esc(a.note)}</div>` : ''}
<div class="mv">${a.c > 0 ? `<button type="button" data-a="left" data-id="${a.id}">← ${COLS[a.c - 1]}</button>` : ''}${a.c < 3 ? `<button type="button" data-a="right" data-id="${a.id}">${COLS[a.c + 1]} →</button>` : ''}</div>
<div class="mv"><button type="button" data-a="app-note" data-id="${a.id}">Ubah catatan</button><button type="button" data-a="app-del" data-id="${a.id}">Hapus</button></div></div>`;
};

const apps = () => {
  const list = S.apps.filter(a => a.c === col);
  return `<h1>Lamaran</h1><p class="sub">Geser kartu ke kolom berikutnya kalau ada kabar.</p>
<div class="seg" role="group" aria-label="Kolom">${COLS.map((c, i) => `<button type="button" data-a="col" data-c="${i}" aria-pressed="${i === col}">${c}<span>${S.apps.filter(a => a.c === i).length}</span></button>`).join('')}</div>
${adding ? `<form class="sheet" data-form="app"><h3>Lamaran baru</h3>
<div class="field">Perusahaan<input id="na-co" required></div>
<div class="field">Posisi<input id="na-role"></div>
<div class="field">Catatan<input id="na-note"></div>
<div class="row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-a="app-cancel">Batal</button></div></form>`
      : `<button class="btn ghost" data-a="app-add" style="width:100%;margin-bottom:16px">Tambah lamaran</button>`}
${list.map(cardHTML).join('') || '<p class="empty">Kosong</p>'}`;
};

const notes = () => `<h1>Catatan</h1><p class="sub">Arsip dan hal yang perlu diingat.</p>
${S.notes.map(n => editNote === n.id ? `<div class="sheet">
<div class="field">Judul<input id="en-title" value="${esc(n.title)}"></div>
<div class="field">Isi<textarea id="en-body">${esc(n.body)}</textarea></div>
<label class="step" style="border:0"><input type="checkbox" id="en-secret" ${n.secret ? 'checked' : ''}><span>Tandai rahasia</span></label>
<div class="row"><button class="btn" data-a="note-save" data-id="${n.id}">Simpan</button><button class="btn ghost" data-a="note-cancel">Batal</button></div>
<div class="row"><button class="btn danger" data-a="note-del" data-id="${n.id}">Hapus catatan</button></div></div>`
  : `<details class="note"><summary><span>${esc(n.title)}</span>${n.secret ? '<span class="lock">Rahasia</span>' : ''}</summary><div class="body">${esc(n.body)}</div>
<div class="row" style="margin:-6px 0 14px"><button class="btn ghost" data-a="note-edit" data-id="${n.id}">Ubah</button></div></details>`).join('') || '<p class="empty">Belum ada catatan</p>'}
<div class="row" style="margin-top:16px"><button class="btn ghost" data-a="note-add">Tambah catatan</button></div>`;

const more = () => `<h1>Lainnya</h1><p class="sub">Data kamu hanya ada di HP ini. Simpan cadangan sesekali.</p>
<div class="sheet"><h3>Nama panggilan</h3><form class="row" data-form="name"><input id="nm" value="${esc(S.name)}" placeholder="Nama"><button class="btn" type="submit">Simpan</button></form></div>
<div class="sheet"><h3>Cadangkan data</h3><p>Simpan file cadangan ke Files atau iCloud. Kalau HP ganti atau data hilang, impor lagi file ini.</p>
<div class="row"><button class="btn" data-a="export">Simpan file cadangan</button><button class="btn ghost" data-a="copy">Salin teks</button></div></div>
<div class="sheet"><h3>Impor data</h3><p>Ini akan menimpa semua data di HP ini.</p><input type="file" id="file" accept=".json,application/json">
<textarea id="paste" placeholder="Atau tempel teks data di sini" style="margin-top:10px;min-height:100px"></textarea>
<div class="row"><button class="btn ghost" data-a="paste">Impor dari teks</button></div></div>
<div class="sheet"><h3>Hapus semua data</h3><p>Tidak bisa dibatalkan.</p><button class="btn danger" data-a="wipe">Hapus semua data</button></div>`;

const render = () => {
  document.querySelectorAll('.tabbar button').forEach(b => { if (b.dataset.tab === tab && S) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('.tabbar').style.display = S ? '' : 'none';
  $('#root').innerHTML = !S ? welcome() : tab === 'apps' ? apps() : tab === 'notes' ? notes() : tab === 'more' ? more() : today();
};

/* ---------- Aksi ---------- */
let pickColor = null, wipeArmed = false;
const lane = id => S.lanes.find(l => l.id === id);
const app = id => S.apps.find(a => a.id === id);

document.addEventListener('click', e => {
  const tb = e.target.closest('[data-tab]');
  if (tb) { tab = tb.dataset.tab; editLane = editNote = null; adding = false; render(); window.scrollTo(0, 0); return; }
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  switch (a) {
    case 'fresh': S = blank(); save(); break;
    case 'paste': { const t = $('#paste').value.trim(); if (!t) return; if (!load(t)) return; toast('Data berhasil diimpor'); tab = 'today'; break; }
    case 'lane-edit': editLane = id; pickColor = lane(id).color; break;
    case 'lane-cancel': editLane = null; break;
    case 'lane-color': pickColor = b.dataset.c; document.querySelectorAll('[data-a=lane-color]').forEach(x => x.setAttribute('aria-pressed', x === b)); return;
    case 'lane-save': { const l = lane(id); l.name = $('#el-name').value.trim() || l.name; l.goal = $('#el-goal').value.trim(); l.color = pickColor || l.color; editLane = null; save(); break; }
    case 'lane-del': if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yakin? Ketuk lagi untuk hapus'; return; } S.lanes = S.lanes.filter(l => l.id !== id); editLane = null; save(); break;
    case 'lane-add': { const l = { id: uid(), name: 'Jalur baru', goal: '', color: 'p', steps: [] }; S.lanes.push(l); editLane = l.id; pickColor = 'p'; save(); break; }
    case 'step-del': lane(id).steps.splice(+b.dataset.i, 1); save(); break;
    case 'col': col = +b.dataset.c; break;
    case 'left': case 'right': { const x = app(id); x.c = Math.max(0, Math.min(3, x.c + (a === 'right' ? 1 : -1))); if (x.c === 1 && !x.sent) x.sent = iso(); col = x.c; save(); toast('Dipindah ke ' + COLS[x.c]); break; }
    case 'app-add': adding = true; break;
    case 'app-cancel': adding = false; break;
    case 'app-note': { const x = app(id); const card = b.closest('.card'); card.querySelector('.mv').insertAdjacentHTML('beforebegin', `<form class="row" data-form="app-note" data-id="${x.id}"><input value="${esc(x.note)}" aria-label="Catatan"><button class="btn" type="submit">Simpan</button></form>`); b.disabled = true; card.querySelector('[data-form=app-note] input').focus(); return; }
    case 'app-del': if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Ketuk lagi'; return; } S.apps = S.apps.filter(x => x.id !== id); save(); break;
    case 'note-add': { const n = { id: uid(), title: 'Catatan baru', body: '', secret: false }; S.notes.push(n); editNote = n.id; save(); break; }
    case 'note-edit': editNote = id; break;
    case 'note-cancel': editNote = null; break;
    case 'note-save': { const n = S.notes.find(x => x.id === id); n.title = $('#en-title').value.trim() || 'Tanpa judul'; n.body = $('#en-body').value; n.secret = $('#en-secret').checked; editNote = null; save(); break; }
    case 'note-del': if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yakin? Ketuk lagi untuk hapus'; return; } S.notes = S.notes.filter(x => x.id !== id); editNote = null; save(); break;
    case 'export': {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const file = new File([blob], `dashboard-cadangan-${iso()}.json`, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); }
      else { const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = file.name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
      return;
    }
    case 'copy': navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast('Data disalin'), () => toast('Gagal menyalin')); return;
    case 'wipe': if (!wipeArmed) { wipeArmed = true; b.textContent = 'Yakin? Ketuk lagi untuk menghapus semua'; return; } localStorage.removeItem(KEY); S = null; wipeArmed = false; tab = 'today'; break;
    default: return;
  }
  render();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.a === 'step') { lane(t.dataset.id).steps[+t.dataset.i].d = t.checked; save(); render(); return; }
  if (t.id === 'file' && t.files[0]) { t.files[0].text().then(txt => { if (load(txt)) { toast('Data berhasil diimpor'); tab = 'today'; render(); } }); }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form;
  if (kind === 'step') { const v = f.querySelector('input').value.trim(); if (!v) return; lane(f.dataset.id).steps.push({ t: v, d: false }); }
  else if (kind === 'app') { const co = $('#na-co').value.trim(); if (!co) return; S.apps.push({ id: uid(), co, role: $('#na-role').value.trim(), c: 0, sent: '', note: $('#na-note').value.trim() }); adding = false; col = 0; }
  else if (kind === 'app-note') { app(f.dataset.id).note = f.querySelector('input').value.trim(); }
  else if (kind === 'name') { S.name = $('#nm').value.trim(); toast('Tersimpan'); }
  else return;
  save(); render();
});

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
