/*
 * Gia Phả Làng — máy chủ Node.js thuần (không cần cài thêm thư viện).
 * Dữ liệu lưu trong data/db.json, hoặc trong Supabase nếu có biến môi trường
 * SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (xem store.js, DEPLOY.md).
 *
 *   node server.js            chạy máy chủ (mặc định cổng 3000)
 *   node server.js --reset    xóa dữ liệu, nạp lại dữ liệu mẫu
 *   SEED=0 node server.js     khởi tạo dữ liệu trống (người đăng ký đầu tiên là Trưởng tộc / quản trị)
 *
 * Trên Vercel: api/index.js dùng hàm `handler` xuất ra từ file này.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { createStore } = require('./store');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_DAYS = 30;

// ---------------------------------------------------------------- tiện ích
function now() { return new Date().toISOString(); }
function newId(prefix) { return prefix + '_' + crypto.randomBytes(6).toString('hex'); }

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}
function checkPassword(password, user) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}

// ---------------------------------------------------------------- cơ sở dữ liệu
let db = null;

function emptyDb() {
  return {
    settings: { tenLang: 'Làng Nam Viên', tenDongHo: '', moTa: 'Gia phả các dòng họ làng Nam Viên.' },
    users: [],
    persons: [],
    proposals: [],
    clanOwners: {},
    customSurnames: [],
    clanHan: {},
    clanNames: {},
    clanMerge: {},
    sessionSecret: crypto.randomBytes(32).toString('hex')
  };
}

const store = createStore(DB_FILE);
let dbVersion = 0;   // phiên bản dữ liệu đang giữ (Supabase)
let dirty = false;   // yêu cầu hiện tại đã thay đổi dữ liệu

/** Bổ sung các trường mới cho dữ liệu cũ */
function upgradeDb() {
  const before = JSON.stringify(db);
  db.settings = db.settings || emptyDb().settings;
  for (const k of ['users', 'persons', 'proposals', 'customSurnames']) db[k] = db[k] || [];
  for (const k of ['clanOwners', 'clanHan', 'clanNames', 'clanMerge']) db[k] = db[k] || {};
  // phiên đăng nhập không còn lưu trong dữ liệu (xem startSession)
  delete db.sessions;
  db.sessionSecret = db.sessionSecret || crypto.randomBytes(32).toString('hex');
  normalizeClanKeys();
  ensureEnvAdmin();
  if (JSON.stringify(db) !== before) dirty = true;
}

/*
 * Tài khoản quản trị khai báo bằng biến môi trường (vd. trên Vercel → Settings → Environment Variables):
 *   ADMIN_USERNAME          tên đăng nhập (chữ thường không dấu, số, _ hoặc .)
 *   ADMIN_PASSWORD          mật khẩu (tối thiểu 6 ký tự) — chỉ dùng khi tạo mới tài khoản
 *   ADMIN_NAME              họ tên hiển thị (tuỳ chọn)
 *   ADMIN_RESET_PASSWORD=1  đặt lại mật khẩu theo ADMIN_PASSWORD (khi quên mật khẩu; xong thì xóa biến này)
 * Nếu chưa có thì tạo tài khoản (đã duyệt, quyền quản trị); nếu đã có thì bảo đảm vẫn là quản trị và không bị khóa.
 */
let envAdminWarned = false;
function ensureEnvAdmin() {
  const username = String(process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!username) return;
  const warn = m => { if (!envAdminWarned) console.warn('ADMIN_USERNAME: ' + m); envAdminWarned = true; };
  if (!/^[a-z0-9_.]{3,40}$/.test(username)) return warn('tên đăng nhập không hợp lệ');
  let u = db.users.find(x => x.username === username);
  if (!u) {
    if (password.length < 6) return warn('cần ADMIN_PASSWORD tối thiểu 6 ký tự để tạo tài khoản');
    const { salt, hash } = hashPassword(password);
    u = { id: newId('u'), username, fullName: String(process.env.ADMIN_NAME || '').trim().slice(0, 100) || 'Quản trị',
      salt, hash, personId: null, isAdmin: true, createdAt: now(), status: 'active', fromEnv: true };
    db.users.push(u);
    console.log(`Đã tạo tài khoản quản trị @${username} từ biến môi trường`);
    return;
  }
  if (!u.isAdmin) u.isAdmin = true;
  if (u.status && u.status !== 'active') { u.status = 'active'; delete u.rejectReason; }
  if (process.env.ADMIN_RESET_PASSWORD === '1' && password.length >= 6 && !checkPassword(password, u)) {
    Object.assign(u, hashPassword(password));
    u.sessionGen = (u.sessionGen || 0) + 1; // đăng xuất các phiên cũ của tài khoản này
    console.log(`Đã đặt lại mật khẩu cho @${username} theo ADMIN_PASSWORD`);
  }
}

/** Đọc dữ liệu: file thì đọc một lần rồi giữ trong bộ nhớ; Supabase thì chỉ tải lại khi phiên bản đã đổi */
async function loadDb() {
  if (db && store.cacheable) return;
  if (db && store.version) {
    const v = await store.version();
    if (v === dbVersion) return; // không ai sửa từ lần trước: dùng bản trong bộ nhớ
  }
  const r = await store.load();
  if (r) { db = r.data; dbVersion = r.version; upgradeDb(); return; }
  // chưa có dữ liệu: tạo mới (có dữ liệu mẫu trừ khi SEED=0)
  db = emptyDb();
  if (process.env.SEED !== '0') {
    require('./seed').applySeed(db, hashPassword);
    console.log('Đã nạp dữ liệu mẫu (xem README.md để biết tài khoản thử).');
  }
  ensureEnvAdmin();
  const c = await store.create(db);
  if (!c) { db = null; return loadDb(); } // máy chủ khác vừa tạo, đọc lại
  dbVersion = c.version;
}

/** Đánh dấu cần lưu; dữ liệu được ghi một lần khi xử lý xong yêu cầu */
function saveDb() { dirty = true; }

