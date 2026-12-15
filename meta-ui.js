/* 텍사스 홀덤 — 메타 화면 (홈 배지 · 자산 확장 · 순위표 · 모드 카드 · 꾸미기/상자/보스/업적/친구/저장 코드)
 *  상태·계산은 meta-core.js, 아이템 목록은 meta-catalog.js.
 */
(function () {
  'use strict';
  var CAT = window.HMCat;
  var HM = window.HM;
  if (!CAT || !HM) return;
  var $ = function (id) { return document.getElementById(id); };
  /* 코어의 '상자 열기'(구매) 와 화면 열기를 구분한다 */
  var buyBox = HM.openBox;
  var money = function (n) { return (Math.round(Number(n) || 0)).toLocaleString('ko-KR'); };
  function App() { return window.HoldemApp || null; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function toast(msg, bad) {
    var A = App();
    if (A && A.toast) A.toast(msg);
    else if (window.console) console.log(msg);
  }

  /* =========================================================
     공통 조각
     ========================================================= */
  function frameClass(fr) { return 'fx-' + (fr || 'f0'); }
  function bdClass(bd) { return 'bd-' + (bd || 'b0'); }
  function avOf(avId) {
    var it = HM.itemOf('av', avId || 'a0');
    return it ? it.e : '♠';
  }
  function titleOf(tiId) {
    var it = HM.itemOf('ti', tiId || '');
    return it && it.id ? it.name : '';
  }
  function dex(bd) {
    var e = HM.itemOf('bd', bd || 'b0');
    return { id: bd || 'b0', name: e ? e.name : '기본 펠트' };
  }

  /* 아바타 + 테두리 묶음 */
  function avaHtml(d, cls) {
    d = d || {};
    return '<span class="ava ' + frameClass(d.fr) + (cls ? ' ' + cls : '') + '"><i>' + esc(avOf(d.av)) + '</i></span>';
  }

  function profileCardHtml(d, opts) {
    d = d || {}; opts = opts || {};
    var t = titleOf(d.ti);
    return '<div class="pfcard ' + bdClass(d.bd) + '">' +
      '<div class="pfcard-bg" aria-hidden="true"></div>' +
      '<div class="pfcard-in">' +
        avaHtml(d, 'lg') +
        '<div class="pfcard-txt"><b>' + esc(opts.name || '나') + '</b>' +
          (t ? '<span class="pfcard-title">' + esc(t) + '</span>' : '<span class="pfcard-title off">칭호 없음</span>') +
          (opts.sub ? '<span class="pfcard-sub">' + opts.sub + '</span>' : '') +
        '</div>' +
      '</div>' +
      (opts.foot || '') +
    '</div>';
  }

  /* =========================================================
     테마 (배경) 적용
     ========================================================= */
  function applyTheme() {
    var bd = HM.decor().bd;
    document.body.dataset.bd = bd;
    var home = $('home');
    if (home) home.dataset.bd = bd;
    var felt = document.querySelector('.felt');
    if (felt) felt.dataset.bd = bd;
  }

  /* =========================================================
     홈 상단 프로필 배지 · 효과음 · 접속 인원
     ========================================================= */
  function paintTop() {
    var d = HM.decor();
    var O = window.Online && window.Online.O;
    var nick = (O && O.user && O.profile && O.profile.nickname) || '로그인';
    var on = !!(O && O.user);
    var t = titleOf(d.ti);

    var wrap = $('homeNick');
    if (wrap) {
      wrap.classList.toggle('on', on);
      wrap.classList.toggle(frameClass(d.fr), true);
      wrap.setAttribute('data-fr', d.fr);
    }
    var av = $('homeNickAv');
    if (av) {
      av.textContent = on ? avOf(d.av) : '?';
      av.className = 'hp-av ' + frameClass(on ? d.fr : 'f0');
    }
    var nm = $('homeNickName');
    if (nm) nm.textContent = on ? nick : '로그인';
    var tt = $('homeTitleChip');
    if (tt) {
      if (t) { tt.textContent = t; tt.hidden = false; tt.classList.remove('off'); }
      else { tt.textContent = ''; tt.hidden = true; }
    }
    var gm = $('homeGems'); if (gm) gm.textContent = '💎 ' + money(HM.gems());
    var gm2 = $('ccGems'); if (gm2) gm2.innerHTML = '💎 <b>' + money(HM.gems()) + '</b>';
    var snd = $('homeSound'); if (snd) snd.textContent = HM.soundOn() ? '🔊' : '🔇';
    var snd2 = $('topSound'); if (snd2) snd2.textContent = HM.soundOn() ? '🔊' : '🔇';

    // 게임 상단 바 프로필 배지
    var tp = $('topProfile');
    if (tp) {
      tp.innerHTML = avaHtml(d, 'sm') + '<b>' + esc(on ? nick : '게스트') + '</b>' +
        (t ? '<i class="tp-title">' + esc(t) + '</i>' : '') + '<i class="tp-cos">꾸미기</i>';
      tp.hidden = false;
    }

    // 접속 인원 (순위표 최근 활동 5분)
    var el = $('homeOnlineCount');
    var n = HM.onlineCount();
    if (el) {
      if (HM.lb && HM.lb.state === 'ok') {
        el.textContent = '🟢 접속 ' + n + '명';
        el.title = '지금 접속 중인 플레이어 — 눌러서 목록 보기';
      } else if (O && O.user) {
        el.textContent = '🟢 접속 ' + n + '명';
        el.title = '순위표 공개 전 — 내 접속만 표시';
      } else {
        el.textContent = '⚪ 접속 —';
        el.title = '로그인하면 실시간 접속자가 보여요';
      }
    }
    var rn = $('rkLiveN');
    if (rn) rn.textContent = String(n);
    if (!$('liveModal') || $('liveModal').hidden) return;
    paintLive();
  }

  /* =========================================================
     자산 카드 확장 — 오늘 수익률 · 보석 · 상자
     ========================================================= */
  function paintAssets() {
    var t = HM.today();
    var rateEl = $('ccRate'), baseEl = $('ccBase'), spentEl = $('ccSpent');
    if (rateEl) {
      var up = t.net > 0, down = t.net < 0;
      var txt = t.base > 0 ? ((up ? '+' : '') + t.rate.toFixed(1) + '%') : '—';
      rateEl.textContent = '오늘 ' + txt;
      rateEl.classList.toggle('up', up);
      rateEl.classList.toggle('down', down);
      rateEl.title = '오늘 손익 ' + (t.net >= 0 ? '+' : '−') + money(Math.abs(t.net)) + '칩';
    }
    if (baseEl) baseEl.textContent = '기준 ' + money(t.base) + '칩';
    if (spentEl) {
      spentEl.textContent = t.spent > 0 ? '소비 ' + money(t.spent) + '칩' : '';
      spentEl.hidden = !(t.spent > 0);
    }
    var g = HM.gems();
    var gb = $('ccGems');
    if (gb) gb.innerHTML = '💎 <b>' + money(g) + '</b>';
    var ach = HM.claimableCount();
    var ab = $('homeAchBar');
    if (ab) {
      var pr = HM.achProgress();
      ab.innerHTML = '<span>🏅 업적</span><b>' + pr.done + '/' + pr.total + '</b>' + (ach ? '<i class="ub-dot">' + ach + '</i>' : '');
    }
    var nx = $('ccBoxNext');
    if (nx) nx.textContent = '일반 ' + money(CAT.BOXES[0].price) + '칩~';
    var bp = $('bossProg');
    if (bp) bp.textContent = HM.bossMax() + '/' + CAT.BOSSES.length;
    var ap = $('achProg');
    if (ap) ap.textContent = pr.done + '/' + pr.total;
    var bs = $('bossSub');
    if (bs) {
      var mx = HM.bossMax();
      bs.textContent = mx >= CAT.BOSSES.length ? '전설의 샤크 격파!' : (mx ? mx + '단계 클리어 · 다음 ' + CAT.BOSSES[mx].name : '루키 → 전설의 샤크 6단계');
    }
    /* 다음 목표 — 왼쪽 자산 카드의 빈 공간을 의미 있게 채운다 */
    var goal = $('ccGoal');
    if (goal) {
      var lv = Math.min(CAT.BOSSES.length, HM.bossMax() + 1);
      var nb = CAT.BOSSES[lv - 1];
      var bpct = Math.round((HM.bossMax() / CAT.BOSSES.length) * 100);
      var apct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
      var nextAch = null;
      HM.achList().forEach(function (a) { if (!nextAch && !a.done) nextAch = a; });
      goal.innerHTML =
        '<div class="cg-row"><span>🦈 다음 보스</span><b>' + esc(nb.name) + ' · ' + money(nb.entry) + '칩</b></div>' +
        '<div class="cg-bar"><i style="width:' + bpct + '%"></i></div>' +
        '<div class="cg-row ach"><span>🏅 ' + (nextAch ? esc(nextAch.name) : '모든 업적 달성') + '</span><b>' + pr.done + '/' + pr.total + '</b></div>' +
        '<div class="cg-bar ach"><i style="width:' + apct + '%"></i></div>' +
        (ach ? '<button class="cg-claim" type="button" id="cgClaim">받을 보상 ' + ach + '개</button>' : '');
      var cg = $('cgClaim');
      if (cg) cg.onclick = function () { openAch(); };
    }
    /* 최근 만난 상대 — 온라인 방에서 만난 사람 */
    var rec = $('ccRecent');
    if (rec) {
      var list = HM.recent().slice(0, 3);
      rec.innerHTML = '<div class="cr-cap">최근 만난 상대</div>' +
        (list.length
          ? '<div class="cr-list">' + list.map(function (p) {
            return '<span class="cr-chip" title="친구로 추가">' + esc(Array.from(p.name)[0] || '?') + '</span>';
          }).join('') + '<button class="cr-add" type="button" id="crAdd">👥 친구 관리</button></div>'
          : '<div class="cr-empty">온라인 방에서 함께 한 사람이 여기에 남아요</div>');
      var cr = $('crAdd');
      if (cr) cr.onclick = function () { openFriend(); };
    }
  }

  /* =========================================================
     순위표
     ========================================================= */
  var rkTab = 'today';
  function rateText(net, rate) {
    var pct = Number(rate) || 0;
    return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
  }
  function rkRowHtml(r, i) {
    var d = { av: r.av, fr: r.fr, ti: r.ti, bd: r.bd };
    var t = titleOf(r.ti);
    var rank = i + 1;
    var medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank);
    var val = rkTab === 'today'
      ? '<b class="rk-net ' + (r.todayNet > 0 ? 'up' : r.todayNet < 0 ? 'down' : '') + '">' +
        (r.todayNet > 0 ? '+' : r.todayNet < 0 ? '−' : '') + money(Math.abs(r.todayNet)) + '</b>' +
        '<span class="rk-rate ' + (r.todayNet > 0 ? 'up' : r.todayNet < 0 ? 'down' : '') + '">' + rateText(r.todayNet, r.todayRate) + '</span>'
      : '<b class="rk-net">' + money(r.total) + '</b><span class="rk-rate">지갑 ' + money(r.chips) + '</span>';
    return '<button class="rk-row' + (r.isMe ? ' me' : '') + '" type="button" data-rk-user="' + esc(r.uid) + '" title="프로필 보기">' +
      '<span class="rk-rank' + (rank <= 3 ? ' top' : '') + '">' + medal + '</span>' +
      avaHtml(d, 'xs') +
      '<span class="rk-id"><b>' + esc(r.name || '이름 없음') + '</b>' +
        '<span>' + (t ? esc(t) : '칭호 없음') + (r.rival ? '<i class="rk-tag">연습</i>' : (r.isMe ? '<i class="rk-tag me">나</i>' : '')) + '</span>' +
      '</span>' +
      '<span class="rk-val">' + val + '</span>' +
    '</button>';
  }
  function paintRank() {
    var body = $('rkBody');
    if (!body) return;
    var res = HM.lbRows();
    var rows = res.rows.slice();
    if (rkTab === 'today') {
      rows.sort(function (a, b) { return (b.todayNet - a.todayNet) || (b.total - a.total); });
    } else {
      rows.sort(function (a, b) { return (b.total - a.total) || (b.todayNet - a.todayNet); });
    }
    var top = rows.slice(0, 8);
    var html = '';
    if (!top.length) {
      html = '<div class="rk-empty">순위표를 불러오는 중이에요…</div>';
    } else {
      html = top.map(rkRowHtml).join('');
    }
    body.innerHTML = html;
    var foot = $('rkFoot');
    if (foot) {
      if (res.source === 'public') foot.textContent = '접속 중인 플레이어 기록 · 20초마다 갱신';
      else if (HM.lb && HM.lb.state === 'denied') foot.textContent = '전체 순위는 Firestore 규칙을 게시하면 켜져요 · 지금은 연습 라이벌과 함께 보여요';
      else if (!(window.Online && window.Online.O && window.Online.O.user)) foot.textContent = '로그인하면 친구들과 같은 순위표에서 겨룰 수 있어요 · 지금은 연습 라이벌';
      else foot.textContent = '연습 라이벌과 함께 보여요 · 로그인 기록이 쌓이면 자동으로 바뀌어요';
    }
    var tabs = $('rkTabs');
    if (tabs) {
      Array.prototype.forEach.call(tabs.querySelectorAll('[data-rk]'), function (b) {
        b.classList.toggle('on', b.dataset.rk === rkTab);
      });
    }
  }

  /* =========================================================
     모달 뼈대 (한 번만 만든다)
     ========================================================= */
  var built = false;
  function buildModals() {
    if (built) return;
    built = true;
    var host = document.createElement('div');
    host.id = 'metaHost';
    host.innerHTML = [
      /* 꾸미기 · 상점 */
      '<div class="modal meta-modal" id="metaModal" hidden><div class="sheet meta">',
      '<div class="sheet-head"><h2>내 계정 꾸미기</h2><span class="mh-gems" id="metaGems">💎 0</span>',
      '<button class="icon-x" type="button" data-mclose="metaModal" aria-label="닫기">✕</button></div>',
      '<div class="meta-body"><aside class="meta-preview" id="metaPreview"></aside><div class="meta-main">',
      '<div class="meta-tabs" id="metaTabs" role="tablist">',
      '<button type="button" data-mtab="cos" class="on">🎨 꾸미기</button>',
      '<button type="button" data-mtab="em">😀 이모티콘</button>',
      '</div>',
      '<div class="meta-filters" id="metaFilters"></div>',
      '<div class="meta-scroll" id="metaScroll"></div>',
      '</div></div>',
      '<div class="meta-confirm" id="metaConfirm" hidden></div>',
      '</div></div>',
      /* 상자 뽑기 */
      '<div class="modal meta-modal" id="boxModal" hidden><div class="sheet box">',
      '<div class="sheet-head"><h2>🎁 상자 뽑기</h2><span class="mh-gems" id="boxGems">💎 0</span>',
      '<button class="icon-x" type="button" data-mclose="boxModal" aria-label="닫기">✕</button></div>',
      '<div class="box-body" id="boxBody"></div>',
      '<div class="box-open" id="boxOpen" hidden></div>',
      '</div></div>',
      /* 보스전 */
      '<div class="modal meta-modal" id="bossModal" hidden><div class="sheet boss">',
      '<div class="sheet-head"><h2>1:1 보스전</h2><span class="mh-gems" id="bossGems">💎 0</span>',
      '<button class="icon-x" type="button" data-mclose="bossModal" aria-label="닫기">✕</button></div>',
      '<div class="boss-body" id="bossBody"></div>',
      '</div></div>',
      /* 업적 */
      '<div class="modal meta-modal" id="achModal" hidden><div class="sheet ach">',
      '<div class="sheet-head"><h2>기록 업적</h2><span class="mh-gems" id="achGems">💎 0</span>',
      '<button class="icon-x" type="button" data-mclose="achModal" aria-label="닫기">✕</button></div>',
      '<div class="ach-body" id="achBody"></div>',
      '</div></div>',
      /* 친구 */
      '<div class="modal meta-modal" id="friendModal" hidden><div class="sheet friend">',
      '<div class="sheet-head"><h2>👥 친구</h2>',
      '<button class="icon-x" type="button" data-mclose="friendModal" aria-label="닫기">✕</button></div>',
      '<div class="friend-body" id="friendBody"></div>',
      '</div></div>',
      /* 저장 코드 */
      '<div class="modal meta-modal" id="saveModal" hidden><div class="sheet save">',
      '<div class="sheet-head"><h2>💾 저장 코드</h2>',
      '<button class="icon-x" type="button" data-mclose="saveModal" aria-label="닫기">✕</button></div>',
      '<div class="save-body" id="saveBody"></div>',
      '</div></div>',
      /* 상대 프로필 */
      '<div class="modal meta-modal" id="userModal" hidden><div class="sheet user">',
      '<div class="sheet-head"><h2>프로필</h2><button class="icon-x" type="button" data-mclose="userModal" aria-label="닫기">✕</button></div>',
      '<div class="user-body" id="userBody"></div>',
      '</div></div>',
      /* 실시간 접속자 */
      '<div class="modal meta-modal" id="liveModal" hidden><div class="sheet live">',
      '<div class="sheet-head"><h2>👥 실시간 접속자</h2><span class="mh-gems" id="liveSub">0명 접속 중</span>',
      '<button class="icon-x" type="button" data-mclose="liveModal" aria-label="닫기">✕</button></div>',
      '<div class="live-body" id="liveBody"></div>',
      '<p class="live-foot" id="liveFoot"></p>',
      '</div></div>',
      /* 업적 알림 */
      '<div class="meta-toast" id="metaToast" hidden></div>'
    ].join('');
    document.body.appendChild(host);

    host.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mclose]') : null;
      if (t) { closeModal(t.dataset.mclose); }
    });
    bindMeta();
    bindBox();
    bindBoss();
    bindAch();
    bindFriend();
    bindSave();
    bindUser();
  }

  function openModal(id) {
    var m = $(id);
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('meta-open');
    HM.sfx('open');
  }
  function closeModal(id) {
    var m = $(id);
    if (m) m.hidden = true;
    if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('meta-open');
  }
  HM.openModal = openModal; HM.closeModal = closeModal;

  /* =========================================================
     꾸미기 · 상점
     ========================================================= */
  var mTab = 'cos';
  var mKind = 'av';
  var mFilter = 'all';
  var pendingBuy = null;

  function paintPreview() {
    var box = $('metaPreview');
    if (!box) return;
    var d = HM.decor();
    var t = HM.today();
    box.innerHTML = profileCardHtml(d, {
      name: (window.Online && window.Online.O && window.Online.O.profile && window.Online.O.profile.nickname) || '나',
      sub: '<i>' + esc(dex(d.bd).name) + '</i>',
      foot: '<div class="pfcard-stats"><span>지갑 <b>' + money(HM.wallet()) + '</b></span>' +
            '<span>통장 <b>' + money(HM.bank()) + '</b></span>' +
            '<span>보석 <b>' + money(HM.gems()) + '</b></span></div>' +
            '<div class="pfcard-day">오늘 ' + (t.base > 0 ? (t.net > 0 ? '+' : '') + t.rate.toFixed(1) + '%' : '—') + '</div>'
    }) +
      '<div class="pv-eq">' + ['av', 'fr', 'ti', 'bd'].map(function (k) {
        var it = HM.itemOf(k, d[k]);
        var nm = it ? (it.id ? it.name : '없음') : '없음';
        var ic = { av: '😀', fr: '⭕', ti: '🏷️', bd: '🖼️' }[k];
        return '<div class="pv-eq-row"><span>' + ic + ' ' + (CAT.KIND_LABEL[k] || '') + '</span><b>' + esc(nm) + '</b></div>';
      }).join('') + '</div>' +
      '<div class="pv-hint">장착한 아바타 · 테두리 · 칭호 · 배경은 홈·순위표·테이블 좌석에 함께 보여요.</div>' +
      '<div class="pv-btns"><button type="button" data-pv-ach="1">🏆 업적 보기</button>' +
        '<button type="button" data-pv-live="1">👥 접속자</button></div>';
  }

  function itemState(it, kind) {
    if (HM.owns(kind, it.id)) {
      var eq = HM.decor()[kind] === it.id;
      return eq ? { key: 'on', label: '장착 중' } : { key: 'own', label: '장착' };
    }
    if (it.gacha) return { key: 'gacha', label: CAT.RARITY[it.rarity] ? CAT.RARITY[it.rarity].name + ' 상자' : '상자 한정' };
    if (it.gem) return { key: 'gem', label: '💎 ' + money(it.gem) };
    if (it.price) return { key: 'price', label: money(it.price) + '칩' };
    if (it.req || it.ch) return HM.unlocked(it) ? { key: 'free', label: '받기' } : { key: 'lock', label: HM.reqText(it) };
    return { key: 'lock', label: '잠김' };
  }

  function itemArt(kind, it) {
    if (kind === 'av') return '<span class="ci-av">' + esc(it.e) + '</span>';
    if (kind === 'fr') return '<span class="ci-fr ' + frameClass(it.id) + '"><i></i></span>';
    if (kind === 'ti') return '<span class="ci-ti">' + esc(it.id ? it.name : '없음') + '</span>';
    if (kind === 'bd') return '<span class="ci-bd ' + bdClass(it.id) + '"></span>';
    return '<span class="ci-em">' + esc(it.e) + '</span>';
  }

  function paintFilters() {
    var box = $('metaFilters');
    if (!box) return;
    if (mTab === 'em') { box.innerHTML = '<span class="mf-note">게임 중 채팅·테이블에서 바로 띄울 수 있어요</span>'; return; }
    var f = [
      { k: 'all', label: '전체' }, { k: 'own', label: '보유' },
      { k: 'gem', label: '💎 보석 상점' }, { k: 'gacha', label: '🎁 상자 한정' }
    ];
    box.innerHTML = f.map(function (x) {
      return '<button type="button" data-mfilter="' + x.k + '"' + (mFilter === x.k ? ' class="on"' : '') + '>' + x.label + '</button>';
    }).join('');
  }

  function cosItems(kind) {
    var list = HM.listOf(kind).slice();
    if (mFilter === 'own') list = list.filter(function (it) { return HM.owns(kind, it.id); });
    else if (mFilter === 'gem') list = list.filter(function (it) { return it.gem; });
    else if (mFilter === 'gacha') list = list.filter(function (it) { return it.gacha; });
    // 보유 → 장착 가능 → 구매 가능 → 잠김 순
    var order = { on: 0, own: 1, price: 2, gem: 3, free: 4, gacha: 5, lock: 6 };
    return list.sort(function (a, b) {
      var sa = itemState(a, kind).key, sb = itemState(b, kind).key;
      return (order[sa] || 9) - (order[sb] || 9);
    });
  }

  function paintCos() {
    var box = $('metaScroll');
    if (!box) return;
    var tabs = $('metaTabs');
    if (tabs) Array.prototype.forEach.call(tabs.querySelectorAll('[data-mtab]'), function (b) {
      b.classList.toggle('on', b.dataset.mtab === mTab);
    });
    paintPreview();
    paintFilters();
    if (mTab === 'em') {
      var list = HM.listOf('em');
      var owned = list.filter(function (e) { return HM.owns('em', e.id); });
      box.innerHTML =
        '<div class="em-grid">' + owned.map(function (e) {
          return '<button class="em-item" type="button" data-em="' + e.id + '" title="' + esc(e.name) + '">' + esc(e.e) + '</button>';
        }).join('') + '</div>' +
        '<p class="cos-hint">이모티콘을 누르면 게임 중 테이블에 말풍선으로 뜨고 채팅에도 남아요. 새 이모티콘은 🎁 상자에서 나와요.</p>' +
        '<div class="em-shop"><b>더 모으기</b>' + list.filter(function (e) { return e.gem; }).map(function (e) {
          var own = HM.owns('em', e.id);
          return '<button class="em-buy' + (own ? ' own' : '') + '" type="button" data-embuy="' + e.id + '">' +
            esc(e.e) + ' <span>' + (own ? '보유' : '💎 ' + e.gem) + '</span></button>';
        }).join('') + '</div>';
      return;
    }
    var kinds = [['av', '아바타'], ['fr', '테두리'], ['ti', '칭호'], ['bd', '배경']];
    var items = cosItems(mKind);
    var body = '<div class="cos-kinds">' + kinds.map(function (k) {
      return '<button type="button" data-mkind="' + k[0] + '"' + (mKind === k[0] ? ' class="on"' : '') + '>' + k[1] + '</button>';
    }).join('') + '</div>';
    body += '<div class="cos-grid">' + items.map(function (it) {
      var st = itemState(it, mKind);
      return '<button class="cos-item ' + st.key + '" type="button" data-mitem="' + esc(it.id) + '">' +
        '<span class="ci-art">' + itemArt(mKind, it) + '</span>' +
        '<b class="ci-name">' + esc(it.name) + '</b>' +
        (it.note ? '<span class="ci-note">' + esc(it.note) + '</span>' : '') +
        '<span class="ci-state">' + esc(st.label) + '</span>' +
      '</button>';
    }).join('') + '</div>';
    if (mKind === 'bd') body += '<p class="cos-hint">배경은 <b>홈 전체 · 프로필 카드 · 테이블 펠트</b>에 함께 적용돼요.</p>';
    if (mKind === 'ti') body += '<p class="cos-hint">칭호는 닉네임 옆에 표시되고 순위표·좌석에도 보여요.</p>';
    box.innerHTML = body;
  }

  function askBuy(kind, id) {
    var it = HM.itemOf(kind, id);
    if (!it) return;
    var box = $('metaConfirm');
    if (!box) return;
    pendingBuy = { kind: kind, id: id };
    var price = it.gem ? '💎 ' + money(it.gem) : (it.price ? money(it.price) + '칩' : '무료');
    box.hidden = false;
    box.innerHTML = '<span class="cf-txt"><b>' + esc(it.name) + '</b> (' + (CAT.KIND_LABEL[kind] || '') + ') · ' + price + '</span>' +
      '<button class="cf-no" type="button" data-cf="no">취소</button>' +
      '<button class="cf-yes" type="button" data-cf="yes">구매</button>';
  }
  function hideAsk() { var b = $('metaConfirm'); if (b) { b.hidden = true; b.innerHTML = ''; } pendingBuy = null; }

  function bindMeta() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var tab = t.closest('[data-mtab]');
      if (tab) { mTab = tab.dataset.mtab; mFilter = 'all'; hideAsk(); paintCos(); HM.sfx('click'); return; }
      var kind = t.closest('[data-mkind]');
      if (kind) { mKind = kind.dataset.mkind; hideAsk(); paintCos(); HM.sfx('click'); return; }
      var fl = t.closest('[data-mfilter]');
      if (fl) { mFilter = fl.dataset.mfilter; paintCos(); HM.sfx('click'); return; }
      var cf = t.closest('[data-cf]');
      if (cf) {
        if (cf.dataset.cf === 'no') { hideAsk(); return; }
        if (pendingBuy) {
          var pb = pendingBuy;
          var res = HM.buy(pb.kind, pb.id);
          hideAsk();
          if (res.err) { toast(res.err); HM.sfx('error'); return; }
          toast('구매했어요! 바로 장착할 수 있어요');
          HM.equip(pb.kind, pb.id);
          paintCos();
        }
        return;
      }
      var item = t.closest('[data-mitem]');
      if (item) {
        var id = item.dataset.mitem;
        var it = HM.itemOf(mKind, id);
        if (!it) return;
        if (HM.owns(mKind, id)) {
          if (mKind === 'ti' && it.id === '') { HM.equip(mKind, ''); paintCos(); return; }
          var r = HM.equip(mKind, id);
          if (r.err) toast(r.err);
          paintCos();
          return;
        }
        if (it.gacha) { toast('상자에서만 나오는 한정 아이템이에요 — 🎁 상자 뽑기에서 도전!'); return; }
        if (it.gem || it.price) { askBuy(mKind, id); HM.sfx('click'); return; }
        if (it.req || it.ch) {
          if (HM.unlocked(it)) { HM.grant(mKind, id); HM.equip(mKind, id); saveMeta(); paintCos(); toast('잠금이 풀렸어요 — 장착했어요'); }
          else toast('아직 잠겨 있어요 — ' + HM.reqText(it) + ' 조건을 달성하면 열려요');
          return;
        }
        return;
      }
      var em = t.closest('[data-em]');
      if (em) { sendEmote(em.dataset.em); return; }
      if (t.closest('[data-pv-ach]')) { closeModal('metaModal'); openAch(); return; }
      if (t.closest('[data-pv-live]')) { closeModal('metaModal'); openLive(); return; }
      var eb = t.closest('[data-embuy]');
      if (eb) {
        var eid = eb.dataset.embuy;
        var eit = HM.itemOf('em', eid);
        if (!eit) return;
        if (HM.owns('em', eid)) { sendEmote(eid); return; }
        var r2 = HM.buy('em', eid);
        if (r2.err) { toast(r2.err); HM.sfx('error'); return; }
        toast('이모티콘을 샀어요!');
        paintCos();
      }
    });
  }
  function saveMeta() { HM.save && HM.save(true); }

  function openDeco(tab) {
    buildModals();
    if (tab) mTab = tab;
    paintCos();
    var g = $('metaGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    openModal('metaModal');
  }
  HM.openDeco = openDeco;

  /* =========================================================
     상자 뽑기
     ========================================================= */
  var boxProbOpen = false;
  function boxCardHtml(b) {
    var odds = HM.boxOdds(b);
    return '<article class="box-card ' + b.tone + '">' +
      '<div class="bc-top"><span class="bc-ic">' + b.ic + '</span><div class="bc-tt"><b>' + esc(b.name) + '</b><span>' + esc(b.note) + '</span></div></div>' +
      '<div class="bc-odds">' + odds.map(function (o) {
        return '<span class="bc-odd ' + o.rarity + '"><i></i>' + CAT.RARITY[o.rarity].name + ' ' + o.pct + '%</span>';
      }).join('') + '</div>' +
      '<div class="bc-buy">' +
        '<button class="bc-1" type="button" data-box="' + b.id + '" data-n="1">1회 · ' + money(b.price) + '칩</button>' +
        '<button class="bc-5" type="button" data-box="' + b.id + '" data-n="5">5연차 · ' + money(b.price * 5) + '칩</button>' +
      '</div>' +
      '<p class="bc-note">' + (b.id === 'box1' ? '5연차는 고급 등급 1개 이상 보장' : b.id === 'box2' ? '5연차는 고급 등급 1개 이상 보장' : '5연차는 희귀 등급 1개 이상 보장') +
      ' · 중복은 등급별 💎 보석으로 환급</p>' +
    '</article>';
  }
  function paintBox() {
    var body = $('boxBody');
    if (!body) return;
    var g = $('boxGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    body.innerHTML =
      '<div class="box-head"><div class="bh-wallet"><span>지갑 <b>' + money(HM.wallet()) + '</b></span>' +
        '<span>통장 <b>' + money(HM.bank()) + '</b></span></div>' +
        '<button class="bh-prob" type="button" data-prob="1">확률 · 구성 보기</button></div>' +
      '<div class="box-list">' + CAT.BOXES.map(boxCardHtml).join('') + '</div>' +
      '<div class="box-extra" id="boxExtra"' + (boxProbOpen ? '' : ' hidden') + '>' +
        '<div class="bx-grid">' + CAT.RARITY_ORDER.map(function (r) {
          var pool = CAT.BOX_POOL[r] || [];
          return '<div class="bx-col ' + r + '"><b>' + CAT.RARITY[r].ic + ' ' + CAT.RARITY[r].name + '</b>' +
            '<span class="bx-refund">중복 시 💎' + CAT.RARITY[r].refund + '</span>' +
            '<div class="bx-items">' + pool.map(function (p) {
              var it = HM.itemOf(p.kind, p.id);
              return '<span class="bx-it">' + (p.kind === 'av' || p.kind === 'em' ? esc(it.e) : esc(it.name)) + '</span>';
            }).join('') + '</div></div>';
        }).join('') + '</div>' +
        '<p class="cos-hint">등급이 먼저 뽑히고, 그 등급의 꾸미기 중 하나가 나옵니다(이미 가진 것은 💎로 환급). 상자마다 보석·칩이 함께 나올 확률이 따로 있어요.</p>' +
      '</div>';
  }

  function revealBox(res) {
    var host = $('boxOpen');
    if (!host) return;
    host.hidden = false;
    var cards = res.items.map(function (it, i) {
      var m = it.main;
      var r = m.rarity || 'common';
      var title, art, sub;
      if (m.type === 'cos') {
        var cos = HM.itemOf(m.kind, m.id);
        title = cos ? cos.name : m.id;
        if (m.kind === 'av' || m.kind === 'em') art = cos ? esc(cos.e) : '🎁';
        else if (m.kind === 'fr') art = '<span class="ci-fr ' + frameClass(m.id) + '"><i></i></span>';
        else if (m.kind === 'bd') art = '<span class="ci-bd ' + bdClass(m.id) + '"></span>';
        else art = '🏷️';
        sub = (CAT.KIND_LABEL[m.kind] || '') + (m.dup ? ' · 중복 💎' + m.refund : '');
      } else {
        title = '💎 ' + money(m.amount) + ' 보석';
        art = '💎'; sub = '보석 당첨';
      }
      var extra = '';
      if (it.extra && it.extra.type === 'gem') extra = '<span class="bo-extra">+💎' + money(it.extra.amount) + '</span>';
      if (it.extra && it.extra.type === 'chips') extra = '<span class="bo-extra">+' + money(it.extra.amount) + '칩</span>';
      return '<div class="bo-card ' + r + '" style="animation-delay:' + (i * 130) + 'ms">' +
        '<span class="bo-rar">' + CAT.RARITY[r].ic + ' ' + CAT.RARITY[r].name + '</span>' +
        '<span class="bo-art">' + art + '</span>' +
        '<b class="bo-name">' + esc(title) + '</b><span class="bo-sub">' + esc(sub) + '</span>' + extra +
      '</div>';
    }).join('');
    host.innerHTML = '<div class="bo-wrap"><div class="bo-head"><b>' + esc(res.box.name) + ' · ' + res.count + '개</b>' +
      '<span>' + money(res.price) + '칩 사용</span></div>' +
      '<div class="bo-list">' + cards + '</div>' +
      '<div class="bo-foot"><button class="bo-again" type="button" data-box="' + res.box.id + '" data-n="' + res.count + '">한 번 더</button>' +
      '<button class="bo-ok" type="button" data-bo-ok="1">확인</button></div></div>';
    Array.prototype.forEach.call(host.querySelectorAll('.bo-card'), function (el, i) {
      setTimeout(function () { el.classList.add('in'); }, 80 + i * 130);
    });
  }

  function bindBox() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var pb = t.closest('[data-prob]');
      if (pb) { boxProbOpen = !boxProbOpen; paintBox(); HM.sfx('click'); return; }
      var ok = t.closest('[data-bo-ok]');
      if (ok) { var o = $('boxOpen'); if (o) { o.hidden = true; o.innerHTML = ''; } paintBox(); paintAssets(); paintRank(); paintPreview(); return; }
      var bb = t.closest('[data-box]');
      if (bb) {
        var res = buyBox(bb.dataset.box, Number(bb.dataset.n) === 5 ? 5 : 1);
        if (res.err) { toast(res.err); HM.sfx('error'); return; }
        revealBox(res);
        paintAssets(); paintRank(); paintPreview();
        var g = $('boxGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
        return;
      }
    });
  }
  function showBox() {
    buildModals();
    boxProbOpen = false;
    paintBox();
    var o = $('boxOpen'); if (o) { o.hidden = true; o.innerHTML = ''; }
    openModal('boxModal');
  }
  HM.showBox = showBox;

  /* =========================================================
     1:1 보스전
     ========================================================= */
  var bossConfirm = 0;
  function rewardText(b) {
    var out = [];
    if (b.gems) out.push('💎 ' + b.gems);
    var rw = b.reward || {};
    if (rw.av) out.push('아바타 ' + (HM.itemOf('av', rw.av) || {}).name);
    if (rw.fr) out.push('테두리 ' + (HM.itemOf('fr', rw.fr) || {}).name);
    if (rw.ti) out.push('칭호 ' + (HM.itemOf('ti', rw.ti) || {}).name);
    return out.filter(Boolean).join(' · ');
  }
  function paintBoss() {
    var body = $('bossBody');
    if (!body) return;
    var g = $('bossGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var maxLv = HM.bossMax();
    body.innerHTML =
      '<div class="boss-hero"><div class="bh-l"><span class="bh-tag">최고 기록</span><b>' + (maxLv ? maxLv + '단계' : '도전 전') + '</b></div>' +
      '<div class="bh-r"><span>보유 <b>' + money(HM.assets()) + '</b>칩</span><span class="bh-sub">지갑 + 통장으로 입장료를 냅니다</span></div></div>' +
      '<div class="boss-list">' + CAT.BOSSES.map(function (b) {
        var st = HM.bossState(b.lv);
        var cls = st.cleared ? 'cleared' : (st.locked ? 'locked' : 'open');
        return '<article class="boss-card ' + b.tone + ' ' + cls + '">' +
          '<span class="bs-lv">' + b.lv + '</span>' +
          '<span class="bs-ic">' + b.ic + '</span>' +
          '<div class="bs-txt"><b>' + esc(b.name) + '<em>' + esc(b.style.label) + '</em>' + (st.cleared ? '<i class="bs-clear">클리어</i>' : '') + '</b>' +
            '<span class="bs-tag">' + esc(b.tag) + '</span>' +
            '<span class="bs-note">' + esc(b.note) + '</span>' +
            '<span class="bs-rew">입장 ' + money(b.entry) + '칩 · 보상 ' + esc(rewardText(b)) + '</span>' +
          '</div>' +
          '<button class="bs-go" type="button" data-boss="' + b.lv + '"' + (st.locked ? ' disabled' : '') + '>' +
            (st.cleared ? '다시' : (st.locked ? '잠김' : '입장')) + '</button>' +
          (bossConfirm === b.lv ? '<div class="bs-confirm"><span>입장료 ' + money(b.entry) + '칩을 내고 1:1 헤즈업을 시작할까요?</span>' +
            '<button type="button" data-boss-no="1">취소</button><button type="button" data-boss-yes="' + b.lv + '">시작</button></div>' : '') +
        '</article>';
      }).join('') + '</div>' +
      '<p class="cos-hint">보스와 나는 같은 칩으로 시작해요. 한쪽이 모두 잃으면 끝나고, 이기면 <b>보스의 칩을 전부</b> 가져옵니다. 클리어 보상은 단계당 1회.</p>';
  }
  function bindBoss() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var no = t.closest('[data-boss-no]');
      if (no) { bossConfirm = 0; paintBoss(); return; }
      var go = t.closest('[data-boss]');
      if (go) {
        bossConfirm = Number(go.dataset.boss) || 0;
        paintBoss();
        HM.sfx('click');
        return;
      }
      var yes = t.closest('[data-boss-yes]');
      if (yes) {
        var lv = Number(yes.dataset.bossYes) || 0;
        bossConfirm = 0;
        var res = HM.startBoss(lv);
        if (res.err) { toast(res.err); HM.sfx('error'); paintBoss(); return; }
        closeModal('bossModal');
        toast('보스 ' + res.boss.name + '전 시작! 헤즈업 테이블로 이동해요');
        return;
      }
    });
  }
  function openBoss() {
    buildModals();
    bossConfirm = 0;
    paintBoss();
    openModal('bossModal');
  }
  HM.openBoss = openBoss;

  /* =========================================================
     업적
     ========================================================= */
  var achTab = 1;
  function paintAch() {
    var body = $('achBody');
    if (!body) return;
    var g = $('achGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var pr = HM.achProgress();
    var pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
    var c = HM.chapterInfo(achTab);
    var tabs = CAT.CHAPTERS.map(function (ch) {
      var ci = HM.chapterInfo(ch.n);
      return '<button type="button" data-acht="' + ch.n + '"' + (achTab === ch.n ? ' class="on"' : '') + '>' +
        '<span>' + ch.ic + '</span>Chapter ' + ch.n + '<i>' + ci.done + '/' + ci.total + '</i></button>';
    }).join('');
    var cards = c.list.map(function (a) {
      var p2 = a.goal ? Math.min(100, Math.round((a.cur / a.goal) * 100)) : 0;
      var right = a.claimed
        ? '<span class="ac-done">수령 완료</span>'
        : a.done
          ? '<button class="ac-claim" type="button" data-achclaim="' + a.id + '">+' + a.gems + '💎' + (a.chips ? ' +' + money(a.chips) + '칩' : '') + '</button>'
          : '<span class="ac-pct">' + a.cur + ' / ' + a.goal + '</span>';
      return '<div class="ach-card' + (a.done ? ' on' : '') + '">' +
        '<span class="ac-ic">' + a.ic + '</span>' +
        '<div class="ac-txt"><b>' + esc(a.name) + (a.done ? '<em>달성</em>' : '') + '</b>' +
          '<span>' + esc(a.desc) + '</span>' +
          '<span class="ac-bar"><i style="width:' + p2 + '%"></i></span>' +
          '<span class="ac-rew">보상 💎' + a.gems + (a.chips ? ' · ' + money(a.chips) + '칩' : '') + '</span>' +
        '</div>' + right + '</div>';
    }).join('');
    var chapterBtn;
    if (c.claimed) chapterBtn = '<span class="ch-done">올클리어 보상 수령 완료</span>';
    else if (c.cleared) chapterBtn = '<button class="ch-claim" type="button" data-achchap="' + c.n + '">올클리어 보상 받기 · 💎' + c.gems + ' + ' + money(c.chips) + '칩</button>';
    else chapterBtn = '<button class="ch-claim" type="button" disabled>' + (c.total - c.done) + '개 더 달성하면 올클리어</button>';
    var claimN = HM.claimableCount();
    body.innerHTML =
      '<div class="ach-hero"><div class="ah-txt"><b>' + pct + '%</b><span>' + pr.done + ' / ' + pr.total + ' 업적 달성</span></div>' +
        '<span class="ah-bar"><i style="width:' + pct + '%"></i></span>' +
        (claimN ? '<button class="ah-all" type="button" data-achall="1">안 받은 보상 ' + claimN + '건 받기</button>' : '') +
      '</div>' +
      '<div class="ach-tabs">' + tabs + '</div>' +
      '<section class="ach-ch ' + c.tone + '">' +
        '<div class="ach-chhead"><span class="ch-ic">' + c.ic + '</span>' +
          '<div class="ch-txt"><b>Chapter ' + c.n + ' · ' + esc(c.name) + '</b><span>' + esc(c.note) + '</span></div>' +
          '<span class="ch-pct"><b>' + c.done + '</b>/' + c.total + '</span></div>' +
        '<div class="ach-chbar"><i style="width:' + (c.total ? Math.round((c.done / c.total) * 100) : 0) + '%"></i></div>' +
        '<div class="ach-chrw"><span>올클리어 보상 · 💎' + c.gems + ' + ' + money(c.chips) + '칩' +
          (c.reward && c.reward.fr ? ' + ' + ((HM.itemOf('fr', c.reward.fr) || {}).name || '') : '') +
          (c.reward && c.reward.ti ? ' + ' + ((HM.itemOf('ti', c.reward.ti) || {}).name || '') : '') +
          (c.reward && c.reward.av ? ' + ' + ((HM.itemOf('av', c.reward.av) || {}).name || '') + ' 아바타' : '') + '</span>' + chapterBtn + '</div>' +
        '<div class="ach-grid">' + cards + '</div>' +
      '</section>' +
      '<p class="cos-hint">업적 보상은 업적마다 1회, 챕터를 모두 달성하면 올클리어 보상(💎 + 칩 + 전용 꾸미기)을 받아요. 보석은 꾸미기 전용 재화라 순위표 손익에는 영향이 없습니다.</p>';
  }
  function bindAch() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var tb = t.closest('[data-acht]');
      if (tb) { achTab = Number(tb.dataset.acht) || 1; paintAch(); HM.sfx('click'); return; }
      var cl = t.closest('[data-achclaim]');
      if (cl) {
        var r = HM.claimAch(cl.dataset.achclaim);
        if (r.err) { toast(r.err); HM.sfx('error'); return; }
        toast('보상 수령! 💎' + r.gems + (r.chips ? ' · +' + money(r.chips) + '칩' : ''));
        paintAch(); paintAssets(); paintRank();
        return;
      }
      var chap = t.closest('[data-achchap]');
      if (chap) {
        var rc = HM.claimChapter(Number(chap.dataset.achchap));
        if (rc.err) { toast(rc.err); return; }
        toast('챕터 올클리어! 💎' + rc.gems + ' + ' + money(rc.chips) + '칩' + (rc.items.length ? ' + 전용 꾸미기' : ''));
        HM.sfx('rare');
        paintAch(); paintAssets(); paintRank();
        return;
      }
      var all = t.closest('[data-achall]');
      if (all) {
        var n = 0, gems = 0, chips = 0;
        HM.achList().forEach(function (a) {
          if (a.done && !a.claimed) {
            var r2 = HM.claimAch(a.id);
            if (!r2.err) { n++; gems += r2.gems || 0; chips += r2.chips || 0; }
          }
        });
        if (n) toast(n + '건 수령 · 💎' + gems + (chips ? ' · +' + money(chips) + '칩' : ''));
        paintAch(); paintAssets(); paintRank();
      }
    });
  }
  function openAch() {
    buildModals();
    paintAch();
    openModal('achModal');
  }
  HM.openAch = openAch;

  /* =========================================================
     친구
     ========================================================= */
  function paintFriend() {
    var body = $('friendBody');
    if (!body) return;
    var list = HM.friends();
    var rec = HM.recent();
    body.innerHTML =
      '<div class="fr-code"><div><span>내 친구 코드</span><b>' + esc(HM.myCode()) + '</b></div>' +
        '<button type="button" data-fr-copy="' + esc(HM.myCode()) + '">복사</button></div>' +
      '<form class="fr-add" id="frAddForm" autocomplete="off">' +
        '<input id="frName" type="text" maxlength="16" placeholder="닉네임" aria-label="친구 닉네임">' +
        '<input id="frCode2" type="text" maxlength="12" placeholder="코드 (선택)" aria-label="친구 코드">' +
        '<button type="submit">추가</button></form>' +
      '<div class="fr-sec"><b>내 친구 <i>' + list.length + '</i></b>' +
        (list.length ? '<div class="fr-list">' + list.map(function (f) {
          return '<div class="fr-row"><span class="fr-av">' + esc(Array.from(f.name)[0] || '?') + '</span>' +
            '<span class="fr-nm"><b>' + esc(f.name) + '</b>' + (f.code ? '<span>' + esc(f.code) + '</span>' : '') + '</span>' +
            '<button type="button" data-fr-del="' + esc(f.name) + '">삭제</button></div>';
        }).join('') + '</div>' : '<p class="cos-hint">아직 친구가 없어요. 닉네임이나 코드로 추가해 보세요.</p>') +
      '</div>' +
      '<div class="fr-sec"><b>최근 만난 상대 <i>' + rec.length + '</i></b>' +
        (rec.length ? '<div class="fr-list">' + rec.map(function (f) {
          var has = list.some(function (x) { return x.name === f.name; });
          return '<div class="fr-row"><span class="fr-av">' + esc(Array.from(f.name)[0] || '?') + '</span>' +
            '<span class="fr-nm"><b>' + esc(f.name) + '</b><span>' + ageText(f.at) + '</span></span>' +
            (has ? '<span class="fr-has">친구</span>' : '<button type="button" data-fr-add="' + esc(f.name) + '">추가</button>') + '</div>';
        }).join('') + '</div>' : '<p class="cos-hint">온라인 방에서 함께 친 사람이 여기에 남아요.</p>') +
      '</div>' +
      '<div class="fr-invite"><button type="button" data-fr-invite="1">초대 링크 복사</button>' +
        '<button type="button" data-fr-qr="1">📱 QR로 초대</button></div>';
  }
  function ageText(at) {
    var d = Date.now() - (Number(at) || 0);
    if (!(d > 0)) return '방금';
    var m = Math.floor(d / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }
  function bindFriend() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var cp = t.closest('[data-fr-copy]');
      if (cp) { copyText(cp.dataset.frCopy, '친구 코드를 복사했어요'); return; }
      var del = t.closest('[data-fr-del]');
      if (del) { HM.friendDel(del.dataset.frDel); paintFriend(); return; }
      var add = t.closest('[data-fr-add]');
      if (add) {
        var r = HM.friendAdd(add.dataset.frAdd, '');
        if (r.err) toast(r.err); else { toast('친구로 추가했어요'); paintFriend(); }
        return;
      }
      var inv = t.closest('[data-fr-invite]');
      if (inv) {
        var url = location.origin + location.pathname;
        copyText(url, '초대 링크를 복사했어요');
        return;
      }
      var qr = t.closest('[data-fr-qr]');
      if (qr) { if (App() && App().openQr) App().openQr(); return; }
      if (t.closest('#frAddForm') || t.id === 'frAddForm') return;
    });
    host.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'frAddForm') {
        e.preventDefault();
        var name = ($('frName') || {}).value || '';
        var code = ($('frCode2') || {}).value || '';
        var r = HM.friendAdd(name, code);
        if (r.err) { toast(r.err); HM.sfx('error'); return; }
        toast('친구로 추가했어요');
        HM.sfx('click');
        paintFriend();
      }
    });
  }
  function openFriend() {
    buildModals();
    paintFriend();
    openModal('friendModal');
  }
  HM.openFriend = openFriend;

  /* =========================================================
     저장 코드
     ========================================================= */
  function paintSave() {
    var body = $('saveBody');
    if (!body) return;
    body.innerHTML =
      '<p class="save-note">칩 · 보석 · 업적 · 보스 · 꾸미기 · 친구 목록을 한 줄 코드로 내보내고 복원할 수 있어요. 기기를 바꾸거나 로그인 없이 쓰던 기록을 옮길 때 사용하세요.</p>' +
      '<label class="save-lbl">내 저장 코드 <i>아래 코드를 복사해 두세요</i></label>' +
      '<textarea class="save-out" id="saveOut" readonly rows="4">' + esc(HM.exportCode()) + '</textarea>' +
      '<div class="save-btns"><button type="button" data-save-copy="1">코드 복사</button>' +
        '<button type="button" data-save-new="1">새로 만들기</button></div>' +
      '<label class="save-lbl">복원하기 <i>붙여 넣으면 지금 기록을 덮어씁니다</i></label>' +
      '<textarea class="save-in" id="saveIn" rows="3" placeholder="HDM5-..."></textarea>' +
      '<div class="save-btns"><button class="danger" type="button" data-save-in="1">이 코드로 복원</button></div>' +
      '<p class="save-warn">복원은 되돌릴 수 없어요. 지금 기록이 먼저 사라지지 않도록 필요한 코드를 복사해 두세요.</p>';
  }
  function bindSave() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-save-copy]')) { copyText(HM.exportCode(), '저장 코드를 복사했어요'); return; }
      if (t.closest('[data-save-new]')) { paintSave(); toast('새 저장 코드를 만들었어요'); return; }
      if (t.closest('[data-save-in]')) {
        var el = $('saveIn');
        var code = el ? el.value : '';
        if (!String(code || '').trim()) { toast('복원할 코드를 붙여 넣어 주세요'); return; }
        var r = HM.importCode(code);
        if (r.err) { toast(r.err); HM.sfx('error'); return; }
        toast('복원했어요 · 지갑 ' + money(r.chips) + '칩 · 통장 ' + money(r.bank) + '칩 · 💎' + r.gems);
        HM.sfx('gem');
        paintSave(); paintAssets(); paintRank(); paintTop();
      }
    });
  }
  function openSave() {
    buildModals();
    paintSave();
    openModal('saveModal');
  }
  HM.openSave = openSave;

  /* =========================================================
     실시간 접속자
     ========================================================= */
  function paintLive() {
    var body = $('liveBody');
    if (!body) return;
    var list = HM.liveRows();
    var sub = $('liveSub');
    if (sub) sub.textContent = list.length ? '지금 ' + list.length + '명 접속 중' : '아직 아무도 없어요';
    body.innerHTML = list.length ? list.map(function (p) {
      var d = { av: p.av, fr: p.fr, ti: p.ti, bd: p.bd };
      var t = titleOf(p.ti);
      return '<button class="live-row' + (p.me ? ' me' : '') + '" type="button" data-live-user="' + esc(p.uid) + '">' +
        avaHtml(d, 'sm') +
        '<span class="live-nm"><b>' + esc(p.name) + (p.me ? ' <i class="dim">(나)</i>' : '') + '</b>' +
          '<span>' + (t ? esc(t) : '칭호 없음') + ' · 오늘 ' + (p.todayRate > 0 ? '+' : '') + (Number(p.todayRate) || 0).toFixed(1) + '%</span></span>' +
        '<span class="live-tag on">● 접속 중</span>' +
      '</button>';
    }).join('') : '<p class="cos-hint">지금 접속한 사람이 없어요. 친구에게 주소를 보내 함께해 보세요.</p>';
    var foot = $('liveFoot');
    if (foot) {
      foot.textContent = (HM.lb && HM.lb.state === 'ok')
        ? '순위표를 공유하는 플레이어 중 최근 5분 안에 활동한 사람이에요 · 20초마다 갱신'
        : '전체 접속자 목록은 Firestore 규칙을 게시하면 켜져요 · 지금은 내 접속만 보여요';
    }
  }
  function openLive() {
    buildModals();
    paintLive();
    openModal('liveModal');
  }
  HM.openLive = openLive;

  /* =========================================================
     상대 프로필
     ========================================================= */
  function openUser(uid) {
    buildModals();
    var res = HM.lbRows();
    var row = null;
    res.rows.forEach(function (r) { if (r.uid === uid) row = r; });
    if (!row) return;
    var body = $('userBody');
    if (!body) return;
    var d = { av: row.av, fr: row.fr, ti: row.ti, bd: row.bd };
    var rankToday = HM.lbRows().rows.slice().sort(function (a, b) { return b.todayNet - a.todayNet; })
      .findIndex(function (r) { return r.uid === row.uid; }) + 1;
    var rankAll = HM.lbRows().rows.slice().sort(function (a, b) { return b.total - a.total; })
      .findIndex(function (r) { return r.uid === row.uid; }) + 1;
    body.innerHTML = profileCardHtml(d, {
      name: row.name,
      sub: '<i>' + esc(dex(row.bd).name) + '</i>',
      foot: '<div class="pfcard-stats"><span>보유 <b>' + money(row.total) + '</b></span>' +
            '<span>지갑 <b>' + money(row.chips) + '</b></span>' +
            '<span>통장 <b>' + money(row.bank) + '</b></span></div>'
    }) +
      '<div class="uf-grid">' +
        '<div class="uf-row"><span>오늘 손익</span><b class="' + (row.todayNet > 0 ? 'up' : row.todayNet < 0 ? 'down' : '') + '">' +
          (row.todayNet > 0 ? '+' : row.todayNet < 0 ? '−' : '') + money(Math.abs(row.todayNet)) + '칩 · ' + rateText(row.todayNet, row.todayRate) + '</b></div>' +
        '<div class="uf-row"><span>오늘 순위</span><b>' + (rankToday || '—') + '위</b></div>' +
        '<div class="uf-row"><span>전체 순위</span><b>' + (rankAll || '—') + '위</b></div>' +
        '<div class="uf-row"><span>보석</span><b>💎 ' + money(row.gems) + '</b></div>' +
      '</div>' +
      (row.rival ? '<p class="cos-hint">연습 라이벌이에요 — 로그인한 친구가 순위표에 기록되면 실제 기록으로 바뀝니다.</p>' : '') +
      '<div class="uf-btns"><button type="button" data-uf-friend="' + esc(row.name) + '">👥 친구 추가</button>' +
      '<button type="button" data-uf-close="1">닫기</button></div>';
    openModal('userModal');
  }
  function bindUser() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var lv = t.closest('[data-live-user]');
      if (lv) {
        if (lv.dataset.liveUser === 'me') { openDeco('cos'); return; }
        openUser(lv.dataset.liveUser);
        return;
      }
      var fr = t.closest('[data-uf-friend]');
      if (fr) {
        var r = HM.friendAdd(fr.dataset.ufFriend, '');
        if (r.err) toast(r.err); else toast('친구로 추가했어요');
        return;
      }
      if (t.closest('[data-uf-close]')) closeModal('userModal');
    });
  }

  /* =========================================================
     이모티콘 · 말풍선
     ========================================================= */
  function sendEmote(id) {
    var it = HM.itemOf('em', id);
    if (!it) return;
    if (!HM.owns('em', id)) { toast('아직 보유하지 않은 이모티콘이에요'); return; }
    if (App() && App().sendChat) {
      App().sendChat(it.e);
      toast('이모티콘을 보냈어요 ' + it.e);
      HM.sfx('click');
    }
    bubbleMySeat(it.e);
  }
  HM.sendEmote = sendEmote;

  function bubbleAt(el, text) {
    if (!el) return;
    var old = el.querySelector('.seat-bubble');
    if (old) old.remove();
    var b = document.createElement('div');
    b.className = 'seat-bubble';
    b.textContent = text;
    el.appendChild(b);
    setTimeout(function () { b.classList.add('out'); }, 2400);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 3100);
  }
  function bubbleMySeat(text) {
    var seats = document.querySelectorAll('#seats .seat');
    for (var i = 0; i < seats.length; i++) {
      if (seats[i].classList.contains('me')) { bubbleAt(seats[i], text); return; }
    }
  }
  HM.bubbleMySeat = bubbleMySeat;

  /* 채팅에 새 메시지가 오면 그 좌석 위에 잠깐 말풍선을 띄운다 */
  var shownIds = {};
  HM.onChat = function (list, myUid) {
    if (!Array.isArray(list)) return;
    var tail = list.slice(-3);
    tail.forEach(function (m) {
      if (!m || !m.id || shownIds[m.id]) return;
      shownIds[m.id] = 1;
      var txt = String(m.text || '').trim();
      if (!txt) return;
      // 이모티콘(짧은 이모지)만 말풍선으로
      if (Array.from(txt).length > 3) return;
      var seats = document.querySelectorAll('#seats .seat');
      var st = (App() && App().S && App().S.table) || null;
      var seatIdx = -1;
      if (st) {
        st.seats.forEach(function (s, i) {
          if (m.uid && s.uid && s.uid === m.uid) seatIdx = i;
          if (seatIdx < 0 && m.name && s.name === m.name) seatIdx = i;
        });
      }
      if (seatIdx < 0 && (!m.uid && !m.name)) seatIdx = -1;
      if (st && seatIdx >= 0 && seats[seatIdx]) bubbleAt(seats[seatIdx], txt);
    });
    if (Object.keys(shownIds).length > 200) shownIds = {};
  };

  /* =========================================================
     좌석 꾸미기 적용 (app.js render 에서 호출)
     ========================================================= */
  /* 기본값만 있으면 꾸미지 않은 것으로 보고 이름 첫 글자를 그대로 쓴다 (상대 구분) */
  function isPlainDecor(d) {
    return !d || ((!d.av || d.av === 'a0') && (!d.fr || d.fr === 'f0') && !d.ti);
  }
  function decorOfSeat(seat) {
    if (!seat) return null;
    if (seat.decor) return isPlainDecor(seat.decor) ? null : seat.decor;
    if (seat.uid && HM.lb && HM.lb.rows) {
      var found = null;
      HM.lb.rows.forEach(function (r) {
        if (found) return;
        if ((r.uid || r.id) === seat.uid) found = r;
      });
      if (found && !isPlainDecor(found)) return { av: found.av, fr: found.fr, ti: found.ti, bd: found.bd };
    }
    return null;
  }
  HM.decorOfSeat = decorOfSeat;

  /* 좌석 DOM 에 아바타 글자·테두리·칭호를 반영
     · 내 좌석: 내가 장착한 꾸미기
     · 다른 사람: 방 좌석에 실려 온 decor(또는 공개 순위표 기록) — 없으면 이름 첫 글자 그대로 */
  function initialOf(name) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return '?';
    return (Array.from(s)[0] || '?').toUpperCase();
  }
  HM.paintSeat = function (el, seat, isMe) {
    if (!el || !seat) return;
    var av = el.querySelector('.avatar');
    var nm = el.querySelector('.nm');
    if (!av) return;
    var d = isMe ? HM.decor() : decorOfSeat(seat);
    if (!d) {
      av.textContent = initialOf(seat.name);
      av.className = 'avatar fx-f0';
      if (nm) { var old = nm.querySelector('.seat-title'); if (old) old.remove(); }
      return;
    }
    av.textContent = avOf(d.av);
    av.className = 'avatar ' + frameClass(d.fr);
    el.dataset.fr = d.fr || 'f0';
    if (nm) {
      var t = titleOf(d.ti);
      var tag = nm.querySelector('.seat-title');
      if (t) {
        if (!tag) { tag = document.createElement('i'); tag.className = 'seat-title'; nm.appendChild(tag); }
        tag.textContent = t;
      } else if (tag) tag.remove();
    }
    el.dataset.bd = d.bd || 'b0';
  };

  /* =========================================================
     보스전 결과 화면
     ========================================================= */
  function showBossResult(res, result) {
    buildModals();
    var m = $('bossEndModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal meta-modal';
      m.id = 'bossEndModal';
      m.innerHTML = '<div class="sheet bossend"><div class="be-body" id="beBody"></div></div>';
      document.body.appendChild(m);
    }
    var body = $('beBody');
    if (!res || !res.boss) {
      if (body) body.innerHTML = '<h2 class="be-tt">보스전 종료</h2>' +
        '<div class="be-btns"><button type="button" data-be-close="1">확인</button></div>';
      openModal('bossEndModal');
      return;
    }
    var b = res.boss;
    var win = !!res.win;
    var itemTxt = (res.items || []).map(function (it) {
      var o = HM.itemOf(it.kind, it.id) || {};
      return (CAT.KIND_LABEL[it.kind] || '') + ' · ' + (o.name || it.id);
    }).join(', ');
    var nextLv = Math.min(CAT.BOSSES.length, res.lv + 1);
    var canNext = win && res.lv < CAT.BOSSES.length;
    body.innerHTML =
      '<div class="be-hero ' + (win ? 'win' : 'lose') + '">' +
        '<span class="be-mark">' + (win ? '🏆' : '💀') + '</span>' +
        '<b class="be-tt">' + (win ? '보스 격파!' : '패배…') + '</b>' +
        '<span class="be-sub">' + esc(b.ic + ' ' + b.name) + ' · ' + res.lv + '단계</span>' +
      '</div>' +
      (win
        ? '<div class="be-rewards">' +
            (res.gems ? '<div class="be-rw"><span>💎 보석</span><b>+' + money(res.gems) + '</b></div>' : '') +
            (itemTxt ? '<div class="be-rw"><span>해금</span><b>' + esc(itemTxt) + '</b></div>' : '') +
            (res.first ? '' : '<p class="be-note">이미 클리어한 단계라 보상은 없어요 · 클리어 보상은 단계당 1회</p>') +
          '</div>'
        : '<p class="be-note">입장료는 돌려받지 못해요. 다시 도전하거나 낮은 단계에서 연습해 보세요.</p>') +
      '<p class="be-bank">지갑 <b>' + money(HM.wallet()) + '</b>칩 · 통장 <b>' + money(HM.bank()) + '</b>칩 · 💎 ' + money(HM.gems()) + '</p>' +
      '<div class="be-btns">' +
        '<button type="button" class="be-home" data-be-close="1">홈으로</button>' +
        '<button type="button" class="be-again" data-be-retry="' + res.lv + '">다시 도전 · ' + money(b.entry) + '칩</button>' +
        (canNext ? '<button type="button" class="be-next" data-be-retry="' + nextLv + '">다음 단계</button>' : '') +
      '</div>';
    openModal('bossEndModal');
    HM.sfx(win ? 'rare' : 'lose');
    paintAssets(); paintRank();
  }
  HM.showBossResult = showBossResult;

  function bindBossEnd() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest && t.closest('[data-be-close]')) { closeModal('bossEndModal'); return; }
      var r = t.closest && t.closest('[data-be-retry]');
      if (r) {
        var lv = Number(r.dataset.beRetry) || 0;
        var res = HM.startBoss(lv);
        if (res.err) { toast(res.err); HM.sfx('error'); return; }
        closeModal('bossEndModal');
        toast('보스 ' + res.boss.name + '전 시작!');
      }
    });
  }

  /* =========================================================
     홈 전체 다시 그리기
     ========================================================= */
  function paintHome() {
    buildModals();
    applyTheme();
    paintTop();
    paintAssets();
    paintRank();
    if (!$('metaModal').hidden) { paintPreview(); }
    if (!$('achModal').hidden) paintAch();
    if (!$('bossModal').hidden) paintBoss();
    if (!$('boxModal').hidden) paintBox();
  }
  HM.paintHome = paintHome;

  /* 업적 달성 알림 */
  var toastTimer = null;
  HM.onNewAch = function (list) {
    var el = $('metaToast');
    if (!el || !list || !list.length) return;
    var a = list[0];
    el.innerHTML = '<span class="mt-ic">' + a.ic + '</span><span class="mt-txt"><b>업적 달성!</b><span>' + esc(a.name) + ' · 보상 💎' + a.gems + '</span></span>' +
      '<button type="button" id="mtGo">보상 받기</button>';
    el.hidden = false;
    el.classList.add('in');
    var go = $('mtGo');
    if (go) go.onclick = function () { openAch(); el.hidden = true; };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 6000);
    HM.sfx('gem');
    if (App() && App().paintHome) App().paintHome();
  };

  HM.onLb = function () { paintTop(); paintRank(); };
  HM.onSound = function () { paintTop(); };
  HM.onEquip = function () { applyTheme(); paintTop(); if (App()) App().render && App().render(); };
  HM.onChange = function () {
    paintTop(); paintAssets(); paintRank();
    var g = $('metaGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var g2 = $('boxGems'); if (g2) g2.textContent = '💎 ' + money(HM.gems());
    var g3 = $('bossGems'); if (g3) g3.textContent = '💎 ' + money(HM.gems());
    var g4 = $('achGems'); if (g4) g4.textContent = '💎 ' + money(HM.gems());
  };

  /* =========================================================
     클립보드
     ========================================================= */
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg || '복사했어요'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (e) { toast('복사가 안 됐어요 — 코드를 직접 선택해 주세요'); }
  }
  function copy(sel) {
    var el = $(sel);
    if (!el) return;
    copyText(sel === 'inviteUrl' ? 'https://' + el.textContent.trim() : (el.value != null ? el.value : el.textContent));
  }
  HM.copyText = copyText;

  /* =========================================================
     버튼 연결
     ========================================================= */
  function bindHome() {
    var on = function (id, fn) {
      var el = $(id);
      if (el) el.addEventListener('click', function (e) { e.preventDefault(); HM.sfx('click'); fn(e); });
    };
    on('homeNick', function () { openDeco('cos'); });
    on('ccGems', function () { openDeco('cos'); mFilter = 'gem'; paintCos(); });
    on('ccBox', function () { showBox(); });
    on('ccManage', function () { if (window.Online && window.Online.openAccount) window.Online.openAccount(); });
    on('homeSound', function () { HM.setSound(!HM.soundOn()); });
    on('topSound', function () { HM.setSound(!HM.soundOn()); });
    on('topProfile', function () { openDeco('cos'); });
    on('homeBoss', function () { openBoss(); });
    on('homeAch', function () { openAch(); });
    on('homeAchBar', function () { openAch(); });
    on('rkLive', function () { openLive(); });
    on('homeOnlineCount', function () { openLive(); });
    on('rkAch', function () { openAch(); });
    on('homeFriends', function () { openFriend(); });
    on('homeSave', function () { openSave(); });
    var tabs = $('rkTabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-rk]');
        if (!b) return;
        rkTab = b.dataset.rk;
        paintRank();
        HM.sfx('click');
      });
    }
    var body = $('rkBody');
    if (body) {
      body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-rk-user]');
        if (!b) return;
        openUser(b.dataset.rkUser);
      });
    }
    var foot = $('rkFoot');
    if (foot) foot.addEventListener('click', function () {});
  }

  /* 홈에 필요한 골격(모드 카드 등)을 HTML 에서 못 찾았을 때를 대비한 안전장치 */
  function ensureDom() {
    // meta-ui 는 index.html 의 요소를 그대로 쓴다. 없으면 조용히 넘어간다.
  }

  function boot() {
    buildModals();
    bindHome();
    bindBossEnd();
    ensureDom();
    HM.init();
    paintHome();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
