/* ==========================================================================
   update.js — 텍사스 홀덤 · 새 버전 알림 + 화면 안 「🔄 업데이트」 + 📋 패치 노트
   v7.0.0 (2026-12-16) · 섯다 v2.15.0 의 '새 버전 자동 감지 · 업데이트 버튼 · 패치 노트'를 홀덤에 맞게

   · 50초마다 + 탭 복귀(visibilitychange · focus · online) 시 version.json 을 캐시 없이 확인한다.
   · 지금 화면의 빌드와 서버 빌드가 다르면 위쪽에 "새 버전이 나왔어요" 띠를 띄운다.
     (게임 중에는 판을 끊지 않는다 — 띠만 띄우고, 누를 때 바뀐다)
   · [🔄 업데이트] 를 누르면 Cache Storage · Service Worker 를 정리하고 ?v=<빌드> 로 새로 연다.
     계정·칩·꾸미기 같은 localStorage 기록은 건드리지 않는다.
   · 화면 구석 버전 표시(📋 v7.0.0)를 누르면 이 패치 노트가 열린다.
   ========================================================================== */
(function () {
  'use strict';

  var metaV = document.querySelector('meta[name="app-version"]');
  var metaB = document.querySelector('meta[name="app-build"]');
  var APP_VERSION = ((metaV && metaV.content) || '7.0.0').trim();
  var APP_BUILD = ((metaB && metaB.content) || window.HOLDEM_BUILD || '').trim();

  var VERSION_URL = 'version.json';
  var POLL_MS = 50000;
  var FIRST_CHECK_MS = 2500;
  var DISMISS_KEY = 'holdem.upd.dismiss';

  /* ---------------- 패치 노트 (최신이 위) ---------------- */
  var NOTES = [
    {
      v: '7.0.0', date: '2026-12-16', latest: true,
      items: [
        '🎉 라운지 이벤트 — 매일 한국 시간으로 정해지는 3장의 홀덤 이벤트(오늘의 족보·리버 대역전·블러프의 순간·빅 팟 사냥·연승 피버·올인 더블업·포켓 페어·숏스택의 기적 …)',
        '🌙 미드나잇 라운지 — 매일 21:00~24:00 에만 열리는 시간대 이벤트 (2승 → 60,000칩 + 💎30)',
        '🎓 족보 퀴즈 — 하루 5문제, 7장 중 최고의 5장 족보 맞히기 · 다 맞히면 💎5',
        '🂠 럭키 카드 — 하루 1번, 4장 중 한 장을 골라 칩·보석 획득 (최대 100,000칩 + 💎5)',
        '🏅 새 업적 14종 · 5장 「라운지 이벤트」 — 완주 보상은 라운지 골드 테두리 · 「라운지 마스터」 칭호 · 이벤트 마스터 아바타',
        '🏷️ 플레이 성향 — 내 기록으로 정해지는 「상어형 · 역전형 · 마술사형 · 거북이형 …」 태그(홈·순위표·접속자·좌석)',
        '🎁 보스 클리어 보상 — 1~6단계 보스를 깰 때마다 칩도 함께 지급 (2만 → 400만)',
        '📜 최근 10핸드 — 승패·손익·족보·팟을 한 화면에서',
        '⏱️ 내 턴 제한시간 바 — 넓게, 부드럽게 줄어들고, 마지막 5초에는 색과 맥박으로 강조',
        '📋 패치 노트와 🔄 업데이트 — 새 버전이 나오면 화면 위에 알려 주고, 버튼 한 번으로 바뀝니다'
      ]
    },
    {
      v: '6.0.0', date: '2026-12-16',
      items: [
        '🛒 상점 · 🎨 꾸미기 분리 — 꾸미기는 장착만, 상점은 사고팔기(되팔기 기준가 50%)',
        '📅 7일 출석 · ⚡ 오늘의 특가 · 🎁 무료 상자(3시간/1일/5일)',
        '🔥 연승 불꽃 배지 · 😀 게임 하단 이모티콘과 안 가리는 말풍선 · NEW 배지'
      ]
    },
    {
      v: '5.0.0', date: '2026-12-16',
      items: [
        '💎 보석 · 🎁 상자 뽑기(일반/고급/전설) · 🦈 1:1 보스전 6단계',
        '🏅 기록 업적 4챕터 · 🏆 순위표 · 👥 실시간 접속자 · 💾 저장 코드 · 🔊 효과음'
      ]
    },
    {
      v: '4.0.0', date: '2026-12-16',
      items: [
        '👁 파산 관전 모드 · 💬 채팅 · 🎟 쿠폰함 · 🤝 중도 입장',
        '🃏 순차 패 공개 · 🎬 쇼다운 스포트라이트'
      ]
    }
  ];

  /* ---------------- 스타일 주입 (홀덤 라운지 톤) ---------------- */
  if (!document.getElementById('updStyle')) {
    var st = document.createElement('style');
    st.id = 'updStyle';
    st.textContent = [
      '.updbar{position:fixed;left:0;right:0;top:8px;margin:0 auto;width:calc(100% - 16px);max-width:560px;z-index:320;',
      'display:flex;align-items:center;gap:9px;padding:9px 9px 9px 12px;border-radius:14px;',
      'background:linear-gradient(140deg,rgba(26,54,41,.98),rgba(9,26,19,.985));',
      'border:1px solid rgba(239,203,131,.42);color:#ffeec2;',
      'box-shadow:0 16px 38px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07);',
      'font-size:12px;font-weight:700;line-height:1.35;animation:updIn .28s ease-out}',
      '.updbar[hidden]{display:none}',
      '.updbar .ub-ic{font-size:16px;flex:0 0 auto}',
      '.updbar .ub-txt{flex:1 1 auto;min-width:0}',
      '.updbar .ub-txt b{color:#f7e6bd;font-weight:900}',
      '.updbar .ub-txt small{display:block;font-size:10px;font-weight:600;color:#9fb5a8}',
      '.updbar .ub-go{flex:0 0 auto;height:29px;padding:0 12px;border-radius:9px;border:0;',
      'background:linear-gradient(180deg,#f7dfa4,#d9ae5c);color:#22190a;font-size:11.5px;font-weight:900}',
      '.updbar .ub-x{flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.16);',
      'background:rgba(255,255,255,.06);color:#cfe1d6;font-size:12px}',
      '@keyframes updIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}',
      '.ver-pill b{font-weight:800;color:#f3d79b}',
      '.ev-dot{font-style:normal;min-width:14px;height:14px;padding:0 4px;border-radius:999px;display:inline-grid;place-items:center;',
      'font-size:9px;font-weight:900;color:#20160a;background:linear-gradient(180deg,#f7dfa4,#e2b45f);margin-left:3px}',
      '.ev-dot[hidden]{display:none}',
      '.pn-list{display:flex;flex-direction:column;gap:10px;padding:4px 2px 2px}',
      '.pn-card{border-radius:14px;padding:12px 14px;background:rgba(255,255,255,.035);border:1px solid rgba(239,203,131,.18)}',
      '.pn-card.latest{background:linear-gradient(150deg,rgba(239,203,131,.12),rgba(255,255,255,.03));border-color:rgba(239,203,131,.42)}',
      '.pn-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
      '.pn-head b{font-size:13.5px;color:#f7e6bd}',
      '.pn-head span{font-size:10px;color:#93a89c}',
      '.pn-head em{font-style:normal;font-size:9px;font-weight:900;color:#20160a;background:linear-gradient(180deg,#f7dfa4,#e2b45f);border-radius:999px;padding:2px 7px}',
      '.pn-card ul{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:5px}',
      '.pn-card li{font-size:11.5px;line-height:1.5;color:#cfe1d6}',
      '.pn-foot{padding:10px 2px 2px;font-size:10.5px;color:#8fa697}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------------- 새 버전 띠 ---------------- */
  var barEl = null;
  function ensureBar() {
    if (barEl && document.body.contains(barEl)) return barEl;
    barEl = document.createElement('div');
    barEl.className = 'updbar';
    barEl.id = 'updBar';
    barEl.hidden = true;
    barEl.innerHTML = '<span class="ub-ic">✨</span><span class="ub-txt"><b>새 버전이 나왔어요</b>' +
      '<small id="updBarSub">지금 화면은 구버전 — 눌러서 바로 바꿀 수 있어요</small></span>' +
      '<button class="ub-go" type="button" id="updGo">🔄 업데이트</button>' +
      '<button class="ub-x" type="button" id="updX" aria-label="닫기">✕</button>';
    document.body.appendChild(barEl);
    barEl.querySelector('#updGo').addEventListener('click', function () { hardUpdate(pendingBuild); });
    barEl.querySelector('#updX').addEventListener('click', function () {
      try { sessionStorage.setItem(DISMISS_KEY, pendingBuild); } catch (e) { /* ignore */ }
      barEl.hidden = true;
    });
    return barEl;
  }
  var pendingBuild = '';
  function showBar(build) {
    pendingBuild = build;
    try { if (sessionStorage.getItem(DISMISS_KEY) === build) return; } catch (e) { /* ignore */ }
    var el = ensureBar();
    var sub = el.querySelector('#updBarSub');
    if (sub) sub.textContent = '지금 v' + APP_VERSION + ' · 새 빌드 ' + build + ' — 눌러서 바로 바꿀 수 있어요';
    el.hidden = false;
  }

  function clearCaches() {
    try {
      if (window.caches && caches.keys) {
        caches.keys().then(function (keys) {
          keys.forEach(function (k) { try { caches.delete(k); } catch (e) { /* ignore */ } });
        }).catch(function () { /* ignore */ });
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations().then(function (rs) {
          rs.forEach(function (r) { try { r.unregister(); } catch (e) { /* ignore */ } });
        }).catch(function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }
  function hardUpdate(build) {
    clearCaches();
    var u;
    try { u = new URL(location.href); } catch (e) { location.reload(); return; }
    if (build) u.searchParams.set('v', build);
    else u.searchParams.set('v', String(Date.now()));
    u.searchParams.set('_r', String(Date.now()));
    location.replace(u.toString());
  }
  window.HMUpdateNow = hardUpdate;

  /* ---------------- 버전 확인 ---------------- */
  function inRoom() {
    try { return !!(window.Online && window.Online.O && window.Online.O.roomId); } catch (e) { return false; }
  }
  function check() {
    if (!window.fetch) return;
    if (!/^https?:$/.test(location.protocol)) return;
    fetch('./' + VERSION_URL + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var srv = j && j.build ? String(j.build) : '';
        if (!srv || !APP_BUILD || srv === APP_BUILD) return;
        /* 게임 중이든 아니든 판을 끊지 않는다 — 띠만 띄우고, 누를 때 바뀐다.
           (첫 로드 때는 index.html 의 캐시 버스팅이 이미 새 주소로 한 번 열어 준다) */
        showBar(srv);
      })
      .catch(function () { /* 오프라인 등 → 그냥 진행 */ });
  }

  /* ---------------- 📋 패치 노트 ---------------- */
  var pnHost = null;
  function buildNotes() {
    return '<div class="pn-list">' + NOTES.map(function (n) {
      return '<section class="pn-card' + (n.latest ? ' latest' : '') + '">' +
        '<div class="pn-head"><b>v' + n.v + '</b><span>' + (n.date || '') + '</span>' +
        (n.latest ? '<em>최신</em>' : '') + '</div>' +
        '<ul>' + n.items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '</section>';
    }).join('') + '</div>' +
      '<p class="pn-foot">지금 화면 v' + APP_VERSION + ' · 빌드 ' + (APP_BUILD || '—') +
      ' · 새 버전이 나오면 화면 위에 🔄 업데이트 띠가 뜹니다.</p>';
  }
  function openNotes() {
    if (!pnHost) {
      pnHost = document.createElement('div');
      pnHost.className = 'modal meta-modal';
      pnHost.id = 'patchModal';
      pnHost.hidden = true;
      pnHost.innerHTML = '<div class="sheet meta"><div class="sheet-head"><h2>📋 패치 노트</h2>' +
        '<span class="mh-gems">v' + APP_VERSION + ' · 텍사스 홀덤</span>' +
        '<button class="icon-x" type="button" aria-label="닫기" data-pn-close="1">✕</button></div>' +
        '<div class="meta-scroll" id="patchBody"></div></div>';
      document.body.appendChild(pnHost);
      pnHost.addEventListener('click', function (e) {
        if (e.target.closest('[data-pn-close]')) { pnHost.hidden = true; }
      });
    }
    var body = pnHost.querySelector('#patchBody');
    if (body) body.innerHTML = buildNotes();
    pnHost.hidden = false;
    try { if (window.HM && HM.sfx) HM.sfx('open'); } catch (e) { /* ignore */ }
  }
  window.HMOpenNotes = openNotes;

  function bind() {
    var chip = document.getElementById('verChip');
    if (chip) {
      chip.addEventListener('click', function (e) { e.preventDefault(); openNotes(); });
    }
    var chip2 = document.getElementById('buildChip');
    if (chip2) chip2.addEventListener('click', function (e) { e.preventDefault(); openNotes(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') check();
    });
    window.addEventListener('focus', function () { check(); });
    window.addEventListener('online', function () { check(); });
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(check, POLL_MS);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