/** Ghi dữ liệu. false = có người khác vừa ghi trước (chỉ xảy ra với Supabase) */
async function commitDb() {
  if (!dirty) return true;
  const r = await store.save(db, dbVersion);
  if (!r.ok) return false;
  dbVersion = r.version; dirty = false;
  return true;
}

const personById = id => db.persons.find(p => p.id === id);
const userById = id => db.users.find(u => u.id === id);

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, username: u.username, fullName: u.fullName, personId: u.personId || null, isAdmin: !!u.isAdmin, createdAt: u.createdAt };
}
/* Tài khoản mới đăng ký được dùng ngay ('active'); quản trị vẫn có thể khóa ('rejected').
 * Tài khoản cũ không có trường status được coi là đã duyệt; tài khoản 'pending' (từ trước) được kích hoạt khi đăng nhập. */
const userStatus = u => u.status || 'active';
/** Thông tin đăng ký (chỉ quản trị xem) */
function regView(u) {
  return { ...publicUser(u), status: userStatus(u), reg: u.reg || {}, decidedBy: u.decidedBy || null, decidedAt: u.decidedAt || null, rejectReason: u.rejectReason || '' };
}

// ---------------------------------------------------------------- dữ liệu người
const PERSON_FIELDS = ['hoTen', 'gioiTinh', 'ngaySinh', 'ngayMat', 'conThu', 'fatherId', 'motherId',
  'spouseIds', 'hoGiaDinh', 'laChuHo', 'queQuan', 'ngheNghiep', 'diaChi', 'ghiChu'];

function cleanStr(v, max = 200) { return v == null ? '' : String(v).trim().slice(0, max); }

function descendantsOf(id) {
  const out = new Set();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    for (const p of db.persons) {
      if ((p.fatherId === cur || p.motherId === cur) && !out.has(p.id)) { out.add(p.id); stack.push(p.id); }
    }
  }
  return out;
}

/** Kiểm tra & làm sạch dữ liệu người. Trả về {data} hoặc ném lỗi. */
function sanitizePerson(input, selfId) {
  const d = {};
  for (const f of PERSON_FIELDS) {
    if (!(f in input)) continue;
    const v = input[f];
    switch (f) {
      case 'hoTen': d.hoTen = cleanStr(v, 100); if (!d.hoTen) throw new Error('Họ tên không được để trống'); break;
      case 'gioiTinh': if (!['nam', 'nu'].includes(v)) throw new Error('Giới tính không hợp lệ'); d.gioiTinh = v; break;
      case 'ngaySinh': case 'ngayMat': {
        const s = cleanStr(v, 10);
        if (s && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) throw new Error('Ngày phải có dạng YYYY hoặc YYYY-MM-DD');
        d[f] = s; break;
      }
      case 'conThu': { const n = parseInt(v, 10); d.conThu = Number.isFinite(n) && n > 0 && n < 50 ? n : null; break; }
      case 'fatherId': case 'motherId': {
        const id = v || null;
        if (id) {
          const par = personById(id);
          if (!par) throw new Error('Không tìm thấy ' + (f === 'fatherId' ? 'cha' : 'mẹ'));
          if (id === selfId) throw new Error('Một người không thể là cha/mẹ của chính mình');
          if (f === 'fatherId' && par.gioiTinh !== 'nam') throw new Error('Cha phải là nam');
          if (f === 'motherId' && par.gioiTinh !== 'nu') throw new Error('Mẹ phải là nữ');
          if (selfId && descendantsOf(selfId).has(id)) throw new Error('Không thể chọn con cháu làm cha/mẹ (vòng lặp)');
        }
        d[f] = id; break;
      }
      case 'spouseIds': {
        const arr = Array.isArray(v) ? [...new Set(v.filter(Boolean))] : [];
        for (const id of arr) {
          if (id === selfId) throw new Error('Không thể kết hôn với chính mình');
          if (!personById(id)) throw new Error('Không tìm thấy vợ/chồng');
        }
        d.spouseIds = arr; break;
      }
      case 'laChuHo': d.laChuHo = !!v; break;
      case 'ghiChu': d.ghiChu = cleanStr(v, 2000); break;
      default: d[f] = cleanStr(v, 200);
    }
  }
  return d;
}

function setSpouses(person, newIds) {
  const old = person.spouseIds || [];
  for (const sid of old) if (!newIds.includes(sid)) {
    const s = personById(sid); if (s) s.spouseIds = (s.spouseIds || []).filter(x => x !== person.id);
  }
  for (const sid of newIds) {
    const s = personById(sid);
    if (s && !(s.spouseIds || []).includes(person.id)) s.spouseIds = [...(s.spouseIds || []), person.id];
  }
  person.spouseIds = newIds;
}

// ---------------------------------------------------------------- đề xuất & duyệt
/* Mỗi dòng họ có một "chủ gia phả" (tài khoản do quản trị chỉ định, lưu ở db.clanOwners).
 * Mọi đề xuất chỉ được hiển thị khi chủ gia phả của dòng họ liên quan duyệt.
 * Ý kiến xác nhận / phản đối của thành viên khác chỉ để chủ gia phả tham khảo. */
function surnameOf(name) {
  const w = String(name || '').trim().split(/\s+/)[0] || '';
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}
/* Dòng họ được xác định theo THỦY TỔ (tổ tiên trên cùng theo đường cha), không theo tên họ:
 * hai dòng cùng mang họ Nguyễn nhưng không chung tổ tiên là hai dòng họ khác nhau.
 * Mã dòng họ = id của thủy tổ. Nếu biết hai dòng thực ra cùng một họ (hai chi), quản trị có thể
 * gộp: db.clanMerge[idThủyTổChiPhụ] = mãDòngHọChính. (Giống Tree.clanOf phía trình duyệt) */
