/*
 * Thuật toán xác định quan hệ & danh xưng theo phong tục Việt Nam.
 *  - Quan hệ huyết thống: tìm tổ tiên chung gần nhất, tính số đời mỗi bên.
 *  - Vai vế anh/em họ, bác/chú tính theo NHÁNH (con nhà bác là anh dù ít tuổi hơn),
 *    nhánh lớn/nhỏ so theo "con thứ" hoặc ngày/năm sinh.
 *  - Quan hệ thông gia: vợ/chồng, dâu/rể, bên nội/ngoại của vợ chồng, thông gia...
 *  - Không có quan hệ: xưng hô theo độ tuổi (người cùng làng).
 */
const Kin = (() => {
  let byId = new Map();
  let childrenOf = new Map();
  let ancCache = new Map();

  function init(persons) {
    byId = new Map(persons.map(p => [p.id, p]));
    childrenOf = new Map();
    for (const p of persons) {
      for (const par of [p.fatherId, p.motherId]) {
        if (par && byId.has(par)) {
          if (!childrenOf.has(par)) childrenOf.set(par, []);
          childrenOf.get(par).push(p.id);
        }
      }
    }
    ancCache = new Map();
  }

  const get = id => byId.get(id);
  const isMale = id => (get(id) || {}).gioiTinh === 'nam';
  const yearOf = p => p && p.ngaySinh ? parseInt(p.ngaySinh.slice(0, 4), 10) : null;
  const isDead = p => !!(p && p.ngayMat);

  function age(p, at = new Date()) {
    const y = yearOf(p);
    if (!y) return null;
    const end = p.ngayMat ? parseInt(p.ngayMat.slice(0, 4), 10) : at.getFullYear();
    return end - y;
  }

  function parents(id) {
    const p = get(id); if (!p) return [];
    return [p.fatherId, p.motherId].filter(x => x && byId.has(x));
  }
  function children(id) { return childrenOf.get(id) || []; }
  function spouses(id) { const p = get(id); return p ? (p.spouseIds || []).filter(x => byId.has(x)) : []; }

  /** 1: a lớn hơn b, -1: a nhỏ hơn b, 0: không rõ */
  function older(aId, bId) {
    const a = get(aId), b = get(bId);
    if (!a || !b || aId === bId) return 0;
    const sameParent = (a.fatherId && a.fatherId === b.fatherId) || (a.motherId && a.motherId === b.motherId);
    if (sameParent && a.conThu && b.conThu && a.conThu !== b.conThu) return a.conThu < b.conThu ? 1 : -1;
    const da = a.ngaySinh || '', dbb = b.ngaySinh || '';
    if (da.length === 10 && dbb.length === 10 && da !== dbb) return da < dbb ? 1 : -1;
    const ya = yearOf(a), yb = yearOf(b);
    if (ya && yb && ya !== yb) return ya < yb ? 1 : -1;
    return 0;
  }

  /** Tổ tiên: Map id -> {d, path:[self ... id]} (BFS, đường ngắn nhất) */
  function ancestors(id) {
    if (ancCache.has(id)) return ancCache.get(id);
    const out = new Map([[id, { d: 0, path: [id] }]]);
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift();
      const info = out.get(cur);
      for (const par of parents(cur)) {
        if (!out.has(par)) { out.set(par, { d: info.d + 1, path: [...info.path, par] }); queue.push(par); }
      }
    }
    ancCache.set(id, out);
    return out;
  }

  /** Quan hệ huyết thống giữa X và Y (tổ tiên chung gần nhất) */
  function blood(xId, yId) {
    const ax = ancestors(xId), ay = ancestors(yId);
    let best = null;
    for (const [aid, ix] of ax) {
      const iy = ay.get(aid);
      if (!iy) continue;
      const score = ix.d + iy.d;
      if (!best || score < best.score || (score === best.score && isMale(aid) && !isMale(best.lca)))
        best = { lca: aid, dX: ix.d, dY: iy.d, pathX: ix.path, pathY: iy.path, score };
    }
    return best;
  }

  const T = (key, label, call, note = '') => ({ key, label, call, note });

  /** Y là gì của X (huyết thống). info = blood(X,Y) */
  function bloodTerm(xId, yId, info) {
    const { dX, dY, pathX, pathY } = info;
    const yMale = isMale(yId);
    const side = pathX.length > 1 ? (isMale(pathX[1]) ? 'nội' : 'ngoại') : '';
    const hasHo = Math.min(dX, dY) >= 2;
    const ho = hasHo ? ' họ' : '';

    if (dX === 0 && dY === 0) return T('self', 'Chính mình', 'tôi');

    if (dY === 0) { // Y là tổ tiên trực hệ của X
      const n = dX;
      if (n === 1) return yMale ? T('father', 'Cha (bố)', 'bố') : T('mother', 'Mẹ', 'mẹ');
      if (n === 2) return T('grandparent', `${yMale ? 'Ông' : 'Bà'} ${side}`, yMale ? 'ông' : 'bà');
      if (n === 3) return T('great-grandparent', `${yMale ? 'Cụ ông' : 'Cụ bà'} (cố ${side})`, 'cụ');
      if (n === 4) return T('ancestor', `${yMale ? 'Kỵ ông' : 'Kỵ bà'} (bên ${side})`, 'kỵ');
      return T('ancestor', `Tổ tiên ${n} đời trước (bên ${side})`, 'cụ tổ');
    }

    if (dX === 0) { // Y là con cháu trực hệ của X
      const n = dY;
      const cside = isMale(pathY[dY - 1]) ? 'nội' : 'ngoại';
      if (n === 1) return T('child', yMale ? 'Con trai' : 'Con gái', 'con');
      if (n === 2) return T('grandchild', `Cháu ${cside} (${yMale ? 'trai' : 'gái'})`, 'cháu');
      if (n === 3) return T('great-grandchild', `Chắt ${cside}`, 'chắt');
      if (n === 4) return T('descendant', `Chút ${cside}`, 'chút');
      if (n === 5) return T('descendant', `Chít ${cside}`, 'chít');
      return T('descendant', `Hậu duệ đời thứ ${n}`, 'cháu');
    }

    if (dX === 1 && dY === 1) { // anh chị em ruột
      const x = get(xId), y = get(yId);
      let half = '';
      if (x.fatherId && y.fatherId && x.fatherId !== y.fatherId) half = ' (cùng mẹ khác cha)';
      if (x.motherId && y.motherId && x.motherId !== y.motherId) half = ' (cùng cha khác mẹ)';
      const c = older(yId, xId);
      if (c > 0) return T('sibling-older', (yMale ? 'Anh trai' : 'Chị gái') + half, yMale ? 'anh' : 'chị');
      if (c < 0) return T('sibling-younger', (yMale ? 'Em trai' : 'Em gái') + half, 'em');
      return T('sibling', (yMale ? 'Anh/em trai' : 'Chị/em gái') + half, yMale ? 'anh/em' : 'chị/em', 'Chưa rõ ai lớn hơn — hãy bổ sung ngày sinh hoặc "con thứ"');
    }

    const bX = pathX[dX - 1], bY = pathY[dY - 1]; // con của tổ tiên chung trên mỗi nhánh

    if (dX === dY) { // anh chị em họ — vai theo nhánh
      let c = older(bY, bX), note = '';
      if (c === 0) { c = older(yId, xId); note = 'Không rõ thứ bậc nhánh, tạm tính theo tuổi'; }
      else if (older(yId, xId) !== 0 && older(yId, xId) !== c) note = 'Vai vế tính theo nhánh (con nhà bác là anh/chị dù ít tuổi hơn)';
      const lvl = dX === 2 ? ' (chung ông bà)' : dX === 3 ? ' (chung cụ)' : dX === 4 ? ' (chung kỵ)' : ` (chung tổ ${dX} đời)`;
      if (c > 0) return T('cousin-older', `${yMale ? 'Anh' : 'Chị'} họ ${side}${lvl}`, yMale ? 'anh' : 'chị', note);
      if (c < 0) return T('cousin-younger', `Em họ ${side}${lvl}`, 'em', note);
      return T('cousin', `Anh chị em họ ${side}`, yMale ? 'anh/em' : 'chị/em', 'Chưa rõ thứ bậc');
    }

    if (dX > dY) { // Y ở vai trên
      const g = dX - dY;
      const anc = pathX[g]; // tổ tiên của X cùng thế hệ với Y
      let c = dY === 1 ? older(yId, anc) : older(bY, bX);
      if (c === 0 && dY > 1) c = older(yId, anc);
      const ancMale = isMale(anc);
      let word, key;
      if (ancMale) {
        if (c > 0) { word = 'bác'; key = 'bac'; }
        else if (c < 0) { word = yMale ? 'chú' : 'cô'; key = yMale ? 'chu' : 'co'; }
        else { word = yMale ? 'bác/chú' : 'bác/cô'; key = yMale ? 'chu' : 'co'; }
      } else { word = yMale ? 'cậu' : 'dì'; key = yMale ? 'cau' : 'di'; }
      const rel = yMale ? 'anh' : 'chị';
      if (g === 1) {
        const desc = dY === 1
          ? `(${c > 0 ? rel : c < 0 ? 'em' : 'anh/chị/em'} của ${ancMale ? 'bố' : 'mẹ'})`
          : `(${ancMale ? 'bên nội' : 'bên ngoại'})`;
        const label = word.charAt(0).toUpperCase() + word.slice(1) + (dY === 1 ? ' ruột ' : ho + ' ') + desc;
        return T(key, label, word.split('/')[0]);
      }
      if (g === 2) {
        const label = `${yMale ? 'Ông' : 'Bà'} ${word}${ho} (bên ${side})`;
        return T('grand-' + key, label, yMale ? 'ông' : 'bà');
      }
      if (g === 3) return T('great-' + key, `${yMale ? 'Cụ ông' : 'Cụ bà'}${ho} (anh em của cụ, bên ${side})`, 'cụ');
      return T('ancestor-collateral', `Bậc tiền bối ${g} đời${ho}`, 'cụ');
    }

    // dY > dX : Y ở vai dưới
    const g = dY - dX;
    const ancY = pathY[g]; // tổ tiên của Y cùng thế hệ với X
    const via = dX === 1 ? (() => {
      const c = older(ancY, xId);
      return `con của ${c > 0 ? (isMale(ancY) ? 'anh trai' : 'chị gái') : c < 0 ? (isMale(ancY) ? 'em trai' : 'em gái') : 'anh chị em'}`;
    })() : 'cháu trong họ';
    const inv = bloodTerm(yId, xId, blood(yId, xId)).call; // Y gọi X là gì
    if (g === 1) return T('nephew', `Cháu${ho} ${yMale ? 'trai' : 'gái'} (${dX === 1 ? via : 'gọi bằng ' + inv})`, 'cháu');
    if (g === 2) return T('grandnephew', `Cháu${ho} ${yMale ? 'trai' : 'gái'} (gọi bằng ${inv})`, 'cháu');
    if (g === 3) return T('greatgrandnephew', `Chắt${ho}`, 'chắt');
    return T('descendant-collateral', `Hậu duệ${ho} ${g} đời`, 'cháu');
  }

  /** Đổi từ xưng hô sang giới tính của người kia (vợ/chồng của người thân) */
  function swapCall(call, male) {
    const toM = { 'bà': 'ông', 'cô': 'chú', 'dì': 'dượng', 'chị': 'anh', 'thím': 'chú', 'mợ': 'cậu', 'mẹ': 'bố', 'chị/em': 'anh/em', 'bác/cô': 'bác' };
    const toF = { 'ông': 'bà', 'chú': 'thím', 'cậu': 'mợ', 'anh': 'chị', 'bố': 'mẹ', 'anh/em': 'chị/em', 'dượng': 'dì', 'bác/chú': 'bác' };
    return (male ? toM : toF)[call] || call;
  }

  /** Y là vợ/chồng của người thân T của X, biết t = (T là gì của X) */
  function inLaw(t, yId) {
    const yMale = isMale(yId);
    const m = {
      'father': yMale ? null : T('step-mother', 'Mẹ kế (vợ của bố)', 'mẹ'),
      'mother': yMale ? T('step-father', 'Bố dượng (chồng của mẹ)', 'bố') : null,
      'grandparent': T('grandparent-inlaw', `${yMale ? 'Ông' : 'Bà'} (${yMale ? 'chồng' : 'vợ'} của ${t.label.toLowerCase()})`, yMale ? 'ông' : 'bà'),
      'child': T('child-inlaw', yMale ? 'Con rể' : 'Con dâu', 'con'),
      'grandchild': T('grandchild-inlaw', yMale ? 'Cháu rể' : 'Cháu dâu', 'cháu'),
      'great-grandchild': T('ggchild-inlaw', yMale ? 'Chắt rể' : 'Chắt dâu', 'chắt'),
      'sibling-older': T('sibling-inlaw', yMale ? 'Anh rể' : 'Chị dâu', yMale ? 'anh' : 'chị'),
      'sibling-younger': T('sibling-inlaw', yMale ? 'Em rể' : 'Em dâu', 'em'),
      'sibling': T('sibling-inlaw', yMale ? 'Anh/em rể' : 'Chị/em dâu', yMale ? 'anh/em' : 'chị/em'),
      'cousin-older': T('cousin-inlaw', yMale ? 'Anh rể họ' : 'Chị dâu họ', yMale ? 'anh' : 'chị'),
      'cousin-younger': T('cousin-inlaw', yMale ? 'Em rể họ' : 'Em dâu họ', 'em'),
      'cousin': T('cousin-inlaw', yMale ? 'Anh/em rể họ' : 'Chị/em dâu họ', yMale ? 'anh/em' : 'chị/em'),
      'bac': T('bac-inlaw', yMale ? 'Bác trai (chồng của bác)' : 'Bác gái (vợ của bác)', 'bác'),
      'chu': T('chu-inlaw', 'Thím (vợ của chú)', 'thím'),
      'co': T('co-inlaw', 'Chú (dượng — chồng của cô)', 'chú'),
      'cau': T('cau-inlaw', 'Mợ (vợ của cậu)', 'mợ'),
      'di': T('di-inlaw', 'Dượng (chồng của dì)', 'dượng'),
      'nephew': T('nephew-inlaw', yMale ? 'Cháu rể' : 'Cháu dâu', 'cháu'),
      'grandnephew': T('nephew-inlaw', yMale ? 'Cháu rể' : 'Cháu dâu', 'cháu')
    };
    const r = m[t.key];
    if (r) return r;
    return T('spouse-of', `${yMale ? 'Chồng' : 'Vợ'} của ${t.label.charAt(0).toLowerCase() + t.label.slice(1)}`, swapCall(t.call, yMale));
  }

  /** Y là người thân (huyết thống) của S — vợ/chồng của X. t = (Y là gì của S) */
  function viaSpouse(xId, t) {
    const sw = isMale(xId) ? 'vợ' : 'chồng'; // X là nam → S là vợ
    const k = t.key;
    if (k === 'father') return T('parent-inlaw', `Bố ${sw}`, 'bố');
    if (k === 'mother') return T('parent-inlaw', `Mẹ ${sw}`, 'mẹ');
    if (k === 'grandparent') return T('gp-inlaw', `${t.label} của ${sw}`, t.call);
    if (k === 'sibling-older') return T('sib-of-spouse', `${t.call === 'anh' ? 'Anh' : 'Chị'} ${sw}`, t.call);
    if (k === 'sibling-younger') return T('sib-of-spouse', `Em ${sw}`, sw === 'chồng' ? 'em' : 'em');
    if (k === 'sibling') return T('sib-of-spouse', `Anh chị em ${sw}`, t.call);
    if (k === 'child') return T('step-child', `Con riêng của ${sw}`, 'con');
    return T('spouse-relative', `${t.label.replace(/\s*\(.*\)\s*$/, '')} bên ${sw}`, t.call);
  }

  function chainFromBlood(info) {
    const ids = [...info.pathX, ...info.pathY.slice(0, -1).reverse()];
    return ids;
  }

  /** Xưng hô theo tuổi khi không có quan hệ họ hàng */
  function byAge(aId, bId) {
    const a = get(aId), b = get(bId);
    const ya = yearOf(a), yb = yearOf(b);
    const bMale = isMale(bId);
    if (!ya || !yb) return T('village', 'Người cùng làng', bMale ? 'anh/chú' : 'chị/cô');
    const diff = ya - yb; // >0: B lớn tuổi hơn
    if (diff >= 40) return T('village', `Người cùng làng (hơn ${diff} tuổi)`, bMale ? 'ông' : 'bà');
    if (diff >= 18) return T('village', `Người cùng làng (hơn ${diff} tuổi)`, bMale ? 'bác/chú' : 'bác/cô');
    if (diff >= 1) return T('village', `Người cùng làng (hơn ${diff} tuổi)`, bMale ? 'anh' : 'chị');
    if (diff === 0) return T('village', 'Người cùng làng (bằng tuổi)', 'bạn');
    if (diff > -18) return T('village', `Người cùng làng (kém ${-diff} tuổi)`, 'em');
    return T('village', `Người cùng làng (kém ${-diff} tuổi)`, 'cháu');
  }

  /**
   * Quan hệ đầy đủ giữa A và B.
   * bOfA: B là gì của A (A gọi B là bOfA.call)
   * aOfB: A là gì của B (B gọi A là aOfB.call)
   */
  function relation(aId, bId) {
    if (!get(aId) || !get(bId)) return null;
    if (aId === bId) return { kind: 'self', bOfA: T('self', 'Chính mình', 'tôi'), aOfB: T('self', 'Chính mình', 'tôi'), chain: [aId] };

    const bl = blood(aId, bId);
    if (bl) {
      const rev = blood(bId, aId);
      return { kind: 'blood', lca: bl.lca, dA: bl.dX, dB: bl.dY, bOfA: bloodTerm(aId, bId, bl), aOfB: bloodTerm(bId, aId, rev), chain: chainFromBlood(bl) };
    }

    if (spouses(aId).includes(bId)) {
      return { kind: 'spouse', bOfA: T('spouse', isMale(bId) ? 'Chồng' : 'Vợ', isMale(bId) ? 'anh/mình' : 'em/mình'),
        aOfB: T('spouse', isMale(aId) ? 'Chồng' : 'Vợ', isMale(aId) ? 'anh/mình' : 'em/mình'), chain: [aId, bId] };
    }

    // Thông gia: con của A lấy con của B
    for (const c of children(aId)) for (const s of spouses(c)) {
      if (parents(s).includes(bId)) {
        return { kind: 'affinal', bOfA: T('thong-gia', `Thông gia (${isMale(bId) ? 'ông' : 'bà'} sui)`, isMale(bId) ? 'anh/ông' : 'chị/bà'),
          aOfB: T('thong-gia', `Thông gia (${isMale(aId) ? 'ông' : 'bà'} sui)`, isMale(aId) ? 'anh/ông' : 'chị/bà'), chain: [aId, c, s, bId] };
      }
    }

    // B là người thân của vợ/chồng A
    for (const s of spouses(aId)) {
      const bl2 = blood(s, bId);
      if (bl2) {
        const tSB = bloodTerm(s, bId, bl2);           // B là gì của S
        const tBS = bloodTerm(bId, s, blood(bId, s)); // S là gì của B
        return { kind: 'affinal', bOfA: viaSpouse(aId, tSB), aOfB: inLaw(tBS, aId), chain: [aId, ...chainFromBlood(bl2)] };
      }
    }
    // B là vợ/chồng của người thân A
    for (const t of spouses(bId)) {
      const bl2 = blood(aId, t);
      if (bl2) {
        const tAT = bloodTerm(aId, t, bl2);           // T là gì của A
        const tTA = bloodTerm(t, aId, blood(t, aId)); // A là gì của T
        return { kind: 'affinal', bOfA: inLaw(tAT, bId), aOfB: viaSpouse(bId, tTA), chain: [...chainFromBlood(bl2), bId] };
      }
    }
    // Vợ/chồng của hai người có họ hàng (anh em cột chèo, chị em dâu...)
    for (const s of spouses(aId)) for (const t of spouses(bId)) {
      const bl3 = blood(s, t);
      if (!bl3) continue;
      const tST = bloodTerm(s, t, bl3);
      const chain = [aId, ...chainFromBlood(bl3), bId];
      const sib = ['sibling-older', 'sibling-younger', 'sibling'].includes(tST.key);
      if (sib && isMale(aId) && isMale(bId)) {
        const c = older(t, s);
        return { kind: 'affinal', bOfA: T('cot-cheo', 'Anh em cột chèo (hai người lấy hai chị em)', c > 0 ? 'anh' : c < 0 ? 'em' : 'anh/em'),
          aOfB: T('cot-cheo', 'Anh em cột chèo (hai người lấy hai chị em)', c > 0 ? 'em' : c < 0 ? 'anh' : 'anh/em'), chain };
      }
      if (sib && !isMale(aId) && !isMale(bId)) {
        const c = older(t, s);
        return { kind: 'affinal', bOfA: T('chi-em-dau', 'Chị em dâu (hai người lấy hai anh em)', c > 0 ? 'chị' : c < 0 ? 'em' : 'chị/em'),
          aOfB: T('chi-em-dau', 'Chị em dâu (hai người lấy hai anh em)', c > 0 ? 'em' : c < 0 ? 'chị' : 'chị/em'), chain };
      }
      const sw = isMale(aId) ? 'vợ' : 'chồng';
      const bw = isMale(bId) ? 'vợ' : 'chồng';
      return { kind: 'affinal',
        bOfA: T('far-affinal', `${isMale(bId) ? 'Chồng' : 'Vợ'} của ${tST.label.toLowerCase()} của ${sw}`, swapCall(tST.call, isMale(bId))),
        aOfB: T('far-affinal', `${isMale(aId) ? 'Chồng' : 'Vợ'} của ${bloodTerm(t, s, blood(t, s)).label.toLowerCase()} của ${bw}`, swapCall(bloodTerm(t, s, blood(t, s)).call, isMale(aId))),
        chain };
    }

    return { kind: 'none', bOfA: byAge(aId, bId), aOfB: byAge(bId, aId), chain: [] };
  }

  /** Thế hệ (đời) của mỗi người, tính từ thủy tổ = đời 1 */
  function generations(persons) {
    const gen = new Map();
    const visit = (id, stack = new Set()) => {
      if (gen.has(id)) return gen.get(id);
      if (stack.has(id)) return 1;
      stack.add(id);
      const ps = parents(id);
      let g;
      if (ps.length) g = Math.max(...ps.map(p => visit(p, stack))) + 1;
      else {
        // người lấy vào họ: cùng đời với vợ/chồng có cha mẹ trong gia phả
        const sp = spouses(id).find(s => parents(s).length);
        g = sp ? null : 1;
      }
      stack.delete(id);
      if (g != null) gen.set(id, g);
      return g == null ? 1 : g;
    };
    for (const p of persons) visit(p.id);
    for (const p of persons) if (!gen.has(p.id)) {
      const sp = spouses(p.id).find(s => gen.has(s));
      gen.set(p.id, sp ? gen.get(sp) : 1);
    }
    return gen;
  }

  return { init, get, age, yearOf, isDead, isMale, older, parents, children, spouses, ancestors, blood, relation, generations };
})();
