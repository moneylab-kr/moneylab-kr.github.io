/* =========================================================
   세후지갑 계산기 — 비교함 (결과 저장 · 나란히 비교)
   ---------------------------------------------------------
   순수 클라이언트(localStorage)만 사용합니다. 외부 전송 0.
     · 키: moneylab_saved_results_v1 (최대 20건, 오래된 것부터 자동 정리)
     · 저장 버튼: #result-compare-save (계산기 54종 공통 · 결과 저장·공유 줄)
     · 데이터: 각 계산기 MoneyShare 키트의 결과 카드 스펙(kit.card())을 그대로 씁니다.
       snap = { id, page, title, url, savedAt, dateLabel, subtitle,
                headline:{label,value,sub}, rows:[{label,value}... 최대 5] }
     · 화면: 오른쪽 아래 '비교함 N' 칩 → 아래에서 올라오는 드로어.
       같은 계산기 결과 두 개를 A·B로 골라 나란히 비교표 · 개별 삭제 · 전체 비우기 ·
       해당 조건으로 다시 열기(링크). 저장된 결과가 없으면 칩·드로어 모두 없음(높이 0).
     · 프라이빗 모드 등 localStorage를 못 쓰면 메모리에만 임시 보관하고 그 사실을 알립니다.
   ========================================================= */
