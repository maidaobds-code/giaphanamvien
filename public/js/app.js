/* Gia Phả Làng — giao diện chính */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = Tree.esc;

const S = {
  me: null, settings: {}, persons: [], users: [], proposals: [], clanOwners: {},
  gens: new Map(),
  viewerId: null,
  tree: { k: 1, tx: 0, ty: 0, selected: null, highlight: null, fitted: false, focus: null, clan: '' },
  rel: { qa: '', aa: '', qb: '', ab: '', a: null, b: null },
  hist: { status: 'all', personId: '', q: '' },
  list: { q: '', gender: '', life: '', ho: '', clan: '', sort: 'gen' },
  print: { clan: '', a: '', b: '', mode: 'branches', desc: true, maxGen: 0, titles: '', paper: 'A3', orient: 'auto', subtitle: '' }
};

const FIELD_LABELS = {
  hoTen: 'Họ tên', gioiTinh: 'Giới tính', ngaySinh: 'Ngày sinh', ngayMat: 'Ngày mất', conThu: 'Con thứ',
  fatherId: 'Cha', motherId: 'Mẹ', spouseIds: 'Vợ / chồng', childIds: 'Là cha/mẹ của', hoGiaDinh: 'Hộ gia đình',
  laChuHo: 'Chủ hộ', queQuan: 'Quê quán', ngheNghiep: 'Nghề nghiệp', diaChi: 'Địa chỉ', ghiChu: 'Ghi chú',
  newFather: 'Cha (thêm mới)', newMother: 'Mẹ (thêm mới)', newSpouses: 'Vợ / chồng (thêm mới)'
};
const TYPE_LABELS = { create: 'Thêm người', update: 'Sửa thông tin', delete: 'Xóa người', link: 'Liên kết tài khoản' };
const STATUS = {
  pending: ['Chờ xác nhận', 'yellow'], approved: ['Đã áp dụng', 'green'], rejected: ['Bị từ chối', 'red'],
  cancelled: ['Đã hủy', 'gray'], failed: ['Lỗi áp dụng', 'red']
};

// ------------------------------------------------------------------ tiện ích
async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && S.me && path !== '/api/login') { S.me = null; renderAuth(); }
    throw new Error(data.error || 'Có lỗi xảy ra');
  }
  return data;
}
function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg;
  $('#toast-wrap').appendChild(t);
  setTimeout(() => t.remove(), type === 'err' ? 5000 : 3500);
}
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const P = id => Kin.get(id);
const fmtTime = iso => iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '';
function fmtDate(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return d ? `${d}/${m}/${y}` : m ? `${m}/${y}` : y;
}
function initials(name) { const w = name.trim().split(/\s+/); return (w[w.length - 1] || '?').charAt(0).toUpperCase(); }
function avatar(p, size) {
  const st = size ? ` style="width:${size}px;height:${size}px;font-size:${Math.round(size * .4)}px"` : '';
  return `<span class="avatar ${p.gioiTinh === 'nam' ? 'm' : 'f'} ${p.ngayMat ? 'dead' : ''}"${st}>${esc(initials(p.hoTen))}</span>`;
}
function plabel(p) { if (!p) return '—'; const y = Kin.yearOf(p); return p.hoTen + (y ? ` (${y})` : ''); }
function ageText(p) {
  const a = Kin.age(p);
  if (a == null) return '';
  return p.ngayMat ? `thọ ${a}` : `${a} tuổi`;
}
function personChip(id, extra = '') {
  const p = P(id);
  if (!p) return '<span class="muted">—</span>';
  return `<span class="chip link ${p.gioiTinh === 'nam' ? 'm' : 'f'}" data-goto="${esc(id)}">${esc(plabel(p))}${extra}</span>`;
}
function sortedPersons(filter) {
  return S.persons.filter(p => !filter || filter(p)).sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
}
function personOptions(selected, filter, emptyLabel = '— Không chọn —') {
  return `<option value="">${esc(emptyLabel)}</option>` + sortedPersons(filter)
    .map(p => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(plabel(p))}</option>`).join('');
}
function households() {
  const m = new Map();
  for (const p of S.persons) if (p.hoGiaDinh) {
    if (!m.has(p.hoGiaDinh)) m.set(p.hoGiaDinh, { name: p.hoGiaDinh, members: [], heads: [] });
    const h = m.get(p.hoGiaDinh); h.members.push(p); if (p.laChuHo) h.heads.push(p);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
/* Dòng họ = mã thủy tổ (id người trên cùng theo đường cha), KHÔNG phải tên họ:
   hai dòng cùng họ Nguyễn nhưng không chung tổ tiên là hai dòng họ khác nhau. */
const clanOf = id => Tree.clanOf(id);
const clanSurname = k => Tree.surnameOf(k);
const lc = t => t.replace(/^Họ/, 'họ');
/** Tên hiển thị: "Họ Nguyễn", hoặc "Họ Nguyễn (xóm Đông)" khi làng có nhiều dòng cùng họ */
function clanTitle(k) {
  if (!k) return '';
  const sn = clanSurname(k), ten = (S.clanNames || {})[k];
  if (ten) return `Họ ${sn} (${ten})`;
  const main = clans().filter(c => c.roots.length);
  if (main.some(c => c.name === k) && main.filter(c => clanSurname(c.name) === sn).length > 1 && P(k))
    return `Họ ${sn} (dòng cụ ${P(k).hoTen.trim().split(/\s+/).pop()})`;
  return `Họ ${sn}`;
}
/** Chữ Hán của một dòng họ: chủ gia phả chọn, nếu chưa thì lấy theo danh mục họ */
const hanOf = clan => (S.clanHan && S.clanHan[clan]) || Surnames.han(clanSurname(clan));
const clanLabel = clan => `${clanTitle(clan)}${hanOf(clan) ? ' ' + hanOf(clan) : ''}`;
/** Các dòng họ cùng tên họ với dòng k (không kể k) */
const sameSurname = k => clans().filter(c => c.roots.length && c.name !== k && clanSurname(c.name) === clanSurname(k));
/** Các dòng họ trong làng (mỗi dòng có một thủy tổ; c.name là mã dòng họ) */
function clans() {
  if (S._clans) return S._clans;
  const m = new Map();
  const get = name => {
    if (!m.has(name)) m.set(name, { name, members: [], roots: [], living: 0, inLaws: [], gens: new Set(), households: new Set() });
    return m.get(name);
  };
  for (const p of S.persons) {
    const c = get(clanOf(p.id));
    c.members.push(p);
    if (!p.ngayMat) c.living++;
    if (S.gens.has(p.id)) c.gens.add(S.gens.get(p.id));
    if (p.laChuHo && p.hoGiaDinh) c.households.add(p.hoGiaDinh);
  }
  for (const r of Tree.findRoots(S.persons)) get(clanOf(r)).roots.push(r);
  // dâu / rể: vợ chồng của người trong họ nhưng thuộc họ khác
  for (const c of m.values()) {
    const ids = new Set(c.members.map(p => p.id));
    const inl = new Set();
    for (const p of c.members) for (const sp of Kin.spouses(p.id)) if (!ids.has(sp)) inl.add(sp);
    c.inLaws = [...inl];
  }
  S._clans = [...m.values()].sort((a, b) => (b.roots.length > 0) - (a.roots.length > 0) || b.members.length - a.members.length || clanSurname(a.name).localeCompare(clanSurname(b.name), 'vi'));
  return S._clans;
}
function clanRoots(name) { return Tree.findRoots(S.persons).filter(r => clanOf(r) === name); }
function clanOptions(sel, emptyLabel = 'Tất cả các họ') {
  return `<option value="">${esc(emptyLabel)}</option>` + clans().filter(c => c.roots.length)
    .map(c => `<option value="${esc(c.name)}" ${c.name === sel ? 'selected' : ''}>${esc(clanLabel(c.name))} (${c.members.length})</option>`).join('');
}
function allKids(id) {
  return Kin.children(id).slice().sort((a, b) => -Kin.older(a, b) || (P(a).ngaySinh || '').localeCompare(P(b).ngaySinh || ''));
}

function titleFor(viewer, id) {
  if (!viewer || !P(viewer)) return '';
  if (viewer === id) return '★ Bạn';
  const r = Kin.relation(viewer, id);
  if (!r) return '';
  if (r.kind === 'none') return 'Gọi: ' + r.bOfA.call;
  return r.bOfA.label;
}
function userOfPerson(pid) { return S.users.find(u => u.personId === pid); }

// ------------------------------------------------------------------ modal
function modal({ title, body, foot = '', wide = false, onMount }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" style="${wide ? 'width:min(900px,100%)' : ''}"><div class="modal-head"><h3>${title}</h3>
    <button class="btn icon" data-close>✕</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  bg.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  document.body.appendChild(bg);
  onMount && onMount(bg, close);
  return close;
}
function confirmBox(title, text, okLabel = 'Đồng ý', withNote = false) {
  return new Promise(resolve => {
    modal({
      title, body: `<p style="margin:0">${text}</p>${withNote ? '<label class="f">Ghi chú / lý do<textarea id="cb-note"></textarea></label>' : ''}`,
      foot: `<button class="btn" data-close>Hủy</button><button class="btn primary" id="cb-ok">${okLabel}</button>`,
      onMount: (el, close) => {
        $('#cb-ok', el).onclick = () => { const n = withNote ? $('#cb-note', el).value : ''; close(); resolve({ ok: true, note: n }); };
        el.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => resolve({ ok: false })));
      }
    });
  });
}

// ------------------------------------------------------------------ khởi động
/** Tên làng: lấy từ cài đặt, mặc định Làng Nam Viên */
const DEFAULT_LANG = 'Làng Nam Viên';
const tenLang = () => (S.settings && S.settings.tenLang) || DEFAULT_LANG;

async function boot() {
  try {
    const r = await api('/api/me?data=1');
    S.settings = r.settings || {};
    S.bootError = '';
    if (!r.user) return renderAuth();
    S.me = r.user;
    if (r.data) applyData(r.data); else await loadData();
    renderShell();
  } catch (e) { S.bootError = e.message; renderAuth(); }
}

async function loadData() { applyData(await api('/api/data')); }
function applyData(d) {
  S.me = d.me; S.settings = d.settings; S.persons = d.persons; S.users = d.users; S.proposals = d.proposals; S.clanOwners = d.clanOwners || {};
  S.clanHan = d.clanHan || {}; Surnames.setCustom(d.customSurnames || []);
  S.clanNames = d.clanNames || {}; S.clanMerge = d.clanMerge || {}; S._clans = null;
  S.registrations = d.registrations || [];
  Kin.init(S.persons);
  Tree.setClanMeta({ merge: S.clanMerge, display: k => lc(clanTitle(k)) });
  S.gens = Kin.generations(S.persons);
  const saved = localStorage.getItem('gp_viewer');
  if (S.viewerId === null) S.viewerId = saved !== null ? saved : (S.me.personId || '');
  if (S.viewerId && !P(S.viewerId)) S.viewerId = S.me.personId || '';
}

function setViewer(id) { S.viewerId = id; localStorage.setItem('gp_viewer', id); }

// ------------------------------------------------------------------ đăng nhập / đăng ký
function renderAuth(mode = 'login') {
  document.title = `Đăng nhập — Gia phả ${tenLang()}`;
  $('#app').innerHTML = `<div class="auth-wrap"><div class="auth-card">
    <div class="auth-head"><img class="auth-logo" src="/img/logo.svg" alt=""><h1>GIA PHẢ ${esc(tenLang().toUpperCase())}</h1>
    <p>Gia phả các dòng họ trong làng</p></div>
    <div class="auth-tabs"><button data-m="login" class="${mode === 'login' ? 'active' : ''}">Đăng nhập</button><button data-m="register" class="${mode === 'register' ? 'active' : ''}">Đăng ký</button></div>
    <form class="auth-body" id="auth-form">
      ${mode === 'register' ? `
      <div class="grid3 reg-row">
        <label class="f">Họ và tên của bạn *<input type="text" name="fullName" required autocomplete="name" placeholder="vd: Nguyễn Văn An"></label>
        <label class="f">Giới tính<select name="gioiTinh"><option value="nam">Nam</option><option value="nu">Nữ</option></select></label>
        <label class="f">Năm sinh<input type="text" name="namSinh" inputmode="numeric" maxlength="4" placeholder="vd: 1985"></label>
      </div>
      <div class="grid2">
        <label class="f">Họ tên bố *<input type="text" name="tenBo" required placeholder="vd: Nguyễn Văn Bình"></label>
        <label class="f">Họ tên mẹ *<input type="text" name="tenMe" required placeholder="vd: Đỗ Thị Cúc"></label>
      </div>
      <label class="f">Ghi chú (không bắt buộc)<input type="text" name="ghiChu" placeholder="vd: con thứ hai, nhà ở xóm Đông"></label>
      <div class="reg-sep">Thông tin đăng nhập</div>` : ''}
      <label class="f">Tên đăng nhập<input type="text" name="username" required autocomplete="username" placeholder="vd: nguyenvana"></label>
      <label class="f">Mật khẩu<input type="password" name="password" required autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></label>
      <div class="err" id="auth-err">${S.bootError ? esc(S.bootError) : ''}</div>
      <button class="btn primary" style="justify-content:center;padding:10px">${mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
      ${mode === 'register' ? '<p class="small muted" style="margin:0">🛈 Nhập đủ thông tin là dùng được ngay. Việc sửa gia phả hoặc xin liên kết mình vào gia phả sẽ cần được duyệt.</p>' : ''}
    </form></div></div>`;
  if (mode === 'register') $('.auth-card').classList.add('wide');
  $$('.auth-tabs button').forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  $('#auth-form').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(mode === 'login' ? '/api/login' : '/api/register', f);
      if (r.pending) {
        $('.auth-card').classList.remove('wide');
        $('#auth-form').innerHTML = `<div class="reg-done"><div class="reg-done-ic">✉</div><h3>Đã gửi yêu cầu</h3>
          <p>Cảm ơn <b>${esc(f.fullName)}</b>. Yêu cầu tạo tài khoản <b>@${esc(f.username)}</b> đã được gửi tới quản trị của làng.</p>
          <p class="small muted">Quản trị sẽ đối chiếu tên bố <b>${esc(f.tenBo)}</b> và tên mẹ <b>${esc(f.tenMe)}</b> với gia phả. Sau khi được xác nhận, bạn đăng nhập bằng tên đăng nhập và mật khẩu vừa tạo.</p>
          <button type="button" class="btn primary" id="back-login" style="justify-content:center">Về trang đăng nhập</button></div>`;
        $('#back-login').onclick = () => renderAuth('login');
        return;
      }
      S.viewerId = null;
      await loadData();
      renderShell();
    } catch (err) { $('#auth-err').textContent = err.message; }
  };
}

// ------------------------------------------------------------------ khung
const VIEWS = {
  tree: ['Cây gia phả', viewTree],
  clans: ['Các dòng họ', viewClans],
  list: ['Danh sách', viewList],
  rel: ['Tìm quan hệ', viewRel],
  pending: ['Chờ duyệt', viewPending],
  history: ['Lịch sử sửa', viewHistory],
  print: ['In gia phả', viewPrint],
  account: ['Tài khoản', viewAccount]
};

/* Biểu tượng nét (SVG) cho thanh điều hướng dưới đáy trên điện thoại */
const ICONS = {
  tree: '<path d="M12 21v-6M12 15c-4 0-7-2.5-7-6a4 4 0 0 1 3-3.9A4.5 4.5 0 0 1 12 3a4.5 4.5 0 0 1 4 2.1A4 4 0 0 1 19 9c0 3.5-3 6-7 6zM9 21h6"/>',
  clans: '<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M3 10l9-7 9 7"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  rel: '<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20c0-3 2.2-5 5-5s5 2 5 5M12 20c0-3 2.2-5 5-5s5 2 5 5"/>',
  pending: '<path d="M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3"/>',
  print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ''}</svg>`;
/** Mục chính trên thanh dưới đáy (điện thoại); các mục còn lại nằm trong "Thêm" */
const TAB_MAIN = ['tree', 'clans', 'rel', 'pending'];

function pendingForMe() {
  return (S.registrations || []).filter(u => u.status === 'pending').length + S.proposals.filter(p => p.status === 'pending' && p.proposerId !== S.me.id && (canApprove(p) || !p.votes.some(v => v.userId === S.me.id))).length;
}

function renderShell() {
  document.title = `Gia phả ${tenLang()}`;
  $('#app').innerHTML = `<header class="topbar">
    <div class="brand"><img class="logo-img" src="/img/logo.svg" alt="Logo"><div><b>Gia phả ${esc(tenLang())}</b><span>${clans().filter(c => c.roots.length).length} dòng họ · ${S.persons.length} người</span></div></div>
    <nav class="nav" id="nav"></nav>
    <div class="userbox"><span class="uname">👤 ${esc(S.me.fullName)}${S.me.isAdmin ? ' · Quản trị' : ''}</span><button class="btn sm" id="logout">Đăng xuất</button></div>
  </header><main id="main"></main>
  <nav class="tabbar" id="tabbar"></nav>
  <div class="sheet-bg hidden" id="more-bg"><div class="sheet" id="more-sheet"></div></div>`;
  $('#logout').onclick = async () => { await api('/api/logout', {}); S.me = null; renderAuth(); };
  // chiều cao thanh trên cùng thay đổi khi menu xuống hàng -> cây gia phả lấp đầy phần còn lại
  syncTopH(); new ResizeObserver(syncTopH).observe($('.topbar'));
  route();
}

function renderNav(cur) {
  const n = pendingForMe();
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, [label]]) =>
    `<button data-v="${k}" class="${k === cur ? 'active' : ''}">${label}${k === 'pending' && n ? `<span class="badge">${n}</span>` : ''}</button>`).join('');
  $$('#nav button').forEach(b => b.onclick = () => { location.hash = b.dataset.v; });
  // điện thoại: thanh dưới đáy
  const short = { tree: 'Cây', clans: 'Dòng họ', rel: 'Quan hệ', pending: 'Duyệt' };
  const inMore = !TAB_MAIN.includes(cur);
  $('#tabbar').innerHTML = TAB_MAIN.map(k => `<button data-v="${k}" class="${k === cur ? 'active' : ''}">${icon(k)}${k === 'pending' && n ? `<span class="badge">${n}</span>` : ''}<span>${short[k]}</span></button>`).join('')
    + `<button id="tab-more" class="${inMore ? 'active' : ''}">${icon('more')}<span>${inMore ? esc(VIEWS[cur][0]) : 'Thêm'}</span></button>`;
  $$('#tabbar [data-v]').forEach(b => b.onclick = () => { location.hash = b.dataset.v; });
  $('#tab-more').onclick = openMore;
}
function openMore() {
  const cur = (location.hash || '#tree').slice(1);
  $('#more-sheet').innerHTML = `<div class="sheet-handle"></div>
    <div class="sheet-user">${icon('account')}<div><b>${esc(S.me.fullName)}</b><span>@${esc(S.me.username)}${S.me.isAdmin ? ' · Quản trị' : ''}</span></div></div>
    ${Object.entries(VIEWS).filter(([k]) => !TAB_MAIN.includes(k)).map(([k, [label]]) =>
      `<button class="sheet-item ${k === cur ? 'active' : ''}" data-v="${k}">${icon(k)}<span>${label}</span></button>`).join('')}
    <button class="sheet-item danger" id="more-logout">${icon('logout')}<span>Đăng xuất</span></button>`;
  const bg = $('#more-bg');
  bg.classList.remove('hidden');
  const close = () => bg.classList.add('hidden');
  bg.onclick = e => { if (e.target === bg) close(); };
  $$('#more-sheet [data-v]').forEach(b => b.onclick = () => { close(); location.hash = b.dataset.v; });
  $('#more-logout').onclick = () => { close(); $('#logout').click(); };
}