function isClanKey(k) { return !!(k && personById(k) && clanOf(k) === k); }
function topAncestor(id) {
  let cur = personById(id), guard = 0;
  while (cur && cur.fatherId && personById(cur.fatherId) && guard++ < 60) cur = personById(cur.fatherId);
  return cur;
}
function clanOf(id) {
  const t = topAncestor(id);
  if (!t) return '';
  let k = t.id, g = 0;
  while (db.clanMerge && db.clanMerge[k] && db.clanMerge[k] !== k && personById(db.clanMerge[k]) && g++ < 20) k = db.clanMerge[k];
  return k;
}
/** Tên hiển thị của dòng họ, vd "họ Nguyễn (xóm Đông)" */
function clanName(key) {
  const p = personById(key);
  if (!p) return 'họ ' + key;
  const ten = (db.clanNames || {})[key], sn = surnameOf(p.hoTen);
  if (ten) return `họ ${sn} (${ten})`;
  // có dòng khác cùng tên họ -> thêm tên thủy tổ để phân biệt
  const dup = db.persons.some(x => !x.fatherId && x.id !== key && surnameOf(x.hoTen) === sn && clanOf(x.id) === x.id &&
    db.persons.some(c => c.fatherId === x.id));
  return dup ? `họ ${sn} (dòng cụ ${p.hoTen.trim().split(/\s+/).pop()})` : `họ ${sn}`;
}
/** Sau khi thêm/xóa người, thủy tổ có thể thay đổi: chuyển chủ gia phả, chữ Hán, tên gọi sang mã mới.
 *  Cũng chuyển dữ liệu cũ (khóa theo tên họ) sang khóa theo thủy tổ. */
function normalizeClanKeys() {
  db.clanMerge = db.clanMerge || {};
  for (const k of Object.keys(db.clanMerge)) {
    const t = topAncestor(k), v = db.clanMerge[k];
    delete db.clanMerge[k];
    if (!t || !personById(v)) continue;
    const vt = topAncestor(v);
    if (vt && vt.id !== t.id && !db.clanMerge[t.id]) db.clanMerge[t.id] = vt.id;
  }
  // khóa cũ theo tên họ -> các dòng (có từ 2 người trở lên) mang họ đó
  const sizes = new Map();
  for (const p of db.persons) { const k = clanOf(p.id); sizes.set(k, (sizes.get(k) || 0) + 1); }
  for (const field of ['clanOwners', 'clanHan', 'clanNames']) {
    const m = db[field] = db[field] || {};
    for (const k of Object.keys(m)) {
      const val = m[k];
      if (personById(k)) {
        const nk = clanOf(k);
        if (nk !== k) { delete m[k]; if (!(nk in m)) m[nk] = val; }
        continue;
      }
      delete m[k];
      if (field === 'clanNames') continue;
      for (const [ck, n] of sizes) if (n >= 2 && surnameOf(personById(ck).hoTen) === k && !(ck in m)) m[ck] = val;
    }
  }
}
/** Các dòng họ liên quan tới đề xuất */
function relevantClans(pr) {
  const set = new Set();
  const addPerson = id => {
    const x = id && personById(id);
    if (!x) return;
    set.add(clanOf(x.id));
    // dâu / rể: dòng họ của vợ/chồng
    for (const sid of x.spouseIds || []) if (personById(sid)) set.add(clanOf(sid));
  };
  if (pr.personId) addPerson(pr.personId);
  const d = pr.data || {};
  if (pr.type === 'create') {
    if (d.fatherId) set.add(clanOf(d.fatherId));
  }
  for (const id of [d.fatherId, d.motherId, ...(d.spouseIds || []), ...(d.childIds || [])]) addPerson(id);
  if (pr.before) for (const id of [pr.before.fatherId, pr.before.motherId, ...(Array.isArray(pr.before.spouseIds) ? pr.before.spouseIds : [])]) addPerson(id);
  set.delete('');
  return [...set];
}
/** Chủ gia phả có quyền duyệt đề xuất: [{clan, userId}] */
function ownersFor(pr) {
  const owners = db.clanOwners || {};
  return relevantClans(pr).filter(c => owners[c] && userById(owners[c])).map(c => ({ clan: c, userId: owners[c] }));
}
/** 'owner' nếu là chủ gia phả của họ liên quan; 'admin' nếu các họ liên quan chưa có chủ gia phả và người dùng là quản trị */
function hasAuthority(user, pr) {
  if (!user) return false;
  const owners = ownersFor(pr);
  if (owners.some(o => o.userId === user.id)) return 'owner';
  if (!owners.length && user.isAdmin) return 'admin';
  return false;
}
function authorityLabel(user, pr, auth) {
  if (auth === 'owner') {
    const clans = ownersFor(pr).filter(o => o.userId === user.id).map(o => clanName(o.clan));
    return 'chủ gia phả ' + clans.join(', ');
  }
  return 'quản trị (dòng họ chưa có chủ gia phả)';
}

