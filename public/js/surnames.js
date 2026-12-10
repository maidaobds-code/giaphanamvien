/*
 * Danh mục họ của người Việt kèm chữ Hán (phồn thể).
 * Một số họ có nhiều cách viết (Chu 周 / 朱) hoặc hai cách đọc cùng một chữ (Hoàng / Huỳnh 黃, Vũ / Võ 武).
 * Họ của đồng bào dân tộc không có chữ Hán thì để trống.
 * Họ người dùng thêm mới được lưu trên máy chủ (db.customSurnames).
 */
const SURNAMES = [
  // các họ phổ biến nhất
  ['Nguyễn', '阮'], ['Trần', '陳'], ['Lê', '黎'], ['Phạm', '范'], ['Hoàng', '黃'], ['Huỳnh', '黃', 'cách đọc miền Nam của Hoàng'],
  ['Phan', '潘'], ['Vũ', '武'], ['Võ', '武', 'cách đọc miền Nam của Vũ'], ['Đặng', '鄧'], ['Bùi', '裴'], ['Đỗ', '杜'],
  ['Hồ', '胡'], ['Ngô', '吳'], ['Dương', '楊'], ['Lý', '李'],
  // các họ khác (xếp theo vần)
  ['Ân', '殷'], ['Âu', '歐'], ['Bạch', '白'], ['Bành', '彭'], ['Bàng', '龐'], ['Bao', '包'], ['Bế', '閉'], ['Bì', '皮'],
  ['Biện', '卞'], ['Cao', '高'], ['Cát', '葛'], ['Cảnh', '景'], ['Cam', '甘'], ['Châu', '周'], ['Chu', '周'], ['Chu', '朱', 'như Chu Văn An 朱文安'],
  ['Chúc', '祝'], ['Chung', '鍾'], ['Chử', '褚'], ['Cổ', '古'], ['Cù', '瞿'], ['Cung', '龔'], ['Củng', '鞏'],
  ['Diêm', '閻'], ['Diêu', '姚'], ['Diệp', '葉'], ['Doãn', '尹'], ['Du', '俞'], ['Dư', '余'],
  ['Đái', '戴'], ['Đàm', '譚'], ['Đào', '陶'], ['Đậu', '竇'], ['Điêu', '刁'], ['Đinh', '丁'], ['Đoàn', '段'],
  ['Đồng', '童'], ['Đổng', '董'], ['Đới', '戴'], ['Đường', '唐'],
  ['Giả', '賈'], ['Giản', '簡'], ['Giang', '江'], ['Giáp', '甲'],
  ['Hà', '何'], ['Hạ', '夏'], ['Hàn', '韓'], ['Hầu', '侯'], ['Hình', '邢'], ['Hoa', '華'], ['Hồng', '洪'], ['Hứa', '許'],
  ['Hùng', '熊'], ['Hướng', '向'],
  ['Kha', '柯'], ['Khang', '康'], ['Khâu', '丘'], ['Khổng', '孔'], ['Khúc', '曲'], ['Khưu', '丘'], ['Khương', '姜'],
  ['Kiều', '喬'], ['Kim', '金'],
  ['La', '羅'], ['Lã', '呂'], ['Lạc', '駱'], ['Lại', '賴'], ['Lam', '藍'], ['Lâm', '林'], ['Lăng', '凌'], ['Lí', '李'],
  ['Liêu', '廖'], ['Liễu', '柳'], ['Lô', '盧'], ['Lỗ', '魯'], ['Lư', '盧'], ['Lữ', '呂'], ['Lục', '陸'], ['Lưu', '劉'], ['Lương', '梁'],
  ['Ma', '麻'], ['Mã', '馬'], ['Mạc', '莫'], ['Mạch', '麥'], ['Mai', '梅'], ['Mạnh', '孟'], ['Mẫn', '閔'], ['Mông', '蒙'],
  ['Nghê', '倪'], ['Nghiêm', '嚴'], ['Ngụy', '魏'], ['Nhạc', '岳'], ['Nhan', '顏'], ['Nhâm', '任'], ['Nhiếp', '聶'], ['Nhữ', '汝'],
  ['Ninh', '寧'], ['Nông', '農'],
  ['Ôn', '溫'], ['Ông', '翁'],
  ['Phí', '費'], ['Phó', '傅'], ['Phù', '符'], ['Phùng', '馮'], ['Phương', '方'],
  ['Quách', '郭'], ['Quan', '關'], ['Quản', '管'],
  ['Sầm', '岑'], ['Sơn', '山'], ['Sử', '史'],
  ['Tạ', '謝'], ['Tào', '曹'], ['Tăng', '曾'], ['Tần', '秦'], ['Tất', '畢'], ['Tề', '齊'], ['Thạch', '石'], ['Thái', '蔡'],
  ['Thang', '湯'], ['Thẩm', '沈'], ['Thân', '申'], ['Thi', '施'], ['Thiều', '韶'], ['Thiệu', '邵'], ['Thịnh', '盛'], ['Thôi', '崔'],
  ['Tiết', '薛'], ['Tiêu', '蕭'], ['Tô', '蘇'], ['Tôn', '孫'], ['Tống', '宋'], ['Trác', '卓'], ['Trang', '莊'], ['Trâu', '鄒'],
  ['Triệu', '趙'], ['Trình', '程'], ['Trịnh', '鄭'], ['Trưng', '徵'], ['Trương', '張'], ['Từ', '徐'], ['Tưởng', '蔣'],
  ['Ung', '雍'], ['Uông', '汪'], ['Ứng', '應'],
  ['Văn', '文'], ['Vạn', '萬'], ['Vệ', '衛'], ['Vi', '韋'], ['Viên', '袁'], ['Vu', '于'], ['Vưu', '尤'], ['Vương', '王'],
  ['Xa', '車'],
  // họ của đồng bào dân tộc (thường không có chữ Hán)
  ['Cầm', '', 'họ người Thái'], ['Lò', '', 'họ người Thái'], ['Lường', '', 'họ người Thái'], ['Quàng', '', 'họ người Thái'],
  ['Tòng', '', 'họ người Thái'], ['Điêu', '', 'họ người Thái (khi không viết theo chữ 刁)']
];

const Surnames = (() => {
  let custom = [];
  const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
  function all() {
    const list = SURNAMES.map(([name, han, note]) => ({ name, han, note: note || '', builtin: true }));
    for (const c of custom) if (!list.some(x => norm(x.name) === norm(c.name) && x.han === c.han)) list.push({ ...c, builtin: false });
    return list;
  }
  function setCustom(arr) { custom = Array.isArray(arr) ? arr : []; }
  function variants(name) { return all().filter(x => norm(x.name) === norm(name)); }
  /** Chữ Hán mặc định của một họ (cách viết đầu tiên trong danh mục) */
  function han(name) { const v = variants(name).find(x => x.han); return v ? v.han : ''; }
  function known(name) { return variants(name).length > 0; }
  /** Danh sách tên họ không trùng, theo thứ tự danh mục */
  function names() { return [...new Set(all().map(x => x.name))]; }
  return { all, setCustom, variants, han, known, names };
})();