/** Chiều cao thanh trên cùng (thay đổi khi menu xuống hàng) -> vùng cây gia phả lấp đầy phần còn lại */
function syncTopH() {
  const tb = $('.topbar');
  if (tb) document.documentElement.style.setProperty('--top-h', tb.offsetHeight + 3 + 'px');
}
window.addEventListener('resize', syncTopH);

function route() {
  if (!S.me) return;
  const v = (location.hash || '#tree').slice(1).split('?')[0];
  const key = VIEWS[v] ? v : 'tree';
  renderNav(key);
  syncTopH();
  const main = $('#main');
  main.className = '';
  VIEWS[key][1](main);
}
window.addEventListener('hashchange', async () => {
  if (!S.me) return;
  try { await loadData(); } catch { }
  route();
});

async function refresh() { await loadData(); route(); }

// ------------------------------------------------------------------ gửi đề xuất
async function submitProposal(body) {
  const r = await api('/api/proposals', body);
  const pr = r.proposal;
  if (pr.status === 'approved') toast('Đã cập nhật ngay vì bạn là chủ gia phả của dòng họ này.', 'ok');
  else if (pr.status === 'failed') toast(pr.decidedReason, 'err');
  else toast(`Đã gửi đề xuất. Thay đổi chỉ hiển thị sau khi ${approversText(pr)} duyệt.`, 'ok');
  await refresh();
  return pr;
}

// ------------------------------------------------------------------ form thông tin người
function openPersonForm({ mode, person = null, preset = {}, title, manual = false }) {
  const v = Object.assign({ hoTen: '', gioiTinh: 'nam', ngaySinh: '', ngayMat: '', conThu: '', fatherId: '', motherId: '', spouseIds: [],
    hoGiaDinh: '', laChuHo: false, queQuan: tenLang(), ngheNghiep: '', diaChi: '', ghiChu: '' }, person || {}, preset);
  let spouses = [...(v.spouseIds || [])];
  let newSpouses = [];
  const childIds = preset.childIds || [];
  // ô chọn người: chọn trong danh sách hoặc gõ tên người chưa có
  const notMe = p => !person || p.id !== person.id;
  const pickOpts = filter => {
    const seen = new Map();
    return sortedPersons(filter).map(p => {
      let label = plabel(p);
      const n = (seen.get(label) || 0) + 1; seen.set(label, n);
      if (n > 1) label += ` #${n}`;
      return { id: p.id, label, name: p.hoTen };
    });
  };
  const faOpts = pickOpts(p => p.gioiTinh === 'nam' && notMe(p));
  const moOpts = pickOpts(p => p.gioiTinh === 'nu' && notMe(p));
  const spOpts = pickOpts(notMe);
  const labelOf = (opts, id) => (id && opts.find(o => o.id === id)?.label) || '';
  const dlOpts = opts => opts.map(o => `<option value="${esc(o.label)}">`).join('');
  const clean = t => String(t || '').trim().replace(/\s+/g, ' ');
  /** {} trống · {id} người có sẵn · {name} người mới · {many} trùng tên nhiều người */
  const resolvePick = (opts, text) => {
    const t = clean(text);
    if (!t) return {};
    const k = norm(t);
    const byLabel = opts.find(o => norm(o.label) === k);
    if (byLabel) return { id: byLabel.id };
    const byName = opts.filter(o => norm(o.name) === k);
    if (byName.length === 1) return { id: byName[0].id };
    if (byName.length > 1) return { many: true };
    return { name: t };
  };
  const pickHint = r => r.id ? '✓ Có trong gia phả' : r.many ? '⚠ Nhiều người trùng tên — hãy chọn trong danh sách' : r.name ? '＋ Chưa có — sẽ thêm người mới' : '';
  const hhs = households();
  // tách họ và tên; con mới mặc định theo họ cha
  let ho = '', ten = '';
  if (v.hoTen) { const w = v.hoTen.trim().split(/\s+/); ho = w[0]; ten = w.slice(1).join(' '); }
  else if (v.fatherId && P(v.fatherId)) ho = P(v.fatherId).hoTen.trim().split(/\s+/)[0];
  const body = `
    ${childIds.length ? `<div class="notice">Người này sẽ được thêm làm <b>${v.gioiTinh === 'nam' ? 'cha' : 'mẹ'}</b> của: ${childIds.map(id => esc(P(id).hoTen)).join(', ')}</div>` : ''}
    <div class="grid3 name-row">
      <label class="f">Họ * <span class="ho-han" id="ho-han"></span>
        <input type="text" name="ho" list="dl-ho-ten" value="${esc(ho)}" placeholder="Chọn: Nguyễn, Trần…" autocomplete="off" required>
        <datalist id="dl-ho-ten">${Surnames.all().map(x => `<option value="${esc(x.name)}" label="${esc([x.han, x.note].filter(Boolean).join(' — '))}">`).join('')}</datalist></label>
      <label class="f">Tên đệm và tên *<input type="text" name="ten" value="${esc(ten)}" placeholder="vd: Văn An" required></label>
      <label class="f">Giới tính<select name="gioiTinh" ${childIds.length ? 'disabled' : ''}><option value="nam" ${v.gioiTinh === 'nam' ? 'selected' : ''}>Nam</option><option value="nu" ${v.gioiTinh === 'nu' ? 'selected' : ''}>Nữ</option></select></label>
    </div>
    <div class="notice hidden" id="ho-new">Họ <b id="ho-new-name"></b> chưa có trong danh mục — sẽ được lưu vào danh mục để lần sau chọn nhanh.
      <label class="f" style="margin-top:6px;max-width:260px">Chữ Hán của họ (nếu biết)<input type="text" name="hoHan" maxlength="2" placeholder="vd: 阮"></label></div>
    <div class="grid3">
      <label class="f">Ngày sinh<input type="text" name="ngaySinh" value="${esc(v.ngaySinh)}" placeholder="YYYY hoặc YYYY-MM-DD"></label>
      <label class="f">Ngày mất (nếu có)<input type="text" name="ngayMat" value="${esc(v.ngayMat)}" placeholder="YYYY hoặc YYYY-MM-DD"></label>
      <label class="f">Là con thứ mấy<input type="number" name="conThu" min="1" max="49" value="${esc(v.conThu ?? '')}" placeholder="1, 2, 3…"></label>
    </div>
    <div class="grid2">
      <label class="f">Cha<input type="text" name="faTxt" list="dl-fa" value="${esc(labelOf(faOpts, v.fatherId))}" placeholder="Chọn hoặc gõ tên cha" autocomplete="off">
        <span class="small muted" id="fa-hint"></span><datalist id="dl-fa">${dlOpts(faOpts)}</datalist></label>
      <label class="f">Mẹ<input type="text" name="moTxt" list="dl-mo" value="${esc(labelOf(moOpts, v.motherId))}" placeholder="Chọn hoặc gõ tên mẹ" autocomplete="off">
        <span class="small muted" id="mo-hint"></span><datalist id="dl-mo">${dlOpts(moOpts)}</datalist></label>
    </div>
    <div class="f">Vợ / chồng<div id="sp-chips"></div>
      <div style="display:flex;gap:6px"><input type="text" id="sp-txt" list="dl-sp" placeholder="Chọn hoặc gõ tên vợ / chồng rồi bấm Thêm" autocomplete="off" style="flex:1">
        <button type="button" class="btn" id="sp-btn">Thêm</button></div>
      <span class="small muted" id="sp-hint"></span><datalist id="dl-sp">${dlOpts(spOpts)}</datalist></div>
    <div class="small muted" style="margin:-4px 0 6px">Chọn người có sẵn trong danh sách, hoặc gõ họ tên nếu chưa có — người mới sẽ được thêm vào gia phả cùng lúc.${manual ? ' Nếu nhập tên cha, người cha sẽ là thủy tổ của dòng họ.' : ''}</div>
    <div class="grid2">
      <label class="f">Hộ gia đình<input type="text" name="hoGiaDinh" list="dl-ho" value="${esc(v.hoGiaDinh)}" placeholder="vd: Hộ Nguyễn Văn A">
        <datalist id="dl-ho">${hhs.map(h => `<option value="${esc(h.name)}">`).join('')}</datalist></label>
      <label class="f" style="justify-content:flex-end"><span><input type="checkbox" name="laChuHo" ${v.laChuHo ? 'checked' : ''}> Là chủ hộ của hộ này</span></label>
    </div>
    <div class="grid3">
      <label class="f">Quê quán<input type="text" name="queQuan" value="${esc(v.queQuan)}"></label>
      <label class="f">Nghề nghiệp<input type="text" name="ngheNghiep" value="${esc(v.ngheNghiep)}"></label>
      <label class="f">Địa chỉ<input type="text" name="diaChi" value="${esc(v.diaChi)}"></label>
    </div>
    <label class="f">Ghi chú / tiểu sử<textarea name="ghiChu">${esc(v.ghiChu)}</textarea></label>
    <label class="f">Lý do / nguồn thông tin (để mọi người xác nhận)<input type="text" name="note" placeholder="vd: theo sổ hộ khẩu, theo lời bác Cả…"></label>
    <div class="notice">🛈 Mọi thay đổi được lưu lịch sử và <b>chỉ hiển thị khi chủ gia phả</b> của dòng họ liên quan duyệt. Các thành viên khác có thể góp ý đúng / sai để chủ gia phả tham khảo.</div>
    <div class="err" id="pf-err"></div>`;
  modal({
    title: title || (mode === 'create' ? 'Thêm người vào gia phả' : 'Sửa thông tin: ' + esc(person.hoTen)),
    body, wide: true,
    foot: `<button class="btn" data-close>Hủy</button><button class="btn primary" id="pf-save">${mode === 'create' ? 'Gửi đề xuất thêm' : 'Gửi đề xuất sửa'}</button>`,
    onMount: (el, close) => {
      const drawChips = () => {
        $('#sp-chips', el).innerHTML = spouses.length || newSpouses.length
          ? spouses.map(id => `<span class="chip ${P(id)?.gioiTinh === 'nam' ? 'm' : 'f'}">${esc(plabel(P(id)))}<button type="button" data-rm="${esc(id)}">✕</button></span>`).join('')
            + newSpouses.map((n, i) => `<span class="chip" title="Người mới, sẽ được thêm vào gia phả">${esc(n)} <i class="small muted">(mới)</i><button type="button" data-rmn="${i}">✕</button></span>`).join('')
          : '<span class="muted small">Chưa có</span>';
        $$('[data-rm]', el).forEach(b => b.onclick = () => { spouses = spouses.filter(x => x !== b.dataset.rm); drawChips(); });
        $$('[data-rmn]', el).forEach(b => b.onclick = () => { newSpouses.splice(+b.dataset.rmn, 1); drawChips(); });
      };
      drawChips();
      const bindHint = (inp, opts, hint) => { const f = () => { hint.textContent = pickHint(resolvePick(opts, inp.value)); }; inp.addEventListener('input', f); f(); };
      bindHint(el.querySelector('[name="faTxt"]'), faOpts, $('#fa-hint', el));
      bindHint(el.querySelector('[name="moTxt"]'), moOpts, $('#mo-hint', el));
      const spTxt = $('#sp-txt', el);
      bindHint(spTxt, spOpts, $('#sp-hint', el));
      /** thêm vợ / chồng từ ô gõ; trả về lỗi nếu có */
      const addSpouse = () => {
        const r = resolvePick(spOpts, spTxt.value);
        if (r.many) return 'Vợ / chồng: nhiều người trùng tên — hãy chọn trong danh sách';
        if (r.id && !spouses.includes(r.id)) spouses.push(r.id);
        if (r.name && !newSpouses.some(n => norm(n) === norm(r.name))) newSpouses.push(r.name);
        spTxt.value = ''; $('#sp-hint', el).textContent = '';
        drawChips();
        return '';
      };
      $('#sp-btn', el).onclick = () => { $('#pf-err', el).textContent = addSpouse(); };
      spTxt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#pf-err', el).textContent = addSpouse(); } });
      // chọn từ danh sách gợi ý thì thêm luôn
      spTxt.addEventListener('change', () => { if (resolvePick(spOpts, spTxt.value).id) addSpouse(); });
      const hoInp = el.querySelector('[name="ho"]');
      const showHan = () => {
        const h = hoInp.value.trim();
        const vs = Surnames.variants(h).filter(x => x.han);
        $('#ho-han', el).textContent = vs.length ? [...new Set(vs.map(x => x.han))].join(' / ') : '';
        $('#ho-new', el).classList.toggle('hidden', !h || Surnames.known(h));
        $('#ho-new-name', el).textContent = h;
      };
      hoInp.addEventListener('input', showHan); showHan();
      $('#pf-save', el).onclick = async () => {
        const g = n => el.querySelector(`[name="${n}"]`);
        const hoRaw = g('ho').value.trim();
        if (!hoRaw || /\s/.test(hoRaw)) { $('#pf-err', el).textContent = 'Họ phải là một từ, ví dụ: Nguyễn'; return; }
        const hoVal = hoRaw.charAt(0).toUpperCase() + hoRaw.slice(1).toLowerCase();
        if (!g('ten').value.trim()) { $('#pf-err', el).textContent = 'Nhập tên đệm và tên'; return; }
        const fa = resolvePick(faOpts, g('faTxt').value), mo = resolvePick(moOpts, g('moTxt').value);
        if (fa.many || mo.many) { $('#pf-err', el).textContent = `${fa.many ? 'Cha' : 'Mẹ'}: nhiều người trùng tên — hãy chọn trong danh sách`; return; }
        if (spTxt.value.trim()) { const er = addSpouse(); if (er) { $('#pf-err', el).textContent = er; return; } }
        if (!Surnames.known(hoVal)) {
          try { await api('/api/surnames', { name: hoVal, han: g('hoHan').value.trim() }); }
          catch (e) { $('#pf-err', el).textContent = e.message; return; }
        }
        const data = {
          hoTen: `${hoVal} ${g('ten').value.trim().replace(/\s+/g, ' ')}`, gioiTinh: g('gioiTinh').value, ngaySinh: g('ngaySinh').value, ngayMat: g('ngayMat').value,
          conThu: g('conThu').value, fatherId: fa.id || null, motherId: mo.id || null, spouseIds: spouses,
          hoGiaDinh: g('hoGiaDinh').value, laChuHo: g('laChuHo').checked, queQuan: g('queQuan').value, ngheNghiep: g('ngheNghiep').value,
          diaChi: g('diaChi').value, ghiChu: g('ghiChu').value
        };
        if (childIds.length) data.childIds = childIds;
        if (fa.name) data.newFather = fa.name;
        if (mo.name) data.newMother = mo.name;
        if (newSpouses.length) data.newSpouses = newSpouses;
        try {
          $('#pf-save', el).disabled = true;
          const pr = await submitProposal(mode === 'create' ? { type: 'create', data, note: g('note').value } : { type: 'update', personId: person.id, data, note: g('note').value });
          close();
          if (pr.status === 'approved' && pr.personId) { S.tree.selected = pr.personId; if (location.hash === '#tree' || !location.hash) openDetail(pr.personId); }
        } catch (e) { $('#pf-err', el).textContent = e.message; $('#pf-save', el).disabled = false; }
      };
    }
  });
}

