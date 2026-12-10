/*
 * Nơi lưu dữ liệu gia phả. Toàn bộ dữ liệu là một tài liệu JSON:
 *
 *  - Supabase (khi có biến môi trường SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY):
 *    lưu trong bảng giapha_store (một dòng, cột data kiểu jsonb). Mỗi lần ghi kèm số phiên bản
 *    (version) để hai người sửa cùng lúc không ghi đè lên nhau: nếu dữ liệu đã đổi, máy chủ
 *    đọc lại và xử lý lại yêu cầu. Dùng khi chạy trên Vercel (không có ổ đĩa lâu dài).
 *  - File data/db.json (mặc định): khi chạy bằng `node server.js` trên máy tính / VPS.
 */
const fs = require('fs');
const path = require('path');

function fileStore(file) {
  return {
    kind: 'file',
    cacheable: true, // một tiến trình duy nhất: giữ dữ liệu trong bộ nhớ
    async load() {
      if (!fs.existsSync(file)) return null;
      return { data: JSON.parse(fs.readFileSync(file, 'utf8')), version: 0 };
    },
    async create(data) { this._write(data); return { version: 0 }; },
    async save(data) { this._write(data); return { ok: true, version: 0 }; },
    async remove() { if (fs.existsSync(file)) fs.unlinkSync(file); },
    _write(data) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, file);
    }
  };
}

/** Đổi lỗi của Supabase thành hướng dẫn dễ hiểu */
function explain(status, text) {
  let code = '';
  try { code = JSON.parse(text).code || ''; } catch { /* không phải JSON */ }
  if (code === 'PGRST205' || code === '42P01')
    return 'Supabase chưa có bảng giapha_store: vào Supabase → SQL Editor → dán nội dung file supabase.sql → Run (đúng project trong SUPABASE_URL), rồi tải lại trang.';
  if (code === '42501')
    return 'Bảng giapha_store chưa được cấp quyền: vào Supabase → SQL Editor → dán TOÀN BỘ nội dung file supabase.sql (bản mới, có các dòng grant) → Run, rồi tải lại trang.';
  if (status === 401 || status === 403 || /JWT|apikey|Invalid API key/i.test(text))
    return 'Khóa Supabase không đúng: SUPABASE_SERVICE_ROLE_KEY phải là Secret key (sb_secret_…) hoặc khóa service_role — không phải '
      + 'Publishable / anon — của cùng project với SUPABASE_URL, chép đủ cả khóa; sửa trên Vercel rồi Redeploy. '
      + `(Supabase ${status}: ${text.slice(0, 160)})`;
  return `Supabase ${status}: ${text.slice(0, 300)}`;
}

function supabaseStore(url, key, table = process.env.SUPABASE_TABLE || 'giapha_store') {
  const base = url.replace(/\/+$/, '') + '/rest/v1/' + encodeURIComponent(table);
  key = String(key).trim();
  // Khóa kiểu mới (sb_secret_…) chỉ gửi trong header apikey; khóa kiểu cũ (service_role, dạng JWT eyJ…) gửi cả Authorization
  const headers = key.startsWith('sb_')
    ? { apikey: key, 'Content-Type': 'application/json' }
    : { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  async function call(method, query, body, prefer) {
    let r;
    try {
      r = await fetch(base + query, { method, headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error('Không kết nối được Supabase — kiểm tra SUPABASE_URL (dạng https://xxxx.supabase.co) và project Supabase không bị tạm dừng (Paused).');
    }
    const text = await r.text();
    if (!r.ok) {
      const err = new Error(explain(r.status, text));
      err.status = r.status;
      throw err;
    }
    return text ? JSON.parse(text) : null;
  }
  return {
    kind: 'supabase',
    cacheable: false, // nhiều máy chủ chạy song song: kiểm tra phiên bản trước khi dùng bản trong bộ nhớ
    /** Chỉ lấy số phiên bản (vài chục byte) để biết dữ liệu có đổi không */
    async version() {
      const rows = await call('GET', '?id=eq.1&select=version');
      return rows && rows.length ? rows[0].version : null;
    },
    async load() {
      const rows = await call('GET', '?id=eq.1&select=data,version');
      return rows && rows.length ? { data: rows[0].data, version: rows[0].version } : null;
    },
    async create(data) {
      try {
        await call('POST', '', { id: 1, data, version: 1 }, 'return=minimal');
        return { version: 1 };
      } catch (e) {
        if (e.status === 409) return null; // máy chủ khác vừa tạo trước
        throw e;
      }
    },
    /** Ghi nếu dữ liệu vẫn ở phiên bản `version`; trả về ok:false nếu đã có người ghi trước */
    async save(data, version) {
      // select=version: Supabase chỉ trả về số phiên bản, không gửi lại cả tài liệu
      const rows = await call('PATCH', `?id=eq.1&version=eq.${Number(version)}&select=version`,
        { data, version: version + 1, updated_at: new Date().toISOString() }, 'return=representation');
      return rows && rows.length ? { ok: true, version: version + 1 } : { ok: false };
    },
    /** Ghi đè toàn bộ (dùng khi chuyển dữ liệu lên) */
    async replace(data) {
      const cur = await this.load();
      if (!cur) return this.create(data);
      const r = await this.save(data, cur.version);
      if (!r.ok) throw new Error('Dữ liệu vừa thay đổi, hãy chạy lại');
      return r;
    }
  };
}

function createStore(dataFile) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  return fileStore(dataFile);
}

module.exports = { createStore, fileStore, supabaseStore };