function applyProposal(pr) {
  if (pr.type === 'create') {
    const d = sanitizePerson(pr.data, null);
    const p = {
      id: newId('p'), hoTen: '', gioiTinh: 'nam', ngaySinh: '', ngayMat: '', conThu: null, fatherId: null, motherId: null,
      spouseIds: [], hoGiaDinh: '', laChuHo: false, queQuan: '', ngheNghiep: '', diaChi: '', ghiChu: '',
      createdAt: now(), updatedAt: now()
    };
    const spouses = d.spouseIds || [];
    delete d.spouseIds;
    Object.assign(p, d);
    db.persons.push(p);
    setSpouses(p, spouses);
    const kids = Array.isArray(pr.data.childIds) ? pr.data.childIds : [];
    const field = p.gioiTinh === 'nam' ? 'fatherId' : 'motherId';
    for (const k of kids) { const c = personById(k); if (c && !c[field]) { c[field] = p.id; c.updatedAt = now(); } }
    applyNewRelatives(p, pr.data);
    pr.personId = p.id;
  } else if (pr.type === 'update') {
    const p = personById(pr.personId);
    if (!p) throw new Error('Người này không còn tồn tại');
    const d = sanitizePerson(pr.data, p.id);
    if ('spouseIds' in d) { setSpouses(p, d.spouseIds); delete d.spouseIds; }
    Object.assign(p, d);
    applyNewRelatives(p, pr.data);
    p.updatedAt = now();
  } else if (pr.type === 'delete') {
    const p = personById(pr.personId);
    if (!p) throw new Error('Người này không còn tồn tại');
    setSpouses(p, []);
    for (const c of db.persons) {
      if (c.fatherId === p.id) c.fatherId = null;
      if (c.motherId === p.id) c.motherId = null;
    }
    db.persons = db.persons.filter(x => x.id !== p.id);
    for (const u of db.users) if (u.personId === p.id) u.personId = null;
  } else if (pr.type === 'link') {
    const p = personById(pr.personId);
    if (!p) throw new Error('Người này không còn tồn tại');
    const other = db.users.find(u => u.personId === p.id && u.id !== pr.proposerId);
    if (other) throw new Error('Người này đã được liên kết với tài khoản khác');
    const u = userById(pr.proposerId);
    if (u) u.personId = p.id;
  }
}

function decide(pr, status, reason) {
  if (status === 'approved') {
    try { applyProposal(pr); normalizeClanKeys(); }
    catch (e) { pr.status = 'failed'; pr.decidedAt = now(); pr.decidedReason = 'Không áp dụng được: ' + e.message; return; }
  }
  pr.status = status;
  pr.decidedAt = now();
  pr.decidedReason = reason;
}

function evaluate(pr) {
  if (pr.status !== 'pending') return;
  // Chỉ quyết định của chủ gia phả mới có hiệu lực; ý kiến người khác chỉ để tham khảo
  const auth = pr.votes.find(v => v.authority);
  if (!auth) return;
  if (auth.action === 'reject') return decide(pr, 'rejected', `Bị ${auth.authorityLabel || 'chủ gia phả'} ${auth.userName} từ chối`);
  return decide(pr, 'approved', `Được ${auth.authorityLabel || 'chủ gia phả'} ${auth.userName} duyệt`);
}

/** Cha, mẹ, vợ / chồng gõ tên (chưa có trong gia phả): đọc từ dữ liệu gửi lên */
function readNewRelatives(src, d) {
  const nm = v => cleanStr(v, 100).replace(/\s+/g, ' ');
  const out = {};
  if (nm(src.newFather) && !d.fatherId) out.newFather = nm(src.newFather);
  if (nm(src.newMother) && !d.motherId) out.newMother = nm(src.newMother);
  const sps = Array.isArray(src.newSpouses) ? [...new Set(src.newSpouses.map(nm).filter(Boolean))].slice(0, 6) : [];
  if (sps.length) out.newSpouses = sps;
  return out;
}
/** Tạo người mới cho cha, mẹ, vợ / chồng gõ tên và nối quan hệ với p */
function applyNewRelatives(p, data) {
  const blank = (hoTen, gioiTinh) => {
    const x = { id: newId('p'), hoTen, gioiTinh, ngaySinh: '', ngayMat: '', conThu: null, fatherId: null, motherId: null,
      spouseIds: [], hoGiaDinh: '', laChuHo: false, queQuan: '', ngheNghiep: '', diaChi: '', ghiChu: '', createdAt: now(), updatedAt: now() };
    db.persons.push(x);
    return x;
  };
  const fa = data.newFather && !p.fatherId ? blank(data.newFather, 'nam') : null;
  const mo = data.newMother && !p.motherId ? blank(data.newMother, 'nu') : null;
  if (fa) p.fatherId = fa.id;
  if (mo) p.motherId = mo.id;
  // cha mẹ là vợ chồng của nhau (khi cả hai cùng có)
  const F = personById(p.fatherId), M = personById(p.motherId);
  if ((fa || mo) && F && M && !(F.spouseIds || []).includes(M.id)) setSpouses(F, [...(F.spouseIds || []), M.id]);
  const newSp = (Array.isArray(data.newSpouses) ? data.newSpouses : []).map(n => blank(n, p.gioiTinh === 'nam' ? 'nu' : 'nam').id);
  if (newSp.length) setSpouses(p, [...(p.spouseIds || []), ...newSp]);
}