async function proposeDelete(p) {
  const r = await confirmBox('Đề xuất xóa', `Đề xuất xóa <b>${esc(p.hoTen)}</b> khỏi gia phả? Việc xóa cũng cần chủ gia phả duyệt.`, 'Gửi đề xuất xóa', true);
  if (!r.ok) return;
  try { await submitProposal({ type: 'delete', personId: p.id, note: r.note }); closeDetail(); } catch (e) { toast(e.message, 'err'); }
}

// ------------------------------------------------------------------ CÂY GIA PHẢ
function viewTree(main) {
  main.className = 'full';
  const viewerOpts = personOptions(S.viewerId, null, '— Không hiện —');
  main.innerHTML = `<div class="tree-wrap">
    <div class="tree-stage" id="stage">
      <div class="tree-toolbar">
        <div class="group g-search"><input type="search" id="t-search" list="dl-people" placeholder="🔍 Tìm tên trong cây…">
          <datalist id="dl-people">${sortedPersons().map(p => `<option value="${esc(plabel(p))}">`).join('')}</datalist>
          <button class="btn sm t-more" id="t-more" title="Bộ lọc">⚙ Lọc${S.tree.clan || S.viewerId ? '<i class="t-dot"></i>' : ''}</button></div>
        <div class="group g-opt"><span class="small muted">Dòng họ</span><select id="t-clan">${clanOptions(S.tree.clan)}</select></div>
        <div class="group g-opt"><span class="small muted">Xưng hô theo</span><select id="t-viewer">${viewerOpts}</select></div>
        <div class="group g-zoom"><button class="btn sm icon" id="z-out" title="Thu nhỏ">−</button><button class="btn sm icon" id="z-in" title="Phóng to">+</button><button class="btn sm" id="z-fit" title="Vừa màn hình"><span class="z-fit-l">Vừa màn hình</span><span class="z-fit-s">⤢</span></button>
          ${S.tree.highlight ? '<button class="btn sm" id="z-clear">Bỏ tô sáng</button>' : ''}</div>
        <div class="group g-add"><button class="btn sm primary" id="t-add">＋ Thêm người</button></div>
      </div>
      <svg id="tree-svg"><g id="vp"></g></svg>
      <div class="tree-legend"><span><i class="dot" style="background:var(--male)"></i>Nam</span><span><i class="dot" style="background:var(--female)"></i>Nữ</span>
        <span><i class="lg-chinh"></i>Dòng chính (đích tôn)</span><span>✿ Đã mất</span><span>♥ Vợ chồng</span><span title="Người cưới sang họ khác hiện ở cả hai họ; đường đứt nét nối hai chỗ"><i class="lg-x"></i>Cùng một người ở hai họ</span><span>★ Chủ hộ</span><span class="muted">Kéo để di chuyển · cuộn hoặc chụm hai ngón để phóng to</span></div>
    </div>
    <aside class="drawer closed" id="drawer"></aside></div>`;

  if (!S.persons.length) {
    $('#vp').innerHTML = '';
    $('#stage').insertAdjacentHTML('beforeend', `<div class="empty" style="position:absolute;inset:0;display:grid;place-items:center"><div>
      <h3 class="serif" style="color:var(--red);font-size:22px">Gia phả chưa có ai</h3><p>Hãy thêm người đầu tiên — thường là thủy tổ của dòng họ.</p>
      <button class="btn primary" id="first-add">＋ Thêm người đầu tiên</button></div></div>`);
    $('#first-add').onclick = () => openPersonForm({ mode: 'create' });
  }

  drawTree();
  bindPanZoom();
  $('#t-viewer').onchange = e => { setViewer(e.target.value); drawTree(); if (S.tree.selected) openDetail(S.tree.selected); };
  $('#t-clan').onchange = e => { S.tree.clan = e.target.value; drawTree(); fitTree(); };
  $('#t-add').onclick = () => openPersonForm({ mode: 'create' });
  $('#t-more').onclick = () => $('.tree-toolbar').classList.toggle('open');
  $('#z-in').onclick = () => zoomBy(1.25);
  $('#z-out').onclick = () => zoomBy(0.8);
  $('#z-fit').onclick = () => fitTree(true);
  if ($('#z-clear')) $('#z-clear').onclick = () => { S.tree.highlight = null; route(); };
  $('#t-search').onchange = e => {
    const p = S.persons.find(x => plabel(x) === e.target.value) || S.persons.find(x => norm(x.hoTen).includes(norm(e.target.value)));
    if (p) { centerOn(p.id); openDetail(p.id); e.target.value = ''; }
    else toast('Không tìm thấy người này', 'err');
  };
  if (S.tree.focus) { const f = S.tree.focus; S.tree.focus = null; requestAnimationFrame(() => { centerOn(f); openDetail(f); }); }
  else if (!S.tree.fitted) { requestAnimationFrame(fitTree); S.tree.fitted = true; }
  else if (S.tree.selected && P(S.tree.selected)) openDetail(S.tree.selected);
}

function drawTree() {
  const vp = $('#vp'); if (!vp) return;
  if (S.tree.clan && !clanRoots(S.tree.clan).length) S.tree.clan = '';
  const layout = Tree.build(S.persons, S.tree.clan ? { roots: clanRoots(S.tree.clan) } : {});
  S.tree.layout = layout;
  vp.innerHTML = Tree.renderScreen(layout, {
    titles: S.viewerId ? id => titleFor(S.viewerId, id) : null,
    highlight: S.tree.highlight, selected: S.tree.selected
  });
  applyTransform();
}
function applyTransform() { const vp = $('#vp'); if (vp) vp.setAttribute('transform', `translate(${S.tree.tx},${S.tree.ty}) scale(${S.tree.k})`); }
/** Vừa màn hình. Trên điện thoại, nếu cả cây quá nhỏ để đọc thì mở ở cỡ đọc được, căn vào chính mình
 *  (hoặc thủy tổ); nút ⤢ (full === true) vẫn thu cả cây vào màn hình. */
function fitTree(full) {
  const st = $('#stage'), l = S.tree.layout; if (!st || !l) return;
  const w = st.clientWidth, h = st.clientHeight;
  const k = Math.min((w - 60) / l.width, (h - 150) / l.height, 1.1);
  if (full !== true && innerWidth <= 760 && k < 0.5 && l.nodes.length) {
    const kk = 0.62, me = l.nodes.find(x => x.id === S.me.personId) || l.nodes.find(x => x.id === S.viewerId);
    const n = me || l.nodes.reduce((a, b) => (a.y < b.y || (a.y === b.y && a.x < b.x)) ? a : b);
    S.tree.k = kk;
    S.tree.tx = w / 2 - (n.x + Tree.W / 2) * kk;
    S.tree.ty = me ? h / 2.4 - (n.y + Tree.H / 2) * kk : 80 - n.y * kk;
    return applyTransform();
  }
  S.tree.k = Math.max(0.12, k);
  S.tree.tx = (w - l.width * S.tree.k) / 2;
  S.tree.ty = 80 + Math.max(0, (h - 150 - l.height * S.tree.k) / 2);
  applyTransform();
}
function zoomBy(f, cx, cy) {
  const st = $('#stage'); if (!st) return;
  if (cx == null) { cx = st.clientWidth / 2; cy = st.clientHeight / 2; }
  const k2 = Math.min(3, Math.max(0.1, S.tree.k * f));
  S.tree.tx = cx - (cx - S.tree.tx) * (k2 / S.tree.k);
  S.tree.ty = cy - (cy - S.tree.ty) * (k2 / S.tree.k);
  S.tree.k = k2;
  applyTransform();
}
function centerOn(id) {
  if (S.tree.clan && S.tree.layout && !S.tree.layout.nodes.some(x => x.id === id)) {
    S.tree.clan = ''; if ($('#t-clan')) $('#t-clan').value = ''; drawTree();
  }
  const st = $('#stage'), n = S.tree.layout && S.tree.layout.nodes.find(x => x.id === id);
  if (!st || !n) return;
  S.tree.k = Math.max(S.tree.k, 0.85);
  const w = st.clientWidth - (innerWidth > 800 ? 0 : 0);
  S.tree.tx = w / 2 - (n.x + Tree.W / 2) * S.tree.k;
  S.tree.ty = st.clientHeight / 2.4 - (n.y + Tree.H / 2) * S.tree.k;
  applyTransform();
}
function bindPanZoom() {
  const st = $('#stage');
  let down = null;
  const pts = new Map(); let pinch = null;
  const pinchInfo = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  st.addEventListener('pointerdown', e => {
    if (e.target.closest('.tree-toolbar, .tree-legend, .empty')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { pinch = pinchInfo(); if (down) down.moved = true; return; }
    down = { x: e.clientX, y: e.clientY, tx: S.tree.tx, ty: S.tree.ty, moved: false, target: e.target, id: e.pointerId };
  });
  st.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const n = pinchInfo(), r = st.getBoundingClientRect();
      if (pinch.d > 0) zoomBy(n.d / pinch.d, n.x - r.left, n.y - r.top);
      S.tree.tx += n.x - pinch.x; S.tree.ty += n.y - pinch.y; applyTransform();
      pinch = n; return;
    }
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) > 4) { down.moved = true; st.classList.add('dragging'); st.setPointerCapture(e.pointerId); }
    if (down.moved) { S.tree.tx = down.tx + dx; S.tree.ty = down.ty + dy; applyTransform(); }
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; down = null; st.classList.remove('dragging'); return; }
    if (!down) return;
    if (!down.moved) {
      const c = down.target.closest && down.target.closest('.card');
      if (c) openDetail(c.dataset.id);
    }
    st.classList.remove('dragging');
    down = null;
  };
  st.addEventListener('pointerup', up);
  st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', e => {
    e.preventDefault();
    const r = st.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.12 : 0.89, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
}

function closeDetail() {
  S.tree.selected = null;
  const d = $('#drawer'); if (d) d.classList.add('closed');
  $$('#tree-svg .card.sel').forEach(c => c.classList.remove('sel'));
}

