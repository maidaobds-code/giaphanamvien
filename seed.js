/*
 * Dữ liệu mẫu: làng Nam Viên với 4 dòng họ: Nguyễn xóm Đông, Nguyễn xóm Bắc (cùng họ nhưng khác tổ), Phạm, Lê (có hôn nhân giữa các họ
 * và người trùng tên để thử tính năng phân biệt). Mật khẩu mọi tài khoản mẫu: 123456
 */
const DEMO_PASSWORD = '123456';

function applySeed(db, hashPassword) {
  db.settings = {
    tenLang: 'Làng Nam Viên',
    tenDongHo: '',
    moTa: 'Gia phả các dòng họ làng Nam Viên. Dữ liệu mẫu để dùng thử.'
  };
  const t = new Date().toISOString();
  const P = (id, hoTen, gioiTinh, ngaySinh, extra = {}) => ({
    id, hoTen, gioiTinh, ngaySinh, ngayMat: '', conThu: null, fatherId: null, motherId: null, spouseIds: [],
    hoGiaDinh: '', laChuHo: false, queQuan: 'Nam Viên', ngheNghiep: '', diaChi: '', ghiChu: '',
    createdAt: t, updatedAt: t, ...extra
  });
  const H_AN = 'Hộ Nguyễn Văn An', H_BINH = 'Hộ Nguyễn Văn Bình', H_CUONG = 'Hộ Nguyễn Văn Cường',
    H_DUNG = 'Hộ Nguyễn Văn Dũng', H_HUNG = 'Hộ Phạm Văn Hùng', H_HAI = 'Hộ Phạm Văn Hải',
    H_TAM = 'Hộ Lê Văn Tám', H_THANH = 'Hộ Lê Văn Thành', H_LAM = 'Hộ Nguyễn Đình Lâm';

  db.persons = [
    // ===== HỌ NGUYỄN
    P('p_to', 'Nguyễn Văn Tổ', 'nam', '1920-03-12', { ngayMat: '1990-08-20', spouseIds: ['p_lan'], hoGiaDinh: H_AN, ngheNghiep: 'Nông dân', ghiChu: 'Thủy tổ chi họ Nguyễn tại làng Nam Viên.' }),
    P('p_lan', 'Trần Thị Lan', 'nu', '1923', { ngayMat: '2000-01-05', spouseIds: ['p_to'], hoGiaDinh: H_AN, queQuan: 'Xuân Lộc' }),
    P('p_an', 'Nguyễn Văn An', 'nam', '1945-05-01', { fatherId: 'p_to', motherId: 'p_lan', conThu: 1, spouseIds: ['p_bich'], hoGiaDinh: H_AN, laChuHo: true, ngheNghiep: 'Giáo viên nghỉ hưu' }),
    P('p_hoa', 'Nguyễn Thị Hoa', 'nu', '1948-09-15', { fatherId: 'p_to', motherId: 'p_lan', conThu: 2, spouseIds: ['p_hung'], hoGiaDinh: H_HUNG }),
    P('p_binh', 'Nguyễn Văn Bình', 'nam', '1952-11-02', { fatherId: 'p_to', motherId: 'p_lan', conThu: 3, spouseIds: ['p_cuc'], hoGiaDinh: H_BINH, laChuHo: true, ngheNghiep: 'Thợ mộc' }),
    P('p_cuc', 'Đỗ Thị Cúc', 'nu', '1955', { spouseIds: ['p_binh'], hoGiaDinh: H_BINH, queQuan: 'Đông Hòa' }),
    P('p_cuong', 'Nguyễn Văn Cường', 'nam', '1970-02-20', { fatherId: 'p_an', motherId: 'p_bich', conThu: 1, spouseIds: ['p_dung_w'], hoGiaDinh: H_CUONG, laChuHo: true, ngheNghiep: 'Kỹ sư' }),
    P('p_dung_w', 'Hoàng Thị Dung', 'nu', '1972', { spouseIds: ['p_cuong'], hoGiaDinh: H_CUONG }),
    P('p_duyen', 'Nguyễn Thị Duyên', 'nu', '1974-07-07', { fatherId: 'p_an', motherId: 'p_bich', conThu: 2, hoGiaDinh: H_AN }),
    P('p_dung', 'Nguyễn Văn Dũng', 'nam', '1978-12-01', { fatherId: 'p_binh', motherId: 'p_cuc', conThu: 1, spouseIds: ['p_giang'], hoGiaDinh: H_DUNG, laChuHo: true }),
    P('p_giang', 'Vũ Thị Giang', 'nu', '1980', { spouseIds: ['p_dung'], hoGiaDinh: H_DUNG }),
    P('p_huong', 'Nguyễn Thị Hương', 'nu', '1982-03-03', { fatherId: 'p_binh', motherId: 'p_cuc', conThu: 2, spouseIds: ['p_thanh'], hoGiaDinh: H_THANH }),
    P('p_khanh', 'Nguyễn Văn Khánh', 'nam', '1995-06-18', { fatherId: 'p_cuong', motherId: 'p_dung_w', conThu: 1, hoGiaDinh: H_CUONG, ngheNghiep: 'Lập trình viên' }),
    P('p_linh', 'Nguyễn Thị Linh', 'nu', '1998-10-25', { fatherId: 'p_cuong', motherId: 'p_dung_w', conThu: 2, hoGiaDinh: H_CUONG }),
    P('p_minh', 'Nguyễn Văn Minh', 'nam', '2005-01-09', { fatherId: 'p_dung', motherId: 'p_giang', conThu: 1, hoGiaDinh: H_DUNG }),
    P('p_ngoc', 'Nguyễn Thị Ngọc', 'nu', '2010-08-08', { fatherId: 'p_dung', motherId: 'p_giang', conThu: 2, hoGiaDinh: H_DUNG }),

    // ===== HỌ PHẠM
    P('p_loc', 'Phạm Văn Lộc', 'nam', '1918', { ngayMat: '1985-04-02', spouseIds: ['p_mai'], hoGiaDinh: H_HUNG, ghiChu: 'Thủy tổ chi họ Phạm tại làng Nam Viên.' }),
    P('p_mai', 'Ngô Thị Mai', 'nu', '1922', { ngayMat: '1995-10-10', spouseIds: ['p_loc'], hoGiaDinh: H_HUNG, queQuan: 'Phú Lương' }),
    P('p_hung', 'Phạm Văn Hùng', 'nam', '1946', { fatherId: 'p_loc', motherId: 'p_mai', conThu: 1, spouseIds: ['p_hoa'], hoGiaDinh: H_HUNG, laChuHo: true }),
    P('p_hai', 'Phạm Văn Hải', 'nam', '1950-06-06', { fatherId: 'p_loc', motherId: 'p_mai', conThu: 2, spouseIds: ['p_thu'], hoGiaDinh: H_HAI, laChuHo: true, ngheNghiep: 'Lái xe' }),
    P('p_thu', 'Trịnh Thị Thu', 'nu', '1953', { spouseIds: ['p_hai'], hoGiaDinh: H_HAI }),
    P('p_duc', 'Phạm Văn Đức', 'nam', '1972-04-10', { fatherId: 'p_hung', motherId: 'p_hoa', conThu: 1, hoGiaDinh: H_HUNG }),
    P('p_hanh', 'Phạm Thị Hạnh', 'nu', '1976', { fatherId: 'p_hung', motherId: 'p_hoa', conThu: 2, hoGiaDinh: H_HUNG }),
    P('p_duc2', 'Phạm Văn Đức', 'nam', '1980-09-21', { fatherId: 'p_hai', motherId: 'p_thu', conThu: 1, spouseIds: ['p_yen'], hoGiaDinh: H_HAI, ngheNghiep: 'Buôn bán', ghiChu: 'Trùng tên với anh họ Phạm Văn Đức (con ông Hùng).' }),
    P('p_yen', 'Đặng Thị Yến', 'nu', '1984', { spouseIds: ['p_duc2'], hoGiaDinh: H_HAI }),
    P('p_mo', 'Phạm Thị Mơ', 'nu', '1983', { fatherId: 'p_hai', motherId: 'p_thu', conThu: 2, hoGiaDinh: H_HAI }),
    P('p_quan', 'Phạm Minh Quân', 'nam', '2000', { fatherId: 'p_duc', conThu: 1, hoGiaDinh: H_HUNG }),
    P('p_tuan', 'Phạm Anh Tuấn', 'nam', '2008', { fatherId: 'p_duc2', motherId: 'p_yen', conThu: 1, hoGiaDinh: H_HAI }),

    // ===== HỌ LÊ
    P('p_sau', 'Lê Văn Sáu', 'nam', '1922', { ngayMat: '2005-02-14', spouseIds: ['p_nhan'], hoGiaDinh: H_TAM, ghiChu: 'Thủy tổ chi họ Lê tại làng Nam Viên.' }),
    P('p_nhan', 'Bùi Thị Nhàn', 'nu', '1925', { ngayMat: '2010-07-01', spouseIds: ['p_sau'], hoGiaDinh: H_TAM }),
    P('p_bich', 'Lê Thị Bích', 'nu', '1948', { fatherId: 'p_sau', motherId: 'p_nhan', conThu: 1, spouseIds: ['p_an'], hoGiaDinh: H_AN }),
    P('p_tam', 'Lê Văn Tám', 'nam', '1951-01-30', { fatherId: 'p_sau', motherId: 'p_nhan', conThu: 2, spouseIds: ['p_xuan'], hoGiaDinh: H_TAM, laChuHo: true }),
    P('p_xuan', 'Mai Thị Xuân', 'nu', '1954', { spouseIds: ['p_tam'], hoGiaDinh: H_TAM }),
    P('p_thanh', 'Lê Văn Thành', 'nam', '1977-05-05', { fatherId: 'p_tam', motherId: 'p_xuan', conThu: 1, spouseIds: ['p_huong'], hoGiaDinh: H_THANH, laChuHo: true, ngheNghiep: 'Bác sĩ' }),
    P('p_minh_le', 'Lê Thị Minh', 'nu', '1981', { fatherId: 'p_tam', motherId: 'p_xuan', conThu: 2, hoGiaDinh: H_TAM }),
    P('p_bao', 'Lê Gia Bảo', 'nam', '2008-11-11', { fatherId: 'p_thanh', motherId: 'p_huong', conThu: 1, hoGiaDinh: H_THANH }),
    P('p_an_le', 'Lê Ngọc An', 'nu', '2012', { fatherId: 'p_thanh', motherId: 'p_huong', conThu: 2, hoGiaDinh: H_THANH }),

    // ===== HỌ NGUYỄN XÓM BẮC: cũng họ Nguyễn nhưng KHÔNG chung tổ tiên với họ Nguyễn xóm Đông
    P('p_khai', 'Nguyễn Đình Khải', 'nam', '1924', { ngayMat: '1998-04-02', spouseIds: ['p_sen'], hoGiaDinh: H_LAM, ghiChu: 'Thủy tổ họ Nguyễn xóm Bắc, từ Thanh Hóa chuyển về làng năm 1950.' }),
    P('p_sen', 'Hoàng Thị Sen', 'nu', '1927', { ngayMat: '2008', spouseIds: ['p_khai'], hoGiaDinh: H_LAM }),
    P('p_lam', 'Nguyễn Đình Lâm', 'nam', '1953-06-10', { fatherId: 'p_khai', motherId: 'p_sen', conThu: 1, spouseIds: ['p_nga'], hoGiaDinh: H_LAM, laChuHo: true, ngheNghiep: 'Thợ rèn' }),
    P('p_nga', 'Đinh Thị Nga', 'nu', '1956', { spouseIds: ['p_lam'], hoGiaDinh: H_LAM }),
    P('p_an2', 'Nguyễn Văn An', 'nam', '1979-02-14', { fatherId: 'p_lam', motherId: 'p_nga', conThu: 1, hoGiaDinh: H_LAM, ngheNghiep: 'Kỹ sư', ghiChu: 'Trùng tên với ông Nguyễn Văn An (1945) họ Nguyễn xóm Đông nhưng không cùng dòng.' }),
    P('p_phuong', 'Nguyễn Thị Phương', 'nu', '1983', { fatherId: 'p_lam', motherId: 'p_nga', conThu: 2, hoGiaDinh: H_LAM })
  ];

  const U = (id, username, fullName, personId, isAdmin = false) => {
    const { salt, hash } = hashPassword(DEMO_PASSWORD);
    return { id, username, fullName, salt, hash, personId, isAdmin, createdAt: t };
  };
  db.users = [
    U('u_an', 'an', 'Nguyễn Văn An', 'p_an', true),       // trưởng làng / quản trị, chủ hộ
    U('u_cuong', 'cuong', 'Nguyễn Văn Cường', 'p_cuong'), // chủ hộ
    U('u_khanh', 'khanh', 'Nguyễn Văn Khánh', 'p_khanh'),
    U('u_linh', 'linh', 'Nguyễn Thị Linh', 'p_linh'),
    U('u_minh', 'minh', 'Nguyễn Văn Minh', 'p_minh'),
    U('u_duc', 'duc', 'Phạm Văn Đức', 'p_duc'),
    U('u_thanh', 'thanh', 'Lê Văn Thành', 'p_thanh')     // chủ hộ, họ Lê
  ];
  db.proposals = [];
  // Chủ gia phả của từng dòng họ: chỉ người này duyệt thì sửa đổi mới được hiển thị
  // (mã dòng họ = id của thủy tổ; dòng Nguyễn xóm Bắc chưa có chủ gia phả nên quản trị duyệt thay)
  db.clanOwners = { p_to: 'u_an', p_loc: 'u_duc', p_sau: 'u_thanh' };
  // Tên gọi để phân biệt hai dòng cùng họ Nguyễn
  db.clanNames = { p_to: 'xóm Đông', p_khai: 'xóm Bắc' };
  db.clanHan = {}; db.clanMerge = {}; db.customSurnames = [];
}

module.exports = { applySeed };
