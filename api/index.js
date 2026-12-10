// Hàm máy chủ trên Vercel: mọi đường dẫn /api/... được chuyển về đây (xem vercel.json).
// Dữ liệu lưu trong Supabase (biến môi trường SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).
module.exports = require('../server').handler;