function openDetail(id) {
  const p = P(id); const d = $('#drawer');
  if (!p || !d) return;
  S.tree.selected = id;
  $$('#tree-svg .card.sel').forEach(c => c.classList.remove('sel'));
  $$(`#tree-svg .card[data-id="${CSS.escape(id)}"]`).forEach(c => c.classList.add('sel'));
  const male = p.gioiTinh === 'nam';
  const gen = S.gens.get(id);
  const kids = allKids(id);
  const sibs = [...new Set(Kin.parents(id).flatMap(par => Kin.children(par)))].filter(x => x !== id);
  const pend = S.proposals.filter(x => x.status === 'pending' && (x.personId === id));
  const histN = S.proposals.filter(x => x.personId === id).length;
  const linked = userOfPerson(id);
  let callout = '';
  const viewer = S.viewerId && P(S.viewerId) ? S.viewerId : null;
  if (viewer && viewer !== id) {
    const r = Kin.relation(viewer, id);
    const vn = viewer === S.me.personId ? 'Bạn' : P(viewer).hoTen;
    callout = `<div class="d-sec"><div class="callout">${esc(p.hoTen)} là <b>${esc(r.bOfA.label)}</b> của ${esc(vn === 'Bạn' ? 'bạn' : vn)}.<br>
      ${esc(vn)} gọi là «<b>${esc(r.bOfA.call)}</b>», xưng «<b>${esc(r.aOfB.call)}</b>».
      ${r.bOfA.note ? `<div class="small muted" style="margin-top:4px">${esc(r.bOfA.note)}</div>` : ''}</div></div>`;
  } else if (viewer === id) callout = `<div class="d-sec"><div class="callout">Đây là <b>${viewer === S.me.personId ? 'bạn' : 'người đang dùng để xưng hô'}</b>.</div></div>`;

  d.innerHTML = `
    <div class="d-head"><button class="d-close" id="d-close">×</button>
      <div style="display:flex;gap:12px;align-items:center">${avatar(p, 46)}
      <div><h3>${esc(p.hoTen)}</h3>
      <div><span class="chip ${male ? 'm' : 'f'}">${male ? 'Nam' : 'Nữ'}</span>${gen ? `<span class="chip red">Đời thứ ${gen}</span>` : ''}
      ${p.ngayMat ? '<span class="chip gray">Đã mất</span>' : ''}${p.laChuHo ? '<span class="chip yellow">★ Chủ hộ</span>' : ''}</div></div></div>
    </div>
    ${callout}
    <div class="d-sec"><h4>Thông tin</h4><dl class="kv">
      <dt>Ngày sinh</dt><dd>${esc(fmtDate(p.ngaySinh)) || '<span class="muted">Chưa rõ</span>'} ${ageText(p) && !p.ngayMat ? `· ${ageText(p)}` : ''}</dd>
      ${p.ngayMat ? `<dt>Ngày mất</dt><dd>${esc(fmtDate(p.ngayMat))} · ${esc(ageText(p))}</dd>` : ''}
      ${p.conThu ? `<dt>Con thứ</dt><dd>${p.conThu}</dd>` : ''}
      <dt>Dòng họ</dt><dd>${esc(clanLabel(clanOf(id)))}${Kin.parents(id).length || Tree.findRoots(S.persons).includes(id) || !Kin.spouses(id).length ? '' : ` <span class="muted small">(${male ? 'rể' : 'dâu'} ${esc(lc(clanTitle(clanOf(Kin.spouses(id)[0]))))})</span>`}</dd>
      <dt>Hộ gia đình</dt><dd>${esc(p.hoGiaDinh) || '<span class="muted">—</span>'}</dd>
      ${p.queQuan ? `<dt>Quê quán</dt><dd>${esc(p.queQuan)}</dd>` : ''}
      ${p.ngheNghiep ? `<dt>Nghề nghiệp</dt><dd>${esc(p.ngheNghiep)}</dd>` : ''}
      ${p.diaChi ? `<dt>Địa chỉ</dt><dd>${esc(p.diaChi)}</dd>` : ''}
      <dt>Tài khoản</dt><dd>${linked ? esc(linked.fullName) + ' (@' + esc(linked.username) + ')' : '<span class="muted">Chưa liên kết</span>'}</dd>
    </dl>${p.ghiChu ? `<p class="small" style="margin:10px 0 0;white-space:pre-wrap">${esc(p.ghiChu)}</p>` : ''}</div>
    <div class="d-sec"><h4>Gia đình</h4><dl class="kv">
      <dt>Cha</dt><dd>${p.fatherId ? personChip(p.fatherId) : `<button class="btn sm" data-act="add-father">＋ Thêm cha</button>`}</dd>
      <dt>Mẹ</dt><dd>${p.motherId ? personChip(p.motherId) : `<button class="btn sm" data-act="add-mother">＋ Thêm mẹ</button>`}</dd>
      <dt>${male ? 'Vợ' : 'Chồng'}</dt><dd>${Kin.spouses(id).map(s => personChip(s)).join('') || '<span class="muted">—</span>'}</dd>
      <dt>Anh chị em</dt><dd>${sibs.map(s => personChip(s)).join('') || '<span class="muted">—</span>'}</dd>
      <dt>Con (${kids.length})</dt><dd>${kids.map(s => personChip(s)).join('') || '<span class="muted">—</span>'}</dd>
    </dl></div>
    ${pend.length ? `<div class="d-sec"><div class="notice">⏳ Có <b>${pend.length}</b> đề xuất thay đổi đang chờ xác nhận. <a href="#pending">Xem</a></div></div>` : ''}
    <div class="d-sec"><h4>Thao tác</h4><div class="actions">
      <button class="btn sm primary" data-act="edit">✎ Sửa thông tin</button>
      <button class="btn sm" data-act="add-child">＋ Thêm con</button>
      <button class="btn sm" data-act="add-spouse">＋ Thêm ${male ? 'vợ' : 'chồng'}</button>
      <button class="btn sm" data-act="history">🕘 Lịch sử sửa (${histN})</button>
      <button class="btn sm" data-act="rel">⇄ Tìm quan hệ</button>
      <button class="btn sm" data-act="print">🖨 In nhánh này</button>
      <button class="btn sm danger" data-act="delete">Đề xuất xóa</button>
    </div></div>`;
  d.classList.remove('closed');
  $('#d-close').onclick = closeDetail;
  $$('[data-goto]', d).forEach(c => c.onclick = () => { centerOn(c.dataset.goto); openDetail(c.dataset.goto); });
  const sp = Kin.spouses(id);
  const acts = {
    edit: () => openPersonForm({ mode: 'update', person: p }),
    'add-child': () => openPersonForm({ mode: 'create', title: 'Thêm con cho ' + esc(p.hoTen), preset: {
      fatherId: male ? id : (sp.length === 1 && P(sp[0]).gioiTinh === 'nam' ? sp[0] : ''),
      motherId: !male ? id : (sp.length === 1 && P(sp[0]).gioiTinh === 'nu' ? sp[0] : ''),
      hoGiaDinh: p.hoGiaDinh, queQuan: p.queQuan, conThu: kids.length + 1
    } }),
    'add-spouse': () => openPersonForm({ mode: 'create', title: `Thêm ${male ? 'vợ' : 'chồng'} cho ` + esc(p.hoTen), preset: { gioiTinh: male ? 'nu' : 'nam', spouseIds: [id], hoGiaDinh: p.hoGiaDinh } }),
    'add-father': () => openPersonForm({ mode: 'create', title: 'Thêm cha cho ' + esc(p.hoTen), preset: { gioiTinh: 'nam', childIds: [id], spouseIds: p.motherId ? [p.motherId] : [] } }),
    'add-mother': () => openPersonForm({ mode: 'create', title: 'Thêm mẹ cho ' + esc(p.hoTen), preset: { gioiTinh: 'nu', childIds: [id], spouseIds: p.fatherId ? [p.fatherId] : [] } }),
    history: () => { S.hist = { status: 'all', personId: id, q: '' }; location.hash = 'history'; },
    rel: () => { S.rel.a = viewer && viewer !== id ? viewer : null; S.rel.b = id; location.hash = 'rel'; },
    print: () => { S.print.a = id; S.print.b = ''; location.hash = 'print'; },
    delete: () => proposeDelete(p)
  };
  $$('[data-act]', d).forEach(b => b.onclick = acts[b.dataset.act]);
}