function createProposal(user, body) {
  const type = body.type;
  if (!['create', 'update', 'delete', 'link'].includes(type)) throw new Error('Loại đề xuất không hợp lệ');
  const pr = {
    id: newId('pr'), type, personId: null, data: null, before: null,
    note: cleanStr(body.note, 500), proposerId: user.id, proposerName: user.fullName,
    createdAt: now(), votes: [], status: 'pending', decidedAt: null, decidedReason: null
  };
  if (type === 'create') {
    const d = sanitizePerson(body.data || {}, null);
    if (!d.hoTen) throw new Error('Họ tên không được để trống');
    if (!d.gioiTinh) throw new Error('Chưa chọn giới tính');
    // Thêm cha/mẹ cho người đã có: childIds
    if (Array.isArray(body.data && body.data.childIds) && body.data.childIds.length) {
      const kids = [...new Set(body.data.childIds)].slice(0, 30);
      const field = d.gioiTinh === 'nam' ? 'fatherId' : 'motherId';
      for (const k of kids) {
        const c = personById(k);
        if (!c) throw new Error('Không tìm thấy người con');
        if (c[field]) throw new Error(`${c.hoTen} đã có ${d.gioiTinh === 'nam' ? 'cha' : 'mẹ'} trong gia phả`);
      }
      d.childIds = kids;
    }
    // cha, mẹ, vợ / chồng gõ tên -> tạo người mới khi được duyệt
    Object.assign(d, readNewRelatives(body.data || {}, d));
    pr.data = d;
  } else {
    const p = personById(body.personId);
    if (!p) throw new Error('Không tìm thấy người cần thao tác');
    pr.personId = p.id;
    pr.personName = p.hoTen;
    if (type === 'update') {
      const d = sanitizePerson(body.data || {}, p.id);
      const changed = {}, before = {};
      for (const k of Object.keys(d)) {
        if (JSON.stringify(d[k] ?? null) !== JSON.stringify(p[k] ?? null)) { changed[k] = d[k]; before[k] = p[k] ?? null; }
      }
      const fatherAfter = 'fatherId' in d ? d.fatherId : p.fatherId, motherAfter = 'motherId' in d ? d.motherId : p.motherId;
      for (const [k, val] of Object.entries(readNewRelatives(body.data || {}, { fatherId: fatherAfter, motherId: motherAfter }))) { changed[k] = val; before[k] = null; }
      if (!Object.keys(changed).length) throw new Error('Không có thay đổi nào');
      pr.data = changed; pr.before = before;
    } else if (type === 'delete') {
      pr.before = { ...p };
    } else if (type === 'link') {
      if (user.personId === p.id) throw new Error('Tài khoản đã được liên kết với người này');
      if (db.users.some(u => u.personId === p.id)) throw new Error('Người này đã được liên kết với tài khoản khác');
      if (db.proposals.some(x => x.status === 'pending' && x.type === 'link' && x.proposerId === user.id))
        throw new Error('Bạn đang có một yêu cầu liên kết chờ duyệt');
      pr.before = { userPersonId: user.personId || null };
    }
  }
  if (type === 'create') pr.personName = pr.data.hoTen;
  db.proposals.push(pr);
  // Người đề xuất chính là chủ gia phả của dòng họ liên quan → có hiệu lực ngay
  const auth = hasAuthority(user, pr);
  if (auth) {
    pr.votes.push({ userId: user.id, userName: user.fullName, action: 'confirm', authority: auth, authorityLabel: authorityLabel(user, pr, auth), comment: 'Người đề xuất là chủ gia phả', at: now() });
    evaluate(pr);
  }
  return pr;
}

function vote(user, pr, action, comment) {
  if (pr.status !== 'pending') throw new Error('Đề xuất này đã được xử lý');
  if (pr.proposerId === user.id) throw new Error('Bạn không thể tự xác nhận đề xuất của mình');
  if (!['confirm', 'reject'].includes(action)) throw new Error('Hành động không hợp lệ');
  if (pr.votes.some(v => v.userId === user.id)) throw new Error('Bạn đã bỏ phiếu cho đề xuất này');
  const auth = hasAuthority(user, pr) || null;
  pr.votes.push({ userId: user.id, userName: user.fullName, action, authority: auth, authorityLabel: auth ? authorityLabel(user, pr, auth) : null, comment: cleanStr(comment, 500), at: now() });
  evaluate(pr);
}

// ---------------------------------------------------------------- HTTP
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(c => {
    const i = c.indexOf('='); if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  });
  return out;
}

/*
 * Phiên đăng nhập là cookie có chữ ký (HMAC), không lưu vào cơ sở dữ liệu: đăng nhập / đăng xuất không phải ghi gì.
 * cookie = userId.hạn.thếHệ.chữKý — tăng user.sessionGen để đăng xuất mọi nơi của một tài khoản.
 */
function signSession(payload) {
  return crypto.createHmac('sha256', db.sessionSecret).update(payload).digest('base64url');
}
function currentUser(req) {
  const token = parseCookies(req).gp_session;
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [uid, exp, gen, sig] = parts;
  const good = Buffer.from(signSession(`${uid}.${exp}.${gen}`));
  const got = Buffer.from(sig);
  if (got.length !== good.length || !crypto.timingSafeEqual(got, good)) return null;
  if (Number(exp) < Date.now()) return null;
  const u = userById(uid);
  if (!u || String(u.sessionGen || 0) !== gen) return null;
  return u;
}

function startSession(res, user) {
  const payload = `${user.id}.${Date.now() + SESSION_DAYS * 864e5}.${user.sessionGen || 0}`;
  const token = payload + '.' + signSession(payload);
  res.setHeader('Set-Cookie', `gp_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${res.secure ? '; Secure' : ''}`);
}

/* Phản hồi API được giữ lại trong `out` cho tới khi dữ liệu đã lưu xong, rồi mới gửi đi */
function makeOut(req) {
  return {
    status: 200, body: '{}', headers: {}, req,
    secure: req.headers['x-forwarded-proto'] === 'https',
    setHeader(k, v) { this.headers[k] = v; }
  };
}
function send(out, status, obj) {
  out.status = status;
  out.body = JSON.stringify(obj);
}
function flush(res, out) {
  const req = out.req || { headers: {}, method: 'GET' };
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...out.headers };
  // GET thành công: gắn ETag, trình duyệt hỏi lại và nhận 304 (không gửi lại dữ liệu) nếu không có gì đổi
  if (req.method === 'GET' && out.status === 200) {
    const etag = '"' + crypto.createHash('sha1').update(out.body).digest('base64url') + '"';
    headers.ETag = etag; headers['Cache-Control'] = 'private, no-cache';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  }
  // nén gzip: dữ liệu gia phả nhỏ đi khoảng 5–8 lần
  let body = Buffer.from(out.body);
  if (body.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(body); headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
  }
  res.writeHead(out.status, headers);
  res.end(body);
}

