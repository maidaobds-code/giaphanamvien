/*
 * Đưa dữ liệu gia phả đang có trên máy (data/db.json) lên Supabase.
 * Ghi ĐÈ dữ liệu đang có trên Supabase.
 *
 * PowerShell:
 *   $env:SUPABASE_URL = "https://xxxx.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<khóa service_role>"
 *   node scripts/push-to-supabase.js            # xem trước, chưa ghi
 *   node scripts/push-to-supabase.js --yes      # ghi lên Supabase
 */
const fs = require('fs');
const path = require('path');
const { supabaseStore } = require('../store');

(async () => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Thiếu biến môi trường SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY (xem DEPLOY.md).');
    process.exit(1);
  }
  const file = process.argv.find(a => a.endsWith('.json')) || path.join(__dirname, '..', 'data', 'db.json');
  if (!fs.existsSync(file)) { console.error('Không thấy file dữ liệu: ' + file); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete data.sessions; // phiên đăng nhập cũ (bản cũ) không mang lên
  const store = supabaseStore(url, key);
  const cur = await store.load();
  console.log(`Dữ liệu trên máy: ${data.persons.length} người, ${data.users.length} tài khoản.`);
  console.log(cur ? `Trên Supabase hiện có: ${cur.data.persons.length} người, ${cur.data.users.length} tài khoản (sẽ bị ghi đè).`
                  : 'Trên Supabase chưa có dữ liệu.');
  if (!process.argv.includes('--yes')) { console.log('Chạy lại với --yes để ghi lên Supabase.'); return; }
  await store.replace(data);
  console.log('Đã đưa dữ liệu lên Supabase. Mọi người cần đăng nhập lại.');
})().catch(e => { console.error('Lỗi:', e.message); process.exit(1); });