(function (global) {
  'use strict';

  var KEY = 'moneylab_saved_results_v1';
  var MAX = 20;
  var memory = [];
  var memOnly = false;

  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function isArray(v) { return Object.prototype.toString.call(v) === '[object Array]'; }

  /* ---------- 저장소 ---------- */
  function storage() {
    try {
      var s = global.localStorage;
      if (!s) return null;
      var probe = '__ml_cmp_probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  /* 저장된 링크는 https/http 또는 상대 경로만 허용 (javascript: 등 차단) */
  function safeUrl(u) {
    var s = str(u).trim();
    if (!s) return '';
    if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
    if (/^[a-z0-9][a-z0-9\-\/\.]*\.html(\?[^\s]*)?$/i.test(s)) return s;
    if (/^[a-z0-9][a-z0-9\-\/\.]*(\?[^\s]*)?$/i.test(s) && s.indexOf(':') < 0) return s;
    return '';
  }

  var seq = 0;
  function genId(page) {
    seq += 1;
    return str(page).replace(/\.html$/i, '').replace(/[^a-z0-9\-]/gi, '').toLowerCase() + '-' +
      Date.now().toString(36) + '-' + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function nowISO() {
    try {
      var d = new Date();
      return typeof d.toISOString === 'function' ? d.toISOString() : String(d.getTime());
    } catch (e) {
      return '';
    }
  }

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var page = str(raw.page).replace(/[^a-z0-9\-\.]/gi, '').slice(0, 60);
    var title = str(raw.title).replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!page || !title) return null;
    var h = (raw.headline && typeof raw.headline === 'object') ? raw.headline : {};
    var rows = [];
    if (isArray(raw.rows)) {
      for (var i = 0; i < raw.rows.length && rows.length < 5; i++) {
        var r = raw.rows[i] || {};
        var label = str(r.label).replace(/\s+/g, ' ').trim().slice(0, 46);
        var value = str(r.value).replace(/\s+/g, ' ').trim().slice(0, 70);
        if (label || value) rows.push({ label: label, value: value });
      }
    }
    return {
      id: str(raw.id).slice(0, 80) || genId(page),
      page: page,
      title: title,
      url: safeUrl(raw.url),
      savedAt: str(raw.savedAt).slice(0, 40),
      dateLabel: str(raw.dateLabel).replace(/\s+/g, ' ').trim().slice(0, 40),
      subtitle: str(raw.subtitle).replace(/\s+/g, ' ').trim().slice(0, 180),
      headline: {
        label: str(h.label).replace(/\s+/g, ' ').trim().slice(0, 46) || '핵심 결과',
        value: str(h.value).replace(/\s+/g, ' ').trim().slice(0, 70) || '—',
        sub: str(h.sub).replace(/\s+/g, ' ').trim().slice(0, 130)
      },
      rows: rows
    };
  }

  function read() {
    var s = storage();
    if (!s) { memOnly = true; return memory.slice(); }
    memOnly = false;
    var txt = null;
    try { txt = s.getItem(KEY); } catch (e) { memOnly = true; return memory.slice(); }
    if (!txt) return [];
    var arr = null;
    try { arr = JSON.parse(txt); } catch (e) { return []; }
    if (!isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX; i++) {
      var item = sanitize(arr[i]);
      if (item) out.push(item);
    }
    return out;
  }

  function write(list) {
    var clean = [];
    if (isArray(list)) {
      for (var i = 0; i < list.length && clean.length < MAX; i++) {
        var it = sanitize(list[i]);
        if (it) clean.push(it);
      }
    }
    memory = clean.slice();
    var s = storage();
    if (!s) { memOnly = true; return memory.slice(); }
    try {
      s.setItem(KEY, JSON.stringify(clean));
      memOnly = false;
    } catch (e) {
      memOnly = true;
    }
    return memory.slice();
  }

  function find(list, id) {
    if (!id || !isArray(list)) return null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- 스냅샷 만들기 ---------- */
  function snapshotFromSpec(spec, page, url, opts) {
    if (!spec || typeof spec !== 'object') return null;
    opts = opts || {};
    var rows = [];
    var rs = isArray(spec.rows) ? spec.rows : [];
    for (var i = 0; i < rs.length && rows.length < 5; i++) {
      var r = rs[i] || {};
      if (!str(r.label) && !str(r.value)) continue;
      rows.push({ label: str(r.label), value: str(r.value) });
    }
    var h = spec.headline || {};
    return sanitize({
      id: genId(page || spec.page),
      page: page || spec.page,
      title: spec.title || opts.title || '세후지갑 계산 결과',
      url: url || '',
      savedAt: nowISO(),
      dateLabel: spec.dateLabel || '',
      subtitle: spec.subtitle || '',
      headline: { label: h.label || '핵심 결과', value: h.value || '—', sub: h.sub || '' },
      rows: rows
    });
  }

  function snapshotFromKit(kit) {
    if (!kit) return null;
    var spec = null;
    try { spec = kit.card(); } catch (e) { spec = null; }
    var url = '';
    try { url = global.MoneyShare.shareURL(kit); } catch (e) { url = ''; }
    var snap = snapshotFromSpec(spec, kit.page, url, {});
    if (snap) return snap;
    /* 카드 스펙이 없어도 요약이 있으면 첫 줄을 핵심 결과로 저장 */
    var summary = '';
    try { summary = str(kit.summary()); } catch (e) { summary = ''; }
    if (!summary.replace(/\s+/g, '')) return null;
    var lines = summary.split(/\n+/).map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
    var title = '';
    var doc = global.document;
    if (doc && typeof doc.querySelector === 'function') {
      var h1 = doc.querySelector('.page-head h1');
      if (h1 && h1.textContent) title = String(h1.textContent);
    }
    if (!title && doc && doc.title) title = String(doc.title).split('|')[0];
    title = title.replace(/\s+/g, ' ').trim() || '세후지갑 계산 결과';
    return snapshotFromSpec({
      title: title,
      headline: { label: '결과 요약', value: lines[0] || '—', sub: '' },
      rows: []
    }, kit.page, url, {});
  }

  /* ---------- 목록 조작 ---------- */
  function add(item) {
    var it = sanitize(item);
    if (!it) return { ok: false, reason: 'invalid', list: read() };
    var list = read();
    var updated = false;
    for (var i = 0; i < list.length; i++) {
      /* 같은 계산기·같은 조건이 이미 있으면 새 항목을 늘리지 않고 최신으로 갱신 */
      if (list[i].page === it.page && it.url && list[i].url === it.url) {
        it.id = list[i].id;
        it.savedAt = nowISO();
        list.splice(i, 1);
        updated = true;
        break;
      }
    }
    list.unshift(it);
    var dropped = 0;
    if (list.length > MAX) { dropped = list.length - MAX; list = list.slice(0, MAX); }
    var out = write(list);
    return { ok: true, item: it, updated: updated, dropped: dropped, list: out };
  }

  function remove(id) {
    var list = read();
    var next = [];
    for (var i = 0; i < list.length; i++) if (list[i].id !== id) next.push(list[i]);
    return write(next);
  }

  function clear() { return write([]); }

  /* ---------- 비교표 ---------- */
  function rowLabel(r) { return str(r && r.label) || str(r && r.value); }

  function rowsForCompare(a, b) {
    var rows = [];
    if (!a || !b) return rows;
    rows.push({
      key: '__cond', label: '계산 조건',
      a: a.subtitle || '—', b: b.subtitle || '—', wide: true
    });
    var head = {
      key: '__head',
      label: (a.headline && a.headline.label) || (b.headline && b.headline.label) || '핵심 결과',
      a: (a.headline && a.headline.value) || '—',
      b: (b.headline && b.headline.value) || '—',
      subA: (a.headline && a.headline.sub) || '',
      subB: (b.headline && b.headline.sub) || '',
      hero: true
    };
    rows.push(head);

    var seen = {};
    var order = [];
    var sets = [a.rows || [], b.rows || []];
    for (var s = 0; s < sets.length; s++) {
      for (var i = 0; i < sets[s].length; i++) {
        var lb = rowLabel(sets[s][i]);
        if (!lb || hasOwn(seen, lb)) continue;
        seen[lb] = 1;
        order.push(lb);
      }
    }
    function valOf(item, label) {
      var rr = item.rows || [];
      for (var j = 0; j < rr.length; j++) {
        if (rowLabel(rr[j]) === label) return str(rr[j].value) || '—';
      }
      return '—';
    }
    for (var k = 0; k < order.length; k++) {
      rows.push({
        key: 'r' + k, label: order[k],
        a: valOf(a, order[k]), b: valOf(b, order[k])
      });
    }
    return rows;
  }

  /** 저장 목록에서 기본 A·B 한 쌍 고르기: 현재 계산기 최신 2개 → 없으면 가장 최근 그룹 2개 */
  function defaultPair(list, page) {
    if (!isArray(list) || !list.length) return { a: '', b: '' };
    function topTwo(filterPage) {
      var ids = [];
      for (var i = 0; i < list.length && ids.length < 2; i++) {
        if (!filterPage || list[i].page === filterPage) ids.push(list[i].id);
      }
      return ids;
    }
    var ids = page ? topTwo(page) : [];
    if (ids.length < 2) {
      var pages = [];
      for (var i = 0; i < list.length; i++) if (pages.indexOf(list[i].page) < 0) pages.push(list[i].page);
      for (var p = 0; p < pages.length; p++) {
        var t = topTwo(pages[p]);
        if (t.length >= 2) { ids = t; break; }
      }
    }
    return { a: ids[0] || '', b: ids[1] || '' };
  }

  /* ---------- 표시 도우미 ---------- */
  function two(n) { return (n < 10 ? '0' : '') + n; }

  function fmtSaved(item) {
    var s = str(item && item.savedAt);
    var d = s ? new Date(s) : null;
    if (d && !isNaN(d.getTime && d.getTime())) {
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ' 저장';
    }
    return item && item.dateLabel ? item.dateLabel : '저장됨';
  }

  var state = { a: '', b: '', open: false, confirmClear: false, confirmTimer: null };
  var refs = {};

  function doc() { return global.document; }

  function kitNow() {
    if (global.MoneyShare && typeof global.MoneyShare.kit === 'function') {
      try { return global.MoneyShare.kit(); } catch (e) { return null; }
    }
    return null;
  }

  function say(msg, bad) {
    var kit = kitNow();
    if (kit && typeof kit.say === 'function') {
      try { kit.say(msg, bad); } catch (e) { /* 무시 */ }
    }
    if (global.MoneyShareCard && typeof global.MoneyShareCard.toast === 'function') {
      try { global.MoneyShareCard.toast(msg, bad); } catch (e2) { /* 무시 */ }
    }
  }

  function make(tag, cls, text) {
    var d = doc();
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  /* ---------- '비교함에 저장' ---------- */
  function onSave() {
    var snap = snapshotFromKit(kitNow());
    if (!snap) {
      say('금액과 조건을 입력하면 비교함에 저장할 수 있습니다.', true);
      return { ok: false, reason: 'empty' };
    }
    var res = add(snap);
    if (!res.ok) {
      say('비교함에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.', true);
      return res;
    }
    state.a = '';
    state.b = '';
    refreshChip();
    if (state.open) renderDrawer();
    var n = res.list.length;
    if (res.updated) say('같은 조건의 결과를 최신으로 갱신했습니다 · 비교함 ' + n + '개');
    else say('비교함에 저장했습니다 · ' + n + '개 (오른쪽 아래 비교함에서 나란히 비교)');
    return res;
  }

  /* ---------- 고정 칩 ---------- */
  function refreshChip() {
    var d = doc();
    if (!d || !d.body || typeof d.getElementById !== 'function') return;
    var list = read();
    var chip = d.getElementById('compare-chip');
    if (!list.length) {
      if (chip && chip.parentNode && typeof chip.parentNode.removeChild === 'function') chip.parentNode.removeChild(chip);
      if (state.open) closeDrawer();
      return;
    }
    if (!chip) {
      chip = make('button', 'cmp-chip', '');
      chip.type = 'button';
      chip.id = 'compare-chip';
      chip.setAttribute('aria-haspopup', 'dialog');
      chip.setAttribute('aria-controls', 'compare-drawer');
      if (typeof chip.addEventListener === 'function') chip.addEventListener('click', openDrawer);
      d.body.appendChild(chip);
    }
    chip.textContent = '비교함 ' + list.length;
  }

  /* ---------- 드로어 ---------- */
  function ensureDrawer() {
    var d = doc();
    if (refs.overlay && refs.overlay.parentNode) return;
    var overlay = make('div', 'cmp-overlay');
    overlay.id = 'compare-overlay';
    overlay.hidden = true;
    if (typeof overlay.addEventListener === 'function') overlay.addEventListener('click', closeDrawer);

    var drawer = make('div', 'cmp-drawer');
    drawer.id = 'compare-drawer';
    drawer.hidden = true;
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-labelledby', 'compare-title');
    /* 드로어 안쪽 클릭이 배경(overlay)까지 올라가 닫히지 않도록 */
    drawer.addEventListener('click', function (ev) { if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation(); });
    overlay.appendChild(drawer);

    var head = make('div', 'cmp-drawer__head');
    var h = make('h2', 'cmp-drawer__title', '비교함');
    h.id = 'compare-title';
    var sub = make('p', 'cmp-drawer__sub', '저장한 결과는 이 기기의 브라우저에만 보관됩니다(최대 20건).');
    var close = make('button', 'cmp-drawer__close', '닫기');
    close.type = 'button';
    close.setAttribute('aria-label', '비교함 닫기');
    close.addEventListener('click', closeDrawer);
    head.appendChild(h);
    head.appendChild(sub);
    head.appendChild(close);

    var note = make('p', 'cmp-note', '');
    note.id = 'compare-note';
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');
    note.hidden = true;

    var cmp = make('div', 'cmp-result');
    cmp.id = 'compare-result';

    var listBox = make('div', 'cmp-list');
    listBox.id = 'compare-list';

    var foot = make('div', 'cmp-drawer__foot');
    var clearBtn = make('button', 'cmp-clear', '전체 비우기');
    clearBtn.type = 'button';
    clearBtn.id = 'compare-clear';
    clearBtn.addEventListener('click', onClearClick);
    foot.appendChild(clearBtn);

    drawer.appendChild(head);
    drawer.appendChild(note);
    drawer.appendChild(cmp);
    drawer.appendChild(listBox);
    drawer.appendChild(foot);
    d.body.appendChild(overlay);

    if (typeof d.addEventListener === 'function') {
      d.addEventListener('keydown', function (ev) {
        if (!state.open || !ev) return;
        if (ev.key === 'Escape' || ev.key === 'Esc') closeDrawer();
        else if (ev.key === 'Tab') trapFocus(ev);
      });
    }

    refs = { overlay: overlay, drawer: drawer, note: note, cmp: cmp, listBox: listBox, clearBtn: clearBtn, closeBtn: close };
  }

  /* 키보드 포커스 트랩 — 드로어 안 조작 요소 사이에서만 Tab 이 돕니다 */
  function drawerFocusables() {
    var out = [];
    if (!refs) return out;
    function push(el) {
      if (!el || el.hidden || el.disabled) return;
      if (out.indexOf && out.indexOf(el) >= 0) return;
      if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return;
      out.push(el);
    }
    push(refs.closeBtn);
    var nodes = (refs.drawer && typeof refs.drawer.querySelectorAll === 'function') ? refs.drawer.querySelectorAll('button, a[href], [tabindex]') : [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el === refs.closeBtn || el === refs.clearBtn) continue;
      if (el.getAttribute && el.getAttribute('tabindex') === '-1') continue;
      push(el);
    }
    push(refs.clearBtn);
    return out;
  }

  function trapFocus(ev) {
    var items = drawerFocusables();
    if (!items.length) return;
    var d = doc();
    var active = d ? d.activeElement : null;
    var idx = -1;
    for (var i = 0; i < items.length; i++) if (items[i] === active) idx = i;
    var first = items[0], last = items[items.length - 1];
    if (ev && ev.shiftKey) {
      if (idx <= 0) { if (typeof ev.preventDefault === 'function') ev.preventDefault(); try { last.focus(); } catch (e) { /* 무시 */ } }
    } else if (idx === -1 || idx === items.length - 1) {
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      try { first.focus(); } catch (e2) { /* 무시 */ }
    }
  }

  function setNote(msg) {
    if (!refs.note) return;
    if (!msg) { refs.note.hidden = true; refs.note.textContent = ''; return; }
    refs.note.hidden = false;
    refs.note.textContent = msg;
  }

  function openDrawer() {
    var list = read();
    if (!list.length) {
      say('저장된 결과가 아직 없습니다. 결과 저장·공유 줄의 ‘비교함에 저장’을 눌러 보세요.');
      return false;
    }
    ensureDrawer();
    var kit = kitNow();
    var page = kit ? kit.page : '';
    var pair = defaultPair(list, page);
    var a = find(list, state.a);
    var b = find(list, state.b);
    if (!a || !b || a.page !== b.page) {
      state.a = pair.a;
      state.b = pair.b;
    }
    state.open = true;
    state.confirmClear = false;
    refs.overlay.hidden = false;
    refs.drawer.hidden = false;
    if (doc().body && doc().body.classList) doc().body.classList.add('cmp-drawer-open');
    renderDrawer();
    try { refs.closeBtn.focus(); } catch (e) { /* 무시 */ }
    return true;
  }

  function closeDrawer() {
    if (!refs.overlay) { state.open = false; return; }
    refs.overlay.hidden = true;
    refs.drawer.hidden = true;
    state.open = false;
    state.confirmClear = false;
    if (refs.clearBtn) { refs.clearBtn.textContent = '전체 비우기'; if (refs.clearBtn.classList) refs.clearBtn.classList.remove('is-confirm'); }
    if (doc().body && doc().body.classList) doc().body.classList.remove('cmp-drawer-open');
    var chip = doc().getElementById('compare-chip');
    if (chip && typeof chip.focus === 'function') { try { chip.focus(); } catch (e2) { /* 무시 */ } }
  }

  function onPick(which, id) {
    var list = read();
    var item = find(list, id);
    if (!item) return;
    var key = which === 'A' ? 'a' : 'b';
    var otherKey = which === 'A' ? 'b' : 'a';
    if (state[key] === id) {
      state[key] = '';
      setNote('');
      renderDrawer();
      return;
    }
    var prev = state[key];
    state[key] = id;
    if (state[otherKey] === id) {
      /* 반대 칸에 있던 항목을 골랐으면 같은 계산기일 때 자리를 맞바꿉니다 */
      var prevItem = find(list, prev);
      state[otherKey] = (prevItem && prevItem.page === item.page) ? prev : '';
      setNote('');
    } else {
      var other = find(list, state[otherKey]);
      if (other && other.page !== item.page) {
        state[otherKey] = '';
        setNote('다른 계산기 결과는 나란히 비교할 수 없어 ' + (which === 'A' ? 'B' : 'A') + ' 선택을 해제했습니다.');
      } else {
        setNote('');
      }
    }
    renderDrawer();
  }

  function onDelete(id) {
    var list = remove(id);
    if (state.a === id) state.a = '';
    if (state.b === id) state.b = '';
    list = read();
    refreshChip();
    if (!list.length) { closeDrawer(); return; }
    var pair = defaultPair(list, kitNow() ? kitNow().page : '');
    if (!state.a || !state.b) {
      if (!state.a && pair.a && pair.a !== state.b) state.a = pair.a;
      if (!state.b && pair.b && pair.b !== state.a) state.b = pair.b;
    }
    renderDrawer();
    setNote('비교함에서 삭제했습니다.');
  }

  function onClearClick() {
    if (!state.confirmClear) {
      state.confirmClear = true;
      refs.clearBtn.textContent = '한 번 더 누르면 전체 삭제';
      if (refs.clearBtn.classList) refs.clearBtn.classList.add('is-confirm');
      if (state.confirmTimer) clearTimeout(state.confirmTimer);
      state.confirmTimer = setTimeout(function () {
        state.confirmClear = false;
        if (refs.clearBtn) {
          refs.clearBtn.textContent = '전체 비우기';
          if (refs.clearBtn.classList) refs.clearBtn.classList.remove('is-confirm');
        }
      }, 3500);
      return;
    }
    if (state.confirmTimer) clearTimeout(state.confirmTimer);
    state.confirmClear = false;
    clear();
    state.a = '';
    state.b = '';
    refreshChip();
    closeDrawer();
    say('비교함을 모두 비웠습니다.');
  }

  function renderComparison(list) {
    var box = refs.cmp;
    while (box.firstChild) box.removeChild(box.firstChild);
    var a = find(list, state.a);
    var b = find(list, state.b);
    if (!a || !b || a.page !== b.page) {
      var hint = make('p', 'cmp-hint', list.length === 1
        ? '같은 계산기에서 조건을 바꿔 한 번 더 저장하면 나란히 비교표가 나타납니다.'
        : '아래 목록에서 같은 계산기의 결과 두 개를 A·B로 고르면 나란히 비교표가 나타납니다.');
      box.appendChild(hint);
      return false;
    }
    var title = make('h3', 'cmp-result__title', 'A vs B 나란히 비교');
    var tool = make('p', 'cmp-result__tool', a.title);
    box.appendChild(title);
    box.appendChild(tool);

    var wrap = make('div', 'cmp-table-wrap');
    var table = make('table', 'cmp-table');
    table.id = 'compare-table';
    var thead = make('thead');
    var trh = make('tr');
    var th0 = make('th', '', '항목');
    th0.setAttribute('scope', 'col');
    var thA = make('th', '', '');
    thA.setAttribute('scope', 'col');
    var badgeA = make('span', 'cmp-badge cmp-badge--a', 'A');
    thA.appendChild(badgeA);
    thA.appendChild(make('span', 'cmp-th-date', fmtSaved(a)));
    var thB = make('th', '', '');
    thB.setAttribute('scope', 'col');
    var badgeB = make('span', 'cmp-badge cmp-badge--b', 'B');
    thB.appendChild(badgeB);
    thB.appendChild(make('span', 'cmp-th-date', fmtSaved(b)));
    trh.appendChild(th0); trh.appendChild(thA); trh.appendChild(thB);
    thead.appendChild(trh);
    table.appendChild(thead);

    var tbody = make('tbody');
    var rows = rowsForCompare(a, b);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var tr = make('tr', r.hero ? 'is-hero' : (r.wide ? 'is-wide' : ''));
      var th = make('th', 'cmp-row-label', r.label);
      th.setAttribute('scope', 'row');
      tr.appendChild(th);
      var tdA = make('td', 'cmp-cell cmp-cell--a', r.a);
      var tdB = make('td', 'cmp-cell cmp-cell--b', r.b);
      if (r.hero) {
        tdA.className += ' is-hero';
        tdB.className += ' is-hero';
      }
      if (r.subA) tdA.appendChild(make('span', 'cmp-cell__sub', r.subA));
      if (r.subB) tdB.appendChild(make('span', 'cmp-cell__sub', r.subB));
      if (r.a !== r.b && !r.wide) { tdA.className += ' is-diff'; tdB.className += ' is-diff'; }
      tr.appendChild(tdA);
      tr.appendChild(tdB);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    box.appendChild(wrap);
    return true;
  }

  function renderList(list) {
    var box = refs.listBox;
    while (box.firstChild) box.removeChild(box.firstChild);
    var count = make('p', 'cmp-list__count', '저장된 결과 ' + list.length + '개');
    box.appendChild(count);

    for (var i = 0; i < list.length; i++) {
      (function (item) {
        var row = make('div', 'cmp-item');
        row.setAttribute('data-id', item.id);
        row.setAttribute('data-page', item.page);
        if (state.a === item.id) row.className += ' is-a';
        if (state.b === item.id) row.className += ' is-b';

        var main = make('div', 'cmp-item__main');
        var top = make('div', 'cmp-item__top');
        top.appendChild(make('span', 'cmp-item__title', item.title));
        top.appendChild(make('span', 'cmp-item__date', fmtSaved(item)));
        main.appendChild(top);
        main.appendChild(make('strong', 'cmp-item__value', (item.headline && item.headline.value) || '—'));
        if (item.subtitle) main.appendChild(make('span', 'cmp-item__cond', item.subtitle));

        var acts = make('div', 'cmp-item__actions');

        var bA = make('button', 'cmp-pick cmp-pick--a', 'A');
        bA.type = 'button';
        bA.setAttribute('data-pick', 'A');
        bA.setAttribute('aria-pressed', state.a === item.id ? 'true' : 'false');
        bA.setAttribute('aria-label', 'A로 선택: ' + item.title + ' ' + ((item.headline && item.headline.value) || ''));
        bA.addEventListener('click', function () { onPick('A', item.id); });

        var bB = make('button', 'cmp-pick cmp-pick--b', 'B');
        bB.type = 'button';
        bB.setAttribute('data-pick', 'B');
        bB.setAttribute('aria-pressed', state.b === item.id ? 'true' : 'false');
        bB.setAttribute('aria-label', 'B로 선택: ' + item.title + ' ' + ((item.headline && item.headline.value) || ''));
        bB.addEventListener('click', function () { onPick('B', item.id); });

        acts.appendChild(bA);
        acts.appendChild(bB);

        if (item.url) {
          var a = make('a', 'cmp-open-link', '다시 열기');
          a.setAttribute('href', item.url);
          a.setAttribute('aria-label', '이 조건으로 다시 열기: ' + item.title);
          acts.appendChild(a);
        }

        var del = make('button', 'cmp-del', '삭제');
        del.type = 'button';
        del.setAttribute('data-del', item.id);
        del.setAttribute('aria-label', '삭제: ' + item.title + ' ' + fmtSaved(item));
        del.addEventListener('click', function () { onDelete(item.id); });
        acts.appendChild(del);

        row.appendChild(main);
        row.appendChild(acts);
        box.appendChild(row);
      })(list[i]);
    }
  }

  function renderDrawer() {
    if (!refs.overlay) return;
    var list = read();
    renderComparison(list);
    renderList(list);
    var note = '';
    if (memOnly) note = '이 브라우저에서는 저장이 유지되지 않습니다(프라이빗 모드). 창을 닫으면 비교함이 비워집니다.';
    if (note) setNote(note);
  }

  /* ---------- 초기화 ---------- */
  function bind() {
    var d = doc();
    if (!d || typeof d.getElementById !== 'function') return false;
    var btn = d.getElementById('result-compare-save');
    if (btn && !btn.__compareBound && typeof btn.addEventListener === 'function') {
      btn.addEventListener('click', onSave);
      btn.__compareBound = true;
    }
    refreshChip();
    return true;
  }

  global.MoneyCompare = {
    KEY: KEY,
    MAX: MAX,
    read: read,
    write: write,
    add: add,
    remove: remove,
    clear: clear,
    find: find,
    safeUrl: safeUrl,
    sanitize: sanitize,
    snapshotFromSpec: snapshotFromSpec,
    snapshotFromKit: snapshotFromKit,
    rowsForCompare: rowsForCompare,
    defaultPair: defaultPair,
    onSave: onSave,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    refreshChip: refreshChip,
    bind: bind,
    isMemoryOnly: function () { return memOnly; },
    _state: state
  };

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('storage', function () {
      refreshChip();
      if (state.open) renderDrawer();
    });
  }
  if (global.document) {
    if (typeof global.document.addEventListener === 'function' && global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', bind);
    } else {
      bind();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
