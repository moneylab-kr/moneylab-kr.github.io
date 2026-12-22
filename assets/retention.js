/* 머니랩 — 최근 본 계산기·즐겨찾기 (브라우저 localStorage에만 저장, 로그인 없음) */
(function () {
'use strict';
var RK = 'ml.recent.v1', FK = 'ml.fav.v1', MAX = 6, ls;
try { ls = window.localStorage; ls.getItem(RK); } catch (e) { return; }

function load(k) {
var a, out = [];
try { a = JSON.parse(ls.getItem(k) || '[]'); } catch (e) { return out; }
if (!Array.isArray(a)) return out;
for (var i = 0; i < a.length; i++) {
var v = a[i];
if (v && typeof v.u === 'string' && typeof v.n === 'string' && /^[a-z0-9-]+$/.test(v.u)) out.push({ u: v.u, n: v.n.replace(/[<>&"]/g, '') });
}
return out;
}
function save(k, a) { try { ls.setItem(k, JSON.stringify(a)); } catch (e) {} }
function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].u === id) return i; return -1; }

/* 홈: 저장된 항목이 있을 때만 #my-strip 표시 (없으면 hidden → 높이 0) */
var box = document.getElementById('my-strip');
function draw() {
if (!box) return;
var rec = load(RK), fav = load(FK), h = '';
function chips(list) {
var s = '';
for (var i = 0; i < list.length; i++) s += '<a class="mystrip__item" href="' + list[i].u + '.html">' + list[i].n + '</a>';
return s;
}
if (rec.length) h += '<div class="mystrip__row"><span class="mystrip__label">최근 본</span><span class="mystrip__list">' + chips(rec) + '</span><button type="button" class="mystrip__clear" aria-label="최근 본 계산기 기록 지우기">지우기</button></div>';
if (fav.length) h += '<div class="mystrip__row"><span class="mystrip__label">즐겨찾기</span><span class="mystrip__list">' + chips(fav) + '</span></div>';
box.innerHTML = h;
box.hidden = !h;
}
if (box) {
draw();
window.addEventListener('pageshow', draw);
box.addEventListener('click', function (e) {
if (e.target && /mystrip__clear/.test(e.target.className || '')) { save(RK, []); draw(); }
});
}

/* 계산기 페이지: 방문 기록 + 결과 저장 줄의 즐겨찾기 토글 */
var m = /([a-z0-9-]+)\.html$/.exec(location.pathname);
var id = m ? m[1] : '';
var name = document.body ? document.body.getAttribute('data-calc-name') || '' : '';
if (!id || !name) return;

var rec = load(RK), next = [{ u: id, n: name }];
for (var i = 0; i < rec.length; i++) if (rec[i].u !== id) next.push(rec[i]);
save(RK, next.slice(0, MAX));

var actions = document.querySelector('.result-actions');
if (!actions) return;
var on = find(load(FK), id) > -1;
var btn = document.createElement('button');
btn.type = 'button';
btn.className = 'btn btn--ghost fav-toggle';
function paint() {
btn.textContent = (on ? '★ ' : '☆ ') + (on ? '즐겨찾기됨' : '즐겨찾기');
btn.setAttribute('aria-pressed', on ? 'true' : 'false');
btn.classList.toggle('is-on', on);
}
paint();
btn.addEventListener('click', function () {
var fav = load(FK), k = find(fav, id);
if (k > -1) { fav.splice(k, 1); on = false; } else { fav.unshift({ u: id, n: name }); on = true; }
save(FK, fav);
paint();
});
actions.appendChild(btn);
})();
