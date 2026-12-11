/*
 * Dựng cây gia phả từ trên xuống (SVG). Dùng chung cho màn hình và bản in.
 * Mỗi "đơn vị" = một người trong họ + vợ/chồng; con cái nằm dưới đơn vị đó.
 */
const Tree = (() => {
  const W = 176, H = 78, SP_GAP = 14, SIB_GAP = 28, LEVEL = 150, ROOT_GAP = 70;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function sortByAge(ids) {
    return ids.slice().sort((a, b) => {
      const c = Kin.older(a, b);
      if (c) return -c;
      const pa = Kin.get(a), pb = Kin.get(b);
      return (pa.ngaySinh || '9999').localeCompare(pb.ngaySinh || '9999') || pa.hoTen.localeCompare(pb.hoTen);
    });
  }

  /** Thủy tổ của các nhánh (người không có cha mẹ và không phải người lấy vào họ) */
  function findRoots(persons) {
    const roots = [];
    const used = new Set();
    for (const id of sortByAge(persons.map(p => p.id))) {
      if (used.has(id) || Kin.parents(id).length) continue;
      const sps = Kin.spouses(id);
      if (sps.some(s => Kin.parents(s).length)) continue; // lấy vào họ
      if (!Kin.isMale(id) && sps.some(s => Kin.isMale(s) && !Kin.parents(s).length)) continue; // chồng làm gốc
      roots.push(id);
      used.add(id);
      sps.forEach(s => used.add(s));
    }
    return roots;
  }

  /*
   * Dòng họ = mã của THỦY TỔ (tổ tiên trên cùng theo đường cha), không phải tên họ:
   * hai dòng cùng họ Nguyễn mà không chung tổ tiên là hai dòng họ khác nhau.
   * clanMerge[idThủyTổ] = mã dòng chính, khi quản trị xác nhận hai dòng là hai chi của cùng một họ.
   */
  let clanMerge = {};
  let clanDisplay = k => surnameOf(k);
  function setClanMeta({ merge, display } = {}) { clanMerge = merge || {}; if (display) clanDisplay = display; }
  function topOf(id) {
    let cur = Kin.get(id), guard = 0;
    while (cur && cur.fatherId && Kin.get(cur.fatherId) && guard++ < 60) cur = Kin.get(cur.fatherId);
    return cur;
  }
  function clanOf(id) {
    const t = topOf(id);
    if (!t) return '';
    let k = t.id, g = 0;
    while (clanMerge[k] && clanMerge[k] !== k && Kin.get(clanMerge[k]) && g++ < 20) k = clanMerge[k];
    return k;
  }
  /** Tên họ (chữ) của một người hoặc của dòng họ có mã là id thủy tổ */
  function surnameOf(id) {
    const p = Kin.get(id);
    const w = p ? p.hoTen.trim().split(/\s+/)[0] || '' : '';
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }

  /**
   * Con cái hiển thị dưới một người trên cây — theo dòng cha:
   * con của người phụ nữ mà người cha có dòng họ riêng trong gia phả sẽ nằm ở cây họ cha.
   */
  function kidsOf(id) {
    const set = new Set();
    const consider = c => {
      const cp = Kin.get(c);
      if (cp.fatherId && cp.fatherId !== id && Kin.get(cp.fatherId) && Kin.parents(cp.fatherId).length) return;
      set.add(c);
    };
    Kin.children(id).forEach(consider);
    for (const s of Kin.spouses(id)) {
      for (const c of Kin.children(s)) {
        const cp = Kin.get(c);
        const other = cp.fatherId === s ? cp.motherId : cp.fatherId;
        if (!other || other === id || !Kin.get(other)) consider(c);
      }
    }
    return sortByAge([...set]);
  }

  /**
   * Dòng chính (dòng đích tôn): từ thủy tổ của mỗi dòng họ, nối con trai trưởng qua từng đời.
   * Con trai trưởng = con trai ruột lớn nhất (theo "con thứ", rồi ngày / năm sinh).
   */
  function mainLineOf(persons) {
    const set = new Set();
    for (const r of findRoots(persons)) {
      if (clanOf(r) !== r) continue; // chi đã gộp vào dòng khác
      let cur = r, g = 0;
      while (cur && g++ < 80) {
        set.add(cur);
        cur = kidsOf(cur).find(c => Kin.get(c).fatherId === cur && Kin.isMale(c));
      }
    }
    return set;
  }

  /**
   * opts: { roots?, allow?(id)->bool, maxDepth?, highlight?:Set }
   */
  function build(persons, opts = {}) {
    const placed = new Set();
    const mainLine = mainLineOf(persons);
    const allow = opts.allow || (() => true);
    const maxDepth = opts.maxDepth || 99;

    function makeUnit(id, depth) {
      const ref = placed.has(id);
      placed.add(id);
      const spouses = Kin.spouses(id).filter(s => !opts.spouseFilter || opts.spouseFilter(s));
      // người lấy vào họ (không có cha mẹ trong gia phả) chỉ hiện cạnh vợ/chồng
      spouses.forEach(s => { if (!Kin.parents(s).length) placed.add(s); });
      const u = { id, depth, spouses, ref, children: [] };
      if (!ref && depth + 1 < maxDepth) {
        const kids = kidsOf(id);
        // người trên đường quan hệ luôn được vẽ, kể cả con theo họ cha khác
        if (opts.force) for (const c of Kin.children(id)) if (opts.force.has(c) && !kids.includes(c) && !placed.has(c)) kids.push(c);
        for (const c of kids) if (allow(c)) u.children.push(makeUnit(c, depth + 1));
      }
      const n = 1 + spouses.length;
      u.boxW = n * W + (n - 1) * SP_GAP;
      const kidsW = u.children.reduce((s, c) => s + c.w, 0) + Math.max(0, u.children.length - 1) * SIB_GAP;
      u.w = Math.max(u.boxW, kidsW);
      u.kidsW = kidsW;
      return u;
    }

    const roots = (opts.roots || findRoots(persons)).map(r => makeUnit(r, 0));
    let x = 0;
    const nodes = [], links = [], couples = [];
    let maxDepthSeen = 0;

    function place(u, left) {
      maxDepthSeen = Math.max(maxDepthSeen, u.depth);
      const y = u.depth * LEVEL;
      const boxX = left + (u.w - u.boxW) / 2;
      u.cx = boxX + W / 2;
      nodes.push({ id: u.id, x: boxX, y, main: true, ref: u.ref, depth: u.depth, chinh: !u.ref && mainLine.has(u.id) });
      u.spouses.forEach((s, i) => {
        const sx = boxX + (i + 1) * (W + SP_GAP);
        const other = Kin.parents(s).length ? clanOf(s) : '';
        nodes.push({ id: s, x: sx, y, main: false, depth: u.depth, other });
        couples.push({ x1: boxX + W + i * (W + SP_GAP), x2: sx, y: y + H / 2 });
      });
      const originX = u.spouses.length ? boxX + W + SP_GAP / 2 : boxX + W / 2;
      let cl = left + (u.w - u.kidsW) / 2;
      const childXs = [];
      for (const c of u.children) {
        place(c, cl);
        childXs.push({ x: c.cx, id: c.id });
        cl += c.w + SIB_GAP;
      }
      if (childXs.length) links.push({ ox: originX, oy: y + H, ys: y + H + (LEVEL - H) / 2, ty: y + LEVEL, kids: childXs, parent: u.id });
    }
    for (const r of roots) { place(r, x); x += r.w + ROOT_GAP; }
    const width = Math.max(W, x - ROOT_GAP);
    const height = maxDepthSeen * LEVEL + H;
    return { nodes, links, couples, width, height, levels: maxDepthSeen + 1, roots, mainLine };
  }

  function lifeText(p) {
    const by = Kin.yearOf(p);
    const dy = p.ngayMat ? p.ngayMat.slice(0, 4) : '';
    const a = Kin.age(p);
    if (dy) return `${by || '?'} – ${dy}${a != null ? ` · thọ ${a}` : ''}`;
    if (by) return `${by} · ${a} tuổi`;
    return 'Chưa rõ năm sinh';
  }

  function fitName(name, max = 20) { return name.length > max + 2 ? name.slice(0, max) + '…' : name; }

  /** Thẻ một người. theme: 'screen' | 'print' */
  function card(n, opts, theme) {
    const p = Kin.get(n.id);
    if (!p) return '';
    const male = p.gioiTinh === 'nam';
    const dead = !!p.ngayMat;
    const hl = opts.highlight && opts.highlight.has(n.id);
    const sel = opts.selected === n.id;
    const cls = ['card', male ? 'male' : 'female', dead ? 'dead' : '', hl ? 'hl' : '', sel ? 'sel' : '', n.ref ? 'ref' : '', n.main ? '' : 'spouse', n.chinh ? 'chinh' : ''].join(' ');
    const title = opts.titles ? opts.titles(n.id) : '';
    const nameSize = p.hoTen.length > 19 ? 12.5 : 14;
    let s = `<g class="${cls}" data-id="${esc(n.id)}" transform="translate(${n.x},${n.y})">`;
    if (theme === 'print') {
      s += `<rect class="c-bg" width="${W}" height="${H}" rx="6"/>`;
      s += `<rect class="c-inner" x="4" y="4" width="${W - 8}" height="${H - 8}" rx="4"/>`;
    } else {
      s += `<rect class="c-bg" width="${W}" height="${H}" rx="10"/>`;
      s += `<rect class="c-bar" width="6" height="${H}" rx="3"/>`;
    }
    s += `<text class="c-name" x="${W / 2}" y="24" text-anchor="middle" font-size="${nameSize}">${esc(fitName(p.hoTen))}</text>`;
    s += `<text class="c-life" x="${W / 2}" y="42" text-anchor="middle">${esc(lifeText(p))}</text>`;
    if (title) s += `<text class="c-title" x="${W / 2}" y="62" text-anchor="middle">${esc(fitName(title, 24))}</text>`;
    else if (p.laChuHo) s += `<text class="c-title" x="${W / 2}" y="62" text-anchor="middle">★ Chủ hộ</text>`;
    if (p.laChuHo && title) s += `<text class="c-star" x="${W - 12}" y="16" text-anchor="middle">★</text>`;
    if (n.ref) s += `<text class="c-ref" x="${W - 8}" y="${H - 6}" text-anchor="end">↗ xem nhánh khác</text>`;
    else if (n.other) s += `<text class="c-ref" x="${W - 8}" y="${H - 6}" text-anchor="end">↗ thuộc ${esc(clanDisplay(n.other))}</text>`;
    if (dead && theme !== 'print') s += `<text class="c-dead" x="12" y="16">✿</text>`;
    if (n.chinh) {
      // nhãn dòng chính phía trên thẻ
      const lbl = p.fatherId && Kin.get(p.fatherId) ? 'ĐÍCH TÔN' : 'THỦY TỔ';
      s += `<g class="c-badge"><rect x="${W / 2 - 38}" y="-9" width="76" height="17" rx="8.5"/><text x="${W / 2}" y="3.5" text-anchor="middle">${lbl}</text></g>`;
    }
    s += '</g>';
    return s;
  }

  function linksSvg(layout, opts) {
    let s = '';
    for (const l of layout.links) {
      const hlParent = opts.highlight && opts.highlight.has(l.parent);
      s += `<path class="link" d="M${l.ox},${l.oy} V${l.ys}"/>`;
      const xs = l.kids.map(k => k.x);
      const minX = Math.min(l.ox, ...xs), maxX = Math.max(l.ox, ...xs);
      s += `<path class="link" d="M${minX},${l.ys} H${maxX}"/>`;
      for (const k of l.kids) {
        const hl = hlParent && opts.highlight.has(k.id);
        const chinh = !hl && layout.mainLine && layout.mainLine.has(l.parent) && layout.mainLine.has(k.id);
        s += `<path class="link${hl ? ' hl' : chinh ? ' chinh' : ''}" d="M${k.x},${l.ys} V${l.ty}"/>`;
        if (hl) s += `<path class="link hl" d="M${l.ox},${l.oy} V${l.ys} H${k.x}"/>`;
        else if (chinh) s += `<path class="link chinh" d="M${l.ox},${l.oy} V${l.ys} H${k.x}"/>`;
      }
    }
    for (const c of layout.couples) {
      s += `<path class="couple" d="M${c.x1},${c.y} H${c.x2}"/>`;
      s += `<text class="couple-icon" x="${(c.x1 + c.x2) / 2}" y="${c.y - 4}" text-anchor="middle">♥</text>`;
    }
    return s;
  }

  /**
   * Hai họ cưới nhau: một người vừa đứng trong cây họ mình (con của bố mẹ),
   * vừa đứng cạnh vợ / chồng ở cây họ kia. Khi cả hai chỗ cùng hiện trên màn hình,
   * nối hai chỗ bằng đường đứt nét để thấy đó là cùng một người. (Chỉ trên màn hình, bản in không vẽ.)
   */
  function crossLinksSvg(layout) {
    const home = new Map();
    for (const n of layout.nodes) if (n.main && !n.ref) home.set(n.id, n);
    let s = '';
    for (const n of layout.nodes) {
      if (n.main || !n.other) continue;
      const h = home.get(n.id);
      if (!h) continue;
      const x1 = n.x + W / 2, y1 = n.y + H, x2 = h.x + W / 2, y2 = h.y + H;
      const dip = Math.max(y1, y2) + 46;
      s += `<path class="xlink" data-a="${esc(n.id)}" d="M${x1},${y1} C${x1},${dip} ${x2},${dip} ${x2},${y2}"/>`;
    }
    return s;
  }

  /** SVG cho màn hình (khung nhìn được điều khiển bởi app) */
  function renderScreen(layout, opts) {
    let s = crossLinksSvg(layout) + linksSvg(layout, opts);
    for (const n of layout.nodes) s += card(n, opts, 'screen');
    return s;
  }

  // ------------------------------------------------------------ bản in
  function ornamentCorner(x, y, sx, sy) {
    // họa tiết góc kiểu hồi văn
    return `<g transform="translate(${x},${y}) scale(${sx},${sy})" class="orn">
      <path d="M0,0 h70 v10 h-60 v60 h-10 z"/>
      <path d="M18,18 h36 v8 h-28 v28 h-8 z"/>
      <rect x="32" y="32" width="10" height="10"/>
    </g>`;
  }

  function printSheet(persons, layout, opts) {
    const margin = 110, header = 250, footer = 160, genCol = 90;
    const contentW = layout.width + genCol;
    const width = Math.max(contentW + margin * 2, 1100);
    const height = header + layout.height + footer + margin;
    const offX = (width - contentW) / 2 + genCol;
    const offY = header + 20;
    const st = opts.settings || {};
    const title = (opts.title || st.tenLang || '').toUpperCase();
    const today = new Date();
    const dateStr = `ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;

    let s = `<svg xmlns="http://www.w3.org/2000/svg" class="print-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
    <defs>
      <radialGradient id="paper" cx="50%" cy="45%" r="75%">
        <stop offset="0%" stop-color="#fffaf0"/><stop offset="70%" stop-color="#f7ead0"/><stop offset="100%" stop-color="#ecd7ae"/>
      </radialGradient>
      <linearGradient id="gold" x1="0" x2="1"><stop offset="0" stop-color="#b8860b"/><stop offset=".5" stop-color="#f3d27a"/><stop offset="1" stop-color="#b8860b"/></linearGradient>
      <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="1" fill="#c9a227" opacity=".18"/></pattern>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#paper)"/>
    <rect width="${width}" height="${height}" fill="url(#dots)"/>
    <rect class="frame-outer" x="22" y="22" width="${width - 44}" height="${height - 44}"/>
    <rect class="frame-gold" x="36" y="36" width="${width - 72}" height="${height - 72}"/>
    <rect class="frame-inner" x="44" y="44" width="${width - 88}" height="${height - 88}"/>
    ${ornamentCorner(50, 50, 1, 1)}${ornamentCorner(width - 50, 50, -1, 1)}${ornamentCorner(50, height - 50, 1, -1)}${ornamentCorner(width - 50, height - 50, -1, -1)}
    ${opts.han ? `<text class="p-han" x="${width / 2}" y="82" text-anchor="middle">${esc(opts.han)}族家譜</text>` : ''}
    <text class="p-village" x="${width / 2}" y="${opts.han ? 112 : 98}" text-anchor="middle">${esc((opts.title ? st.tenLang || '' : 'Các dòng họ').toUpperCase())}</text>
    <text class="p-title" x="${width / 2}" y="${opts.han ? 178 : 158}" text-anchor="middle">GIA PHẢ ${esc(title)}</text>
    <g transform="translate(${width / 2},${opts.han ? 200 : 180})" class="divider">
      <path d="M-260,0 H-22 M22,0 H260"/><rect x="-9" y="-9" width="18" height="18" transform="rotate(45)"/>
      <circle cx="-270" cy="0" r="4"/><circle cx="270" cy="0" r="4"/>
    </g>
    <text class="p-sub" x="${width / 2}" y="${opts.han ? 232 : 212}" text-anchor="middle">${esc(opts.subtitle || '')}</text>`;

    // dải thế hệ
    const baseGen = opts.baseGen || 1;
    for (let i = 0; i < layout.levels; i++) {
      const y = offY + i * LEVEL - 18;
      if (i % 2 === 0) s += `<rect class="gen-band" x="60" y="${y}" width="${width - 120}" height="${LEVEL - 18}"/>`;
      s += `<g transform="translate(${offX - genCol + 6},${offY + i * LEVEL})"><rect class="gen-tag" width="64" height="${H}" rx="4"/>
        <text class="gen-tag-t" x="32" y="30" text-anchor="middle">ĐỜI</text><text class="gen-tag-n" x="32" y="60" text-anchor="middle">${baseGen + i}</text></g>`;
    }

    s += `<g transform="translate(${offX},${offY})">${linksSvg(layout, opts)}`;
    for (const n of layout.nodes) s += card(n, opts, 'print');
    s += '</g>';

    // chân trang
    const fy = height - footer + 10;
    s += `<g class="legend" transform="translate(150,${fy + 40})">
      <rect class="lg-m" width="22" height="14" rx="3"/><text x="30" y="12">Nam</text>
      <rect class="lg-f" x="80" width="22" height="14" rx="3"/><text x="110" y="12">Nữ</text>
      ${opts.highlight && opts.highlight.size ? '<rect class="lg-h" x="160" width="22" height="14" rx="3"/><text x="190" y="12">Đường quan hệ</text>' : layout.mainLine && layout.nodes.some(n => n.chinh) ? '<rect class="lg-c" x="160" width="22" height="14" rx="3"/><text x="190" y="12">Dòng chính (đích tôn)</text>' : ''}
      <text x="0" y="40" class="lg-note">♥ vợ chồng · năm sinh – năm mất · số người: ${layout.nodes.length}</text>
    </g>
    <text class="p-date" x="${width - 270}" y="${fy + 62}" text-anchor="end">${esc(st.tenLang || '')}, ${dateStr}</text>
    <g transform="translate(${width - 200},${fy + 50}) rotate(-6)" class="seal">
      <rect x="-42" y="-42" width="84" height="84" rx="6"/><rect class="seal-in" x="-36" y="-36" width="72" height="72" rx="4"/>
      <text y="-6" text-anchor="middle">GIA</text><text y="24" text-anchor="middle">PHẢ</text>
    </g>
    </svg>`;
    return s;
  }

  return { build, renderScreen, printSheet, findRoots, kidsOf, clanOf, surnameOf, setClanMeta, W, H, LEVEL, esc };
})();