// ------------------------------------------------------------------ CÁC DÒNG HỌ
function viewClans(main) {
  const all = clans();
  const main_ = all.filter(c => c.roots.length);
  const others = all.filter(c => !c.roots.length);
  // hôn nhân giữa các họ (thông gia)
  const links = new Map();
  for (const p of S.persons) for (const sp of Kin.spouses(p.id)) {
    if (p.gioiTinh !== 'nam') continue;
    const a = clanOf(p.id), b = clanOf(sp);
    if (a === b || !main_.some(c => c.name === a) || !main_.some(c => c.name === b)) continue;
    const key = [a, b].sort().join('|');
    if (!links.has(key)) links.set(key, []);
    links.get(key).push([p.id, sp]);
  }
  const card = c => {
    const gens = [...c.gens];
    const nGen = gens.length ? Math.max(...gens) - Math.min(...gens) + 1 : 0;
    return `<div class="clan-card">
      <div class="clan-head"><div class="clan-seal ${hanOf(c.name) ? 'han' : ''}">${esc(hanOf(c.name) || clanSurname(c.name).charAt(0))}</div><div><h3>${esc(clanTitle(c.name))}</h3>
        <span>${hanOf(c.name) ? esc(hanOf(c.name)) + '族 · ' : ''}${c.roots.length} chi · ${nGen} đời</span></div></div>
      <div class="clan-stats">
        <div><b>${c.members.length}</b><span>người mang họ</span></div>
        <div><b>${c.living}</b><span>còn sống</span></div>
        <div><b>${c.households.size}</b><span>hộ</span></div>
        <div><b>${c.inLaws.length}</b><span>dâu / rể</span></div>
      </div>
      ${sameSurname(c.name).length ? `<div class="clan-same">Cùng họ ${esc(clanSurname(c.name))} với ${sameSurname(c.name).map(o => '<b>' + esc(clanTitle(o.name)) + '</b>').join(', ')} nhưng <b>không chung tổ tiên</b> — là dòng họ riêng.</div>` : ''}
      <div class="clan-body"><div class="small muted">Thủy tổ${c.roots.length > 1 ? ' các chi' : ''}</div>
        <div>${c.roots.map(r => personChip(r) + (S.me.isAdmin && r !== c.name ? `<button class="btn sm" data-unmerge="${esc(r)}" title="Tách chi này thành dòng họ riêng">Tách</button>` : '')).join('')}</div>
        <div class="small muted" style="margin-top:10px">Chủ gia phả (người duyệt sửa đổi)</div>
        ${S.me.isAdmin
          ? `<select class="owner-sel" data-clan="${esc(c.name)}" style="margin-top:4px"><option value="">— Chưa chỉ định (quản trị duyệt thay) —</option>
              ${S.users.slice().sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')).map(u => `<option value="${esc(u.id)}" ${S.clanOwners[c.name] === u.id ? 'selected' : ''}>${esc(u.fullName)} (@${esc(u.username)})</option>`).join('')}</select>`
          : `<div>${S.clanOwners[c.name] && S.users.find(u => u.id === S.clanOwners[c.name]) ? `<b>${esc(S.users.find(u => u.id === S.clanOwners[c.name]).fullName)}</b>` : '<span class="muted">Chưa chỉ định</span>'}</div>`}
        ${S.me.isAdmin || S.clanOwners[c.name] === S.me.id ? `<div class="small muted" style="margin-top:10px">Chữ Hán của họ</div>
          <div style="display:flex;gap:6px;margin-top:4px"><input type="text" class="han-inp" data-clan="${esc(c.name)}" list="dl-han-${esc(c.name)}" value="${esc(hanOf(c.name))}" maxlength="2" style="width:90px">
          <datalist id="dl-han-${esc(c.name)}">${Surnames.variants(c.name).filter(x => x.han).map(x => `<option value="${esc(x.han)}" label="${esc(x.note || x.name)}">`).join('')}</datalist>
          <button class="btn sm" data-hansave="${esc(c.name)}">Lưu</button></div>
          <div class="small muted" style="margin-top:10px">Tên gọi để phân biệt (vd: xóm Đông, Nguyễn Đình)</div>
          <div style="display:flex;gap:6px;margin-top:4px"><input type="text" class="ten-inp" data-clan="${esc(c.name)}" value="${esc(S.clanNames[c.name] || '')}" maxlength="40" placeholder="Để trống nếu không cần">
          <button class="btn sm" data-tensave="${esc(c.name)}">Lưu</button></div>` : ''}
        ${S.me.isAdmin && sameSurname(c.name).length ? `<div class="small muted" style="margin-top:10px">Thực ra là một chi của dòng khác?</div>
          <div style="display:flex;gap:6px;margin-top:4px"><select class="merge-sel" data-root="${esc(c.name)}"><option value="">— Dòng riêng, không chung tổ tiên —</option>
            ${sameSurname(c.name).map(o => `<option value="${esc(o.name)}">Gộp làm chi của ${esc(clanTitle(o.name))}</option>`).join('')}</select>
          <button class="btn sm" data-merge="${esc(c.name)}">Gộp</button></div>` : ''}
      </div>
      <div class="clan-foot">
        <button class="btn sm primary" data-ctree="${esc(c.name)}">Xem cây</button>
        <button class="btn sm" data-clist="${esc(c.name)}">Danh sách</button>
        ${S.me.isAdmin ? `<button class="btn sm danger" data-cdel="${esc(c.name)}" title="Xóa cả dòng họ khỏi gia phả">Xóa dòng họ</button>` : ''}
        <button class="btn sm gold" data-cprint="${esc(c.name)}">🖨 In gia phả họ</button>
      </div></div>`;
  };
  main.innerHTML = `<div class="page-head"><div><h2>Các dòng họ ${esc(tenLang())}</h2>
      <p>Họ của mỗi người tính theo dòng cha. Con dâu, con rể vẫn giữ họ gốc của mình.</p></div>
      <button class="btn primary" id="c-add">＋ Thêm thủy tổ dòng họ mới</button></div>
    <div class="clan-grid">${main_.map(card).join('') || '<div class="panel empty">Chưa có dòng họ nào</div>'}</div>
    ${links.size ? `<div class="panel" style="margin-top:16px"><h3>Quan hệ thông gia giữa các họ</h3>
      ${[...links.entries()].map(([k, arr]) => `<div style="margin-bottom:10px"><b>${esc(k.split('|').map(clanTitle).join(' — '))}</b><div>
        ${arr.map(([h, w]) => `<span style="display:inline-flex;align-items:center;gap:2px;margin-right:10px">${personChip(h)}<span style="color:#d1567f">♥</span>${personChip(w)}</span>`).join('')}</div></div>`).join('')}
      <p class="small muted" style="margin:0">Dùng mục <a href="#rel">Tìm quan hệ</a> để xem hai người ở hai họ khác nhau gọi nhau là gì.</p></div>` : ''}
    ${others.length ? `<div class="panel"><h3>Các họ khác trong làng</h3><p class="small muted" style="margin-top:-6px">Người mang họ này có mặt trong làng (thường là dâu / rể) nhưng chưa có cây riêng.</p>
      ${[...others.reduce((m, c) => { const sn = clanSurname(c.name); m.set(sn, [...(m.get(sn) || []), ...c.members]); return m; }, new Map())]
        .map(([sn, ms]) => `<div style="margin-bottom:6px"><b>Họ ${esc(sn)}${Surnames.han(sn) ? ' ' + esc(Surnames.han(sn)) : ''}:</b> ${ms.map(p => personChip(p.id)).join('')}</div>`).join('')}</div>` : ''}
    <div class="panel"><h3>Danh mục họ Việt Nam <span class="muted small" id="sn-count"></span></h3>
      <p class="small muted" style="margin-top:-6px">Họ và chữ Hán tương ứng. Khi thêm người, chỉ cần gõ vài chữ để chọn họ. Họ có người trong làng được tô đậm.</p>
      <div class="filters"><input type="search" id="sn-q" placeholder="Tìm họ: Nguyễn, 阮, Hoàng…"></div>
      <div class="sn-grid" id="sn-grid"></div>
      <h4 style="margin:16px 0 8px">Thêm họ vào danh mục</h4>
      <div class="row" style="align-items:flex-end">
        <label class="f">Tên họ<input type="text" id="sn-name" placeholder="vd: Khúc"></label>
        <label class="f">Chữ Hán (nếu có)<input type="text" id="sn-han" maxlength="2" placeholder="vd: 曲"></label>
        <label class="f">Ghi chú<input type="text" id="sn-note" placeholder="vd: họ người Tày"></label>
        <div style="flex:0 0 auto"><button class="btn primary" id="sn-add">Lưu vào danh mục</button></div>
      </div></div>`;
  const inVillage = new Map();
  for (const c of all) { const sn = clanSurname(c.name); inVillage.set(sn, (inVillage.get(sn) || 0) + c.members.length); }
  const drawCatalog = () => {
    const q = norm($('#sn-q').value);
    const list = Surnames.all().filter(x => !q || norm(x.name).includes(q) || x.han.includes($('#sn-q').value.trim()));
    $('#sn-count').textContent = `(${Surnames.names().length} họ)`;
    $('#sn-grid').innerHTML = list.map(x => `<div class="sn ${inVillage.has(x.name) ? 'on' : ''}" title="${esc(x.note || '')}">
      <b class="sn-h">${esc(x.han || '—')}</b><span>${esc(x.name)}</span>${inVillage.has(x.name) ? `<i>${inVillage.get(x.name)} người</i>` : ''}${x.builtin ? '' : '<i>mới thêm</i>'}</div>`).join('') || '<div class="muted">Không tìm thấy</div>';
  };
  $('#sn-q').oninput = drawCatalog;
  drawCatalog();
  $('#sn-add').onclick = async () => {
    try {
      const r = await api('/api/surnames', { name: $('#sn-name').value, han: $('#sn-han').value.trim(), note: $('#sn-note').value });
      Surnames.setCustom(r.customSurnames);
      toast('Đã lưu họ vào danh mục', 'ok');
      $('#sn-name').value = $('#sn-han').value = $('#sn-note').value = '';
      drawCatalog();
    } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-hansave]', main).forEach(b => b.onclick = async () => {
    const inp = main.querySelector(`.han-inp[data-clan="${CSS.escape(b.dataset.hansave)}"]`);
    try { await api('/api/clan-han', { clan: b.dataset.hansave, han: inp.value.trim() }); toast('Đã lưu chữ Hán của ' + lc(clanTitle(b.dataset.hansave)), 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-tensave]', main).forEach(b => b.onclick = async () => {
    const inp = main.querySelector(`.ten-inp[data-clan="${CSS.escape(b.dataset.tensave)}"]`);
    try { await api('/api/clan-name', { clan: b.dataset.tensave, ten: inp.value.trim() }); toast('Đã lưu tên gọi của dòng họ', 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-merge]', main).forEach(b => b.onclick = async () => {
    const sel = main.querySelector(`.merge-sel[data-root="${CSS.escape(b.dataset.merge)}"]`);
    if (!sel.value) return toast('Chọn dòng họ để gộp vào', 'err');
    if (!confirm(`Gộp ${clanTitle(b.dataset.merge)} làm một chi của ${clanTitle(sel.value)}?\nChỉ làm khi chắc chắn hai dòng chung tổ tiên. Chủ gia phả, chữ Hán và tên gọi riêng của dòng bị gộp sẽ bỏ; có thể tách lại sau.`)) return;
    try { await api('/api/clan-merge', { root: b.dataset.merge, into: sel.value }); toast('Đã gộp hai dòng thành một họ', 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-unmerge]', main).forEach(b => b.onclick = async () => {
    if (!confirm(`Tách chi của ${P(b.dataset.unmerge).hoTen} thành dòng họ riêng?`)) return;
    try { await api('/api/clan-merge', { root: b.dataset.unmerge, into: null }); toast('Đã tách thành dòng họ riêng', 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-cdel]', main).forEach(b => b.onclick = async () => {
    const c = all.find(x => x.name === b.dataset.cdel);
    if (!c) return;
    const t = clanTitle(c.name);
    if (!confirm(`XÓA ${t.toUpperCase()} khỏi gia phả?\n${c.members.length} người thuộc dòng họ này sẽ bị xóa, cùng dâu / rể không còn liên hệ nào khác trong gia phả. Đề xuất đang chờ liên quan sẽ bị hủy.\nKHÔNG THỂ HOÀN TÁC.`)) return;
    const sn = clanSurname(c.name);
    const typed = prompt(`Để chắc chắn, gõ tên họ "${sn}" rồi bấm OK:`);
    if (typed == null) return;
    if (norm(typed) !== norm(sn)) return toast('Tên họ không khớp, chưa xóa', 'err');
    try {
      const r = await api('/api/clan-delete', { clan: c.name });
      toast(`Đã xóa ${lc(t)} (${r.deleted} người)`, 'ok');
      if (S.tree.clan === c.name) S.tree.clan = '';
      if (S.list.clan === c.name) S.list.clan = '';
      if (S.print && S.print.clan === c.name) S.print.clan = '';
      await refresh();
    } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-goto]', main).forEach(c => c.onclick = () => { S.tree.focus = c.dataset.goto; location.hash = 'tree'; });
  $$('[data-ctree]', main).forEach(b => b.onclick = () => { S.tree.clan = b.dataset.ctree; S.tree.fitted = false; location.hash = 'tree'; });
  $$('[data-clist]', main).forEach(b => b.onclick = () => { S.list.clan = b.dataset.clist; S.list.sort = 'gen'; location.hash = 'list'; });
  $$('[data-cprint]', main).forEach(b => b.onclick = () => { S.print.clan = b.dataset.cprint; location.hash = 'print'; });
  $$('.owner-sel', main).forEach(sel => sel.onchange = async () => {
    try {
      await api('/api/clan-owner', { clan: sel.dataset.clan, userId: sel.value || null });
      toast(sel.value ? `Đã chỉ định chủ gia phả ${lc(clanTitle(sel.dataset.clan))}` : `Đã bỏ chủ gia phả ${lc(clanTitle(sel.dataset.clan))}`, 'ok');
      await loadData();
    } catch (e) { toast(e.message, 'err'); }
  });
  $('#c-add').onclick = () => openPersonForm({ mode: 'create', title: 'Thêm thủy tổ của một dòng họ mới', preset: { gioiTinh: 'nam' }, manual: true });
}

// ------------------------------------------------------------------ DANH SÁCH
function viewList(main) {
  const hhs = households();
  const living = S.persons.filter(p => !p.ngayMat).length;
  const maxGen = Math.max(0, ...S.gens.values());
  main.innerHTML = `<div class="page-head"><div><h2>Danh sách thành viên</h2>
      <p>Tự động sắp xếp theo đời, thứ bậc và tuổi; danh xưng thay đổi theo người được chọn để xưng hô.</p></div>
      <button class="btn primary" id="l-add">＋ Thêm người</button></div>
    <div class="stats">
      <div class="stat"><b>${clans().filter(c => c.roots.length).length}</b><span>Dòng họ</span></div>
      <div class="stat"><b>${S.persons.length}</b><span>Người</span></div>
      <div class="stat"><b>${living}</b><span>Đang sống</span></div>
      <div class="stat"><b>${maxGen}</b><span>Thế hệ (đời)</span></div>
      <div class="stat"><b>${hhs.length}</b><span>Hộ gia đình</span></div>
      <div class="stat"><b>${S.users.length}</b><span>Tài khoản</span></div>
    </div>
    <div class="panel">
      <div class="filters">
        <input type="search" id="l-q" placeholder="Tìm theo tên, hộ, nghề…" value="${esc(S.list.q)}">
        <select id="l-gender"><option value="">Mọi giới tính</option><option value="nam">Nam</option><option value="nu">Nữ</option></select>
        <select id="l-life"><option value="">Còn sống & đã mất</option><option value="alive">Còn sống</option><option value="dead">Đã mất</option></select>
        <select id="l-clan">${clanOptions(S.list.clan)}</select>
        <select id="l-ho"><option value="">Mọi hộ</option>${hhs.map(h => `<option>${esc(h.name)}</option>`).join('')}</select>
        <select id="l-sort"><option value="gen">Xếp theo đời & tuổi</option><option value="clan">Xếp theo dòng họ</option><option value="ho">Xếp theo hộ gia đình</option><option value="age">Tuổi (lớn → nhỏ)</option><option value="name">Tên A → Z</option></select>
        <span class="small muted f-viewer">Xưng hô theo <select id="l-viewer">${personOptions(S.viewerId, null, '— Không —')}</select></span>
      </div>
      <div class="tbl-wrap"><table class="tbl m-cards"><thead><tr><th>Họ tên</th><th>Họ</th><th>Năm sinh</th><th>Tuổi</th><th>Đời</th><th>Cha / Mẹ</th><th>Hộ</th><th>Quan hệ với người xưng hô</th><th>Gọi là</th></tr></thead>
      <tbody id="l-body"></tbody></table></div>
    </div>`;
  ['gender', 'life', 'ho', 'clan', 'sort'].forEach(k => { $('#l-' + k).value = S.list[k]; $('#l-' + k).onchange = e => { S.list[k] = e.target.value; drawList(); }; });
  $('#l-q').oninput = e => { S.list.q = e.target.value; drawList(); };
  $('#l-viewer').onchange = e => { setViewer(e.target.value); drawList(); };
  $('#l-add').onclick = () => openPersonForm({ mode: 'create' });
  drawList();
}

function drawList() {
  const f = S.list, q = norm(f.q);
  let rows = S.persons.filter(p =>
    (!q || norm([p.hoTen, p.hoGiaDinh, p.ngheNghiep, p.queQuan].join(' ')).includes(q)) &&
    (!f.gender || p.gioiTinh === f.gender) &&
    (!f.life || (f.life === 'alive' ? !p.ngayMat : !!p.ngayMat)) &&
    (!f.ho || p.hoGiaDinh === f.ho) &&
    (!f.clan || clanOf(p.id) === f.clan || (!Kin.parents(p.id).length && Kin.spouses(p.id).some(sp => clanOf(sp) === f.clan))));
  const byAge = (a, b) => { const c = Kin.older(a.id, b.id); return c ? -c : (a.ngaySinh || '9999').localeCompare(b.ngaySinh || '9999'); };
  let groupKey = null;
  if (f.sort === 'gen') { rows.sort((a, b) => (S.gens.get(a.id) || 0) - (S.gens.get(b.id) || 0) || byAge(a, b)); groupKey = p => `Đời thứ ${S.gens.get(p.id) || '?'}`; }
  else if (f.sort === 'ho') {
    rows.sort((a, b) => (a.hoGiaDinh || ' zzz').localeCompare(b.hoGiaDinh || 'zzz', 'vi') || (b.laChuHo - a.laChuHo) || byAge(a, b));
    groupKey = p => p.hoGiaDinh || 'Chưa có hộ';
  }
  else if (f.sort === 'clan') {
    rows.sort((a, b) => clanTitle(clanOf(a.id)).localeCompare(clanTitle(clanOf(b.id)), 'vi') || (S.gens.get(a.id) || 0) - (S.gens.get(b.id) || 0) || byAge(a, b));
    groupKey = p => clanLabel(clanOf(p.id));
  }
  else if (f.sort === 'age') rows.sort(byAge);
  else rows.sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  const viewer = S.viewerId && P(S.viewerId) ? S.viewerId : null;
  let html = '', last = null;
  for (const p of rows) {
    if (groupKey) { const g = groupKey(p); if (g !== last) { html += `<tr class="gen-row"><td colspan="9">${esc(g)}</td></tr>`; last = g; } }
    let rel = '', call = '';
    if (viewer) {
      if (viewer === p.id) rel = '<b>★ Chính mình</b>';
      else { const r = Kin.relation(viewer, p.id); rel = esc(r.bOfA.label); call = `<b style="color:var(--red)">${esc(r.bOfA.call)}</b>`; }
    }
    html += `<tr class="click" data-id="${esc(p.id)}">
      <td class="td-main"><div class="name-cell">${avatar(p)}<div>${esc(p.hoTen)}${p.laChuHo ? ' <span class="chip yellow">★ Chủ hộ</span>' : ''}<div class="small muted">${p.gioiTinh === 'nam' ? 'Nam' : 'Nữ'}${p.ngayMat ? ' · đã mất ' + esc(fmtDate(p.ngayMat)) : ''}</div></div></div></td>
      <td data-label="Họ">${esc(clanTitle(clanOf(p.id)).replace(/^Họ /, ''))}</td><td data-label="Năm sinh">${esc(fmtDate(p.ngaySinh)) || '—'}</td><td data-label="Tuổi">${esc(ageText(p)) || '—'}</td><td data-label="Đời">${S.gens.get(p.id) || ''}</td>
      <td class="small" data-label="Cha / mẹ">${p.fatherId ? esc(P(p.fatherId)?.hoTen || '') : ''}${p.fatherId && p.motherId ? '<br>' : ''}${p.motherId ? esc(P(p.motherId)?.hoTen || '') : ''}</td>
      <td class="small" data-label="Hộ">${esc(p.hoGiaDinh)}</td><td class="small" data-label="Quan hệ">${rel}</td><td data-label="Gọi là">${call}</td></tr>`;
  }
  $('#l-body').innerHTML = html || '<tr><td colspan="9" class="empty">Không có ai phù hợp</td></tr>';
  $$('#l-body tr.click').forEach(tr => tr.onclick = () => { S.tree.focus = tr.dataset.id; location.hash = 'tree'; });
}

// ------------------------------------------------------------------ TÌM QUAN HỆ
function viewRel(main) {
  main.innerHTML = `<div class="page-head"><div><h2>Tìm mối quan hệ giữa hai người</h2>
    <p>Nhập tên và năm sinh (hoặc tuổi) của hai người, kể cả khác họ. Không nhớ năm sinh? Hệ thống hiện mọi người trùng tên kèm
    cha mẹ, vợ chồng, con cái để bạn chọn đúng người.</p></div></div>
    <div class="panel"><div class="rel-grid">
      ${relBox('a', 'Người thứ nhất')}
      <div class="rel-vs">⇄</div>
      ${relBox('b', 'Người thứ hai')}
    </div></div>
    <div id="rel-result"></div>`;
  for (const k of ['a', 'b']) {
    $(`#q-${k}`).oninput = e => { S.rel['q' + k] = e.target.value; drawCands(k); };
    $(`#age-${k}`).oninput = e => { S.rel['a' + k] = e.target.value; drawCands(k); };
    drawCands(k);
  }
  drawRelResult();
}
function relBox(k, label) {
  return `<div><h3 style="font-size:15px;margin-bottom:10px">${label}</h3>
    <div class="row"><label class="f" style="flex:3">Họ tên<input type="search" id="q-${k}" value="${esc(S.rel['q' + k])}" placeholder="vd: Khánh, Nguyễn Văn Minh…"></label>
    <label class="f" style="flex:1;min-width:120px">Năm sinh / tuổi<input type="number" id="age-${k}" value="${esc(S.rel['a' + k])}" placeholder="vd: 1980 hoặc 45"></label></div>
    <div class="cand-list" id="cand-${k}"></div></div>`;
}
/** Khớp năm sinh (>= 1000) hoặc tuổi; cho lệch 1 năm vì hay nhầm âm lịch / tuổi mụ */
function matchYearOrAge(p, v) {
  if (!Number.isFinite(v)) return 0;
  const y = Kin.yearOf(p);
  if (!y) return -1;
  const target = v >= 1000 ? v : new Date().getFullYear() - v;
  const d = Math.abs(y - target);
  return d === 0 ? 2 : d === 1 ? 1 : -1;
}
function namesOf(ids) { return ids.map(id => esc(P(id).hoTen) + (Kin.yearOf(P(id)) ? ` <span class="muted">(${Kin.yearOf(P(id))})</span>` : '')).join(', '); }
function verifyCard(p, sel) {
  const male = p.gioiTinh === 'nam';
  const sp = Kin.spouses(p.id), kids = allKids(p.id);
  return `<div class="cand verify ${p.id === sel ? 'on' : ''}" data-id="${esc(p.id)}">${avatar(p, 38)}
    <div style="flex:1;min-width:0">
      <div style="display:flex;justify-content:space-between;gap:6px;align-items:baseline;flex-wrap:wrap"><b>${esc(p.hoTen)}</b>
        <span class="small muted">${esc(clanLabel(clanOf(p.id)))} · Đời ${S.gens.get(p.id) || '?'}</span></div>
      <div class="small">${p.ngaySinh ? 'Sinh ' + esc(fmtDate(p.ngaySinh)) : '<span class="muted">Chưa rõ năm sinh</span>'}${ageText(p) ? ' · ' + esc(ageText(p)) : ''}${p.hoGiaDinh ? ' · ' + esc(p.hoGiaDinh) : ''}</div>
      <div class="vlines">
        <div><span>Cha · Mẹ</span><span>${p.fatherId || p.motherId ? namesOf([p.fatherId, p.motherId].filter(Boolean)) : '<i class="muted">chưa rõ</i>'}</span></div>
        <div><span>${male ? 'Vợ' : 'Chồng'}</span><span>${sp.length ? namesOf(sp) : '<i class="muted">—</i>'}</span></div>
        <div><span>Con</span><span>${kids.length ? namesOf(kids) : '<i class="muted">—</i>'}</span></div>
      </div>
    </div>
    ${p.id === sel ? '<span class="chip red">Đã chọn</span>' : '<span class="chip">Chọn</span>'}</div>`;
}
function drawCands(k) {
  const q = norm(S.rel['q' + k]), v = parseInt(S.rel['a' + k], 10);
  const sel = S.rel[k];
  let list = S.persons.filter(p => (!q || norm(p.hoTen).includes(q)) && matchYearOrAge(p, v) >= 0);
  if (!q && !Number.isFinite(v)) list = sel && P(sel) ? [P(sel)] : [];
  // ưu tiên: trùng tên đầy đủ, khớp năm sinh chính xác, rồi theo tên
  list.sort((a, b) => (norm(b.hoTen) === q) - (norm(a.hoTen) === q) || matchYearOrAge(b, v) - matchYearOrAge(a, v) || a.hoTen.localeCompare(b.hoTen, 'vi'));
  if (sel && !list.find(p => p.id === sel) && P(sel)) list.unshift(P(sel));
  const total = list.length;
  list = list.slice(0, 12);
  // người trùng tên
  const byName = new Map();
  for (const p of list) { const n = norm(p.hoTen); byName.set(n, (byName.get(n) || 0) + 1); }
  const dups = [...byName.entries()].filter(([, c]) => c > 1);
  const box = $(`#cand-${k}`);
  let warn = '';
  if (dups.length) {
    const nm = list.find(p => norm(p.hoTen) === dups[0][0]).hoTen;
    warn = `<div class="notice">⚠ Có <b>${dups[0][1]} người</b> cùng tên «${esc(nm)}»${dups.length > 1 ? ' (và các tên trùng khác)' : ''}. Hãy xem <b>cha mẹ, vợ chồng, con cái</b> bên dưới để chọn đúng người${Number.isFinite(v) ? '' : ', hoặc nhập năm sinh'}.</div>`;
  }
  box.innerHTML = list.length
    ? warn + list.map(p => verifyCard(p, sel)).join('') + (total > list.length ? `<div class="small muted" style="padding:4px 8px">… còn ${total - list.length} người nữa, hãy gõ thêm tên hoặc năm sinh</div>` : '')
    : `<div class="small muted" style="padding:8px">${q || Number.isFinite(v) ? 'Không tìm thấy ai phù hợp' : 'Gõ tên để tìm…'}</div>`;
  $$('.cand', box).forEach(c => c.onclick = () => { S.rel[k] = c.dataset.id; drawCands(k); drawRelResult(); });
}

