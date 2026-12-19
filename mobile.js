// 손님용 모바일 메뉴: menu.json(src/publish.js mobileData)을 읽어 위쪽 탭(전체 / 카테고리별)으로 보여 줌
// 편집 창 모바일 탭 미리보기(?preview=1, iframe)에서는 파일 대신 편집 창이 postMessage로 { data, base }를 보내 줌
(function () {
  var list = document.getElementById('list'), tabs = document.getElementById('tabs');
  var data = null, base = '', groups = {};
  var preview = /[?&]preview=1/.test(location.search);

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function $(id) { return document.getElementById(id); }
  // 가격 표기: 메뉴판과 같음 (src/look.js formatPrice)
  function price(p) {
    var fmt = data.look.price || 'won';
    if (fmt === 'short') return String(Math.round(p / 100) / 10);
    var n = p.toLocaleString('ko-KR');
    return fmt === 'symbol' ? '₩' + n : n + '원';
  }
  function plus(p) { return p ? ' +' + price(p) : ''; }

  // ── 주문 전 메모 ──
  // memo = { 줄 키: 개수 }. 줄 키 = 메뉴 키 + '|' + 고른 옵션 ("묶음id=선택지순번.순번,…", 옵션 없으면 빈 글)
  // 메뉴 키 = 카테고리 id + 줄바꿈 + 메뉴 이름 (메뉴엔 id가 없음). 이 휴대폰 localStorage에만, 가게마다 따로
  var memo = {}, memoKey = 'menu-memo';
  function loadMemo() {
    try { memo = JSON.parse(localStorage.getItem(memoKey)) || {}; } catch (e) { memo = {}; }
    Object.keys(memo).forEach(function (k) { if (k.indexOf('|') < 0) { memo[k + '|'] = memo[k]; delete memo[k]; } }); // 옵션 전 예전 메모
  }
  function saveMemo() { if (preview) return; try { localStorage.setItem(memoKey, JSON.stringify(memo)); } catch (e) { /* 개인 정보 보호 모드 등: 이번 화면에서만 */ } }
  function itemKey(c, i) { return (c.id || c.name) + '\n' + i.name; }
  function basePrice(i) { return typeof i.sale === 'number' && i.sale >= 0 && i.sale < i.price ? i.sale : i.price; }
  function optsOf(i) { return (i.opts || []).map(function (id) { return groups[id]; }).filter(Boolean); }
  // 고른 옵션 sel = { 묶음 id: [선택지 순번] } ↔ 글
  function selText(sel) { return Object.keys(sel).filter(function (id) { return sel[id].length; }).map(function (id) { return id + '=' + sel[id].join('.'); }).join(','); }
  function parseSel(t) {
    var sel = {};
    (t ? t.split(',') : []).forEach(function (p) { var kv = p.split('='); sel[kv[0]] = kv[1].split('.').map(Number); });
    return sel;
  }
  // 메모한 줄 [{ key, c, i, n, label, unit }] (메뉴판 순서). 지금 메뉴·옵션에 없는 것은 빠짐
  function memoLines() {
    var out = [];
    data.categories.forEach(function (c) {
      c.items.forEach(function (i) {
        if (i.line) return;
        var prefix = itemKey(c, i) + '|';
        Object.keys(memo).forEach(function (key) {
          if (key.indexOf(prefix) !== 0 || !(memo[key] > 0)) return;
          var sel = parseSel(key.slice(prefix.length)), names = [], extra = 0, ok = true;
          Object.keys(sel).forEach(function (id) {
            var g = groups[id];
            if (!g || (i.opts || []).indexOf(id) < 0) { ok = false; return; }
            sel[id].forEach(function (k) { var ch = g.choices[k]; if (!ch) ok = false; else { names.push(ch.name); extra += ch.price; } });
          });
          if (ok) out.push({ key: key, c: c, i: i, n: memo[key], label: names.join('·'), unit: basePrice(i) + extra });
        });
      });
    });
    return out;
  }
  function addMemo(key, d) {
    var n = (memo[key] || 0) + d;
    if (n > 0) memo[key] = Math.min(99, n); else delete memo[key];
    saveMemo();
    paintMemo();
  }
  function counter(c, i) {
    var box = el('div', 'count' + (optsOf(i).length ? ' opts' : '')), minus = el('button', 'minus', '−'), num = el('span', 'num'), add = el('button', 'plus', '+');
    minus.type = add.type = 'button';
    minus.setAttribute('aria-label', i.name + ' 하나 빼기');
    add.setAttribute('aria-label', i.name + (optsOf(i).length ? ' 옵션 고르기' : ' 하나 더하기'));
    minus.onclick = function () { addMemo(itemKey(c, i) + '|', -1); };
    add.onclick = function () { if (optsOf(i).length) openPicker(c, i); else addMemo(itemKey(c, i) + '|', 1); };
    box.dataset.key = itemKey(c, i);
    box.append(minus, num, add);
    return box;
  }
  // 메뉴 줄의 숫자·아래 막대·메모 목록을 memo에 맞춤
  function paintMemo() {
    if (!data || data.mobile.memoOff) return;
    var lines = memoLines(), per = {}, cups = 0, sum = 0;
    lines.forEach(function (l) { var k = itemKey(l.c, l.i); per[k] = (per[k] || 0) + l.n; cups += l.n; sum += l.n * l.unit; });
    [].forEach.call(list.querySelectorAll('.count'), function (box) {
      var n = per[box.dataset.key] || 0;
      box.classList.toggle('on', n > 0);
      box.querySelector('.num').textContent = n > 0 ? String(n) : '';
    });
    $('memo-bar').hidden = !cups;
    $('memo-open').textContent = '주문 메모 ' + cups + '개 · ' + price(sum) + '  보기';
    var ul = $('memo-list');
    ul.textContent = '';
    lines.forEach(function (l) {
      var li = el('li'), name = el('div', 'name', l.i.name), ctl = el('div', 'count on');
      if (l.label) name.appendChild(el('small', null, l.label));
      var minus = el('button', 'minus', '−'), add = el('button', 'plus', '+');
      minus.type = add.type = 'button';
      minus.setAttribute('aria-label', l.i.name + ' 하나 빼기');
      add.setAttribute('aria-label', l.i.name + ' 하나 더하기');
      minus.onclick = function () { addMemo(l.key, -1); };
      add.onclick = function () { addMemo(l.key, 1); };
      ctl.append(minus, el('span', 'num', String(l.n)), add);
      li.append(name, ctl, el('span', 'sum', price(l.n * l.unit)));
      ul.appendChild(li);
    });
    if (!lines.length) ul.appendChild(el('li', 'empty', '메뉴 옆 + 를 눌러 적어 두세요'));
    $('memo-total').textContent = '모두 ' + cups + '개 · ' + price(sum);
    $('memo-share').hidden = !lines.length;
  }
  function memoText() {
    var lines = memoLines(), cups = 0, sum = 0;
    var rows = lines.map(function (l) { cups += l.n; sum += l.n * l.unit; return l.i.name + (l.label ? ' (' + l.label + ')' : '') + ' × ' + l.n; });
    return '[' + data.shop + ' 주문 메모]\n' + rows.join('\n') + '\n모두 ' + cups + '개 · ' + price(sum);
  }
  // 공유: 휴대폰 공유 창(카톡·문자 등), 없으면 복사
  function shareMemo() {
    var t = memoText(), b = $('memo-share');
    function copied(ok) { b.textContent = ok ? '복사했습니다' : '복사하지 못했습니다'; setTimeout(function () { b.textContent = '공유하기'; }, 1500); }
    if (navigator.share) return navigator.share({ text: t }).catch(function () {});
    if (navigator.clipboard) return navigator.clipboard.writeText(t).then(function () { copied(true); }, function () { copied(false); });
    copied(false);
  }
  function openSheet(id, on) {
    $(id).hidden = !on;
    document.body.classList.toggle('sheet-open', !$('memo').hidden || !$('picker').hidden);
    if (on) $(id).querySelector('.primary').focus();
  }

  // ── 옵션 고르기 (옵션 묶음이 붙은 메뉴의 +) ──
  function openPicker(c, i) {
    var box = $('picker-groups'), qty = 1;
    $('picker-title').textContent = i.name;
    box.textContent = '';
    var inputs = optsOf(i).map(function (g) {
      var fs = el('fieldset'), legend = el('legend', null, g.name);
      if (g.multi) legend.appendChild(el('small', null, '여러 개 고를 수 있어요'));
      fs.appendChild(legend);
      var list = g.choices.map(function (ch, k) {
        var label = el('label'), input = el('input');
        input.type = g.multi ? 'checkbox' : 'radio';
        input.name = 'opt-' + g.id;
        input.checked = !g.multi && k === 0; // 하나 꼭 고르는 묶음은 첫 선택지가 기본
        input.onchange = total;
        label.append(input, el('span', null, ch.name), el('em', null, plus(ch.price)));
        fs.appendChild(label);
        return input;
      });
      box.appendChild(fs);
      return { g: g, list: list };
    });
    function sel() {
      var s = {};
      inputs.forEach(function (x) { s[x.g.id] = x.list.map(function (inp, k) { return inp.checked ? k : -1; }).filter(function (k) { return k >= 0; }); });
      return s;
    }
    function total() {
      var s = sel(), unit = basePrice(i);
      inputs.forEach(function (x) { s[x.g.id].forEach(function (k) { unit += x.g.choices[k].price; }); });
      $('picker-qty').textContent = String(qty);
      $('picker-add').textContent = qty + '개 담기 · ' + price(unit * qty);
    }
    $('picker-minus').onclick = function () { qty = Math.max(1, qty - 1); total(); };
    $('picker-plus').onclick = function () { qty = Math.min(99, qty + 1); total(); };
    $('picker-add').onclick = function () { addMemo(itemKey(c, i) + '|' + selText(sel()), qty); openSheet('picker', false); };
    total();
    openSheet('picker', true);
  }

  // ── 메뉴 ──
  function item(i, c) {
    if (i.line) return el('div', 'line', i.name || '');
    var row = el('div', 'item' + (i.soldOut ? ' sold' : ''));
    if (i.image) { var img = el('img'); img.src = base + i.image; img.alt = ''; img.loading = 'lazy'; row.appendChild(img); }
    var body = el('div', 'body'), name = el('div', 'name', i.name);
    if (i.featured) name.appendChild(el('span', 'badge', data.look.featuredLabel || '추천'));
    if (i.soldOut) name.appendChild(el('span', 'badge out', data.look.soldOutLabel || '품절'));
    body.appendChild(name);
    if (i.desc) body.appendChild(el('div', 'desc', i.desc));
    var p = el('div', 'price');
    var sale = typeof i.sale === 'number' && i.sale >= 0 && i.sale < i.price;
    if (sale) { p.appendChild(el('s', null, price(i.price))); p.appendChild(document.createTextNode(price(i.sale))); } else p.textContent = price(i.price);
    body.appendChild(p);
    row.appendChild(body);
    if (!i.soldOut && !data.mobile.memoOff) row.appendChild(counter(c, i));
    return row;
  }
  // sel: 카테고리 순번 (-1이면 전체). 주소 끝 #1처럼 남겨 새로고침·뒤로 가기에도 그대로
  function show(sel) {
    [].forEach.call(tabs.children, function (b, k) { b.setAttribute('aria-pressed', String(k - 1 === sel)); });
    list.textContent = '';
    data.categories.forEach(function (c, k) {
      if (sel !== -1 && k !== sel) return;
      var h = el('h2', null, c.name);
      if (c.hours) h.appendChild(el('small', null, c.hours));
      var items = el('div', 'items');
      c.items.forEach(function (i) { items.appendChild(item(i, c)); });
      list.append(h, items);
    });
    if (!data.categories.length) list.appendChild(el('p', 'empty', '준비 중입니다'));
    paintMemo();
  }
  function fromHash() {
    var k = parseInt(location.hash.slice(1), 10);
    return k >= 0 && k < data.categories.length ? k : -1;
  }

  // ── 가게 정보 (모바일 탭): 대표 사진, 소개, 영업 중 표시, 전화·주소·인스타·와이파이 ──
  function isOpen(h) {
    var d = new Date(), now = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return h.open < h.close ? now >= h.open && now < h.close : now >= h.open || now < h.close; // src/hours.js isOpen과 같음
  }
  function renderInfo() {
    var m = data.mobile, info = m.info || {}, box = $('info');
    box.textContent = '';
    $('cover').hidden = !m.cover;
    if (m.cover) $('cover').src = base + m.cover;
    $('notice').hidden = !data.notice;
    $('notice').textContent = data.notice || '';
    if (info.intro) box.appendChild(el('p', 'intro', info.intro));
    var rows = el('div', 'rows');
    if (data.hours) rows.appendChild(el('span', isOpen(data.hours) ? 'open' : 'closed', (isOpen(data.hours) ? '영업 중 ' : '영업 준비 중 ') + data.hours.open + '~' + data.hours.close));
    function link(text, href) { var a = el('a', null, text); a.href = href; if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } rows.appendChild(a); }
    if (info.phone) link('전화 ' + info.phone, 'tel:' + info.phone.replace(/[^\d+]/g, ''));
    if (info.address) link('길찾기 ' + info.address, 'https://map.naver.com/p/search/' + encodeURIComponent(info.address));
    if (info.insta) link('인스타그램 @' + info.insta.replace(/^@/, ''), 'https://instagram.com/' + encodeURIComponent(info.insta.replace(/^@/, '')));
    if (info.wifi) {
      var w = el('span', 'wifi', '와이파이 ' + info.wifi + (info.wifiPw ? ' · 비밀번호 ' + info.wifiPw : ''));
      if (info.wifiPw && navigator.clipboard) {
        var b = el('button', null, '복사');
        b.type = 'button';
        b.onclick = function () { navigator.clipboard.writeText(info.wifiPw).then(function () { b.textContent = '복사함'; }, function () {}); };
        w.appendChild(b);
      }
      rows.appendChild(w);
    }
    if (rows.children.length) box.appendChild(rows);
    box.hidden = !box.children.length;
  }

  // 손글씨·명조 글꼴은 그 스타일일 때만 받음
  var FONTS = { paper: 'Nanum+Myeongjo:wght@400;700', chalk: 'Gaegu:wght@400;700' };
  function loadFont(style) {
    if (!FONTS[style] || $('font-' + style)) return;
    var l = el('link');
    l.id = 'font-' + style; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + FONTS[style] + '&display=swap';
    document.head.appendChild(l);
  }
  var started = false;
  function start(d) {
    data = d;
    d.mobile = d.mobile || {};
    groups = {};
    (d.options || []).forEach(function (g) { groups[g.id] = g; });
    var style = d.mobile.style || 'board', root = document.documentElement.style;
    document.body.className = 'style-' + style + (d.mobile.layout === 'grid' ? ' grid' : '') + (d.mobile.memoOff ? ' memo-off' : '');
    // 색: 메뉴판과 같게면 메뉴판 색, 다른 스타일은 CSS 기본색. 모바일 탭에서 고른 색이 있으면 그것
    ['bg', 'card', 'text', 'muted', 'accent'].forEach(function (k) { root.removeProperty('--' + k); if (style === 'board' && d.look[k]) root.setProperty('--' + k, d.look[k]); });
    Object.keys(d.mobile.colors || {}).forEach(function (k) { root.setProperty('--' + k, d.mobile.colors[k]); });
    loadFont(style);
    document.title = d.shop + ' 메뉴';
    $('shop').textContent = d.shop;
    var logo = $('logo');
    logo.hidden = !d.logo;
    if (d.logo) logo.src = base + d.logo;
    memoKey = 'menu-memo:' + d.shop;
    loadMemo();
    renderInfo();
    tabs.textContent = '';
    ['전체'].concat(d.categories.map(function (c) { return c.name; })).forEach(function (name, k) {
      var b = el('button', null, name);
      b.type = 'button';
      b.onclick = function () { location.hash = k ? String(k - 1) : ''; show(k - 1); window.scrollTo(0, 0); };
      tabs.appendChild(b);
    });
    show(fromHash());
    if (started) return;
    started = true;
    window.addEventListener('hashchange', function () { show(fromHash()); });
    $('memo-open').onclick = function () { openSheet('memo', true); };
    $('memo-close').onclick = function () { openSheet('memo', false); };
    $('memo-clear').onclick = function () { memo = {}; saveMemo(); paintMemo(); };
    $('memo-share').onclick = shareMemo;
    $('picker-close').onclick = function () { openSheet('picker', false); };
    ['memo', 'picker'].forEach(function (id) { $(id).onclick = function (ev) { if (ev.target === this) openSheet(id, false); }; }); // 바깥 누르면 닫기
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { openSheet('memo', false); openSheet('picker', false); } });
  }

  if (preview) {
    window.addEventListener('message', function (e) {
      if (e.source !== window.parent || !e.data || !e.data.mobileData) return;
      base = e.data.base || '';
      start(e.data.mobileData);
    });
    return;
  }
  // Pages가 몇 분씩 캐시하므로 매번 새로 받음
  fetch('menu.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(start).catch(function () {
    list.textContent = '';
    list.appendChild(el('p', 'empty', '메뉴를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'));
  });
})();