function readBody(req) {
  // trên Vercel, thân yêu cầu có thể đã được đọc sẵn vào req.body
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.length ? JSON.parse(req.body.toString('utf8')) : {});
    if (typeof req.body === 'string') return Promise.resolve(req.body ? JSON.parse(req.body) : {});
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1e6) { reject(new Error('Dữ liệu quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) {
      // SPA: trả về index.html
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, b2) => {
        if (e2) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(b2);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

async function handleApi(req, res, pathname, body) {
  const method = req.method;
  const user = currentUser(req);

  // ---- công khai
  if (pathname === '/api/register' && method === 'POST') {
    const username = cleanStr(body.username, 40).toLowerCase();
    const fullName = cleanStr(body.fullName, 100);
    const password = String(body.password || '');
    if (!/^[a-z0-9_.]{3,40}$/.test(username)) return send(res, 400, { error: 'Tên đăng nhập 3–40 ký tự: chữ thường không dấu, số, dấu _ hoặc .' });
    if (password.length < 6) return send(res, 400, { error: 'Mật khẩu tối thiểu 6 ký tự' });
    if (!fullName) return send(res, 400, { error: 'Vui lòng nhập họ tên' });
    if (db.users.some(u => u.username === username)) return send(res, 400, { error: 'Tên đăng nhập đã tồn tại' });
    const first = db.users.length === 0;
    const reg = {
      gioiTinh: body.gioiTinh === 'nu' ? 'nu' : 'nam',
      namSinh: cleanStr(body.namSinh, 4),
      tenBo: cleanStr(body.tenBo, 100),
      tenMe: cleanStr(body.tenMe, 100),
      ghiChu: cleanStr(body.ghiChu, 300)
    };
    if (reg.namSinh && !/^\d{4}$/.test(reg.namSinh)) return send(res, 400, { error: 'Năm sinh gồm 4 chữ số, vd 1985' });
    if (!first && (!reg.tenBo || !reg.tenMe)) return send(res, 400, { error: 'Vui lòng nhập tên bố và tên mẹ' });
    const { salt, hash } = hashPassword(password);
    // nhập đủ thông tin là dùng được ngay (người đầu tiên là quản trị);
    // sửa gia phả hoặc xin liên kết vào gia phả vẫn phải qua đề xuất chờ duyệt
    const u = { id: newId('u'), username, fullName, salt, hash, personId: null, isAdmin: first, createdAt: now(),
      status: 'active', reg };
    db.users.push(u);
    startSession(res, u); saveDb();
    return send(res, 200, { user: publicUser(u) });
  }
  if (pathname === '/api/login' && method === 'POST') {
    const u = db.users.find(x => x.username === cleanStr(body.username, 40).toLowerCase());
    if (!u || !checkPassword(String(body.password || ''), u)) return send(res, 401, { error: 'Sai tên đăng nhập hoặc mật khẩu' });
    if (userStatus(u) === 'pending') { u.status = 'active'; saveDb(); } // tài khoản chờ duyệt từ trước: kích hoạt luôn
    if (userStatus(u) === 'rejected') return send(res, 403, { error: 'Yêu cầu tạo tài khoản đã bị từ chối' + (u.rejectReason ? ': ' + u.rejectReason : '') + '. Liên hệ quản trị của làng.' });
    startSession(res, u);
    return send(res, 200, { user: publicUser(u) });
  }
  if (pathname === '/api/logout' && method === 'POST') {
    res.setHeader('Set-Cookie', `gp_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${res.secure ? '; Secure' : ''}`);
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/me' && method === 'GET') {
    // ?data=1: gửi kèm toàn bộ dữ liệu khi đã đăng nhập (mở trang chỉ cần một lần gọi)
    const active = user && userStatus(user) === 'active';
    return send(res, 200, { user: active ? publicUser(user) : null, settings: db.settings,
      data: active && /[?&]data=1/.test(req.url) ? dataFor(user) : undefined });
  }
  // Vercel Cron gọi mỗi ngày để Supabase (gói miễn phí) không tự tạm dừng khi ít người dùng
  if (pathname === '/api/ping' && method === 'GET') return send(res, 200, { ok: true, version: dbVersion });

  // ---- cần đăng nhập
  if (!user || userStatus(user) !== 'active') return send(res, 401, { error: 'Vui lòng đăng nhập' });

  if (pathname === '/api/data' && method === 'GET') return send(res, 200, dataFor(user));
  return handleApiAuthed(req, res, pathname, body, user, method);
}

function dataFor(user) {
  {
    return {
      me: publicUser(user),
      settings: db.settings,
      persons: db.persons,
      users: db.users.filter(u => userStatus(u) === 'active').map(publicUser),
      proposals: db.proposals,
      clanOwners: db.clanOwners || {},
      customSurnames: db.customSurnames || [],
      clanHan: db.clanHan || {},
      clanNames: db.clanNames || {},
      clanMerge: db.clanMerge || {},
      registrations: user.isAdmin ? db.users.filter(u => u.status && u.status !== 'active' || u.reg).map(regView) : []
    };
  }
}

async function handleApiAuthed(req, res, pathname, body, user, method) {
  if (pathname === '/api/proposals' && method === 'POST') {
    const pr = createProposal(user, body);
    saveDb();
    return send(res, 200, { proposal: pr });
  }
  let m = pathname.match(/^\/api\/proposals\/([\w-]+)\/vote$/);
  if (m && method === 'POST') {
    const pr = db.proposals.find(x => x.id === m[1]);
    if (!pr) return send(res, 404, { error: 'Không tìm thấy đề xuất' });
    vote(user, pr, body.action, body.comment);
    saveDb();
    return send(res, 200, { proposal: pr });
  }
  m = pathname.match(/^\/api\/proposals\/([\w-]+)\/cancel$/);
  if (m && method === 'POST') {
    const pr = db.proposals.find(x => x.id === m[1]);
    if (!pr) return send(res, 404, { error: 'Không tìm thấy đề xuất' });
    if (pr.proposerId !== user.id) return send(res, 403, { error: 'Chỉ người đề xuất mới được hủy' });
    if (pr.status !== 'pending') return send(res, 400, { error: 'Đề xuất đã được xử lý' });
    pr.status = 'cancelled'; pr.decidedAt = now(); pr.decidedReason = 'Người đề xuất đã hủy';
    saveDb();
    return send(res, 200, { proposal: pr });
  }
  if (pathname === '/api/settings' && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị / trưởng tộc được đổi thông tin này' });
    db.settings = { tenLang: cleanStr(body.tenLang, 100) || 'Làng Nam Viên', tenDongHo: cleanStr(body.tenDongHo, 100), moTa: cleanStr(body.moTa, 1000) };
    saveDb();
    return send(res, 200, { settings: db.settings });
  }
  // Quản trị xác nhận / từ chối tài khoản mới, có thể liên kết luôn với một người trong gia phả
  m = pathname.match(/^\/api\/users\/([\w-]+)\/(approve|reject)$/);
  if (m && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị được xác nhận tài khoản' });
    const target = userById(m[1]);
    if (!target) return send(res, 404, { error: 'Không tìm thấy tài khoản' });
    if (m[2] === 'approve') {
      if (body.personId) {
        if (!personById(body.personId)) return send(res, 404, { error: 'Không tìm thấy người trong gia phả' });
        const other = db.users.find(u => u.id !== target.id && u.personId === body.personId);
        if (other) return send(res, 400, { error: `Người này đã liên kết với tài khoản ${other.fullName} (@${other.username})` });
        target.personId = body.personId;
      }
      target.status = 'active';
      delete target.rejectReason;
    } else {
      target.status = 'rejected';
      target.rejectReason = cleanStr(body.reason, 200);
      target.sessionGen = (target.sessionGen || 0) + 1; // đăng xuất tài khoản bị từ chối
    }
    target.decidedBy = user.fullName; target.decidedAt = now();
    saveDb();
    return send(res, 200, { user: regView(target) });
  }
  if (pathname === '/api/admin' && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị được cấp quyền' });
    const target = userById(body.userId);
    if (!target) return send(res, 404, { error: 'Không tìm thấy tài khoản' });
    if (target.id === user.id && !body.isAdmin && db.users.filter(u => u.isAdmin).length === 1)
      return send(res, 400, { error: 'Phải còn ít nhất một quản trị' });
    target.isAdmin = !!body.isAdmin;
    saveDb();
    return send(res, 200, { user: publicUser(target) });
  }
  if (pathname === '/api/clan-owner' && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị được chỉ định chủ gia phả' });
    const clan = cleanStr(body.clan, 60);
    if (!isClanKey(clan)) return send(res, 400, { error: 'Không tìm thấy dòng họ' });
    db.clanOwners = db.clanOwners || {};
    if (!body.userId) delete db.clanOwners[clan];
    else {
      if (!userById(body.userId)) return send(res, 404, { error: 'Không tìm thấy tài khoản' });
      db.clanOwners[clan] = body.userId;
    }
    saveDb();
    return send(res, 200, { clanOwners: db.clanOwners });
  }
  // Thêm họ mới vào danh mục (ai cũng thêm được; họ có sẵn trong danh mục nằm ở public/js/surnames.js)
  if (pathname === '/api/surnames' && method === 'POST') {
    const name = surnameOf(cleanStr(body.name, 30));
    const han = cleanStr(body.han, 4);
    if (!name || /\s|\d/.test(name)) return send(res, 400, { error: 'Tên họ không hợp lệ (chỉ một từ, không có số)' });
    if (han && !/^[\u3400-\u9fff\uf900-\ufaff]{1,2}$/u.test(han)) return send(res, 400, { error: 'Chữ Hán không hợp lệ' });
    db.customSurnames = db.customSurnames || [];
    if (!db.customSurnames.some(x => x.name === name && x.han === han)) {
      db.customSurnames.push({ name, han, note: cleanStr(body.note, 100), addedBy: user.fullName, at: now() });
      saveDb();
    }
    return send(res, 200, { customSurnames: db.customSurnames });
  }
  // Chọn chữ Hán cho một dòng họ (chủ gia phả của họ đó hoặc quản trị)
  if (pathname === '/api/clan-han' && method === 'POST') {
    const clan = cleanStr(body.clan, 60);
    const han = cleanStr(body.han, 4);
    if (!isClanKey(clan)) return send(res, 400, { error: 'Không tìm thấy dòng họ' });
    if (!user.isAdmin && (db.clanOwners || {})[clan] !== user.id) return send(res, 403, { error: 'Chỉ chủ gia phả họ này hoặc quản trị được đổi' });
    if (han && !/^[\u3400-\u9fff\uf900-\ufaff]{1,2}$/u.test(han)) return send(res, 400, { error: 'Chữ Hán không hợp lệ' });
    db.clanHan = db.clanHan || {};
    if (han) db.clanHan[clan] = han; else delete db.clanHan[clan];
    saveDb();
    return send(res, 200, { clanHan: db.clanHan });
  }
  // Tên gọi để phân biệt các dòng cùng họ, vd "xóm Đông", "Nguyễn Đình"
  if (pathname === '/api/clan-name' && method === 'POST') {
    const clan = cleanStr(body.clan, 60);
    if (!isClanKey(clan)) return send(res, 400, { error: 'Không tìm thấy dòng họ' });
    if (!user.isAdmin && (db.clanOwners || {})[clan] !== user.id) return send(res, 403, { error: 'Chỉ chủ gia phả họ này hoặc quản trị được đổi' });
    const ten = cleanStr(body.ten, 40);
    if (ten) db.clanNames[clan] = ten; else delete db.clanNames[clan];
    saveDb();
    return send(res, 200, { clanNames: db.clanNames });
  }
  // Gộp hai dòng cùng họ thành một (hai chi của cùng một họ) hoặc tách ra
  if (pathname === '/api/clan-merge' && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị được gộp / tách dòng họ' });
    const root = cleanStr(body.root, 60);
    const t = topAncestor(root);
    if (!t || t.id !== root) return send(res, 400, { error: 'Không tìm thấy thủy tổ' });
    if (!body.into) {
      delete db.clanMerge[root];
    } else {
      const into = cleanStr(body.into, 60);
      if (!isClanKey(into)) return send(res, 400, { error: 'Không tìm thấy dòng họ để gộp vào' });
      if (into === clanOf(root)) return send(res, 400, { error: 'Hai dòng này đã là một' });
      if (surnameOf(personById(into).hoTen) !== surnameOf(t.hoTen)) return send(res, 400, { error: 'Chỉ gộp được hai dòng cùng tên họ' });
      for (const k of Object.keys(db.clanMerge)) if (db.clanMerge[k] === root) db.clanMerge[k] = into;
      db.clanMerge[root] = into;
      for (const f of ['clanOwners', 'clanHan', 'clanNames']) delete db[f][root];
    }
    saveDb();
    return send(res, 200, { clanMerge: db.clanMerge });
  }
  // Quản trị xóa hẳn một dòng họ: mọi người thuộc dòng đó, cùng dâu / rể không còn liên hệ nào khác
  if (pathname === '/api/clan-delete' && method === 'POST') {
    if (!user.isAdmin) return send(res, 403, { error: 'Chỉ quản trị được xóa dòng họ' });
    const clan = cleanStr(body.clan, 60);
    if (!isClanKey(clan)) return send(res, 400, { error: 'Không tìm thấy dòng họ' });
    const title = clanName(clan);
    const del = new Set(db.persons.filter(x => clanOf(x.id) === clan).map(x => x.id));
    // dâu / rể của dòng này: xóa luôn nếu sau khi xóa không còn bố mẹ, con, vợ / chồng nào khác
    const alive = id => personById(id) && !del.has(id);
    for (const id of [...del]) for (const sid of personById(id).spouseIds || []) {
      const sp = personById(sid);
      if (!sp || del.has(sid)) continue;
      const hasOther = alive(sp.fatherId) || alive(sp.motherId) ||
        (sp.spouseIds || []).some(alive) || db.persons.some(c => !del.has(c.id) && (c.fatherId === sid || c.motherId === sid));
      if (!hasOther) del.add(sid);
    }
    db.persons = db.persons.filter(x => !del.has(x.id));
    for (const x of db.persons) {
      if (del.has(x.fatherId)) x.fatherId = null;
      if (del.has(x.motherId)) x.motherId = null;
      if (x.spouseIds) x.spouseIds = x.spouseIds.filter(id => !del.has(id));
    }
    for (const u of db.users) if (del.has(u.personId)) u.personId = null;
    for (const f of ['clanOwners', 'clanHan', 'clanNames']) for (const k of Object.keys(db[f] || {})) if (del.has(k)) delete db[f][k];
    for (const k of Object.keys(db.clanMerge || {})) if (del.has(k) || del.has(db.clanMerge[k])) delete db.clanMerge[k];
    for (const pr of db.proposals) if (pr.status === 'pending' && del.has(pr.personId)) {
      pr.status = 'cancelled'; pr.decidedAt = now(); pr.decidedReason = `Quản trị ${user.fullName} đã xóa ${title}`;
    }
    normalizeClanKeys();
    saveDb();
    return send(res, 200, { deleted: del.size });
  }
  if (pathname === '/api/password' && method === 'POST') {
    if (!checkPassword(String(body.oldPassword || ''), user)) return send(res, 400, { error: 'Mật khẩu cũ không đúng' });
    if (String(body.newPassword || '').length < 6) return send(res, 400, { error: 'Mật khẩu mới tối thiểu 6 ký tự' });
    Object.assign(user, hashPassword(String(body.newPassword)));
    saveDb();
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Không tìm thấy API' });
}

/* Các yêu cầu API trong cùng một máy chủ được xử lý lần lượt (dữ liệu là một tài liệu chung) */
let queue = Promise.resolve();
function exclusive(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

async function runApi(req, pathname, body) {
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 20 + Math.random() * 60 * attempt)); // chờ chút rồi thử lại
    await loadDb();
    const out = makeOut(req);
    try {
      await handleApi(req, out, pathname, body);
    } catch (e) {
      send(out, 400, { error: e.message || 'Lỗi không xác định' });
    }
    if (await commitDb()) return out;
    // người khác vừa ghi: đọc lại dữ liệu mới nhất và xử lý lại
    dirty = false; db = null;
  }
  const out = makeOut(req);
  send(out, 503, { error: 'Máy chủ đang bận, vui lòng thử lại' });
  return out;
}

/** Xử lý một yêu cầu HTTP (dùng cho cả `node server.js` và Vercel) */
async function handler(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);
  let body = {};
  try { if (req.method === 'POST') body = await readBody(req); }
  catch (e) { const o = makeOut(req); send(o, 400, { error: e.message }); return flush(res, o); }
  try {
    const out = await exclusive(() => runApi(req, pathname, body));
    flush(res, out);
  } catch (e) {
    console.error(e);
    db = null; dirty = false;
    const o = makeOut(req);
    const noStore = process.env.VERCEL && store.kind === 'file';
    send(o, 500, { error: noStore
      ? 'Chưa cấu hình Supabase: thêm biến môi trường SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trên Vercel (xem DEPLOY.md)'
      : (/^(Supabase|Khóa Supabase|Không kết nối)/.test(e.message || '') ? e.message : 'Lỗi máy chủ: ' + (e.message || e)) });
    flush(res, o);
  }
}

module.exports = handler;
module.exports.handler = handler;
module.exports.hashPassword = hashPassword;

if (require.main === module) {
  (async () => {
    if (process.argv.includes('--reset')) { if (store.remove) await store.remove(); else console.log('--reset chỉ dùng cho dữ liệu dạng file'); }
    await exclusive(async () => { await loadDb(); await commitDb(); });
    console.log(`Dữ liệu: ${store.kind === 'supabase' ? 'Supabase' : DB_FILE}`);
    http.createServer(handler).listen(PORT, () => console.log(`Gia Phả Làng đang chạy: http://localhost:${PORT}`));
  })().catch(e => { console.error('Không khởi động được:', e.message); process.exit(1); });
}