function chainHtml(chain) {
  let s = '<div class="chain">';
  chain.forEach((id, i) => {
    if (i > 0) {
      const prev = chain[i - 1];
      let lbl = '';
      if (Kin.parents(prev).includes(id)) lbl = `${Kin.isMale(id) ? 'cha' : 'mẹ'} là`;
      else if (Kin.parents(id).includes(prev)) lbl = `${Kin.isMale(id) ? 'con trai' : 'con gái'} là`;
      else if (Kin.spouses(prev).includes(id)) lbl = `${Kin.isMale(id) ? 'chồng' : 'vợ'} là`;
      s += `<span class="arrow"><i>${lbl}</i>→</span>`;
    }
    s += personChip(id);
  });
  return s + '</div>';
}

function drawRelResult() {
  const box = $('#rel-result'); if (!box) return;
  const { a, b } = S.rel;
  if (!a || !b || !P(a) || !P(b)) { box.innerHTML = '<div class="panel empty">Chọn đủ hai người để xem mối quan hệ.</div>'; return; }
  const r = Kin.relation(a, b), A = P(a), B = P(b);
  const ca = clanOf(a), cb = clanOf(b);
  const crossClan = ca === cb ? ` · cùng ${esc(lc(clanTitle(ca)))}`
    : clanSurname(ca) === clanSurname(cb) ? ` · cùng mang họ ${esc(clanSurname(ca))} nhưng <b>khác dòng</b>: ${esc(clanTitle(ca))} – ${esc(clanTitle(cb))}`
    : ` · ${esc(clanTitle(ca))} – ${esc(clanTitle(cb))}`;
  const kindLbl = { blood: 'Họ hàng huyết thống', spouse: 'Vợ chồng', affinal: 'Quan hệ thông gia / dâu rể', none: 'Không có quan hệ họ hàng trong gia phả', self: 'Cùng một người' }[r.kind];
  let explain = '';
  if (r.kind === 'blood') {
    const L = P(r.lca);
    explain = r.dA === 0 || r.dB === 0
      ? `${esc((r.dA === 0 ? A : B).hoTen)} là tổ tiên trực hệ, cách ${Math.max(r.dA, r.dB)} đời.`
      : `Tổ tiên chung gần nhất: <b>${esc(L.hoTen)}</b> — ${esc(A.hoTen)} cách ${r.dA} đời, ${esc(B.hoTen)} cách ${r.dB} đời.`;
  } else if (r.kind === 'none') explain = 'Không tìm thấy quan hệ trong gia phả — cách xưng hô dưới đây tính theo chênh lệch tuổi.';
  const notes = [r.bOfA.note, r.aOfB.note].filter(Boolean);
  box.innerHTML = `<div class="panel rel-result">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <span class="chip ${r.kind === 'none' ? 'gray' : 'red'}" style="font-size:13px">${kindLbl}${crossClan}</span>
      <div class="actions">${r.chain.length ? '<button class="btn sm" id="r-tree">Xem trên cây gia phả</button><button class="btn sm gold" id="r-print">🖨 In sơ đồ quan hệ</button>' : ''}</div>
    </div>
    <div class="rel-big">
      <div class="rel-card"><div class="who">Đối với <b>${esc(A.hoTen)}</b></div>
        <div class="term">${esc(B.hoTen)} là ${esc(r.bOfA.label)}</div>
        <div class="call">${esc(A.hoTen)} gọi là «<b>${esc(r.bOfA.call)}</b>», xưng «<b>${esc(r.aOfB.call)}</b>»</div></div>
      <div class="rel-card"><div class="who">Đối với <b>${esc(B.hoTen)}</b></div>
        <div class="term">${esc(A.hoTen)} là ${esc(r.aOfB.label)}</div>
        <div class="call">${esc(B.hoTen)} gọi là «<b>${esc(r.aOfB.call)}</b>», xưng «<b>${esc(r.bOfA.call)}</b>»</div></div>
    </div>
    ${explain ? `<p style="margin:14px 0 0">${explain}</p>` : ''}
    ${notes.length ? `<div class="notice" style="margin-top:10px">${notes.map(esc).join('<br>')}</div>` : ''}
    ${r.chain.length > 1 ? `<h3 style="font-size:14px;margin:16px 0 0">Đường quan hệ</h3>${chainHtml(r.chain)}` : ''}
    <div class="mini-tree" id="mini-tree"></div>
  </div>`;
  $$('[data-goto]', box).forEach(c => c.onclick = () => { S.tree.focus = c.dataset.goto; location.hash = 'tree'; });
  if (r.chain.length) {
    const sc = printScope(a, b, 'branches', false, 0);
    if (!sc.error) {
      const layout = Tree.build(S.persons, { roots: sc.roots, allow: sc.allow, force: sc.highlight });
      const pad = 24;
      $('#mini-tree').innerHTML = `<svg id="tree-svg" viewBox="${-pad} ${-pad} ${layout.width + pad * 2} ${layout.height + pad * 2}" width="${Math.min(layout.width + pad * 2, 1600)}" style="height:auto;max-width:none">
        ${Tree.renderScreen(layout, { highlight: sc.highlight, titles: id => id === a ? 'Người thứ nhất' : id === b ? 'Người thứ hai' : '' })}</svg>`;
    } else $('#mini-tree').remove();
    $('#r-tree').onclick = () => { S.tree.highlight = new Set(r.chain); S.tree.focus = a; location.hash = 'tree'; };
    $('#r-print').onclick = () => { S.print.a = a; S.print.b = b; S.print.mode = 'branches'; location.hash = 'print'; };
  } else $('#mini-tree').remove();
}

// ------------------------------------------------------------------ phạm vi in
function bloodAnchor(id) {
  if (Kin.parents(id).length) return id;
  const s = Kin.spouses(id).find(x => Kin.parents(x).length);
  return s || id;
}
function rootUnit(id) {
  if (Kin.parents(id).length) return id;
  const sps = Kin.spouses(id);
  const withParents = sps.find(x => Kin.parents(x).length);
  if (withParents) return withParents;
  if (!Kin.isMale(id)) { const h = sps.find(x => Kin.isMale(x) && !Kin.parents(x).length); if (h) return h; }
  return id;
}
function descendantsSet(ids) {
  const out = new Set(); const st = [...ids];
  while (st.length) { const c = st.pop(); for (const k of Tree.kidsOf(c)) if (!out.has(k)) { out.add(k); st.push(k); } }
  return out;
}
/** Xác định phần cây cần in từ người A đến người B */
function printScope(a, b, mode, includeDesc, maxGen) {
  if (!a || !P(a)) return { error: 'Chọn người bắt đầu' };
  if (!b || !P(b) || a === b) {
    const root = rootUnit(a);
    return { roots: [root], allow: () => true, highlight: new Set([a]), baseGen: S.gens.get(root) || 1, maxDepth: maxGen || 0,
      subtitle: `Hậu duệ của ${P(a).hoTen}`, rootId: root };
  }
  let a2 = bloodAnchor(a), b2 = bloodAnchor(b);
  let info = Kin.blood(a2, b2);
  if (!info) {
    // quan hệ qua hôn nhân: thử nối qua vợ/chồng của mỗi người
    outer: for (const x of [a, ...Kin.spouses(a)]) for (const y of [b, ...Kin.spouses(b)]) {
      const i = Kin.blood(x, y);
      if (i) { a2 = x; b2 = y; info = i; break outer; }
    }
  }
  if (!info) return { error: 'Hai người này không có tổ tiên chung trong gia phả nên không vẽ được sơ đồ nối hai người.' };
  const root = rootUnit(info.lca);
  const path = new Set([...info.pathX, ...info.pathY, a, b, a2, b2, root]);
  const desc = includeDesc ? descendantsSet([a, b, a2, b2]) : new Set();
  const allow = mode === 'full' ? () => true : id => path.has(id) || desc.has(id);
  const L = P(info.lca);
  let subtitle;
  if (info.lca === a2) subtitle = `Từ ${P(a).hoTen} đến ${P(b).hoTen}`;
  else if (info.lca === b2) subtitle = `Từ ${P(b).hoTen} đến ${P(a).hoTen}`;
  else subtitle = `Từ ${L.hoTen} đến ${P(a).hoTen} và ${P(b).hoTen}`;
  return { roots: [root], allow, highlight: path, baseGen: S.gens.get(root) || 1, maxDepth: mode === 'full' ? (maxGen || 0) : 0, subtitle, rootId: root };
}

// ------------------------------------------------------------------ IN GIA PHẢ
function viewPrint(main) {
  const pr = S.print;
  if (!pr.a && !pr.clan) { const c = clans().find(x => x.roots.length); pr.clan = c ? c.name : ''; }
  main.innerHTML = `<div class="page-head"><div><h2>In gia phả</h2>
    <p>Chọn in từ người này đến người kia; xem trước rồi bấm In (có thể chọn "Lưu thành PDF").</p></div></div>
    <div class="print-layout">
      <div class="panel" style="display:flex;flex-direction:column;gap:12px">
        <label class="f">In cả một dòng họ<select id="pclan">${clanOptions(pr.clan, '— Không: in từ người này đến người kia —')}</select></label>
        <div id="pair-box" class="${pr.clan ? 'hidden' : ''}" style="display:flex;flex-direction:column;gap:12px">
        <label class="f">Từ người (người bắt đầu)<select id="pa">${personOptions(pr.a, null, '— Chọn —')}</select></label>
        <label class="f">Đến người (không bắt buộc)<select id="pb">${personOptions(pr.b, null, '— Không: in toàn bộ hậu duệ —')}</select></label>
        </div>
        <div id="mode-box" class="${pr.b && !pr.clan ? '' : 'hidden'}">
          <label class="f">Phạm vi</label>
          <label class="small"><input type="radio" name="pm" value="branches" ${pr.mode === 'branches' ? 'checked' : ''}> Chỉ các nhánh nối hai người</label><br>
          <label class="small"><input type="radio" name="pm" value="full" ${pr.mode === 'full' ? 'checked' : ''}> Toàn bộ hậu duệ của tổ tiên chung</label><br>
          <label class="small"><input type="checkbox" id="pdesc" ${pr.desc ? 'checked' : ''}> Kèm con cháu của hai người</label>
        </div>
        <label class="f">Số đời tối đa<select id="pmax"><option value="0">Tất cả</option>${[2, 3, 4, 5, 6, 7, 8, 10].map(n => `<option value="${n}" ${pr.maxGen == n ? 'selected' : ''}>${n} đời</option>`).join('')}</select></label>
        <label class="f">Ghi danh xưng trên thẻ theo<select id="ptitles"><option value="">— Không ghi —</option>
          <option value="a" ${pr.titles === 'a' ? 'selected' : ''}>Người bắt đầu</option><option value="b" ${pr.titles === 'b' ? 'selected' : ''}>Người kết thúc</option>
          <option value="me" ${pr.titles === 'me' ? 'selected' : ''}>Tôi</option></select></label>
        <div class="grid2"><label class="f">Khổ giấy<select id="ppaper">${['A4', 'A3', 'A2', 'A1'].map(x => `<option ${pr.paper === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="f">Hướng<select id="porient"><option value="auto">Tự động</option><option value="landscape" ${pr.orient === 'landscape' ? 'selected' : ''}>Ngang</option><option value="portrait" ${pr.orient === 'portrait' ? 'selected' : ''}>Dọc</option></select></label></div>
        <label class="f">Dòng phụ đề<input type="text" id="psub" value="${esc(pr.subtitle)}" placeholder="Tự động"></label>
        <div class="err" id="perr"></div>
        <button class="btn primary" id="pgo" style="justify-content:center;padding:10px">🖨 In / Lưu PDF</button>
        <p class="small muted" style="margin:0">Mẹo: trong hộp thoại in, bật "Đồ họa nền" (Background graphics) để giữ màu nền giấy.</p>
      </div>
      <div class="print-preview" id="pprev"></div>
    </div>`;
  const upd = () => {
    pr.clan = $('#pclan').value; pr.a = $('#pa').value; pr.b = $('#pb').value;
    $('#pair-box').classList.toggle('hidden', !!pr.clan);
    pr.mode = (main.querySelector('[name=pm]:checked') || {}).value || 'branches';
    pr.desc = $('#pdesc').checked; pr.maxGen = parseInt($('#pmax').value, 10) || 0;
    pr.titles = $('#ptitles').value; pr.paper = $('#ppaper').value; pr.orient = $('#porient').value; pr.subtitle = $('#psub').value;
    $('#mode-box').classList.toggle('hidden', !pr.b || !!pr.clan);
    drawPrintPreview();
  };
  main.querySelectorAll('select, input').forEach(el => el.addEventListener(el.type === 'text' ? 'input' : 'change', upd));
  $('#pgo').onclick = doPrint;
  drawPrintPreview();
}

function buildPrintSvg() {
  const pr = S.print;
  let sc;
  if (pr.clan) {
    const roots = clanRoots(pr.clan);
    if (!roots.length) return { error: 'Dòng họ này chưa có cây gia phả' };
    const c = clans().find(x => x.name === pr.clan);
    sc = { roots, allow: () => true, highlight: new Set(), baseGen: Math.min(...roots.map(r => S.gens.get(r) || 1)), maxDepth: 0,
      subtitle: `${roots.length > 1 ? roots.length + ' chi · ' : ''}${c.members.length} người thuộc ${lc(clanTitle(pr.clan))}`, title: clanTitle(pr.clan).replace(/^Họ /, 'họ ') };
  } else sc = printScope(pr.a, pr.b, pr.mode, pr.desc, pr.maxGen);
  if (sc.error) return { error: sc.error };
  const clanName = pr.clan || clanOf(sc.rootId);
  const title = sc.title || clanTitle(clanName).replace(/^Họ /, 'họ ');
  const maxDepth = pr.maxGen || sc.maxDepth || 0;
  const layout = Tree.build(S.persons, { roots: sc.roots, allow: sc.allow, maxDepth: maxDepth || undefined, force: pr.clan ? null : sc.highlight });
  const viewer = pr.clan && pr.titles !== 'me' ? '' : pr.titles === 'a' ? pr.a : pr.titles === 'b' ? pr.b : pr.titles === 'me' ? S.me.personId : '';
  const svg = Tree.printSheet(S.persons, layout, {
    settings: S.settings, subtitle: pr.subtitle || sc.subtitle, baseGen: sc.baseGen, title, han: hanOf(clanName),
    highlight: pr.b && !pr.clan ? sc.highlight : new Set(),
    titles: viewer && P(viewer) ? id => titleFor(viewer, id).replace('★ Bạn', viewer === S.me.personId ? 'Tôi' : '') : null
  });
  return { svg, layout };
}

function drawPrintPreview() {
  const box = $('#pprev'); if (!box) return;
  const r = buildPrintSvg();
  $('#perr').textContent = r.error || '';
  box.innerHTML = r.error ? `<div class="empty">${esc(r.error)}</div>` : `<div class="sheet">${r.svg}</div>`;
}

function doPrint() {
  const r = buildPrintSvg();
  if (r.error) return toast(r.error, 'err');
  const pr = S.print;
  const tmp = document.createElement('div'); tmp.innerHTML = r.svg;
  const vb = tmp.firstElementChild.viewBox.baseVal;
  const orient = pr.orient === 'auto' ? (vb.width >= vb.height ? 'landscape' : 'portrait') : pr.orient;
  $('#page-style').textContent = `@page { size: ${pr.paper} ${orient}; margin: 6mm; }`;
  $('#print-area').innerHTML = r.svg;
  setTimeout(() => window.print(), 150);
}

// ------------------------------------------------------------------ ĐỀ XUẤT
/* Quy tắc duyệt (giống server.js): chỉ chủ gia phả của dòng họ liên quan duyệt thì sửa đổi mới hiển thị.
   Nếu các dòng họ liên quan chưa có chủ gia phả thì quản trị duyệt thay. */
function surnameOf(name) { const w = String(name || '').trim().split(/\s+/)[0] || ''; return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
function relevantClans(pr) {
  const set = new Set();
  const addPerson = id => {
    const x = id && P(id); if (!x) return;
    set.add(clanOf(x.id));
    for (const sid of x.spouseIds || []) if (P(sid)) set.add(clanOf(sid));
  };
  if (pr.personId) addPerson(pr.personId);
  const d = pr.data || {};
  if (pr.type === 'create' && d.fatherId && P(d.fatherId)) set.add(clanOf(d.fatherId));
  for (const id of [d.fatherId, d.motherId, ...(d.spouseIds || []), ...(d.childIds || [])]) addPerson(id);
  if (pr.before) for (const id of [pr.before.fatherId, pr.before.motherId, ...(Array.isArray(pr.before.spouseIds) ? pr.before.spouseIds : [])]) addPerson(id);
  set.delete('');
  return [...set];
}
function ownersFor(pr) {
  return relevantClans(pr).filter(c => S.clanOwners[c] && S.users.some(u => u.id === S.clanOwners[c]))
    .map(c => ({ clan: c, user: S.users.find(u => u.id === S.clanOwners[c]) }));
}
function canApprove(pr) {
  const o = ownersFor(pr);
  return o.some(x => x.user.id === S.me.id) || (!o.length && S.me.isAdmin);
}
function approversText(pr) {
  const o = ownersFor(pr);
  if (!o.length) return 'quản trị (dòng họ chưa có chủ gia phả)';
  return 'chủ gia phả ' + o.map(x => `${lc(clanTitle(x.clan))} (${x.user.fullName})`).join(' hoặc ');
}
function ownedClans(userId) { return Object.entries(S.clanOwners).filter(([, u]) => u === userId).map(([c]) => c); }
function fmtVal(k, v) {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '<span class="muted">—</span>';
  if (k === 'fatherId' || k === 'motherId') return esc(P(v) ? P(v).hoTen : '(đã xóa)');
  if (k === 'newSpouses') return esc(v.join(', '));
  if (k === 'spouseIds' || k === 'childIds') return v.map(id => esc(P(id) ? P(id).hoTen : '(đã xóa)')).join(', ');
  if (k === 'laChuHo') return v ? 'Có' : 'Không';
  if (k === 'gioiTinh') return v === 'nam' ? 'Nam' : 'Nữ';
  if (k === 'ngaySinh' || k === 'ngayMat') return esc(fmtDate(v));
  return esc(v);
}
function diffTable(pr) {
  let rows = '';
  if (pr.type === 'update') {
    for (const k of Object.keys(pr.data || {})) rows += `<tr><th>${FIELD_LABELS[k] || k}</th><td class="old">${fmtVal(k, pr.before?.[k])}</td><td>→</td><td class="new">${fmtVal(k, pr.data[k])}</td></tr>`;
  } else if (pr.type === 'create') {
    for (const k of Object.keys(FIELD_LABELS)) { const v = pr.data?.[k]; if (v === undefined || v === '' || v === null || v === false || (Array.isArray(v) && !v.length)) continue; rows += `<tr><th>${FIELD_LABELS[k]}</th><td class="new" colspan="3">${fmtVal(k, v)}</td></tr>`; }
  } else if (pr.type === 'delete') {
    const b = pr.before || {};
    rows = `<tr><th>Người bị xóa</th><td class="old" colspan="3">${esc(b.hoTen || pr.personName)} ${b.ngaySinh ? '(' + esc(fmtDate(b.ngaySinh)) + ')' : ''}</td></tr>`;
  } else if (pr.type === 'link') {
    rows = `<tr><th>Tài khoản</th><td colspan="3">${esc(pr.proposerName)} → là <b>${esc(pr.personName)}</b> trong gia phả</td></tr>`;
  }
  return rows ? `<table class="diff">${rows}</table>` : '';
}
function propCard(pr) {
  const [stLbl, stCls] = STATUS[pr.status] || [pr.status, 'gray'];
  const confirms = pr.votes.filter(v => v.action === 'confirm').length;
  const rejects = pr.votes.filter(v => v.action === 'reject').length;
  const mine = pr.proposerId === S.me.id;
  const voted = pr.votes.find(v => v.userId === S.me.id);
  const personLink = pr.personId && P(pr.personId) ? `<a href="#" data-focus="${esc(pr.personId)}">${esc(pr.personName || P(pr.personId).hoTen)}</a>` : esc(pr.personName || '');
  let actions = '';
  const approver = pr.status === 'pending' && canApprove(pr);
  if (pr.status === 'pending') {
    if (mine) actions = `<button class="btn sm" data-cancel="${pr.id}">Hủy đề xuất</button>`;
    else if (approver) actions = `<button class="btn sm ok" data-vote="confirm" data-auth="1" data-id="${pr.id}">✓ Duyệt &amp; hiển thị</button><button class="btn sm danger" data-vote="reject" data-auth="1" data-id="${pr.id}">✕ Từ chối</button>`;
    else if (voted) actions = `<span class="small muted">Bạn đã góp ý: ${voted.action === 'confirm' ? 'đúng' : 'không đúng'}</span>`;
    else actions = `<span class="small muted">Góp ý:</span><button class="btn sm" data-vote="confirm" data-id="${pr.id}">👍 Đúng</button><button class="btn sm" data-vote="reject" data-id="${pr.id}">👎 Không đúng</button>`;
  }
  return `<div class="prop st-${pr.status}">
    <div class="prop-head"><div><div class="prop-title"><span class="chip">${TYPE_LABELS[pr.type]}</span> ${personLink}</div>
      <div class="small muted">Đề xuất bởi <b>${esc(pr.proposerName)}</b> · ${fmtTime(pr.createdAt)}</div></div>
      <span class="chip ${stCls}">${stLbl}</span></div>
    ${pr.note ? `<div class="small" style="margin-top:6px">📝 ${esc(pr.note)}</div>` : ''}
    ${diffTable(pr)}
    ${pr.status === 'pending' ? `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="small"><div>⏳ Chờ <b>${esc(approversText(pr))}</b> duyệt${approver ? ' — <b style="color:var(--red)">bạn có quyền duyệt</b>' : ''}</div>
      <div class="muted">Ý kiến thành viên (tham khảo): ${confirms} đúng · ${rejects} không đúng</div></div>
      <div class="actions">${actions}</div></div>` : `<div class="small"><b>${esc(pr.decidedReason || '')}</b> · ${fmtTime(pr.decidedAt)}</div>`}
    ${pr.votes.length ? `<div class="votes">${pr.votes.map(v => `${v.action === 'confirm' ? '✓' : '✕'} ${esc(v.userName)}${v.authority ? ` <span class="chip yellow">${v.authority === 'admin' ? 'Quản trị' : 'Chủ gia phả'}</span>` : ''}${v.comment ? ': ' + esc(v.comment) : ''} <span>(${fmtTime(v.at)})</span>`).join(' · ')}</div>` : ''}
  </div>`;
}
function bindPropActions(root) {
  $$('[data-vote]', root).forEach(b => b.onclick = async () => {
    const action = b.dataset.vote;
    const auth = !!b.dataset.auth;
    const r = auth
      ? await confirmBox(action === 'confirm' ? 'Duyệt sửa đổi' : 'Từ chối sửa đổi',
        action === 'confirm' ? 'Bạn là chủ gia phả: duyệt thì thay đổi sẽ <b>hiển thị ngay</b> trong gia phả.' : 'Từ chối thì thay đổi sẽ không được hiển thị.', action === 'confirm' ? 'Duyệt' : 'Từ chối', true)
      : await confirmBox('Góp ý cho chủ gia phả', action === 'confirm' ? 'Bạn cho rằng thông tin này đúng?' : 'Bạn cho rằng thông tin này không đúng?', 'Gửi góp ý', true);
    if (!r.ok) return;
    try {
      const res = await api(`/api/proposals/${b.dataset.id}/vote`, { action, comment: r.note });
      const st = res.proposal.status;
      toast(st === 'approved' ? 'Đã duyệt — thay đổi đã được hiển thị!' : st === 'rejected' ? 'Đề xuất đã bị từ chối.' : 'Đã ghi nhận góp ý. Thay đổi chờ chủ gia phả duyệt.', st === 'pending' ? '' : 'ok');
      await refresh();
    } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-cancel]', root).forEach(b => b.onclick = async () => {
    try { await api(`/api/proposals/${b.dataset.cancel}/cancel`, {}); toast('Đã hủy đề xuất'); await refresh(); } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-focus]', root).forEach(a => a.onclick = e => { e.preventDefault(); S.tree.focus = a.dataset.focus; location.hash = 'tree'; });
}

function viewPending(main) {
  const list = S.proposals.filter(p => p.status === 'pending').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const toApprove = list.filter(p => p.proposerId !== S.me.id && canApprove(p));
  const forMe = list.filter(p => !toApprove.includes(p) && p.proposerId !== S.me.id && !p.votes.some(v => v.userId === S.me.id));
  const others = list.filter(p => !toApprove.includes(p) && !forMe.includes(p));
  const mineClans = ownedClans(S.me.id);
  const regs = (S.registrations || []).filter(u => u.status === 'pending');
  main.innerHTML = `<div class="page-head"><div><h2>Đề xuất chờ duyệt</h2>
    <p>Mọi sửa đổi <b>chỉ hiển thị khi chủ gia phả</b> của dòng họ liên quan duyệt. Thành viên khác góp ý đúng / sai để chủ gia phả tham khảo.</p></div></div>
    ${S.me.isAdmin && regs.length ? `<div class="panel" style="border-color:#e8c46a"><h3>Tài khoản mới chờ xác nhận (${regs.length})</h3>
      ${regs.map(regCard).join('') || '<div class="empty">Không có yêu cầu tạo tài khoản nào</div>'}</div>` : ''}
    ${toApprove.length || mineClans.length || S.me.isAdmin ? `<div class="panel" style="border-color:#e8c46a"><h3>Chờ bạn duyệt (${toApprove.length})${mineClans.length ? ` <span class="chip yellow">Chủ gia phả ${esc(mineClans.map(c => lc(clanTitle(c))).join(', '))}</span>` : ''}</h3>
      ${toApprove.map(propCard).join('') || '<div class="empty">Không có đề xuất nào chờ bạn duyệt 🎉</div>'}</div>` : ''}
    <div class="panel"><h3>Cần bạn góp ý (${forMe.length})</h3>${forMe.map(propCard).join('') || '<div class="empty">Không có đề xuất nào cần bạn góp ý</div>'}</div>
    <div class="panel"><h3>Của bạn hoặc bạn đã góp ý (${others.length})</h3>${others.map(propCard).join('') || '<div class="empty">Trống</div>'}</div>`;
  bindPropActions(main);
  $$('[data-reg-ok]', main).forEach(b => b.onclick = async () => {
    const sel = main.querySelector(`.reg-link[data-uid="${CSS.escape(b.dataset.regOk)}"]`);
    try {
      await api(`/api/users/${b.dataset.regOk}/approve`, { personId: sel.value || null });
      toast('Đã xác nhận tài khoản' + (sel.value ? ' và liên kết với ' + P(sel.value).hoTen : ''), 'ok'); await refresh();
    } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-reg-no]', main).forEach(b => b.onclick = async () => {
    const reason = prompt('Lý do từ chối (người đăng ký sẽ thấy khi đăng nhập):', 'Không xác minh được thông tin');
    if (reason === null) return;
    try { await api(`/api/users/${b.dataset.regNo}/reject`, { reason }); toast('Đã từ chối yêu cầu', 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
}

/** Gợi ý người trong gia phả khớp với thông tin đăng ký: trùng tên, tên bố / mẹ, năm sinh */
function regCandidates(u) {
  const r = u.reg || {};
  const linked = new Set(S.users.map(x => x.personId).filter(Boolean));
  const nm = norm(u.fullName), bo = norm(r.tenBo), me = norm(r.tenMe);
  const out = [];
  for (const p of S.persons) {
    const f = p.fatherId && P(p.fatherId), m = p.motherId && P(p.motherId);
    const ok = { ten: norm(p.hoTen) === nm, bo: !!(bo && f && norm(f.hoTen) === bo), me: !!(me && m && norm(m.hoTen) === me),
      nam: !!(r.namSinh && Kin.yearOf(p) && Math.abs(Kin.yearOf(p) - Number(r.namSinh)) <= 1) };
    const score = ok.ten * 4 + ok.bo * 3 + ok.me * 3 + ok.nam * 2;
    if (ok.ten || (ok.bo && ok.me)) out.push({ p, ok, score, linked: linked.has(p.id), f, m });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6);
}
function regCard(u) {
  const r = u.reg || {};
  const cands = regCandidates(u);
  const best = cands.find(c => !c.linked && c.ok.ten && (c.ok.bo || c.ok.me));
  const tick = (v, t) => `<span class="${v ? 'ok' : 'no'}">${v ? '✓' : '✗'} ${t}</span>`;
  return `<div class="prop reg-card">
    <div class="reg-top"><div><b style="font-size:15px">${esc(u.fullName)}</b> <span class="muted small">@${esc(u.username)} · ${r.gioiTinh === 'nu' ? 'Nữ' : 'Nam'}${r.namSinh ? ' · sinh ' + esc(r.namSinh) : ''} · gửi ${esc(fmtDate(u.createdAt.slice(0, 10)))}</span></div></div>
    <div class="vlines"><div><span>Bố</span><b>${esc(r.tenBo || '—')}</b></div><div><span>Mẹ</span><b>${esc(r.tenMe || '—')}</b></div>${r.ghiChu ? `<div><span>Ghi chú</span><span>${esc(r.ghiChu)}</span></div>` : ''}</div>
    <div class="small muted" style="margin:10px 0 4px">Người khớp trong gia phả</div>
    ${cands.length ? cands.map(c => `<div class="reg-cand ${c === best ? 'best' : ''}">${personChip(c.p.id)}
        <span class="small">bố: ${esc(c.f ? c.f.hoTen : '—')} · mẹ: ${esc(c.m ? c.m.hoTen : '—')}</span>
        <span class="reg-ticks">${tick(c.ok.ten, 'tên')}${tick(c.ok.bo, 'bố')}${tick(c.ok.me, 'mẹ')}${r.namSinh ? tick(c.ok.nam, 'năm sinh') : ''}</span>
        ${c.linked ? '<span class="chip red">đã có tài khoản</span>' : ''}</div>`).join('')
      : '<div class="small muted">Không tìm thấy ai trùng tên hoặc trùng tên bố mẹ. Có thể xác nhận rồi để người này tự thêm mình vào gia phả.</div>'}
    <div class="reg-actions">
      <label class="f" style="flex:1;min-width:220px">Liên kết tài khoản với<select class="reg-link" data-uid="${esc(u.id)}">
        <option value="">— Chưa liên kết (người này tự thêm / liên kết sau) —</option>
        ${cands.filter(c => !c.linked).map(c => `<option value="${esc(c.p.id)}" ${c === best ? 'selected' : ''}>${esc(c.p.hoTen)}${Kin.yearOf(c.p) ? ' (' + Kin.yearOf(c.p) + ')' : ''} — ${esc(clanTitle(clanOf(c.p.id)))}</option>`).join('')}
      </select></label>
      <button class="btn primary" data-reg-ok="${esc(u.id)}">✓ Xác nhận</button>
      <button class="btn danger" data-reg-no="${esc(u.id)}">✗ Từ chối</button>
    </div></div>`;
}

function viewHistory(main) {
  const h = S.hist;
  main.innerHTML = `<div class="page-head"><div><h2>Lịch sử chỉnh sửa</h2><p>Mọi lần thêm, sửa, xóa đều được lưu lại cùng người đề xuất và người xác nhận.</p></div></div>
    <div class="panel"><div class="filters">
      <select id="h-person">${personOptions(h.personId, null, 'Tất cả mọi người')}</select>
      <select id="h-status"><option value="all">Mọi trạng thái</option>${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}" ${h.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input type="search" id="h-q" placeholder="Tìm người đề xuất, ghi chú…" value="${esc(h.q)}">
    </div><div class="timeline" id="h-list"></div></div>`;
  const draw = () => {
    const q = norm(h.q);
    const list = S.proposals.filter(p => (h.status === 'all' || p.status === h.status) && (!h.personId || p.personId === h.personId)
      && (!q || norm([p.proposerName, p.personName, p.note].join(' ')).includes(q))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    $('#h-list').innerHTML = list.map(propCard).join('') || '<div class="empty">Chưa có lịch sử</div>';
    bindPropActions($('#h-list'));
  };
  $('#h-person').onchange = e => { h.personId = e.target.value; draw(); };
  $('#h-status').onchange = e => { h.status = e.target.value; draw(); };
  $('#h-q').oninput = e => { h.q = e.target.value; draw(); };
  draw();
}

// ------------------------------------------------------------------ TÀI KHOẢN
function viewAccount(main) {
  const me = S.me;
  const myP = me.personId && P(me.personId);
  const pendingLink = S.proposals.find(p => p.type === 'link' && p.status === 'pending' && p.proposerId === me.id);
  const linkedIds = new Set(S.users.map(u => u.personId).filter(Boolean));
  main.innerHTML = `<div class="page-head"><div><h2>Tài khoản</h2></div></div>
    <div class="grid2">
      <div class="panel"><h3>Thông tin của bạn</h3><dl class="kv">
        <dt>Họ tên</dt><dd>${esc(me.fullName)}</dd><dt>Tên đăng nhập</dt><dd>@${esc(me.username)}</dd>
        <dt>Vai trò</dt><dd>${me.isAdmin ? '<span class="chip yellow">Quản trị</span>' : 'Thành viên'}${ownedClans(me.id).map(c => ` <span class="chip red">Chủ gia phả ${esc(lc(clanTitle(c)))}</span>`).join('')}${myP && myP.laChuHo ? ' <span class="chip yellow">★ Chủ hộ</span>' : ''}</dd>
        <dt>Trong gia phả</dt><dd>${myP ? personChip(myP.id) + (myP.hoGiaDinh ? `<div class="small muted">${esc(myP.hoGiaDinh)}</div>` : '') : '<span class="muted">Chưa liên kết</span>'}</dd>
      </dl>
      <div style="margin-top:14px">${pendingLink ? `<div class="notice">⏳ Đang chờ xác nhận liên kết với <b>${esc(pendingLink.personName)}</b>.</div>` : `
        <label class="f">${myP ? 'Đổi người liên kết' : 'Tôi là ai trong gia phả?'}<select id="a-link">${personOptions('', p => !linkedIds.has(p.id), '— Chọn tên của bạn —')}</select></label>
        <button class="btn primary sm" id="a-link-go" style="margin-top:8px">Gửi yêu cầu liên kết</button>
        <p class="small muted">Yêu cầu cần chủ gia phả của dòng họ duyệt. Nếu chưa có tên, hãy thêm mình vào cây trước.</p>`}</div></div>
      <div class="panel"><h3>Đổi mật khẩu</h3>
        <div style="display:flex;flex-direction:column;gap:10px">
          <label class="f">Mật khẩu hiện tại<input type="password" id="a-old" autocomplete="current-password"></label>
          <label class="f">Mật khẩu mới<input type="password" id="a-new" autocomplete="new-password"></label>
          <div><button class="btn sm" id="a-pw">Đổi mật khẩu</button></div></div></div>
    </div>
    ${me.isAdmin ? `<div class="panel"><h3>Thông tin làng (quản trị)</h3><div class="grid2">
        <label class="f">Tên làng (hiện trên tiêu đề gia phả)<input type="text" id="s-lang" value="${esc(S.settings.tenLang)}"></label></div>
        <label class="f" style="margin-top:10px">Mô tả<textarea id="s-mota">${esc(S.settings.moTa)}</textarea></label>
        <button class="btn primary sm" id="s-save" style="margin-top:10px">Lưu</button></div>
      <div class="panel"><h3>Phân quyền thành viên (${S.users.length})</h3>
        <div class="role-help">
          <div><span class="chip yellow">Quản trị</span> xác nhận tài khoản mới, cấp / bỏ quyền, đổi thông tin làng, gộp / tách dòng họ; duyệt thay cho dòng họ <b>chưa có</b> người phê duyệt.</div>
          <div><span class="chip red">Phê duyệt họ …</span> (chủ gia phả) — sửa đổi liên quan tới dòng họ đó <b>chỉ hiển thị khi người này duyệt</b>. Mỗi dòng họ có một người phê duyệt; giao cho người khác sẽ thay người cũ.</div>
        </div>
        <div class="filters"><input type="search" id="r-q" placeholder="Tìm thành viên theo tên…"><label class="small" style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="r-only"> Chỉ người có quyền</label></div>
        <div class="tbl-wrap"><table class="tbl role-tbl m-cards">
        <thead><tr><th>Thành viên</th><th>Trong gia phả</th><th>Quản trị</th><th>Quyền phê duyệt (chủ gia phả)</th></tr></thead><tbody id="r-body"></tbody></table></div>
        <div class="panel-sub"><h4>Người phê duyệt của từng dòng họ</h4><div class="owner-grid">
        ${clans().filter(c => c.roots.length).map(c => {
          const o = S.users.find(u => u.id === S.clanOwners[c.name]);
          return `<div class="owner-row"><b>${esc(clanLabel(c.name))}</b><span>${o ? esc(o.fullName) + ` <span class="muted small">@${esc(o.username)}</span>` : '<span class="muted">Chưa có — quản trị duyệt thay</span>'}</span></div>`;
        }).join('')}</div></div></div>` : ''}`;
  $$('[data-goto]', main).forEach(c => c.onclick = () => { S.tree.focus = c.dataset.goto; location.hash = 'tree'; });
  if ($('#a-link-go')) $('#a-link-go').onclick = async () => {
    const id = $('#a-link').value; if (!id) return toast('Chọn tên của bạn', 'err');
    try { await submitProposal({ type: 'link', personId: id }); } catch (e) { toast(e.message, 'err'); }
  };
  $('#a-pw').onclick = async () => {
    try { await api('/api/password', { oldPassword: $('#a-old').value, newPassword: $('#a-new').value }); toast('Đã đổi mật khẩu', 'ok'); $('#a-old').value = $('#a-new').value = ''; }
    catch (e) { toast(e.message, 'err'); }
  };
  if (me.isAdmin) {
    $('#s-save').onclick = async () => {
      try { await api('/api/settings', { tenLang: $('#s-lang').value, tenDongHo: '', moTa: $('#s-mota').value }); toast('Đã lưu', 'ok'); await loadData(); renderShell(); }
      catch (e) { toast(e.message, 'err'); }
    };
    drawRoles();
    $('#r-q').oninput = drawRoles;
    $('#r-only').onchange = drawRoles;
  }
}

/** Bảng phân quyền: quản trị và quyền phê duyệt từng dòng họ (chỉ quản trị thấy) */
function drawRoles() {
  const body = $('#r-body'); if (!body) return;
  const q = norm($('#r-q').value), only = $('#r-only').checked;
  const main = clans().filter(c => c.roots.length);
  const users = S.users.slice()
    .filter(u => (!q || norm(u.fullName + ' ' + u.username).includes(q)) && (!only || u.isAdmin || ownedClans(u.id).length))
    .sort((a, b) => (b.isAdmin - a.isAdmin) || (ownedClans(b.id).length - ownedClans(a.id).length) || a.fullName.localeCompare(b.fullName, 'vi'));
  body.innerHTML = users.map(u => {
    const owned = ownedClans(u.id).filter(c => main.some(x => x.name === c));
    const free = main.filter(c => !owned.includes(c.name));
    return `<tr>
      <td class="td-main"><b>${esc(u.fullName)}</b>${u.id === S.me.id ? ' <span class="chip">bạn</span>' : ''}<div class="small muted">@${esc(u.username)}</div></td>
      <td data-label="Trong gia phả">${u.personId && P(u.personId) ? personChip(u.personId) : '<span class="muted small">Chưa liên kết</span>'}</td>
      <td data-label="Quản trị"><label class="switch" title="${u.isAdmin ? 'Bỏ quyền quản trị' : 'Cấp quyền quản trị'}"><input type="checkbox" data-admin="${esc(u.id)}" ${u.isAdmin ? 'checked' : ''}><span></span></label></td>
      <td data-label="Phê duyệt"><div class="own-chips">${owned.map(c => `<span class="chip red">${esc(clanTitle(c))}<button type="button" data-unown="${esc(c)}" title="Bỏ quyền phê duyệt">✕</button></span>`).join('')}
        ${free.length ? `<select class="own-add" data-uid="${esc(u.id)}"><option value="">＋ Giao phê duyệt…</option>
          ${free.map(c => { const o = S.users.find(x => x.id === S.clanOwners[c.name]); return `<option value="${esc(c.name)}">${esc(clanTitle(c.name))}${o ? ' (thay ' + esc(o.fullName) + ')' : ''}</option>`; }).join('')}</select>` : ''}</div></td></tr>`;
  }).join('') || '<tr><td colspan="4" class="empty">Không có thành viên phù hợp</td></tr>';
  $$('[data-goto]', body).forEach(c => c.onclick = () => { S.tree.focus = c.dataset.goto; location.hash = 'tree'; });
  $$('[data-admin]', body).forEach(cb => cb.onchange = async () => {
    const u = S.users.find(x => x.id === cb.dataset.admin);
    const msg = cb.checked
      ? `Cấp quyền QUẢN TRỊ cho ${u.fullName}?\nNgười này sẽ xác nhận được tài khoản mới, cấp / bỏ quyền của người khác và duyệt thay các dòng họ chưa có người phê duyệt.`
      : `Bỏ quyền quản trị của ${u.fullName}?`;
    if (!confirm(msg)) { cb.checked = !cb.checked; return; }
    try { await api('/api/admin', { userId: u.id, isAdmin: cb.checked }); toast(cb.checked ? `Đã cấp quyền quản trị cho ${u.fullName}` : `Đã bỏ quyền quản trị của ${u.fullName}`, 'ok'); await refresh(); }
    catch (e) { cb.checked = !cb.checked; toast(e.message, 'err'); }
  });
  $$('.own-add', body).forEach(sel => sel.onchange = async () => {
    const clan = sel.value; if (!clan) return;
    const u = S.users.find(x => x.id === sel.dataset.uid), old = S.users.find(x => x.id === S.clanOwners[clan]);
    if (!confirm(`Giao quyền phê duyệt ${lc(clanTitle(clan))} cho ${u.fullName}?${old ? `\n${old.fullName} sẽ không còn quyền phê duyệt dòng họ này.` : ''}`)) { sel.value = ''; return; }
    try { await api('/api/clan-owner', { clan, userId: u.id }); toast(`${u.fullName} giờ phê duyệt ${lc(clanTitle(clan))}`, 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); sel.value = ''; }
  });
  $$('[data-unown]', body).forEach(b => b.onclick = async () => {
    const clan = b.dataset.unown;
    if (!confirm(`Bỏ quyền phê duyệt ${lc(clanTitle(clan))}? Khi chưa có người phê duyệt, quản trị sẽ duyệt thay.`)) return;
    try { await api('/api/clan-owner', { clan, userId: null }); toast('Đã bỏ quyền phê duyệt', 'ok'); await refresh(); }
    catch (e) { toast(e.message, 'err'); }
  });
}

boot();
