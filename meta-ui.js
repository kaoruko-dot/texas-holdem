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
  /* 🏷️ 플레이 성향 칩 (v7) */
  function styleChip(key, cls) {
    var tg = key ? HM.styleOf(key) : null;
    if (!tg) return '';
    return '<i class="style-chip' + (cls ? ' ' + cls : '') + '" title="' + esc(tg.name + ' — ' + tg.note) + '">' +
      tg.ic + ' ' + esc(tg.name) + '</i>';
  }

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
    paintAdminEntry();
    var gm = $('homeGems'); if (gm) gm.textContent = '💎 ' + money(HM.gems());
    var gm2 = $('ccGems'); if (gm2) gm2.innerHTML = '💎 <b>' + money(HM.gems()) + '</b>';
    /* 🏷️ 플레이 성향 태그 (v7) */
    var tg = HM.styleTag ? HM.styleTag() : null;
    var tgEl = $('homeStyleTag');
    if (tgEl) {
      if (tg && tg.key !== 'rookie') {
        tgEl.hidden = false;
        tgEl.textContent = tg.ic + ' ' + tg.name;
        tgEl.title = tg.name + ' — ' + tg.note;
      } else { tgEl.hidden = true; }
      if (tg) tgEl.dataset.tag = tg.key;
    }
    var sp = $('homeStreak');
    if (sp) {
      var stv = HM.streak();
      sp.hidden = stv < 2;
      sp.innerHTML = '🔥 <b>' + stv + '</b>연승';
    }
    var snd = $('homeSound'); if (snd) snd.textContent = HM.soundOn() ? '🔊' : '🔇';
    var snd2 = $('topSound'); if (snd2) snd2.textContent = HM.soundOn() ? '🔊' : '🔇';

    // 게임 상단 바 프로필 배지
    var tp = $('topProfile');
    if (tp) {
      tp.innerHTML = avaHtml(d, 'sm') + '<b>' + esc(on ? nick : '게스트') + '</b>' +
        (t ? '<i class="tp-title">' + esc(t) + '</i>' : '') + streakBadge(HM.streak(), 'sm') + '<i class="tp-cos">꾸미기</i>';
      tp.hidden = false;
    }

    // 접속 인원 (순위표 · 마지막 신호 75초 이내 = 지금 접속 중)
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
      rateEl.title = '오늘 손익 ' + (t.net >= 0 ? '+' : '−') + money(Math.abs(t.net)) + '원';
    }
    if (baseEl) baseEl.textContent = '기준 ' + money(t.base) + '원';
    if (spentEl) {
      spentEl.textContent = t.spent > 0 ? '소비 ' + money(t.spent) + '원' : '';
      spentEl.hidden = !(t.spent > 0);
    }
    var g = HM.gems();
    var gb = $('ccGems');
    if (gb) gb.innerHTML = '💎 <b>' + money(g) + '</b>';
    /* v8.3.0 — 홈 업적 배지는 단발 업적 + 📜 누적 단계에서 받을 수 있는 보상 수 */
    var ach = (HM.claimableAllCount ? HM.claimableAllCount() : HM.claimableCount());
    var ab = $('homeAchBar');
    if (ab) {
      var pr = HM.achProgress();
      ab.innerHTML = '<span>🏅 업적</span><b>' + pr.done + '/' + pr.total + '</b>' + (ach ? '<i class="ub-dot">' + ach + '</i>' : '');
    }
    var nx = $('ccBox');
    if (nx) nx.title = HM.anyFreeBox() ? '무료로 열 수 있는 상자가 있어요' : '상자 뽑기';
    var bp = $('bossProg');
    if (bp) {
      var ch2Un = HM.ch2Unlocked ? HM.ch2Unlocked() : false;
      var ch2Cl = HM.ch2Cleared ? HM.ch2Cleared().length : 0;
      bp.textContent = ch2Un ? '🚉 ' + ch2Cl + '/6' : HM.bossMax() + '/' + CAT.BOSSES.length;
    }
    var ap = $('achProg');
    if (ap) ap.textContent = pr.done + '/' + pr.total;
    var bs = $('bossSub');
    if (bs) {
      var mx = HM.bossMax();
      if (HM.ch2Unlocked && HM.ch2Unlocked()) {
        var st2 = HM.ch2State();
        var cl2 = st2.cleared.length;
        var nxt2 = null;
        st2.bosses.forEach(function (b) { if (!nxt2 && b.unlocked && !b.cleared) nxt2 = b; });
        bs.textContent = cl2 >= 6 ? '🚉 상경 일지 완주 · 서울 정복!' : ('🚉 상경 ' + cl2 + '/6 · ' + (nxt2 ? '다음 ' + nxt2.city + ' ' + nxt2.name : '서울로'));
      } else {
        bs.textContent = mx >= CAT.BOSSES.length ? '전설의 샤크 격파!' : (mx ? mx + '단계 클리어 · 다음 ' + CAT.BOSSES[mx].name : '루키 → 전설의 샤크 6단계');
      }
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
        '<div class="cg-row"><span>🦈 다음 보스</span><b>' + esc(nb.name) + ' · ' + money(nb.entry) + '원</b></div>' +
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
  /* v7.5 (섯다 v2.19.2 방식) — 접속 상태 칩: 접속 중이면 「● 온라인」, 아니면 「○ 오프라인 · N분 전」
     앱을 닫고 나간 사람이 잠시 접속 중으로 남지 않도록, 접속 여부는 마지막 신호(75초)로만 정한다 */
  function liveChip(on, when, cls) {
    var w = String(when || '');
    var tip = on ? ('지금 접속 중' + (w ? ' · 마지막 신호 ' + w : ''))
      : (w ? '마지막 접속 ' + w + ' · 지금은 오프라인' : '지금은 접속 안 함');
    return '<span class="live-chip ' + (on ? 'on' : 'off') + (cls ? ' ' + cls : '') + '" title="' + esc(tip) + '">' +
      '<b>' + (on ? '●' : '○') + '</b>' + (on ? '온라인' : '오프라인') + ((!on && w) ? '<i>· ' + esc(w) + '</i>' : '') + '</span>';
  }
  function rkRowHtml(r, i) {
    var d = { av: r.av, fr: r.fr, ti: r.ti, bd: r.bd };
    var t = titleOf(r.ti);
    var rank = i + 1;
    var medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank);
    var noToday = rkTab === 'today' && !r.dayOk && !r.me;
    var val = rkTab === 'today'
      ? (noToday
        ? '<b class="rk-net dim">—</b><span class="rk-rate">오늘 기록 없음</span>'
        : '<b class="rk-net ' + (r.todayNet > 0 ? 'up' : r.todayNet < 0 ? 'down' : '') + '">' +
          (r.todayNet > 0 ? '+' : r.todayNet < 0 ? '−' : '') + money(Math.abs(r.todayNet)) + '</b>' +
          '<span class="rk-rate ' + (r.todayNet > 0 ? 'up' : r.todayNet < 0 ? 'down' : '') + '">' + rateText(r.todayNet, r.todayRate) + '</span>')
      : '<b class="rk-net">' + money(r.total) + '</b><span class="rk-rate">지갑 ' + money(r.chips) + '</span>';
    /* v8.4.0 — 순위표에서는 「○ 오프라인 · N시간 전」 칩을 빼고, 접속 중이면 아주 작은 초록 점만
       (섯다 v2.25.0) — 닉네임·칭호·자본이 넓고 선명하게 보인다. 친구 목록의 접속 표시는 그대로. */
    return '<button class="rk-row' + (r.isMe ? ' me' : '') + '" type="button" data-rk-user="' + esc(r.uid) + '" title="' + esc('프로필 보기' + (!r.live && r.seenText ? ' · 마지막 접속 ' + r.seenText : '')) + '">' +
      '<span class="rk-rank' + (rank <= 3 ? ' top' : '') + '">' + medal + '</span>' +
      avaHtml(d, 'xs') +
      '<span class="rk-id"><b>' + (r.live ? '<i class="rk-live" title="지금 접속 중" aria-label="접속 중"></i>' : '') + esc(r.name || '이름 없음') + '</b>' +
        '<span>' + (t ? esc(t) : '칭호 없음') + streakBadge(r.st, 'rk') + styleChip(r.tg, 'rk') + (r.isMe ? '<i class="rk-tag me">나</i>' : '') + '</span>' +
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
      var st = (HM.lb && HM.lb.state) || 'idle';
      if (st === 'loading') html = '<div class="rk-empty">순위표를 불러오는 중이에요…</div>';
      else if (res.hidden) html = '<div class="rk-empty">순위표 공개가 꺼져 있어요 · 공개를 켜면 내 기록이 여기에 올라와요</div>';
      else html = '<div class="rk-empty">아직 순위표에 올라온 기록이 없어요 · 로그인하면 내 기록이 서버 순위표에 올라가요</div>';
    } else {
      html = top.map(rkRowHtml).join('');
      // 내가 8위 밖이어도 내 순위를 따로 보여 준다
      var myIdx = -1;
      rows.forEach(function (r, i) { if (r.isMe) myIdx = i; });
      if (myIdx >= 8) {
        html += '<div class="rk-sep">⋯</div>' + rkRowHtml(rows[myIdx], myIdx);
      }
    }
    body.innerHTML = html;
    var foot = $('rkFoot');
    if (foot) {
      var st2 = (HM.lb && HM.lb.state) || 'idle';
      var n = rows.length;
      if (st2 === 'denied') foot.textContent = '전체 순위는 Firestore 규칙(read: true)을 게시하면 켜져요 · 지금은 내 기록만 보여요';
      else if (st2 === 'offline') foot.textContent = '서버에 연결하지 못했어요 · 연결되면 서버 전체 순위가 보여요 · 지금은 내 기록만 보여요';
      else if (res.source === 'public') foot.textContent = '서버 전체 ' + n + '명 · 접속 중이 아니어도 기록 유지 · 20초마다 갱신';
      else if (st2 === 'loading') foot.textContent = '서버 순위표를 불러오는 중이에요…';
      else foot.textContent = '공개된 서버 기록이 쌓이면 자동으로 채워져요 · 지금은 내 기록만 보여요';
    }
    var rulesBtn = $('rkRules');
    if (rulesBtn) rulesBtn.hidden = !((HM.lb && HM.lb.state) === 'denied');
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
      /* 꾸미기 (장착 전용) */
      '<div class="modal meta-modal" id="metaModal" hidden><div class="sheet meta">',
      '<div class="sheet-head"><h2>🎨 꾸미기</h2><span class="mh-gems" id="metaSub">가진 것만 · 장착/해제</span>',
      '<button class="icon-x" type="button" data-mclose="metaModal" aria-label="닫기">✕</button></div>',
      '<div class="meta-body"><aside class="meta-preview" id="metaPreview"></aside><div class="meta-main">',
      '<div class="meta-tabs" id="metaTabs" role="tablist">',
      '<button type="button" data-mtab="cos" class="on">🎨 꾸미기</button>',
      '<button type="button" data-mtab="em">😀 이모티콘</button>',
      '</div>',
      '<div class="meta-filters" id="metaFilters"></div>',
      '<div class="meta-scroll" id="metaScroll"></div>',
      '</div></div>',
      '</div></div>',
      /* 🛒 상점 (사고팔기 · 특가 · 상자) */
      '<div class="modal meta-modal" id="shopModal" hidden><div class="sheet meta shop">',
      '<div class="sheet-head"><h2>🛒 상점</h2><span class="mh-gems" id="shopSub">사고팔기</span><span class="mh-gems shop-gems" id="shopGems">💎 0</span>',
      '<button class="icon-x" type="button" data-mclose="shopModal" aria-label="닫기">✕</button></div>',
      '<div class="meta-body shop-body"><div class="meta-main">',
      '<div class="meta-confirm" id="metaConfirm" hidden></div>',
      '<div class="meta-confirm sell" id="metaSell" hidden></div>',
      '<div class="meta-scroll" id="shopScroll"></div>',
      '</div></div>',
      '</div></div>',
      /* v8.4.0 — 🔍 상품 상세보기 (꾸미기·상점 공통) */
      '<div class="modal meta-modal itemview-modal" id="itemModal" hidden><div class="sheet itemview">',
      '<div class="sheet-head"><h2 id="ivTitle">🔍 상품 상세보기</h2><span class="mh-gems" id="ivSub"></span>',
      '<button class="icon-x" type="button" data-mclose="itemModal" aria-label="닫기">✕</button></div>',
      '<div class="iv-body" id="ivBody"></div>',
      '</div></div>',
      /* 📅 7일 출석 */
      '<div class="modal meta-modal" id="attendModal" hidden><div class="sheet attend">',
      '<div class="sheet-head"><h2>📅 출석 체크</h2><span class="mh-gems" id="attendSub">7일</span>',
      '<button class="icon-x" type="button" data-mclose="attendModal" aria-label="닫기">✕</button></div>',
      '<div class="attend-body" id="attendBody"></div>',
      '</div></div>',
      /* 😀 이모티콘 팔레트 (게임 중) */
      '<div class="modal meta-modal emote-modal" id="emoteModal" hidden><div class="sheet emote">',
      '<div class="sheet-head"><h2>😀 이모티콘</h2><span class="mh-gems" id="emoteSub">보낼 이모티콘을 고르세요</span>',
      '<button class="icon-x" type="button" data-mclose="emoteModal" aria-label="닫기">✕</button></div>',
      '<div class="emote-body" id="emoteBody"></div>',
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
      '<div class="meta-toast" id="metaToast" hidden></div>',
      /* 🎉 라운지 이벤트 (v7) */
      '<div class="modal meta-modal" id="eventModal" hidden><div class="sheet event">',
      '<div class="sheet-head"><h2>🎉 라운지 이벤트</h2><span class="mh-gems" id="eventSub">오늘의 이벤트</span>',
      '<button class="icon-x" type="button" data-mclose="eventModal" aria-label="닫기">✕</button></div>',
      '<div class="event-body" id="eventBody"></div>',
      '</div></div>',
      /* 📜 최근 10핸드 (v7) */
      '<div class="modal meta-modal" id="histModal" hidden><div class="sheet hist">',
      '<div class="sheet-head"><h2>📜 최근 10핸드</h2><span class="mh-gems" id="histSub">나의 성향 · 기록</span>',
      '<button class="icon-x" type="button" data-mclose="histModal" aria-label="닫기">✕</button></div>',
      '<div class="hist-body" id="histBody"></div>',
      '</div></div>',
      /* 🏷️ 칭호 상자 결과 (v7.3 · 이스터에그 전용 연출 포함) */
      '<div class="modal meta-modal tbox-modal" id="tboxModal" hidden><div class="sheet tbox"><div class="tbox-body" id="tboxBody"></div></div></div>',
      /* 🛠 관리자 콘솔 (v7.2) */
      '<div class="modal meta-modal" id="adminModal" hidden><div class="sheet adm"><div class="sheet-head">',
      '<h2>🛠 관리자 콘솔</h2><span class="mh-gems" id="admSub">관리자 전용</span>',
      '<button class="icon-x" type="button" data-mclose="adminModal" aria-label="닫기">✕</button></div>',
      '<div class="adm-body" id="admBody"></div></div></div>',
      /* 관리자 공지 띠 */
      '<div class="ad-noticebar" id="adNoticeBar" hidden><span class="anb-ic">📢</span>' +
        '<span class="anb-tx" id="adNoticeTx"></span>' +
        '<button type="button" class="anb-x" id="adNoticeX" aria-label="공지 닫기">✕</button></div>'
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
    bindAdmin();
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
     v6 — 🎨 꾸미기(장착 전용) ↔ 🛒 상점(사고팔기) 분리
     ---------------------------------------------------------
     · 꾸미기(metaModal): 이미 산 것 + 조건을 채워 열린 것만 — 장착/해제만 하고 가격표는 없다
     · 상점(shopModal): 살 수 있는 모든 상품(칩·💎·상자 한정) + ⚡ 오늘의 특가 + 🎁 상자
                        사기(결제 확인)와 ♻️ 되팔기(기준가 50%)를 함께
     ========================================================= */
  var mTab = 'cos';
  var mKind = 'av';
  var shopTab = 'deal';          /* deal | av | fr | ti | bd | em | box */
  var pendingBuy = null;
  var buyKind = '';
  var pendingSell = null;

  var KIND_TABS = [['av', '아바타'], ['fr', '테두리'], ['ti', '칭호'], ['bd', '배경']];
  var SHOP_TABS = [
    { k: 'deal', ic: '⚡', name: '특가' },
    { k: 'av', ic: '🙂', name: '아바타' },
    { k: 'fr', ic: '💫', name: '테두리' },
    { k: 'ti', ic: '🏷️', name: '칭호' },
    { k: 'bd', ic: '🖼️', name: '배경' },
    { k: 'em', ic: '😀', name: '이모티콘' },
    { k: 'box', ic: '🎁', name: '상자' }
  ];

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
      (HM.streak() >= 2 ? '<div class="pv-streak">🔥 <b>' + HM.streak() + '연승</b> 중 — 순위표·좌석에도 보여요</div>' : '') +
      '<div class="pv-hint">장착한 아바타 · 테두리 · 칭호 · 배경은 홈·순위표·테이블 좌석에 함께 보여요.</div>' +
      '<div class="pv-btns"><button type="button" data-pv-ach="1">🏆 업적 보기</button>' +
        '<button type="button" data-pv-live="1">👥 접속자</button></div>';
  }

  /* 상점 카드의 상태 — 보유/장착 · 상자 한정 · 특가가 적용된 가격 */
  function itemState(it, kind) {
    if (!it) return { key: 'lock', label: '잠김' };
    if (HM.owns(kind, it.id)) {
      var eq = kind !== 'em' && HM.decor()[kind] === it.id;
      return eq ? { key: 'on', label: '장착 중' } : { key: 'own', label: kind === 'em' ? '보유' : '장착' };
    }
    if (it.attend) return { key: 'attend', label: '출석 7일' };
    if (it.couponOnly && !HM.packUnlocked(it.unlockPack)) return { key: 'locked', label: '🔒 쿠폰 해금 필요' };
    if (it.gacha) return { key: 'gacha', label: (CAT.RARITY[it.rarity] || {}).name + ' 상자' };
    var pr = HM.priceNow(kind, it.id);
    /* v8.5.0 — 사진 이모티콘은 원·보석 둘 다로 살 수 있다 */
    if (it.price && it.gem) return { key: 'price', label: money(pr.chips) + '원 · 💎' + money(pr.gems), off: pr.off, base: pr.base, gemBase: pr.gemBase };
    if (it.gem) return { key: 'gem', label: '💎 ' + money(pr.gems), off: pr.off, base: pr.base };
    if (it.price) return { key: 'price', label: money(pr.chips) + '원', off: pr.off, base: pr.base };
    if (it.req || it.ch) return HM.unlocked(it) ? { key: 'free', label: '받기' } : { key: 'lock', label: HM.reqText(it) };
    return { key: 'lock', label: '잠김' };
  }

  function itemArt(kind, it) {
    if (kind === 'av') return '<span class="ci-av">' + esc(it.e) + '</span>';
    if (kind === 'fr') return '<span class="ci-fr ' + frameClass(it.id) + '"><i></i></span>';
    if (kind === 'ti') return '<span class="ci-ti">' + esc(it.id ? it.name : '없음') + '</span>';
    if (kind === 'bd') return '<span class="ci-bd ' + bdClass(it.id) + '"></span>';
    if (it.img) return '<span class="ci-em ci-em-pic">' + HM.emoteImgTag(it, 'em-pic-img') + '</span>';
    return '<span class="ci-em">' + esc(it.e) + '</span>';
  }

  /* 꾸미기 목록 — 지금 바로 쓸 수 있는 것만 (기본 · 보유 · 업적/챕터로 열린 것) */
  function cosEquipList(kind) {
    return HM.listOf(kind).filter(function (it) {
      if (!it || typeof it.id !== 'string') return false;
      if (HM.owns(kind, it.id)) return true;
      if (it.gacha || it.price || it.gem || it.attend) return false;
      return HM.unlocked(it);
    });
  }

  function newBadge(kind, id) {
    return HM.isNew(kind, id) ? '<em class="cos-new">NEW</em>' : '';
  }

  function paintFilters() {
    var box = $('metaFilters');
    if (!box) return;
    if (mTab === 'em') { box.innerHTML = '<span class="mf-note">게임 중 아래 😀 버튼으로 바로 띄울 수 있어요</span>'; return; }
    box.innerHTML = '<span class="mf-note">가진 것만 나옵니다 · 카드를 누르면 🔍 상세보기, 아래 칩으로 바로 장착</span>';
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
    var sub = $('metaSub');
    if (sub) sub.textContent = '가진 것만 · 장착/해제';
    if (mTab === 'em') {
      var list = HM.listOf('em');
      var owned = list.filter(function (e) { return HM.owns('em', e.id); });
      /* v8.2.3 — ⭐ 즐겨찾기 (섯다 v2.22.0 방식) — 카드를 누르면 담기고 빠진다. 게임 중 😀 팔레트와 같은 저장값 */
      var favIds = HM.favEmIds ? HM.favEmIds() : [];
      owned.sort(function (a, b) {
        var ia = favIds.indexOf(a.id), ib = favIds.indexOf(b.id);
        var ka = ia < 0 ? 900 + owned.indexOf(a) : ia;
        var kb = ib < 0 ? 900 + owned.indexOf(b) : ib;
        return ka - kb;
      });
      box.innerHTML =
        '<div class="em-fav-bar">' +
        '<span class="em-fav-count">⭐ 즐겨찾기 <b>' + favIds.length + '</b>개</span>' +
        '<span class="em-fav-note">카드를 누르면 바로 담기고 빠집니다 · 게임 중 😀 팔레트 <b>맨 앞</b>에 이 순서로 뜨고, 24개까지 담을 수 있어요</span>' +
        '</div>' +
        '<div class="em-grid">' + owned.map(function (e) {
          var on = favIds.indexOf(e.id) >= 0;
          return '<button class="em-item' + (e.img ? ' pic' : '') + (HM.isNew('em', e.id) ? ' fresh' : '') + (on ? ' fav' : '') + '" type="button" data-favem="' + e.id + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(e.name) + ' — ' + (on ? '즐겨찾기 해제' : '⭐ 즐겨찾기') + '">' +
            '<i class="em-fav-star" aria-hidden="true">' + (on ? '★' : '☆') + '</i>' +
            (e.img ? HM.emoteImgTag(e, 'em-pic-img') : esc(e.e)) + newBadge('em', e.id) + '</button>';
        }).join('') + '</div>' +
        '<p class="cos-hint">지금 쓸 수 있는 이모티콘 <b>' + owned.length + '</b>종(기본 포함) · 게임 중 테이블 아래 <b>😀</b> 버튼을 누르면 말풍선으로 뜨고 채팅에도 남아요.</p>' +
        '<div class="rowbtns narrow"><button class="btn ghost" type="button" data-goshop="em">🛒 상점 › 이모티콘</button></div>';
      return;
    }
    var items = cosEquipList(mKind);
    var body = '<div class="cos-kinds">' + KIND_TABS.map(function (k) {
      var n = HM.newCount(k[0]);
      return '<button type="button" data-mkind="' + k[0] + '"' + (mKind === k[0] ? ' class="on"' : '') + '>' + k[1] +
        (n ? '<em class="tab-new">' + n + '</em>' : '') + '</button>';
    }).join('') + '</div>';
    /* v8.4.0 — 카드를 누르면 🔍 상세보기(실물 크기 미리보기), 아래 「⚡ 바로 장착」 칩으로 예전처럼 한 번에 */
    body += '<div class="cos-grid">' + items.map(function (it) {
      var st = itemState(it, mKind);
      return '<div class="cos-cell">' +
        '<button class="cos-item owned ' + st.key + '" type="button" data-idetail="' + esc(it.id) + '" data-mitem="' + esc(it.id) + '" data-ikind="' + mKind + '" data-ifrom="cos" title="상세보기 · 실제 모습 크게">' +
          '<span class="ci-art">' + itemArt(mKind, it) + '</span>' + newBadge(mKind, it.id) +
          '<b class="ci-name">' + esc(it.name) + '</b>' +
          (it.note ? '<span class="ci-note">' + esc(it.note) + '</span>' : '') +
          '<span class="ci-state">' + esc(st.key === 'free' ? '받기' : st.label) + '</span>' +
        '</button>' + quickChipHtml('cos', mKind, it) +
      '</div>';
    }).join('') + '</div>';
    if (!items.length) body += '<p class="cos-hint">이 종류로 가진 것이 아직 없어요 — 🛒 상점에서 사거나 업적을 깨면 여기에 열립니다.</p>';
    if (mKind === 'bd') body += '<p class="cos-hint">배경은 <b>홈 전체 · 프로필 카드 · 테이블 펠트</b>에 함께 적용돼요.</p>';
    if (mKind === 'ti') body += '<p class="cos-hint">칭호는 닉네임 옆에 표시되고 순위표·좌석에도 보여요.</p>';
    body += '<p class="cos-hint">🔒 업적·챕터 보상으로 열리는 장식도 여기 함께 나옵니다. 안 산 유료 상품은 <b>🛒 상점</b>에 있어요.</p>';
    body += '<p class="cos-hint">카드를 누르면 <b>🔍 상세보기</b>로 실제 모습을 크게 보고, 아래 <b>⚡ 바로 장착</b> 칩으로 한 번에 장착/해제할 수 있어요.</p>';
    body += '<div class="rowbtns narrow"><button class="btn primary" type="button" data-goshop="' + mKind + '">🛒 상점에서 더 사기</button></div>';
    box.innerHTML = body;
  }

  /* ---------------- 🛒 상점 ---------------- */

  /* 되팔기 금액 표기 */
  function sellLabel(kind, it) {
    var v = HM.sellValue(kind, it.id);
    return v.gems ? '💎' + money(v.gems) : money(v.chips) + '원';
  }

  function shopCell(kind, it) {
    var owned = HM.owns(kind, it.id);
    var st = itemState(it, kind);
    var pr = HM.priceNow(kind, it.id);
    var offTag = (!owned && pr.off) ? '<em class="cos-off">' + pr.off + '% OFF</em>' : '';
    var priceLine = '';
    if (owned) {
      priceLine = '<span class="ci-state">' + (HM.isGift && HM.isGift(kind, it.id) ? '🎁 지급템' : (st.key === 'on' ? '장착 중' : '보유')) + '</span>';
    } else if (st.key === 'locked') {
      priceLine = '<span class="ci-state">' + esc(st.label) + '</span>';
    } else if (it.gacha) {
      priceLine = '<span class="ci-state">' + esc(st.label) + '</span>';
    } else if (it.price && it.gem) {
      /* v8.5.0 — 원 구매·보석 구매 둘 다 가능 (사진 이모티콘) */
      priceLine = '<span class="ci-state ci-both">' + money(pr.chips) + '원 · 💎' + money(pr.gems) + '</span>';
    } else if (it.price) {
      priceLine = '<span class="ci-state">' + (pr.off ? '<s>' + money(pr.base) + '</s> ' : '') + money(pr.chips) + '원</span>';
    } else if (it.gem) {
      priceLine = '<span class="ci-state">' + (pr.off ? '<s>💎' + money(pr.gemBase || pr.base) + '</s> ' : '') + '💎' + money(pr.gems) + '</span>';
    } else {
      priceLine = '<span class="ci-state">' + esc(st.label) + '</span>';
    }
    var sell = '';
    if (owned && HM.sellable(kind, it.id)) {
      sell = '<button class="sellchip" type="button" data-sell="' + kind + ':' + esc(it.id) + '">♻️ 되팔기 ' + sellLabel(kind, it) + '</button>';
    } else if (owned) {
      sell = '<span class="sellchip off">' + (HM.isGift && HM.isGift(kind, it.id) ? '🎁 지급템 (되팔기 불가)' : '상자 한정 · 되팔기 불가') + '</span>';
    }
    return '<div class="cos-cell">' +
      '<button class="cos-item shop ' + st.key + '" type="button" data-idetail="' + esc(it.id) + '" data-mitem="' + esc(it.id) + '" data-kind="' + kind + '" data-ikind="' + kind + '" data-ifrom="shop" title="상세보기 · 실제 모습 크게">' +
        '<span class="ci-art">' + itemArt(kind, it) + '</span>' + newBadge(kind, it.id) +
        '<b class="ci-name">' + esc(it.name || it.e || '') + '</b>' +
        (it.note ? '<span class="ci-note">' + esc(it.note) + '</span>' : '') +
        priceLine + offTag +
      '</button>' + quickChipHtml('shop', kind, it) + sell +
    '</div>';
  }

  /* v8.4.0 — 카드 아래 한 번에 처리하는 칩 (섯다 v2.25.0 「바로 장착·바로 구매」)
     상세보기를 열지 않고도 예전처럼 바로 장착/해제·구매한다. */
  function quickChipHtml(from, kind, it) {
    if (!it) return '';
    var owned = HM.owns(kind, it.id);
    var on = kind !== 'em' && HM.decor()[kind] === it.id;
    var q = ' data-qkind="' + kind + '" data-qid="' + esc(it.id) + '"';
    if (from === 'cos') {
      if (kind === 'em') return '';
      if (on) return '<button class="quickchip on" type="button" data-quick="unequip"' + q + '>✔ 장착 중</button>';
      if (owned) return '<button class="quickchip" type="button" data-quick="equip"' + q + '>⚡ 바로 장착</button>';
      if ((it.req || it.ch) && HM.unlocked(it)) return '<button class="quickchip" type="button" data-quick="grant"' + q + '>받기</button>';
      return '';
    }
    if (owned) return kind === 'em' ? '' : '<button class="quickchip" type="button" data-quick="godeco"' + q + '>🎨 꾸미기</button>';
    if (it.price || it.gem) {
      var pr = HM.priceNow(kind, it.id);
      /* v8.5.0 — 원·보석 둘 다 살 수 있는 상품은 결제 수단별로 칩을 나란히 */
      if (it.price && it.gem) {
        return '<button class="quickchip buy" type="button" data-quick="buy" data-pay="chips"' + q + '>⚡ ' + money(pr.chips) + '원</button>' +
          '<button class="quickchip buy gem" type="button" data-quick="buy" data-pay="gem"' + q + '>⚡ 💎' + money(pr.gems) + '</button>';
      }
      return '<button class="quickchip buy" type="button" data-quick="buy"' + q + '>⚡ ' +
        (it.gem ? '💎' + money(pr.gems) : money(pr.chips) + '원') + ' 바로 구매</button>';
    }
    if ((it.req || it.ch) && HM.unlocked(it)) return '<button class="quickchip" type="button" data-quick="grant"' + q + '>받기</button>';
    return '';
  }

  function shopKindList(kind) {
    var list = HM.listOf(kind).filter(function (it) {
      if (!it || typeof it.id !== 'string') return false;
      if (it.attend) return HM.owns(kind, it.id);
      if (it.admin && !(HM.adminActive && HM.adminActive())) return false;   /* 🛠 관리자 전용은 관리자에게만 */
      if (it.egg) return false;                                              /* 🥚 이스터에그 칭호는 상점 미판매(상자 전용) */
      /* v8.4.0 — 업적으로만 열리는 칭호(🏷️ 누적 상점 소비 「소비의 제왕」)는 상점 목록에 내보내지 않는다 */
      if (it.achOnly && !it.req && !it.ch && !HM.owns(kind, it.id)) return false;
      /* 🖼️ 사진 이모티콘 — 해금 전에는 상점 목록에 아예 나오지 않는다 (보유한 것만 보인다) */
      if (it.couponOnly && it.unlockPack && HM.packUnlocked && !HM.packUnlocked(it.unlockPack)) {
        return HM.owns(kind, it.id);
      }
      return true;
    });
    var order = { price: 0, gem: 1, gacha: 2, locked: 3, free: 4, lock: 4, own: 5, on: 6 };
    return list.sort(function (a, b) {
      var sa = itemState(a, kind).key, sb = itemState(b, kind).key;
      return (order[sa] == null ? 9 : order[sa]) - (order[sb] == null ? 9 : order[sb]);
    });
  }

  function shopDealHtml() {
    var ds = HM.deals();
    if (!ds.length) {
      return '<div class="cos-sec"><h3>⚡ 오늘의 특가 <span>' + dayKeyText() + '</span></h3>' +
        '<p class="cos-hint">지금은 특가로 풀 상품이 없어요 — 이미 다 가지고 있거나, 오늘 특가가 준비 중입니다. 내일 다시 확인해 주세요.</p></div>';
    }
    var cells = ds.map(function (d) {
      var it = HM.itemOf(d.kind, d.id);
      if (!it) return '';
      return shopCell(d.kind, it);
    }).join('');
    var pills = ds.map(function (d) {
      var it = HM.itemOf(d.kind, d.id) || {};
      return '<span class="deal-pill">⚡ ' + esc(it.name || it.e || '') + '<b>' + d.off + '%</b></span>';
    }).join('');
    return '<div class="cos-sec deal-sec" id="shopSecDeal">' +
      '<h3>⚡ 오늘의 특가 <span>' + dayKeyText() + ' · 자정까지</span><em class="cos-sale">최대 50% OFF</em></h3>' +
      '<div class="deal-strip">' + pills + '</div>' +
      '<div class="cos-grid">' + cells + '</div>' +
      '<p class="cos-hint">특가는 <b>오늘 하루</b> 이 가격입니다. 사면 그 상품은 목록에서 빠지고 다음 후보가 올라와요. 다른 탭에서 사도 특가가 그대로 적용됩니다.</p>' +
    '</div>';
  }

  function dayKeyText() {
    try { return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date()); }
    catch (e) { return ''; }
  }

  function shopBoxHtml() {
    return '<div class="cos-sec" id="shopSecBox"><h3>🎁 상자 뽑기 <span>일반 · 고급 · 전설 + 무료 열기</span></h3>' +
      '<div class="shop-boxlist">' + CAT.BOXES.map(function (b) {
        var free = HM.boxFreeReady(b.id);
        var left = HM.boxFreeLeft(b.id);
        return '<button class="shop-boxcard ' + b.tone + '" type="button" data-boxopen="' + b.id + '">' +
          '<span class="sb-ic">' + b.ic + '</span>' +
          '<b>' + esc(b.name) + '</b>' +
          /* v8.4.1 — 가격을 작은 회색 글씨에서 금색 가격 배지로 (한눈에 들어오게) */
          '<span class="box-price"><i>1회</i><b>' + money(b.price) + '</b><em>원</em></span>' +
          (free ? '<em class="sb-free">🎁 무료 열기</em>' : '<em class="sb-cool">무료 ' + fmtCoolText(left) + ' 뒤</em>') +
        '</button>';
      }).join('') + '</div>' +
      '<p class="cos-hint">무료 상자는 일반 <b>3시간</b> · 고급 <b>24시간</b> · 전설 <b>5일</b>마다 한 번씩 돈 없이 열 수 있어요. 무료로 열면 원 환급은 없고 꾸미기·💎만 나옵니다.</p>' +
      '<div class="rowbtns narrow"><button class="btn primary" type="button" id="shopToBox">🎁 상자 뽑기 열기</button></div>' +
      '</div>' +
      /* 🏷️ 칭호 상자 3종 (v7.3) */
      '<div class="cos-sec" id="shopSecTitleBox"><h3>🏷️ 칭호 상자 <span>일반 · 희귀 · 고급 — 칭호만 나오는 상자</span></h3>' +
      '<div class="shop-boxlist">' + (CAT.TITLE_BOXES || []).map(function (b) {
        return '<div class="shop-boxcard tbox-card ' + b.tone + '">' +
          '<span class="sb-ic">' + b.ic + '</span>' +
          '<b>' + esc(b.name) + '</b>' +
          /* v8.4.1 — 칭호 상자는 가격이 제일 먼저 보이게: 큰 금색 가격 배지 + 열기 버튼에도 같은 금액 */
          '<span class="box-price big" title="1회 ' + money(b.price) + '원"><i>1회</i><b>' + money(b.price) + '</b><em>원</em></span>' +
          '<em class="tb-note">' + esc(b.note || '') + '</em>' +
          '<span class="tb-odds">' + esc(b.table || '') + '</span>' +
          '<button class="btn primary sm tb-open" type="button" data-tbox="' + b.id + '">🏷️ ' + money(b.price) + '원에 열기</button>' +
        '</div>';
      }).join('') + '</div>' +
      '<p class="cos-hint">칭호 상자에서는 <b>칭호만</b> 나옵니다. 이미 가진 칭호가 나오면 등급에 따라 💎로 환급되고, ' +
      '<b>🥚 이스터에그 칭호</b>는 세 상자 모두에 낮은 확률로 들어 있어요. 업적 해금 칭호 8종은 상자에 들어가지 않습니다.</p></div>';
  }

  function paintShop() {
    var box = $('shopScroll');
    if (!box) return;
    var sub = $('shopSub');
    if (sub) sub.textContent = '사고팔기 · 되팔면 기준가 50% 환급';
    var g = $('shopGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var ti = 'deal av fr ti bd em box'.split(' ');
    var tabRow = '<div class="meta-tabs shop" id="shopTabs" role="tablist">' + SHOP_TABS.map(function (t) {
      return '<button type="button" data-shoptab="' + t.k + '" class="' + (shopTab === t.k ? 'on' : '') + '">' + t.ic + ' ' + t.name + '</button>';
    }).join('') + '</div>';
    var walletRow = '<div class="shop-wallet"><span>지갑 <b>' + money(HM.wallet()) + '</b></span>' +
      '<span>통장 <b>' + money(HM.bank()) + '</b></span>' +
      '<span class="sw-gem">💎 <b>' + money(HM.gems()) + '</b></span>' +
      '<span class="sw-owned">산 꾸미기 <b>' + (['av', 'fr', 'ti', 'bd', 'em'].reduce(function (n, k) {
        return n + (HM.M.owned[k] || []).length;
      }, 0)) + '</b></span></div>';
    var content = '';
    if (shopTab === 'deal') content = shopDealHtml();
    else if (shopTab === 'box') content = shopBoxHtml();
    else if (shopTab === 'em') {
      var owned = HM.listOf('em').filter(function (e) { return HM.owns('em', e.id); });
      var forSale = HM.listOf('em').filter(function (e) {
        if (HM.owns('em', e.id)) return false;
        /* 🖼️ 사진 이모티콘 — 해금 전에는 상점에 아예 보이지 않는다 (보유한 것만 보인다) */
        if (e.couponOnly && e.unlockPack && !HM.packUnlocked(e.unlockPack)) return false;
        return !!(e.gem || e.price || e.gacha);
      }).sort(function (a, b) { return (a.couponOnly ? 1 : 0) - (b.couponOnly ? 1 : 0); });
      var picLocked = HM.listOf('em').some(function (e) { return e.couponOnly && !HM.owns('em', e.id) && !HM.packUnlocked(e.unlockPack); });
      content = '<div class="cos-sec"><h3>😀 이모티콘 <span>보유 ' + owned.length + '종 · 게임 중 😀 버튼</span></h3>' +
        '<div class="cos-grid">' + forSale.map(function (e) { return shopCell('em', e); }).join('') + '</div>' +
        (forSale.length ? '' : '<p class="cos-hint">살 수 있는 이모티콘을 모두 모았어요.</p>') +
        (picLocked ? '<p class="cos-hint em-lock-hint">🔒 <b>사진 이모티콘 20종</b>은 아직 상점에 없어요 — 🎟 <b>쿠폰함</b>에 상점 해금 쿠폰을 입력하면 20종이 열립니다. (흰 글씨 9종 3,000,000원 또는 💎300 · 노란 글씨 11종 5,000,000원 또는 💎500)</p>' : '') +
        '<p class="cos-hint">이모티콘은 장착하지 않고, 게임 중 테이블 아래 <b>😀</b> 버튼에서 골라 보냅니다. 상자 한정 이모티콘은 되팔 수 없어요.</p></div>';
    } else {
      var items = shopKindList(shopTab);
      var kindName = (SHOP_TABS.filter(function (t) { return t.k === shopTab; })[0] || {}).name || '';
      content = '<div class="cos-sec"><h3>' + (SHOP_TABS.filter(function (t) { return t.k === shopTab; })[0] || {}).ic + ' ' + kindName +
        ' <span>원·💎으로 사고, 안 쓰는 건 되팔기</span></h3>' +
        '<div class="cos-grid">' + items.map(function (it) { return shopCell(shopTab, it); }).join('') + '</div>' +
        '<p class="cos-hint">🎁 상자 한정은 상자에서만 나오고 팔지 않아요. 되팔면 <b>기준가의 50%</b>가 돌아오고, 장착 중이었다면 자동으로 기본으로 돌아갑니다.</p></div>';
    }
    box.innerHTML = tabRow + walletRow + content +
      '<div class="rowbtns narrow"><button class="btn ghost" type="button" data-godeco="' + (shopTab === 'em' ? 'em' : (shopTab === 'deal' || shopTab === 'box' ? 'av' : shopTab)) + '">🎨 꾸미기에서 장착</button>' +
      '<button class="btn ghost" type="button" data-pv-ach="1">🏆 업적</button></div>';
  }

  /* 구매 확인 — 손 지갑 → 통장 순서, 모자라면 버튼 비활성
     v8.5.0 — pay('chips' | 'gem') 로 결제 수단을 받는다. 사진 이모티콘처럼 원·보석 둘 다되는 상품은 고른 수단으로 결제 */
  function showBuyConfirm(kind, id, pay) {
    var it = HM.itemOf(kind, id);
    var bar = $('metaConfirm');
    if (!it || !bar) return;
    var pr = HM.priceNow(kind, id);
    var method = (pay === 'gem' || pay === 'chips') ? pay : ((it.price && it.gem) ? 'chips' : (it.gem ? 'gem' : 'chips'));
    if (method === 'gem' && !it.gem) method = 'chips';
    if (method === 'chips' && !it.price) method = 'gem';
    pendingBuy = { kind: kind, id: id, pay: method };
    var dualNote = (it.price && it.gem)
      ? (method === 'gem' ? ' · 또는 ' + money(pr.chips) + '원' : ' · 또는 💎' + money(pr.gems))
      : '';
    var html = '';
    if (method === 'gem') {
      var g = HM.gems();
      var enoughG = g >= pr.gems;
      html = '<span class="cf-ico">💎</span><span class="cf-txt"><b>' + esc(it.name || it.e || '') + '</b> <i>' + (CAT.KIND_LABEL[kind] || '') + '</i>' +
        (pr.off ? ' <em class="cos-off">' + pr.off + '% OFF</em>' : '') +
        '<span>' + (pr.off ? '<s>💎' + money(pr.gemBase || pr.base) + '</s> → ' : '') + '💎' + money(pr.gems) + '로 결제 · 영구 소장' + dualNote + '</span>' +
        '<span class="cf-mix">' + (enoughG ? '보유 💎' + money(g) + ' → 결제 후 💎' + money(g - pr.gems) : '보석이 모자라요 · 💎' + money(pr.gems - g) + '개 부족 (보유 💎' + money(g) + ')') + '</span></span>' +
        '<button class="cf-no" type="button" data-cf="no">취소</button>' +
        '<button class="cf-yes" type="button" data-cf="yes"' + (enoughG ? '' : ' disabled') + '>구매</button>';
    } else {
      var w = HM.wallet(), b = HM.bank();
      var fromW = Math.min(w, pr.chips), fromB = Math.max(0, pr.chips - fromW);
      var enough = w + b >= pr.chips;
      html = '<span class="cf-ico">🪙</span><span class="cf-txt"><b>' + esc(it.name || '') + '</b> <i>' + (CAT.KIND_LABEL[kind] || '') + '</i>' +
        (pr.off ? ' <em class="cos-off">' + pr.off + '% OFF</em>' : '') +
        '<span>' + (pr.off ? '<s>' + money(pr.base) + '원</s> → ' : '') + money(pr.chips) + '원 · 영구 소장' + dualNote + '</span>' +
        '<span class="cf-mix">' + (enough
          ? '지갑 ' + money(fromW) + '원' + (fromB > 0 ? ' + 통장 ' + money(fromB) + '원' : '') + ' 로 결제'
          : '돈이 모자라요 · ' + money(pr.chips - w - b) + '원 부족 (지갑 ' + money(w) + ' + 통장 ' + money(b) + ')') + '</span></span>' +
        '<button class="cf-no" type="button" data-cf="no">취소</button>' +
        '<button class="cf-yes" type="button" data-cf="yes"' + (enough ? '' : ' disabled') + '>구매</button>';
    }
    bar.hidden = false;
    bar.innerHTML = html;
    buyKind = kind;
  }
  function hideAsk() { var b = $('metaConfirm'); if (b) { b.hidden = true; b.innerHTML = ''; } pendingBuy = null; }

  /* 되팔기 확인 */
  function showSellConfirm(kind, id) {
    var it = HM.itemOf(kind, id);
    var bar = $('metaSell');
    if (!it || !bar) return;
    pendingSell = { kind: kind, id: id };
    var v = HM.sellValue(kind, id);
    var on = kind !== 'em' && HM.decor()[kind] === it.id;
    bar.hidden = false;
    bar.innerHTML = '<span class="cf-ico">♻️</span><span class="cf-txt"><b>' + esc(it.name || it.e || '') + '</b> <i>되팔기</i>' +
      '<span>' + (v.gems ? '💎' + money(v.gems) + ' 보석' : money(v.chips) + '원') + ' 환급 · 기준가의 50%</span>' +
      '<span class="cf-mix">' + (on ? '지금 장착 중 — 되팔면 기본으로 돌아갑니다' : '되판 뒤에는 다시 사야 해요') + '</span></span>' +
      '<button class="cf-no" type="button" data-cf="sell-no">취소</button>' +
      '<button class="cf-yes danger" type="button" data-cf="sell-yes">되팔기</button>';
  }
  function hideSell() { var b = $('metaSell'); if (b) { b.hidden = true; b.innerHTML = ''; } pendingSell = null; }

  /* =========================================================
     v8.4.0 — 🔍 상품 상세보기 (섯다 v2.25.0 방식)
     ---------------------------------------------------------
     · 꾸미기·상점 카드를 누르면 작은 칸이 아니라 실제 장착 모습을 크게 보여 준다.
       아바타·테두리·칭호·배경은 내 프로필 카드에 그대로 얹어서, 이모티콘은 말풍선으로.
     · 창 안에서 장착/해제·구매·되팔기가 바로 된다. 구매·되팔기는 기존 확인 줄
       (지갑→통장 · 기준가 50%)을 그대로 거친다 — 결제 전 확인은 남는다.
     · 한 번에 처리하던 길도 남긴다: 카드 아래 「⚡ 바로 장착」·「⚡ 바로 구매」 칩.
     ========================================================= */
  var IV = null;   /* { kind, id, from } */

  function ivNick() {
    var O = window.Online && window.Online.O;
    return (O && O.profile && O.profile.nickname) || '나';
  }

  function ivStageLab(kind) {
    if (kind === 'av') return '내 테두리 위에 얹은 모습 그대로';
    if (kind === 'fr') return '내 아바타에 두른 모습 그대로';
    if (kind === 'ti') return '닉네임 아래에 이렇게 붙습니다';
    if (kind === 'bd') return '홈 · 프로필 카드 · 테이블 펠트에 함께 깔립니다';
    return '';
  }

  /* 실제 모습 미리보기 — 내 장착값에 이 상품만 바꿔 얹는다 */
  function ivPreviewHtml(kind, it) {
    var d = HM.decor();
    var cand = { av: d.av, fr: d.fr, ti: d.ti, bd: d.bd };
    if (kind === 'em') {
      return '<div class="iv-stage em">' +
        '<span class="iv-bubble"><b class="iv-bubble-nm">' + esc(ivNick()) + '</b>' +
          '<span class="iv-bubble-tx">' + (it.img ? HM.emoteImgTag(it, 'iv-em-img') : esc(it.e || '')) + '</span></span>' +
        '<span class="iv-stage-lab">게임 중 내 자리 위에 이렇게 뜹니다</span></div>';
    }
    cand[kind] = it.id;
    return '<div class="iv-stage">' +
      profileCardHtml(cand, {
        name: ivNick(),
        sub: '<i>' + esc(dex(cand.bd).name) + '</i>',
        foot: '<div class="pfcard-stats"><span>지갑 <b>' + money(HM.wallet()) + '</b></span>' +
          '<span>통장 <b>' + money(HM.bank()) + '</b></span><span>💎 <b>' + money(HM.gems()) + '</b></span></div>'
      }) +
      '<span class="iv-stage-lab">' + esc(ivStageLab(kind)) + '</span></div>';
  }

  function ivStateLine(kind, it) {
    var owned = HM.owns(kind, it.id);
    var on = kind !== 'em' && HM.decor()[kind] === it.id;
    if (on) return { cls: 'on', txt: '장착 중' };
    if (owned) return { cls: 'own', txt: kind === 'em' ? '보유' : '보유 · 아직 장착 안 함' };
    if (it.attend) return { cls: 'lock', txt: '📅 출석 7일 완주 보상' };
    if (it.gacha) return { cls: 'gacha', txt: (CAT.RARITY[it.rarity] || {}).name + ' 상자 한정' };
    if (it.req || it.ch) return { cls: HM.unlocked(it) ? 'own' : 'lock', txt: HM.unlocked(it) ? '조건 달성 · 받을 수 있어요' : HM.reqText(it) };
    if (it.price || it.gem) return { cls: 'price', txt: '🛒 상점 판매 중' };
    return { cls: 'lock', txt: '잠김' };
  }

  function ivPriceHtml(kind, it) {
    var owned = HM.owns(kind, it.id);
    if (owned) {
      var tail = HM.sellable(kind, it.id)
        ? ' · 되팔면 ' + sellLabel(kind, it) + ' (기준가 50%)'
        : it.free ? ' · 기본 제공'
          : (it.req || it.ch) ? ' · 업적·챕터 보상(되팔기 불가)'
            : (HM.isGift && HM.isGift(kind, it.id)) ? ' · 🎁 지급템(되팔기 불가)'
              : ' · 상자 한정(되팔기 불가)';
      return '<p class="iv-price own">✔ 보유 중' + tail + '</p>';
    }
    if (it.free) return '<p class="iv-price own">무료 · 기본 제공</p>';
    if (it.attend) return '<p class="iv-price">📅 7일 출석을 완주하면 받는 칭호입니다</p>';
    if (it.gacha) return '<p class="iv-price">🎁 상자 뽑기에서만 나오는 꾸미기입니다 · 중복은 등급별 💎 환급</p>';
    if (it.couponOnly && HM.packUnlocked && !HM.packUnlocked(it.unlockPack)) {
      return '<p class="iv-price">🔒 쿠폰 해금이 필요해요 — 🎟 쿠폰함에서 상점 해금 쿠폰을 입력해 주세요</p>';
    }
    if (it.req || it.ch) return '<p class="iv-price">🔒 ' + esc(HM.reqText(it)) + ' 조건을 달성하면 열립니다</p>';
    var pr = HM.priceNow(kind, it.id);
    if (it.price && it.gem) {
      /* v8.5.0 — 원·보석 둘 다 구매 가능 (사진 이모티콘) */
      var g2 = HM.gems(), w2 = HM.wallet(), b2 = HM.bank();
      var enoughP = w2 + b2 >= pr.chips, enoughG2 = g2 >= pr.gems;
      return '<p class="iv-price"><b>' + money(pr.chips) + '원</b> 또는 <b>💎' + money(pr.gems) + '</b>' +
        '<i class="iv-mix">' + (enoughP ? '지갑 ' + money(w2) + ' + 통장 ' + money(b2) + '로 결제 가능' : money(pr.chips - w2 - b2) + '원 부족 (지갑 ' + money(w2) + ' + 통장 ' + money(b2) + ')') +
        ' · ' + (enoughG2 ? '보유 💎' + money(g2) + '로 결제 가능' : '💎' + money(pr.gems - g2) + '개 부족 (보유 💎' + money(g2) + ')') + '</i></p>';
    }
    if (it.gem) {
      var g = HM.gems();
      return '<p class="iv-price">' + (pr.off ? '<s>💎' + money(pr.gemBase || pr.base) + '</s> → ' : '') + '<b>💎' + money(pr.gems) + '</b>' +
        (pr.off ? ' <em class="cos-off">' + pr.off + '% OFF</em>' : '') +
        '<i class="iv-mix">' + (g >= pr.gems ? '보유 💎' + money(g) + '로 바로 결제' : '💎' + money(pr.gems - g) + '개 부족 (보유 💎' + money(g) + ')') + '</i></p>';
    }
    if (!it.price) return '<p class="iv-price">판매하지 않는 장식입니다</p>';
    var w = HM.wallet(), b = HM.bank();
    var enough = w + b >= pr.chips;
    return '<p class="iv-price">' + (pr.off ? '<s>' + money(pr.base) + '원</s> → ' : '') + '<b>' + money(pr.chips) + '원</b>' +
      (pr.off ? ' <em class="cos-off">' + pr.off + '% OFF</em>' : '') +
      '<i class="iv-mix">' + (enough
        ? '지갑 ' + money(Math.min(w, pr.chips)) + '원' + (pr.chips > w ? ' + 통장 ' + money(pr.chips - w) + '원' : '') + '로 결제'
        : money(pr.chips - w - b) + '원 부족 (지갑 ' + money(w) + ' + 통장 ' + money(b) + ')') + '</i></p>';
  }

  function ivActionsHtml(kind, it) {
    var owned = HM.owns(kind, it.id);
    var on = kind !== 'em' && HM.decor()[kind] === it.id;
    var out = [];
    if (kind === 'em' && owned) {
      out.push('<span class="iv-note inline">게임 중 테이블 아래 😀 버튼 팔레트에서 보냅니다</span>');
    } else if (kind !== 'em' && owned) {
      out.push(on
        ? '<button class="btn ghost sm" type="button" data-iv="unequip">장착 해제</button>'
        : '<button class="btn primary sm" type="button" data-iv="equip">⚡ 장착하기</button>');
      if (HM.sellable(kind, it.id)) out.push('<button class="btn ghost sm" type="button" data-iv="sell">♻️ 되팔기</button>');
    } else if (it.price || it.gem) {
      var pr = HM.priceNow(kind, it.id);
      if (it.couponOnly && HM.packUnlocked && !HM.packUnlocked(it.unlockPack)) {
        out.push('<span class="iv-note inline">🔒 쿠폰 해금 후 구매할 수 있어요</span>');
      } else if (it.price && it.gem) {
        /* v8.5.0 — 원 또는 💎 중 골라서 구매 */
        out.push('<button class="btn primary sm" type="button" data-iv="buy" data-pay="chips">' + money(pr.chips) + '원에 구매</button>');
        out.push('<button class="btn primary sm gem" type="button" data-iv="buy" data-pay="gem">💎 ' + money(pr.gems) + '로 구매</button>');
      } else {
        out.push('<button class="btn primary sm" type="button" data-iv="buy">' +
          (it.gem ? '💎 ' + money(pr.gems) + '로 구매' : money(pr.chips) + '원에 구매') + '</button>');
      }
    } else if ((it.req || it.ch) && HM.unlocked(it)) {
      out.push('<button class="btn primary sm" type="button" data-iv="grant">받기</button>');
    }
    if (kind === 'em' && owned && HM.sellable(kind, it.id)) {
      out.push('<button class="btn ghost sm" type="button" data-iv="sell">♻️ 되팔기</button>');
    }
    return out.join('');
  }

  function paintItemView() {
    var body = $('ivBody');
    if (!body || !IV) return;
    var kind = IV.kind;
    var it = HM.itemOf(kind, IV.id);
    if (!it) { closeModal('itemModal'); return; }
    var title = $('ivTitle'), sub = $('ivSub');
    if (title) title.textContent = '🔍 ' + (CAT.KIND_LABEL[kind] || '상품') + ' 상세보기';
    if (sub) sub.textContent = IV.from === 'shop' ? '🛒 상점' : '🎨 꾸미기';
    var st = ivStateLine(kind, it);
    var rarity = it.gacha && it.rarity ? '<i class="iv-rar ' + it.rarity + '">' + CAT.RARITY[it.rarity].ic + ' ' + CAT.RARITY[it.rarity].name + '</i>' : '';
    body.innerHTML =
      ivPreviewHtml(kind, it) +
      '<div class="iv-info">' +
        '<div class="iv-name"><b>' + esc(it.name || it.e || '') + '</b>' + rarity +
          '<i class="iv-state ' + st.cls + '">' + esc(st.txt) + '</i></div>' +
        (it.note ? '<p class="iv-note">' + esc(it.note) + '</p>' : '') +
        ivPriceHtml(kind, it) +
        '<div class="iv-btns">' + ivActionsHtml(kind, it) + '</div>' +
      '</div>';
  }

  function openItemView(kind, id, from) {
    var it = HM.itemOf(kind, id);
    if (!it) return;
    IV = { kind: kind, id: it.id, from: from === 'shop' ? 'shop' : 'cos' };
    hideAsk(); hideSell();
    buildModals();
    paintItemView();
    openModal('itemModal');
  }
  HM.openItemView = openItemView;

  function openShop(tab) {
    buildModals();
    if (tab) shopTab = tab;
    hideAsk(); hideSell();
    paintShop();
    openModal('shopModal');
  }
  HM.openShop = openShop;

  function bindMeta() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      /* ---- v7 이벤트 ---- */
      var cl = t.closest('[data-claim]');
      if (cl) {
        var r0 = HM.claimEvent(cl.dataset.claim);
        if (r0.err) { toast(r0.err); HM.sfx('error'); return; }
        toast('🎉 ' + r0.name + ' 보상 — ' + (r0.got || []).join(' · '));
        paintEvent(); renderEvDot(); paintAssets(); paintTop();
        if (App() && App().paintHome) App().paintHome();
        return;
      }
      if (t.closest('[data-quizstart]') || t.closest('[data-quiznext]')) {
        HM.quizNext(); paintEvent(); HM.sfx('click'); return;
      }
      if (t.closest('[data-quizfinish]')) { paintEvent(); HM.sfx('click'); return; }
      var qp = t.closest('[data-quizpick]');
      if (qp) {
        var ans = HM.quizAnswer(Number(qp.dataset.quizpick));
        if (ans.err) { toast(ans.err); return; }
        paintEvent(); HM.sfx(ans.right ? 'gem' : 'error');
        if (ans.right) toast('🎉 정답! ' + ans.name);
        return;
      }
      if (t.closest('[data-quizclaim]')) {
        var qc = HM.claimQuiz();
        if (qc.err) { toast(qc.err); HM.sfx('error'); return; }
        toast('🎓 퀴즈 보상 — ' + money(qc.chips) + '원' + (qc.gems ? ' · 💎' + qc.gems : '') + ' (정답 ' + qc.right + '/5)');
        paintEvent(); paintAssets(); paintTop(); renderEvDot();
        return;
      }
      var lk = t.closest('[data-lucky]');
      if (lk) {
        var lr = HM.luckyPick(Number(lk.dataset.lucky));
        if (lr.err) { toast(lr.err); HM.sfx('error'); return; }
        toast('🎴 럭키 카드 — ' + lr.label);
        paintEvent(); paintAssets(); paintTop(); renderEvDot();
        return;
      }
      if (t.closest('[data-evhist]')) { closeModal('eventModal'); openHist(); return; }
      if (t.closest('[data-evach]')) { closeModal('eventModal'); openAch(5); return; }
      if (t.closest('[data-histev]')) { closeModal('histModal'); openEvent(); return; }
      var stab = t.closest('[data-shoptab]');
      if (stab) { shopTab = stab.dataset.shoptab; hideAsk(); hideSell(); paintShop(); HM.sfx('click'); return; }
      if (t.closest('#shopToBox')) { closeModal('shopModal'); showBox(); return; }
      var bo = t.closest('[data-boxopen]');
      if (bo) { closeModal('shopModal'); showBox(bo.dataset.boxopen); return; }
      var tab = t.closest('[data-mtab]');
      if (tab) { mTab = tab.dataset.mtab; hideAsk(); paintCos(); HM.sfx('click'); return; }
      var kind = t.closest('[data-mkind]');
      if (kind) { mKind = kind.dataset.mkind; hideAsk(); paintCos(); HM.sfx('click'); return; }
      var cf = t.closest('[data-cf]');
      if (cf) {
        var act = cf.dataset.cf;
        if (act === 'no') { hideAsk(); return; }
        if (act === 'yes' && pendingBuy) {
          var pb = pendingBuy;
          var bkind = buyKind;
          /* v8.5.0 — 고른 결제 수단으로 (원 / 💎 보석) */
          var res = pb.pay === 'gem' ? HM.buyWithGems(pb.kind, pb.id) : HM.buy(pb.kind, pb.id, pb.pay || 'chips');
          hideAsk();
          if (res.err) { toast(res.err); HM.sfx('error'); return; }
          if (bkind !== 'em') HM.equip(pb.kind, pb.id);
          toast(bkind === 'em'
            ? (pb.pay === 'gem' ? '💎 ' + money(res.paid) + '로 구매했어요! 게임 중 😀 버튼에서 보낼 수 있어요' : '구매했어요! 게임 중 😀 버튼에서 보낼 수 있어요')
            : (res.off ? '특가로 구매했어요! ' + res.off + '% 할인 · 바로 장착' : '구매했어요! 바로 장착할 수 있어요'));
          paintShop(); paintCos(); paintAssets(); paintRank(); paintPreview();
          return;
        }
        if (act === 'sell-no') { hideSell(); return; }
        if (act === 'sell-yes' && pendingSell) {
          var ps = pendingSell;
          var r0 = HM.sell(ps.kind, ps.id);
          hideSell();
          if (r0.err) { toast(r0.err); HM.sfx('error'); return; }
          toast(ps.kind === 'em' ? '되팔았어요' : '되팔았어요 · ' + (r0.gems ? '💎' + money(r0.gems) : money(r0.chips) + '원') + (r0.unequipped ? ' · 장착 해제' : ''));
          paintShop(); paintCos(); paintAssets(); paintRank(); paintPreview();
          return;
        }
        return;
      }
      /* v8.4.0 — 카드를 누르면 🔍 상세보기 (꾸미기·상점 공통) */
      var ivc = t.closest('[data-idetail]');
      if (ivc) {
        openItemView(ivc.dataset.ikind || '', ivc.dataset.idetail, ivc.dataset.ifrom || 'cos');
        HM.sfx('click');
        return;
      }
      /* v8.4.0 — 카드 아래 「⚡ 바로 장착 · 바로 구매」 칩 */
      var qk = t.closest('[data-quick]');
      if (qk) { quickAct(qk.dataset.quick, qk.dataset.qkind || '', qk.dataset.qid || '', qk.dataset.pay || ''); return; }
      /* v8.4.0 — 상세보기 창 안의 장착/구매/되팔기 */
      var ivAct = t.closest('[data-iv]');
      if (ivAct) { ivDo(ivAct.dataset.iv, ivAct.dataset.pay || ''); return; }
      var sellBtn = t.closest('[data-sell]');
      if (sellBtn) {
        var parts = String(sellBtn.dataset.sell || '').split(':');
        if (parts.length === 2) showSellConfirm(parts[0], parts[1]);
        return;
      }
      var em = t.closest('[data-em]');
      if (em) { sendEmote(em.dataset.em); return; }
      var ep = t.closest('[data-ep]');
      if (ep) { sendEmote(ep.dataset.ep); return; }
      /* v8.2.3 — ⭐ 즐겨찾기 토글 (꾸미기 › 😀 이모티콘) · 팔레트의 「⭐ 즐겨찾기」 칩 */
      var favEm = t.closest('[data-favem]');
      if (favEm) {
        var fr = HM.toggleFavEm(favEm.dataset.favem);
        if (fr.err) { toast(fr.err); return; }
        paintCos();
        toast(fr.on ? '⭐ 즐겨찾기에 담았어요 — 게임 중 팔레트 맨 앞에 뜹니다' : '⭐ 즐겨찾기에서 뺐어요');
        return;
      }
      var favOnly = t.closest('[data-favonly]');
      if (favOnly) {
        emFavOnly = favOnly.dataset.favonly === '1';
        paintEmotePal();
        return;
      }
      if (t.closest('[data-pv-ach]')) { closeModal('metaModal'); closeModal('shopModal'); openAch(); return; }
      if (t.closest('[data-pv-live]')) { closeModal('metaModal'); openLive(); return; }
      var goShop = t.closest('[data-goshop]');
      if (goShop) { closeModal('metaModal'); openShop(goShop.dataset.goshop === 'em' ? 'em' : goShop.dataset.goshop); return; }
      var goDeco = t.closest('[data-godeco]');
      if (goDeco) {
        closeModal('shopModal');
        if (goDeco.dataset.godeco === 'em') { openDeco('em'); return; }
        mTab = 'cos'; mKind = goDeco.dataset.godeco || 'av'; openDeco('cos'); paintCos(); return;
      }
    });
  }
  function saveMeta() { HM.save && HM.save(true); }

  /* v8.4.0 — 꾸미기 상태가 바뀌면 열려 있는 화면을 한 번에 다시 그린다 */
  function refreshDecorUi() {
    try { paintCos(); } catch (e) { /* ignore */ }
    try { paintShop(); } catch (e) { /* ignore */ }
    try { paintPreview(); } catch (e) { /* ignore */ }
    try { paintAssets(); } catch (e) { /* ignore */ }
    try { paintRank(); } catch (e) { /* ignore */ }
    try { paintTop(); } catch (e) { /* ignore */ }
    try { if (App() && App().paintHome) App().paintHome(); } catch (e) { /* ignore */ }
    try { if (IV) paintItemView(); } catch (e) { /* ignore */ }
  }

  /* v8.4.0 — 「⚡ 바로 장착 · 바로 구매」 칩 */
  function quickAct(act, kind, id, pay) {
    var it = HM.itemOf(kind, id);
    if (!it) return;
    if (act === 'buy') {
      if (kind === 'em') openShop('em'); else openShop(kind);
      showBuyConfirm(kind, id, pay);
      HM.sfx('click');
      return;
    }
    if (act === 'godeco') {
      closeModal('shopModal');
      mTab = 'cos'; mKind = kind === 'em' ? 'em' : kind;
      if (kind === 'em') { openDeco('em'); return; }
      openDeco('cos'); paintCos();
      return;
    }
    if (act === 'unequip') {
      var r0 = HM.equip(kind, HM.baseOf(kind));
      if (r0.err) toast(r0.err);
      refreshDecorUi();
      return;
    }
    if (act === 'equip') {
      var r1 = HM.equip(kind, id);
      if (r1.err) toast(r1.err);
      refreshDecorUi();
      return;
    }
    if (act === 'grant') {
      HM.grant(kind, id); HM.equip(kind, id); saveMeta();
      toast('잠금이 풀렸어요 — 장착했어요');
      refreshDecorUi();
      return;
    }
  }

  /* v8.4.0 — 상세보기 창의 버튼 (구매·되팔기는 기존 확인 줄을 그대로 거칩니다) */
  function ivDo(act, pay) {
    if (!IV) return;
    var kind = IV.kind, id = IV.id;
    var it = HM.itemOf(kind, id);
    if (!it) return;
    if (act === 'equip') {
      var r = HM.equip(kind, id);
      if (r.err) { toast(r.err); return; }
      HM.sfx('chip');
      refreshDecorUi();
      return;
    }
    if (act === 'unequip') {
      HM.equip(kind, HM.baseOf(kind));
      HM.sfx('click');
      refreshDecorUi();
      return;
    }
    if (act === 'grant') {
      HM.grant(kind, id); HM.equip(kind, id); saveMeta();
      toast('잠금이 풀렸어요 — 장착했어요');
      refreshDecorUi();
      return;
    }
    if (act === 'buy') {
      IV = null; closeModal('itemModal');
      if (kind === 'em') openShop('em'); else openShop(kind);
      showBuyConfirm(kind, id, pay);
      HM.sfx('click');
      return;
    }
    if (act === 'sell') {
      IV = null; closeModal('itemModal');
      if (kind === 'em') openShop('em'); else openShop(kind);
      showSellConfirm(kind, id);
      return;
    }
  }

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
    var free = HM.boxFreeReady(b.id);
    var left = HM.boxFreeLeft(b.id);
    var cool = { box1: '3시간', box2: '24시간', box3: '5일' }[b.id] || '';
    return '<article class="box-card ' + b.tone + '">' +
      '<div class="bc-top"><span class="bc-ic">' + b.ic + '</span><div class="bc-tt"><b>' + esc(b.name) + '</b><span>' + esc(b.note) + '</span></div></div>' +
      '<div class="bc-odds">' + odds.map(function (o) {
        return '<span class="bc-odd ' + o.rarity + '"><i></i>' + CAT.RARITY[o.rarity].name + ' ' + o.pct + '%</span>';
      }).join('') + '</div>' +
      '<div class="bc-freebar">' + (free
        ? '<button class="bc-free" type="button" data-freebox="' + b.id + '">🎁 무료로 열기</button>'
        : '<span class="bc-free cool" data-freecool="' + b.id + '">🎁 무료 ' + fmtCool(left) + ' 뒤</span>') +
        '<span class="bc-freehint">' + cool + '마다 1회 · 무료</span></div>' +
      '<div class="bc-buy">' +
        '<button class="bc-1" type="button" data-box="' + b.id + '" data-n="1">1회 · ' + money(b.price) + '원</button>' +
        '<button class="bc-5" type="button" data-box="' + b.id + '" data-n="5">5연차 · ' + money(b.price * 5) + '원</button>' +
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
        '<p class="cos-hint">등급이 먼저 뽑히고, 그 등급의 꾸미기 중 하나가 나옵니다(이미 가진 것은 💎로 환급). 상자마다 보석·원(캐시백)이 함께 나올 확률이 따로 있어요.</p>' +
      '</div>';
  }

  /* ---- 상자 오픈 연출 (흔들림 → 빛 모임 → 뚜껑 → 보상) ---- */
  var unboxTimers = [], unboxRun = 0;
  function stopUnbox() {
    unboxTimers.forEach(function (t) { clearTimeout(t); });
    unboxTimers = [];
    unboxRun++;
  }
  function animBlocked() {
    try {
      if (document.body.classList.contains('no-anim')) return true;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    } catch (e) { /* ignore */ }
    return false;
  }
  function unboxStageHtml(res) {
    var tone = (res.box && res.box.tone) || 'common';
    var name = (res.box && res.box.name) || '상자';
    var sparks = '';
    for (var i = 0; i < 14; i++) {
      var a = (i * 26) + 'deg';
      var d = (56 + (i % 5) * 15) + 'px';
      sparks += '<span class="bs-spark" style="--a:' + a + ';--d:' + d + ';animation-delay:' + ((i % 4) * 35) + 'ms"></span>';
    }
    return '<div class="bo-stage ' + tone + '" id="boStage">' +
        '<div class="bs-halo"></div><div class="bs-rays"></div>' +
        '<div class="bs-chest">' +
          '<div class="bs-glow"></div>' +
          '<div class="bs-beam"></div>' +
          '<div class="bs-lid"><i class="bs-lid-band"></i></div>' +
          '<div class="bs-box"><i class="bs-band"></i><span class="bs-lock">✦</span></div>' +
          '<div class="bs-flash"></div>' +
        '</div>' +
        '<div class="bs-sparks">' + sparks + '</div>' +
        '<p class="bs-cap"><b>' + esc(name) + ' · ' + (res.count || 1) + '개</b><span id="bsCap">상자를 흔들어 여는 중…</span></p>' +
      '</div>';
  }
  /* 연출을 재생했으면 true (끝나면 revealBox 가 결과를 채운다) */
  function playUnbox(res) {
    var host = $('boxOpen');
    if (!host) return false;
    stopUnbox();
    if (animBlocked()) return false;
    var run = unboxRun;
    host.hidden = false;
    host.innerHTML = unboxStageHtml(res);
    var stage = $('boStage');
    var cap = $('bsCap');
    var at = function (ms, fn) {
      unboxTimers.push(setTimeout(function () { if (run === unboxRun) fn(); }, ms));
    };
    at(20, function () {
      if (stage) stage.classList.add('shake');
      HM.sfx('unbox');
    });
    at(560, function () {
      if (stage) stage.classList.add('gather');
      if (cap) cap.textContent = '빛이 모이고 있어요…';
    });
    at(980, function () {
      if (stage) stage.classList.add('open');
      if (cap) cap.textContent = '짠!';
      HM.sfx(((res.box && res.box.tone) === 'legend') ? 'rare' : 'open');
    });
    at(1480, function () { revealBox(res); });
    return true;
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
      if (it.extra && it.extra.type === 'chips') extra = '<span class="bo-extra">+' + money(it.extra.amount) + '원</span>';
      return '<div class="bo-card ' + r + '" style="animation-delay:' + (i * 130) + 'ms">' +
        '<span class="bo-rar">' + CAT.RARITY[r].ic + ' ' + CAT.RARITY[r].name + '</span>' +
        '<span class="bo-art">' + art + '</span>' +
        '<b class="bo-name">' + esc(title) + '</b><span class="bo-sub">' + esc(sub) + '</span>' + extra +
      '</div>';
    }).join('');
    host.innerHTML = '<div class="bo-wrap"><div class="bo-head"><b>' + esc(res.box.name) + ' · ' + res.count + '개</b>' +
      '<span>' + (res.free ? '🎁 무료 열기' : money(res.price) + '원 사용') + '</span></div>' +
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
      if (ok) { stopUnbox(); var o = $('boxOpen'); if (o) { o.hidden = true; o.innerHTML = ''; } paintBox(); paintAssets(); paintRank(); paintPreview(); return; }
      var bb = t.closest('[data-box]');
      if (bb) {
        var res = buyBox(bb.dataset.box, Number(bb.dataset.n) === 5 ? 5 : 1);
        if (res.err) { toast(res.err); HM.sfx('error'); return; }
        if (!playUnbox(res)) revealBox(res);
        paintAssets(); paintRank(); paintPreview();
        var g = $('boxGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
        return;
      }
      var tb = t.closest('[data-tbox]');
      if (tb) {
        var tres = HM.openTitleBox(tb.dataset.tbox);
        if (tres.err) { toast(tres.err); HM.sfx('error'); return; }
        revealTitleBox(tres);
        paintShop(); paintAssets(); paintRank(); paintPreview();
        var tg = $('shopGems'); if (tg) tg.textContent = '💎 ' + money(HM.gems());
        return;
      }
      var fb = t.closest('[data-freebox]');
      if (fb) {
        var rf = HM.openFreeBox(fb.dataset.freebox);
        if (rf.err) { toast(rf.err); HM.sfx('error'); paintBox(); return; }
        if (!playUnbox(rf)) revealBox(rf);
        paintBox(); paintAssets(); paintRank(); paintPreview(); renderFreeBoxBadges();
        return;
      }
    });
  }
  /* 🏷️ 칭호 상자 결과 — 일반은 담백하게, 이스터에그는 전용 연출로 */
  function tboxTierName(t) {
    return ({ free: '기본 칭호', low: '20만원 칭호', mid: '70만원 칭호', high: '200만원 칭호', egg: '이스터에그 칭호' })[t] || '칭호';
  }
  function revealTitleBox(res) {
    buildModals();
    var m = $('tboxModal'), body = $('tboxBody');
    if (!m || !body) return;
    var it = res.item || {};
    var egg = !!it.egg;
    m.className = 'modal meta-modal tbox-modal' + (egg ? ' egg' : '');
    var sparks = egg
      ? '<div class="egg-rays" aria-hidden="true"></div><div class="egg-stars" aria-hidden="true"></div>' +
        '<span class="egg-spark s1" aria-hidden="true">✦</span><span class="egg-spark s2" aria-hidden="true">✧</span>' +
        '<span class="egg-spark s3" aria-hidden="true">✦</span><span class="egg-spark s4" aria-hidden="true">✧</span>' +
        '<span class="egg-spark s5" aria-hidden="true">✦</span>'
      : '';
    body.innerHTML = sparks +
      '<p class="tb-cap">' + (egg ? '🥚 이스터에그 칭호 발견!' : res.box.name + ' 개봉') + '</p>' +
      '<div class="tb-plate' + (egg ? ' egg' : ' t-' + (it.tier || '')) + '">' +
        '<span class="tb-ic">' + (egg ? '🥚' : '🏷️') + '</span>' +
        '<b class="tb-name">' + esc(it.name || '') + '</b>' +
        '<span class="tb-tier">' + (egg ? '이스터에그 · 상자 전용' : tboxTierName(it.tier)) + '</span>' +
        (it.note ? '<span class="tb-sub">' + esc(it.note) + '</span>' : '') +
      '</div>' +
      (it.dup
        ? '<p class="tb-note2">이미 가진 칭호예요 — 💎 <b>' + money(it.refund) + '</b> 로 환급했습니다.</p>'
        : '<p class="tb-note2">새 칭호를 얻었어요! 바로 장착할 수 있습니다.</p>') +
      '<div class="rowbtns narrow">' +
        (it.dup ? '' : '<button class="btn primary" type="button" data-tb-equip="' + esc(it.id || '') + '">장착하기</button>') +
        '<button class="btn ghost" type="button" data-tb-close="1">확인</button>' +
      '</div>';
    openModal('tboxModal');
    if (egg) {
      HM.sfx('rare');
      setTimeout(function () { HM.sfx('gem'); }, 380);
      setTimeout(function () { HM.sfx('rare'); }, 760);
    }
  }
  HM.revealTitleBox = revealTitleBox;      // 테스트·관리자 도구에서 같은 연출을 열 수 있게

  /* 결과 창 버튼 */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null;
    if (!t) return;
    var eq = t.closest('[data-tb-equip]');
    if (eq) {
      var id = eq.dataset.tbEquip || '';
      var r = HM.equip('ti', id);
      if (r && r.err) toast(r.err); else { toast('🏷️ 칭호를 장착했어요'); paintHome(); paintPreview(); }
      closeModal('tboxModal');
      return;
    }
    if (t.closest('[data-tb-close]')) { closeModal('tboxModal'); }
  });

  function showBox(boxId) {
    buildModals();
    boxProbOpen = false;
    paintBox();
    stopUnbox();
    var o = $('boxOpen'); if (o) { o.hidden = true; o.innerHTML = ''; }
    openModal('boxModal');
    if (boxId) {
      var el = document.querySelector('#boxModal .box-card [data-box="' + boxId + '"]');
      if (el) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }
    }
  }
  HM.showBox = showBox;

  /* =========================================================
     1:1 보스전 · 🚉 챕터2 「상경 일지」 (v8.6.0 · 섯다 v2.26.0 반영)
     ========================================================= */
  var bossConfirm = 0;
  var bossTab = 1;        // 1 = 챕터1 · 1:1 보스전 · 2 = 챕터2 · 상경 일지
  var boss2Sel = '';      // 챕터2 지도에서 고른 도시
  var CH2_ORDER = ['busan', 'daegu', 'daejeon', 'cheonan', 'suwon', 'seoul'];
  var CH2_MAP_PTS = {
    busan: { x: 80, y: 74 }, daegu: { x: 67, y: 63 }, daejeon: { x: 53, y: 52 },
    cheonan: { x: 41, y: 41 }, suwon: { x: 31, y: 30 }, seoul: { x: 22, y: 19 }
  };
  function rewardText(b) {
    var out = [];
    if (b.gems) out.push('💎 ' + b.gems);
    var rw = b.reward || {};
    if (rw.av) out.push('아바타 ' + (HM.itemOf('av', rw.av) || {}).name);
    if (rw.fr) out.push('테두리 ' + (HM.itemOf('fr', rw.fr) || {}).name);
    if (rw.ti) out.push('칭호 ' + (HM.itemOf('ti', rw.ti) || {}).name);
    return out.filter(Boolean).join(' · ');
  }
  function bossTabsHtml() {
    var u2 = HM.ch2Unlocked ? HM.ch2Unlocked() : false;
    var cl = HM.ch2Cleared ? HM.ch2Cleared().length : 0;
    return '<div class="bs-tabs">' +
      '<button type="button" data-bstab="1"' + (bossTab === 1 ? ' class="on"' : '') + '>⚔️ 챕터1 · 1:1 보스전</button>' +
      '<button type="button" data-bstab="2"' + (bossTab === 2 ? ' class="on"' : '') + (u2 ? '' : ' disabled') + '>🚉 챕터2 · 상경 일지 ' + (u2 ? '(' + cl + '/6)' : '🔒 챕터1 올클리어') + '</button>' +
      '</div>';
  }
  function paintBoss() {
    var body = $('bossBody');
    if (!body) return;
    var g = $('bossGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var h2 = body.parentNode ? body.parentNode.querySelector('.sheet-head h2') : null;
    if (h2) h2.textContent = (bossTab === 2 && HM.ch2Unlocked && HM.ch2Unlocked()) ? '🚉 보스전 챕터2 · 상경 일지' : '1:1 보스전';
    if (bossTab === 2 && HM.ch2Unlocked && HM.ch2Unlocked()) { paintBoss2(body); return; }
    if (bossTab === 2) bossTab = 1;
    var maxLv = HM.bossMax();
    var all = maxLv >= CAT.BOSSES.length;
    body.innerHTML = bossTabsHtml() +
      '<div class="boss-hero"><div class="bh-l"><span class="bh-tag">최고 기록</span><b>' + (maxLv ? maxLv + '단계' : '도전 전') + '</b></div>' +
      '<div class="bh-r"><span>보유 <b>' + money(HM.assets()) + '</b>원</span><span class="bh-sub">지갑 + 통장으로 입장료를 냅니다</span></div></div>' +
      '<div class="boss-list">' + CAT.BOSSES.map(function (b) {
        var st = HM.bossState(b.lv);
        var cls = st.cleared ? 'cleared' : (st.locked ? 'locked' : 'open');
        return '<article class="boss-card ' + b.tone + ' ' + cls + '">' +
          '<span class="bs-lv">' + b.lv + '</span>' +
          '<span class="bs-ic">' + b.ic + '</span>' +
          '<div class="bs-txt"><b>' + esc(b.name) + '<em>' + esc(b.style.label) + '</em>' + (st.cleared ? '<i class="bs-clear">클리어</i>' : '') + '</b>' +
            '<span class="bs-tag">' + esc(b.tag) + '</span>' +
            '<span class="bs-note">' + esc(b.note) + '</span>' +
            '<span class="bs-rew">입장 ' + money(b.entry) + '원 · 보상 ' + esc(rewardText(b)) + '</span>' +
          '</div>' +
          '<button class="bs-go" type="button" data-boss="' + b.lv + '"' + (st.locked ? ' disabled' : '') + '>' +
            (st.cleared ? '다시' : (st.locked ? '잠김' : '입장')) + '</button>' +
          (bossConfirm === b.lv ? '<div class="bs-confirm"><span>입장료 ' + money(b.entry) + '원을 내고 1:1 헤즈업을 시작할까요?</span>' +
            '<button type="button" data-boss-no="1">취소</button><button type="button" data-boss-yes="' + b.lv + '">시작</button></div>' : '') +
        '</article>';
      }).join('') + '</div>' +
      (all ? '<div class="boss-rescue"><b>챕터1 올클리어!</b> 1~6단계 보스를 모두 격파했습니다. 어느 단계든 다시 도전할 수 있습니다.<br>🚉 <b>보스전 챕터2 「상경 일지」</b>가 열렸습니다 — [챕터2 · 상경 일지] 탭에서 부산부터 서울까지 떠나세요!</div>' : '') +
      '<p class="cos-hint">보스와 나는 같은 금액으로 시작해요. 한쪽이 모두 잃으면 끝나고, 이기면 <b>보스의 스택을 전부</b> 가져옵니다. 클리어 보상은 단계당 1회.</p>';
  }

  /* ---- 🚉 챕터2 「상경 일지」 지도 화면 · 도시 상세 · 보석 부적 ---- */
  function ch2Chip(id, cls) {
    var c = HM.ch2G(id);
    return '<span class="c2g ' + (cls || 'on') + '" title="' + esc(c.desc || '') + '"><i>' + c.icon + '</i>' + esc(c.name) + '</span>';
  }
  function ch2BossGimmickHtml(def) {
    if (def.id === 'seoul') {
      return ch2Chip('flip') + '<span class="c2g off"><i>🎲</i>1페이즈 기믹 2종 랜덤</span>' +
        '<span class="c2g p2"><i>🔥</i>2페이즈: 자금 30% 이하 — 자금 바 붉게 · 매 베팅 ½팟 이상 + 어지러움</span>' +
        '<div class="c2d-gnote">1페이즈: 손떨림 · 기억상실 · 깜깜이 · 출혈 · 흡혈 중 <b>2개 랜덤</b> + 판 엎기 1회 보유. 2페이즈 돌입 시 어지러움이 더해집니다.</div>';
    }
    var main = (def.gimmicks || []).map(function (id) { return ch2Chip(id); }).join('');
    if (def.id === 'cheonan') return main + '<div class="c2d-gnote">형 <b>호</b>(냉정 · 계산)와 동생 <b>두</b>(다혈질)가 각자 ' + money(def.funds) + '원씩 들고 3인 테이블 — <b>둘 다 파산</b>시켜야 클리어. 한 명이 파산하면 남은 쪽이 분노 상태로 돌입해 첫 판은 확정 침묵, 이후 판마다 20% 확률로 침묵합니다.</div>';
    if (def.id === 'daejeon') return main + '<div class="c2d-gnote">깜깜이는 <b>밀가루 폭탄</b>(프리플랍 내 홀카드 1장이 하얀 밀가루에 덮임), 판 엎기는 <b>다시 굽기</b> — 「이 판은 덜 익었어. 다시 굽는다!」와 함께 판이 무효가 됩니다.</div>';
    if (def.id === 'busan') return main + '<div class="c2d-gnote">손떨림이 발동하면 테이블이 흔들리며 베팅 버튼(폴드 · 체크/콜 · 레이즈) 위치가 무작위로 뒤섞입니다 (판마다 50%).</div>';
    if (def.id === 'daegu') return main + '<div class="c2d-gnote">기억상실이 발동하면 홀카드를 3초간 보여준 뒤 뒷면으로 뒤집습니다 — 패 분석도 함께 가려집니다 (판마다 25%).</div>';
    if (def.id === 'suwon') return main + '<div class="c2d-gnote">출혈은 판이 끝날 때마다 내 테이블 칩의 2%를 갉아먹고(70%), 흡혈은 보스가 판을 이기면 판돈의 20%를 보스가 추가로 회복합니다(50%).</div>';
    return main;
  }
  function paintBoss2(body) {
    var st = HM.ch2State();
    var cleared = st.cleared;
    var sel = null;
    st.bosses.forEach(function (b) { if (b.id === boss2Sel) sel = b; });
    if (!sel) {
      var nxt = null;
      st.bosses.forEach(function (b) { if (!nxt && b.unlocked && !b.cleared) nxt = b; });
      sel = nxt || st.bosses[0];
      boss2Sel = sel.id;
    }
    var def = HM.ch2Def(sel.id);
    var own = HM.ch2State().charms;
    var chips = HM.wallet(), bank = HM.bank();
    var afford = HM.assets() >= sel.fee;
    var unlockedAll = st.unlocked;
    var done = sel.cleared, open = sel.unlocked;
    var fundsTxt = sel.twins ? money(sel.funds) + '원 × 2 (형 호 · 동생 두) = ' + money(sel.funds * 2) + '원' : money(sel.funds) + '원 (입장료의 ' + sel.mult + '배)';
    var crw = sel.clear || {};
    var pts = CH2_ORDER.map(function (id) { return CH2_MAP_PTS[id]; });
    var nodes = st.bosses.map(function (b) {
      var d = b.cleared, o = b.unlocked, pt = CH2_MAP_PTS[b.id];
      var cls = d ? 'done' : o ? 'open' : 'lock';
      return '<button type="button" class="c2node ' + cls + (b.id === sel.id ? ' sel' : '') + '" data-c2city="' + b.id + '" style="left:' + pt.x + '%;top:' + pt.y + '%" title="' + esc(b.city + ' · ' + b.name) + '">' +
        '<span class="c2n-pin"><i class="c2n-face">' + (d ? '✅' : o ? b.face : '🔒') + '</i></span>' +
        '<span class="c2n-city">' + esc(b.city) + '</span>' +
        '<span class="c2n-name">' + esc(b.cityTag) + '</span>' +
        (d ? '<span class="c2stamp" aria-label="클리어">CLEAR</span>' : '') +
        (o && !d ? '<span class="c2n-now">도전</span>' : '') +
      '</button>';
    }).join('');
    var segs = CH2_ORDER.slice(0, -1).map(function (id, i) {
      var a = pts[i], b = pts[i + 1];
      var on = cleared.indexOf(id) >= 0;
      return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="c2route-seg' + (on ? ' on' : '') + '"/>' +
        '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="c2route-move' + (on ? ' on' : '') + '"/>';
    }).join('');
    var goDisabled = !(open && afford);
    var prevDef = null;
    var myIdx = CH2_ORDER.indexOf(sel.id);
    if (myIdx > 0) prevDef = st.bosses[myIdx - 1];
    var prevPl = prevDef ? (((prevDef.city.charCodeAt(prevDef.city.length - 1) - 0xAC00) % 28 === 0) ? '를' : '을') : '를';
    var goTxt = !unlockedAll ? '🔒 챕터1 6단계 올클리어 필요' : !open ? '🔒 ' + esc(prevDef ? prevDef.city : '이전 도시') + prevPl + ' 먼저 클리어' : done ? '재도전 입장' : '입장';
    var charmsHtml = ['purify', 'foresight'].map(function (id) {
      var c = CAT.BOSS2.charms[id];
      var owned = own[id], load = id === 'purify' ? own.loadPurify : own.loadForesight;
      var totalLoad = own.loadPurify + own.loadForesight;
      var canPlus = owned > load && totalLoad < own.max;
      return '<div class="c2ch" data-id="' + id + '">' +
        '<span class="c2ch-ic">' + c.icon + '</span>' +
        '<span class="c2ch-txt"><b>' + esc(c.name) + ' <em>💎' + money(c.price) + '</em></b><small>' + esc(c.desc) + '</small><i>보유 <b>' + money(owned) + '</b>개 · 챙김 <b>' + load + '</b>개</i></span>' +
        '<span class="c2ch-btns">' +
          '<button type="button" class="c2ch-buy" data-c2buy="' + id + '">💎' + money(c.price) + ' 구매</button>' +
          '<span class="c2ch-step">' +
            '<button type="button" data-c2load="' + id + '" data-d="-1"' + (load <= 0 ? ' disabled' : '') + ' aria-label="덜 챙기기">−</button>' +
            '<b>' + load + '</b>' +
            '<button type="button" data-c2load="' + id + '" data-d="1"' + (canPlus ? '' : ' disabled') + ' aria-label="더 챙기기">+</button>' +
          '</span>' +
        '</span>' +
      '</div>';
    }).join('');
    body.innerHTML = bossTabsHtml() +
      '<div class="c2map">' +
        '<div class="c2map-bg" aria-hidden="true">' +
          '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="c2map-land" d="M30 2 L46 4 L54 12 L58 22 L64 30 L60 40 L66 50 L74 60 L84 70 L88 82 L80 94 L66 98 L54 94 L46 84 L36 76 L24 70 L16 58 L12 44 L18 30 L22 16 Z"/></svg>' +
          '<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="c2route">' + segs + '</svg>' +
        '</div>' +
        nodes +
        '<span class="c2map-compass" aria-hidden="true">N ↑</span>' +
        '<span class="c2map-title">🚉 상경 일지 <i>부산 → 서울</i></span>' +
        '<span class="c2map-prog">클리어 ' + cleared.length + ' / 6</span>' +
      '</div>' +
      '<div class="c2detail">' +
        '<div class="c2d-head">' +
          '<span class="c2d-face">' + sel.face + '</span>' +
          '<div class="c2d-title"><b>' + esc(sel.city) + ' · ' + esc(sel.name) + '</b><span>입장료 ' + money(sel.fee) + '원 · 보스 자금 ' + fundsTxt + ' · 블라인드 ' + money(def.sb) + ' / ' + money(def.bb) + '원</span></div>' +
          (done ? '<span class="c2d-done">클리어 ✓</span>' : '') +
        '</div>' +
        '<p class="c2d-line">“' + esc(sel.intro) + '”</p>' +
        '<div class="c2d-gims">' + ch2BossGimmickHtml(Object.assign({}, sel, { id: sel.id })) + '</div>' +
        '<p class="c2d-etc">🎁 클리어 보상 <b>+' + money(crw.chips) + '원 + 💎' + money(crw.gems) + '</b> (매 클리어마다) · 지금 지갑 <b>' + money(chips) + '원</b>' + (bank ? ' · 통장 <b>' + money(bank) + '원</b>' : '') + '</p>' +
        '<div class="rowbtns c2d-btns">' +
          (chips < sel.fee && bank > 0 ? '<button class="btn ghost" id="c2Bank" type="button">통장에서 출금하기</button>' : '') +
          '<button class="btn primary" id="c2Go" type="button" data-c2go="' + sel.id + '"' + (goDisabled ? ' disabled' : '') + '>' + goTxt + (open && afford ? ' · 입장료 ' + money(sel.fee) + '원' : '') + '</button>' +
        '</div>' +
        (open && !afford ? '<p class="c2d-warn">입장료 ' + money(sel.fee) + '원이 필요합니다 — 지금 ' + money(HM.assets()) + '원 (' + money(sel.fee - HM.assets()) + '원 부족)</p>' : '') +
      '</div>' +
      '<section class="c2charms">' +
        '<h3>🧿 보석 부적 <span>보유 💎<b data-gemval>' + money(HM.gems()) + '</b> · 입장 전 최대 ' + own.max + '개를 챙겨 갑니다 (입장 시 소모) · 보스전 챕터2 전용</span></h3>' +
        '<div class="c2chlist">' + charmsHtml + '</div>' +
        '<p class="c2ch-note">정화 부적은 판에 걸린 기믹 1개를 해제합니다(판 엎기·분신 해제 불가). 예지 부적은 이번 대결 동안 다음 판에 걸릴 기믹을 미리 보여 줍니다. 챙긴 부적은 입장할 때 소모됩니다.</p>' +
      '</section>' +
      '<div class="rowbtns c2foot-btns">' +
        '<button class="btn ghost" id="c2ToCh1" type="button">← 챕터1 · 1:1 보스전</button>' +
        '<button class="btn ghost" data-mclose="bossModal" type="button">닫기</button>' +
      '</div>';
  }
  function bindBoss() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var tab = t.closest('[data-bstab]');
      if (tab) {
        if (tab.disabled) return;
        bossTab = Number(tab.dataset.bstab) === 2 ? 2 : 1;
        bossConfirm = 0;
        paintBoss();
        HM.sfx('click');
        return;
      }
      var city = t.closest('[data-c2city]');
      if (city) { boss2Sel = city.dataset.c2city; paintBoss(); HM.sfx('click'); return; }
      var buy = t.closest('[data-c2buy]');
      if (buy) {
        var rb = HM.ch2BuyCharm(buy.dataset.c2buy, 1);
        if (rb && rb.err) { toast(rb.err); HM.sfx('error'); }
        else { toast('🧿 부적을 구매했어요 — 보유 ' + rb.count + '개'); HM.sfx('gem'); }
        paintBoss(); return;
      }
      var load = t.closest('[data-c2load]');
      if (load) {
        var st0 = HM.ch2State().charms;
        var id = load.dataset.c2load;
        var cur = id === 'purify' ? st0.loadPurify : st0.loadForesight;
        var rl = HM.ch2SetLoad(id, cur + (Number(load.dataset.d) || 0));
        if (rl && rl.err) { toast(rl.err); HM.sfx('error'); }
        paintBoss(); return;
      }
      var go2 = t.closest('[data-c2go]');
      if (go2) {
        if (go2.disabled) return;
        var cityId = go2.dataset.c2go;
        var r2 = HM.startBoss2(cityId);
        if (r2.err) { toast(r2.err); HM.sfx('error'); paintBoss(); return; }
        closeModal('bossModal');
        toast('🚉 ' + r2.city + ' · ' + r2.boss.name + '전 시작!');
        return;
      }
      if (t.closest('#c2Bank')) { closeModal('bossModal'); toast('홈의 통장 카드에서 출금한 뒤 다시 도전해 주세요'); return; }
      if (t.closest('#c2ToCh1')) { bossTab = 1; paintBoss(); HM.sfx('click'); return; }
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
  /* 📜 누적 업적 탭 — 챕터(1~5) 뒤에 붙는 여섯 번째 탭 */
  var CHAIN_TAB = (CAT.CHAIN_TAB || 6);
  /* 「모두 받기」 요약 — 20초 뒤 스스로 사라진다 (섯다 v2.21.0 방식) */
  var achSum = null, achSumTimer = 0;
  function setAchSum(sum) {
    achSum = sum;
    if (achSumTimer) clearTimeout(achSumTimer);
    achSumTimer = setTimeout(function () { achSum = null; try { paintAch(); } catch (e) { /* ignore */ } }, 20000);
    return sum;
  }
  function clearAchSum() { achSum = null; if (achSumTimer) clearTimeout(achSumTimer); }
  function achSumHtml(s) {
    if (!s || !s.count) return '';
    var bits = [];
    if (s.chips > 0) bits.push('<i class="as-money">+' + money(s.chips) + '원</i>');
    if (s.gems > 0) bits.push('<i class="as-gem">💎 ' + money(s.gems) + '</i>');
    return '<div class="ach-sum" role="status" aria-live="polite">' +
      '<span class="as-ic" aria-hidden="true">🎉</span>' +
      '<span class="as-tx"><b>보상 <em>' + money(s.count) + '</em>건 수령!</b>' +
      '<span class="as-row">' + (bits.join('') || '<i class="as-money">보상 지급 완료</i>') + '</span>' +
      (s.note ? '<span class="as-sub">' + esc(s.note) + '</span>' : '') + '</span>' +
      '<button class="as-x" type="button" data-achsum-x="1" aria-label="요약 닫기">✕</button></div>';
  }

  /* ---- 📜 누적 계열 카드 ---- */
  function chainCardHtml(r) {
    var stepTxt = r.allClaimed ? '완주 ' + r.stages + '/' + r.stages : r.stageNo + '/' + r.stages + '단계';
    var curTxt = HM.chainValShort(r.c, r.cur);
    var goalTxt = HM.chainValShort(r.c, r.goal);
    var goalLine = r.allClaimed
      ? '누적 <b>' + curTxt + '</b> · 모든 단계 완주'
      : r.reached
        ? '지금 <b>' + curTxt + '</b> · ' + r.stageNo + '단계 목표 <b>' + goalTxt + '</b> 달성'
        : '지금 <b>' + curTxt + '</b> · 목표 <b>' + goalTxt + '</b>';
    var nextLine = (r.allClaimed || !r.next)
      ? ''
      : '<span class="ach-chain-next">다음 ' + (r.stageNo + 1) + '단계 · ' + HM.chainValShort(r.c, r.nextGoal) + ' · 💎' + money(r.nextGems) + (r.nextChips ? ' + ' + money(r.nextChips) + '원' : '') + '</span>';
    /* v8.4.0 — 마지막 단계에 칭호가 붙는 계열(🛒 상점 소비 → 「소비의 제왕」) */
    var stTi = (r.ti && HM.itemOf('ti', r.ti)) ? HM.itemOf('ti', r.ti).name : '';
    var tiTag = stTi ? ' + 🏷️「' + esc(stTi) + '」' : '';
    var foot = r.allClaimed
      ? '<span class="ac-done">✓ 완주</span><span class="ac-rew">모든 단계 보상 수령 완료</span>'
      : r.can
        ? '<span class="ac-pct">' + r.pct + '%</span><button class="ac-claim" type="button" data-achchain="' + r.id + '">+' + r.gems + '💎' + (r.chips ? ' +' + money(r.chips) + '원' : '') + (stTi ? ' + 칭호' : '') + ' 받기</button>'
        : '<span class="ac-pct">' + r.pct + '%</span><span class="ac-rew">보상 · 💎' + r.gems + (r.chips ? ' + ' + money(r.chips) + '원' : '') + tiTag + '</span>';
    return '<div class="ach-card chain' + (r.can ? ' on' : '') + (r.allClaimed ? ' full' : '') + '">' +
      '<span class="ac-ic">' + r.ic + '</span>' +
      '<div class="ac-txt"><b>' + esc(r.name) + '<em class="ach-step">' + stepTxt + '</em></b>' +
        '<span class="ach-chain-desc">' + esc(r.desc) + '</span>' +
        '<span class="ac-bar"><i style="width:' + (r.allClaimed ? 100 : r.pct) + '%"></i></span>' +
        '<span class="ach-chain-goal">' + goalLine + '</span>' +
        nextLine +
        '<span class="ach-chain-foot">' + foot + '</span>' +
      '</div></div>';
  }
  function chainSectionHtml() {
    var t = HM.chainTotals();
    var pct = t.total ? Math.round((t.claimed / t.total) * 100) : 0;
    var rows = HM.chainRows();
    return '<section class="ach-ch chain">' +
      '<div class="ach-chhead"><span class="ch-ic">📜</span>' +
        '<div class="ch-txt"><b>Chapter ' + CHAIN_TAB + ' · 누적 <em>체인</em></b>' +
        '<span>한 칸이 한 계열 · 단계를 받으면 다음 목표가 열립니다 · ' + t.chains + '계열 · ' + t.doneChains + '/' + t.chains + ' 완주</span></div>' +
        '<span class="ch-pct"><b>' + t.claimed + '</b>/' + t.total + '</span></div>' +
      '<div class="ach-chbar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="ach-chainnote">누적 값은 지금까지 쌓인 전적·기록에서 그대로 읽습니다 — 예전에 쌓아 둔 기록도 소급 반영돼요. 챕터 올클리어 보상은 1~5챕터의 단발 업적만으로 판정합니다.</div>' +
      '<div class="ach-grid chain">' + rows.map(chainCardHtml).join('') + '</div>' +
      '</section>';
  }

  function paintAch() {
    var body = $('achBody');
    if (!body) return;
    var g = $('achGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var pr = HM.achProgress();
    var pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
    if (achTab !== CHAIN_TAB && !CAT.CHAPTERS.some(function (c) { return c.n === achTab; })) achTab = 1;
    var c = achTab === CHAIN_TAB ? null : HM.chapterInfo(achTab);
    var chainT = HM.chainTotals();
    /* 탭 — 챕터 1~5 + 📜 누적 (안 받은 보상 수만큼 빨간 배지) */
    var tabs = CAT.CHAPTERS.map(function (ch) {
      var ci = HM.chapterInfo(ch.n);
      var wait = ci.list.filter(function (a) { return a.done && !a.claimed; }).length;
      return '<button type="button" data-acht="' + ch.n + '"' + (achTab === ch.n ? ' class="on"' : '') + ' title="Chapter ' + ch.n + ' · ' + esc(ch.name) + (wait ? ' · 받을 보상 ' + wait + '개' : '') + '">' +
        '<span>' + ch.ic + '</span>Chapter ' + ch.n + '<i>' + ci.done + '/' + ci.total + '</i>' +
        (wait ? '<em class="ach-tab-badge">' + (wait > 99 ? '99+' : wait) + '</em>' : '') + '</button>';
    }).join('');
    var chainWait = HM.chainClaimableN();
    tabs += '<button type="button" data-acht="' + CHAIN_TAB + '"' + (achTab === CHAIN_TAB ? ' class="on"' : '') + ' title="Chapter ' + CHAIN_TAB + ' · 누적 업적' + (chainWait ? ' · 받을 보상 ' + chainWait + '개' : '') + '">' +
      '<span>📜</span>누적<i>' + chainT.claimed + '/' + chainT.total + '</i>' +
      (chainWait ? '<em class="ach-tab-badge">' + (chainWait > 99 ? '99+' : chainWait) + '</em>' : '') + '</button>';

    var claimN = HM.claimableAllCount();
    var hero = '<div class="ach-hero"><div class="ah-txt"><b>' + pct + '%</b><span>' + pr.done + ' / ' + pr.total + ' 업적 달성 · 누적 ' + chainT.claimed + '/' + chainT.total + '단계</span></div>' +
      '<span class="ah-bar"><i style="width:' + pct + '%"></i></span>' +
      (claimN ? '<button class="ah-all" type="button" data-achall="1">안 받은 보상 ' + claimN + '건 모두 받기</button>' : '') +
      '</div>';

    var section;
    if (achTab === CHAIN_TAB) {
      section = chainSectionHtml();
    } else {
      var cards = c.list.map(function (a) {
        var p2 = a.goal ? Math.min(100, Math.round((a.cur / a.goal) * 100)) : 0;
        var right = a.claimed
          ? '<span class="ac-done">수령 완료</span>'
          : a.done
            ? '<button class="ac-claim" type="button" data-achclaim="' + a.id + '">+' + a.gems + '💎' + (a.chips ? ' +' + money(a.chips) + '원' : '') + '</button>'
            : '<span class="ac-pct">' + a.cur + ' / ' + a.goal + '</span>';
        return '<div class="ach-card' + (a.done ? ' on' : '') + '">' +
          '<span class="ac-ic">' + a.ic + '</span>' +
          '<div class="ac-txt"><b>' + esc(a.name) + (a.done ? '<em>달성</em>' : '') + '</b>' +
            '<span>' + esc(a.desc) + '</span>' +
            '<span class="ac-bar"><i style="width:' + p2 + '%"></i></span>' +
            '<span class="ac-rew">보상 💎' + a.gems + (a.chips ? ' · ' + money(a.chips) + '원' : '') + '</span>' +
          '</div>' + right + '</div>';
      }).join('');
      var chapterBtn;
      if (c.claimed) chapterBtn = '<span class="ch-done">올클리어 보상 수령 완료</span>';
      else if (c.cleared) chapterBtn = '<button class="ch-claim" type="button" data-achchap="' + c.n + '">올클리어 보상 받기 · 💎' + c.gems + ' + ' + money(c.chips) + '원</button>';
      else chapterBtn = '<button class="ch-claim" type="button" disabled>' + (c.total - c.done) + '개 더 달성하면 올클리어</button>';
      section = '<section class="ach-ch ' + c.tone + '">' +
        '<div class="ach-chhead"><span class="ch-ic">' + c.ic + '</span>' +
          '<div class="ch-txt"><b>Chapter ' + c.n + ' · ' + esc(c.name) + '</b><span>' + esc(c.note) + '</span></div>' +
          '<span class="ch-pct"><b>' + c.done + '</b>/' + c.total + '</span></div>' +
        '<div class="ach-chbar"><i style="width:' + (c.total ? Math.round((c.done / c.total) * 100) : 0) + '%"></i></div>' +
        '<div class="ach-chrw"><span>올클리어 보상 · 💎' + c.gems + ' + ' + money(c.chips) + '원' +
          (c.reward && c.reward.fr ? ' + ' + ((HM.itemOf('fr', c.reward.fr) || {}).name || '') : '') +
          (c.reward && c.reward.ti ? ' + ' + ((HM.itemOf('ti', c.reward.ti) || {}).name || '') : '') +
          (c.reward && c.reward.av ? ' + ' + ((HM.itemOf('av', c.reward.av) || {}).name || '') + ' 아바타' : '') + '</span>' + chapterBtn + '</div>' +
        '<div class="ach-grid">' + cards + '</div>' +
        '</section>';
    }

    body.innerHTML = hero + achSumHtml(achSum) +
      '<div class="ach-shortcuts"><span>받은 보상으로 꾸미기</span>' +
        '<button type="button" data-go-deco="1">🎨 꾸미기</button>' +
        '<button type="button" data-go-shop="1">🛒 상점</button></div>' +
      '<div class="ach-tabs">' + tabs + '</div>' +
      section +
      '<p class="cos-hint">업적 하나를 깨면 그 카드의 <b>「보상」</b>으로 <b>💎 + 원</b>을 받습니다(업적마다 1회, 예전에 이미 깬 업적도 소급 수령). 📜 <b>누적</b> 탭은 한 칸이 한 계열로, 지금 단계를 받으면 바로 다음 단계가 열리고 이미 넘겨 둔 기록은 이어서 받습니다. 챕터를 모두 깨면 위의 <b>올클리어 보상</b>을 받습니다 — 올클리어 판정은 1~5챕터의 단발 업적만 봅니다. <b>「모두 받기」</b>를 누르면 받은 보상(건수·💎·원)을 한 줄 요약으로 띄웁니다. 보석은 꾸미기 전용 재화라 순위표 손익에는 영향이 없습니다.</p>';
  }
  function bindAch() {
    var host = $('metaHost');
    host.addEventListener('click', function (e) {
      var t = e.target;
      var tb = t.closest('[data-acht]');
      if (tb) {
        var num = Number(tb.dataset.acht) || 1;
        if (num !== achTab) { achTab = num; var b2 = $('achBody'); if (b2) b2.scrollTop = 0; }
        clearAchSum();
        paintAch(); HM.sfx('click'); return;
      }
      if (t.closest('[data-achsum-x]')) { clearAchSum(); paintAch(); return; }
      var cl = t.closest('[data-achclaim]');
      if (cl) {
        var r = HM.claimAch(cl.dataset.achclaim);
        if (r.err) { toast(r.err); HM.sfx('error'); return; }
        toast('보상 수령! 💎' + r.gems + (r.chips ? ' · +' + money(r.chips) + '원' : ''));
        paintAch(); paintAssets(); paintRank();
        return;
      }
      /* v8.3.0 — 📜 누적 계열 단계 보상 */
      var chn = t.closest('[data-achchain]');
      if (chn) {
        var rc0 = HM.claimChain(chn.dataset.achchain);
        if (rc0.err) { toast(rc0.err); HM.sfx('error'); return; }
        toast('누적 ' + rc0.name + ' ' + rc0.stage + '/' + rc0.stages + '단계 · 💎' + rc0.gems + (rc0.chips ? ' + ' + money(rc0.chips) + '원' : '') + (rc0.title ? ' · 🏷️「' + rc0.title + '」' : ''));
        HM.sfx('rare');
        paintAch(); paintAssets(); paintRank();
        return;
      }
      var chap = t.closest('[data-achchap]');
      if (chap) {
        var rc = HM.claimChapter(Number(chap.dataset.achchap));
        if (rc.err) { toast(rc.err); return; }
        toast('챕터 올클리어! 💎' + rc.gems + ' + ' + money(rc.chips) + '원' + (rc.items.length ? ' + 전용 꾸미기' : ''));
        HM.sfx('rare');
        paintAch(); paintAssets(); paintRank();
        return;
      }
      if (t.closest('[data-go-deco]')) { closeModal('achModal'); openDeco('cos'); return; }
      if (t.closest('[data-go-shop]')) { closeModal('achModal'); openShop('av'); return; }
      var all = t.closest('[data-achall]');
      if (all) {
        var sum = { count: 0, chips: 0, gems: 0, note: '' };
        HM.achList().forEach(function (a) {
          if (a.done && !a.claimed) {
            var r2 = HM.claimAch(a.id);
            if (!r2.err) { sum.count++; sum.gems += r2.gems || 0; sum.chips += r2.chips || 0; }
          }
        });
        HM.claimChainAll(sum);
        if (!sum.count) { toast('받을 보상이 없어요'); return; }
        HM.sfx('rare');
        setAchSum(sum);
        paintAch(); paintAssets(); paintRank();
      }
    });
  }
  function openAch(ch) {
    buildModals();
    if (ch) achTab = Number(ch) || achTab;
    clearAchSum();
    var b = $('achBody'); if (b) b.scrollTop = 0;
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
          var s = HM.lbSeen('', f.name);
          return '<div class="fr-row"><span class="fr-av">' + esc(Array.from(f.name)[0] || '?') + '</span>' +
            '<span class="fr-nm"><b>' + esc(f.name) + '</b><span>' + (s ? liveChip(s.online, s.text, 'fr') : '') +
              (f.code ? '<i>' + esc(f.code) + '</i>' : '') + '</span></span>' +
            inviteBtnHtml({ name: f.name }, 'fr-inv', 'data-invite-name') +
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
      var iv = t.closest('.fr-inv[data-invite-name]');
      if (iv) { handleInviteClick(iv); return; }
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
      '<p class="save-note">원 · 보석 · 업적 · 보스 · 꾸미기 · 친구 목록을 한 줄 코드로 내보내고 복원할 수 있어요. 기기를 바꾸거나 로그인 없이 쓰던 기록을 옮길 때 사용하세요.</p>' +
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
        toast('복원했어요 · 지갑 ' + money(r.chips) + '원 · 통장 ' + money(r.bank) + '원 · 💎' + r.gems);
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
      return '<div class="live-item">' +
        '<button class="live-row' + (p.me ? ' me' : '') + '" type="button" data-live-user="' + esc(p.uid) + '">' +
        avaHtml(d, 'sm') +
        '<span class="live-nm"><b>' + esc(p.name) + (p.me ? ' <i class="dim">(나)</i>' : '') + '</b>' +
          '<span>' + (t ? esc(t) : '칭호 없음') + styleChip(p.tg, 'live') + streakBadge(p.st, 'live') + ' · 오늘 ' + (p.todayRate > 0 ? '+' : '') + (Number(p.todayRate) || 0).toFixed(1) + '%</span></span>' +
        '<span class="live-tag on">● 접속 중</span>' +
        '</button>' +
        (p.me ? '' : inviteBtnHtml({ uid: p.uid, name: p.name }, 'live-inv', 'data-invite-name')) +
        '</div>';
    }).join('') : '<p class="cos-hint">지금 접속한 사람이 없어요. 친구에게 주소를 보내 함께해 보세요.</p>';
    var foot = $('liveFoot');
    if (foot) {
      foot.textContent = (HM.lb && HM.lb.state === 'ok')
        ? '지금 접속 중인 플레이어예요(마지막 신호 1분 이내) · 앱을 닫으면 바로 오프라인이 되고, 순위표에는 기록이 남아요'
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
    var rowTag = row.tg ? HM.styleOf(row.tg) : null;
    body.innerHTML = profileCardHtml(d, {
      name: row.name,
      sub: '<i>' + esc(dex(row.bd).name) + '</i>' + (rowTag ? ' · ' + rowTag.ic + ' ' + esc(rowTag.name) : ''),
      foot: '<div class="pfcard-stats"><span>보유 <b>' + money(row.total) + '</b></span>' +
            '<span>지갑 <b>' + money(row.chips) + '</b></span>' +
            '<span>통장 <b>' + money(row.bank) + '</b></span></div>'
    }) +
      '<div class="uf-grid">' +
        '<div class="uf-row"><span>접속</span><b class="' + (row.live ? 'on' : 'dim') + '">' +
          (row.live ? '● 온라인' : ('○ 오프라인' + (row.seenText ? ' · ' + row.seenText : ''))) + '</b></div>' +
        '<div class="uf-row"><span>오늘 손익</span><b class="' + (row.todayNet > 0 ? 'up' : row.todayNet < 0 ? 'down' : '') + '">' +
          (row.todayNet > 0 ? '+' : row.todayNet < 0 ? '−' : '') + money(Math.abs(row.todayNet)) + '원 · ' + rateText(row.todayNet, row.todayRate) + '</b></div>' +
        '<div class="uf-row"><span>오늘 순위</span><b>' + (rankToday || '—') + '위</b></div>' +
        '<div class="uf-row"><span>전체 순위</span><b>' + (rankAll || '—') + '위</b></div>' +
        '<div class="uf-row"><span>보석</span><b>💎 ' + money(row.gems) + '</b></div>' +
      '</div>' +
      '<div class="uf-btns">' + inviteBtnHtml({ uid: row.uid, name: row.name }, 'uf-inv', 'data-invite-name') +
      '<button type="button" data-uf-friend="' + esc(row.name) + '">👥 친구 추가</button>' +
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
      var iv = t.closest('.live-inv[data-invite-name]');
      if (iv) { handleInviteClick(iv); return; }
      var fr = t.closest('[data-uf-friend]');
      if (fr) {
        var r = HM.friendAdd(fr.dataset.ufFriend, '');
        if (r.err) toast(r.err); else toast('친구로 추가했어요');
        return;
      }
      var ivb = t.closest('.uf-inv[data-invite-name]');
      if (ivb) { handleInviteClick(ivb); return; }
      if (t.closest('[data-uf-close]')) closeModal('userModal');
    });
  }

  /* =========================================================
     이모티콘 · 말풍선 (v6)
     ---------------------------------------------------------
     · 게임 중 테이블 아래 😀 버튼 → 가진 이모티콘 팔레트 → 채팅 + 말풍선
     · 말풍선은 표 위 레이어에 놓고, 좌석·팟·보드·안내 상자를 가리지 않는 자리를 고른다
     · 보낸 사람 닉네임을 금색 배지로 크게 표시
     ========================================================= */
  var selfEmoteAt = 0, selfEmoteText = '';

  function myNick() {
    var O = window.Online && window.Online.O;
    return (O && O.profile && O.profile.nickname) || '나';
  }

  function sendEmote(id) {
    var it = HM.itemOf('em', id);
    if (!it) return;
    if (!HM.owns('em', id)) { toast('아직 보유하지 않은 이모티콘이에요'); return; }
    HM.clearNew('em', id);
    var tok = HM.emoteToken(it);      /* 사진 이모티콘은 [em:m01] 토큰으로 실어 상대 화면에도 같은 그림이 뜬다 */
    if (App() && App().sendChat) {
      App().sendChat(tok);
      selfEmoteAt = Date.now();
      selfEmoteText = tok;
      HM.sfx('click');
    }
    bubbleMySeat(tok, myNick());
    closeModal('emoteModal');
  }
  HM.sendEmote = sendEmote;

  /* ---- 팔레트 ---- */
  /* v8.2.3 — ⭐ 즐겨찾기한 임티를 맨 앞에, 「⭐ 즐겨찾기」 칩으로 그것만 보기 (섯다 v2.22.0 방식) */
  var emFavOnly = false;
  function emoteItemHTML(e, star) {
    return '<button class="ep-item' + (e.img ? ' pic' : '') + (star ? ' fav' : '') + '" type="button" data-ep="' + e.id + '" title="' + esc(e.name) + '">' +
      (star ? '<i class="ep-star" aria-hidden="true">★</i>' : '') +
      '<span class="ep-emo' + (e.img ? ' pic' : '') + '">' + (e.img ? HM.emoteImgTag(e, 'ep-pic-img') : esc(e.e)) + '</span><span class="ep-nm">' + esc(e.name) + '</span>' +
      '</button>';
  }
  function paintEmotePal() {
    var body = $('emoteBody');
    if (!body) return;
    var owned = HM.listOf('em').filter(function (e) { return HM.owns('em', e.id); });
    var favIds = HM.favEmIds ? HM.favEmIds() : [];
    var favSet = {};
    favIds.forEach(function (id) { favSet[id] = 1; });
    var favs = [];
    var rest = [];
    owned.forEach(function (e) { (favSet[e.id] ? favs : rest).push(e); });
    /* 즐겨찾기는 담은 순서대로 */
    favs.sort(function (a, b) { return favIds.indexOf(a.id) - favIds.indexOf(b.id); });
    var show = emFavOnly ? favs : favs.concat(rest);
    var bar = '<div class="ep-fav-bar">' +
      '<button type="button" class="ep-fav-chip' + (emFavOnly ? ' on' : '') + '" data-favonly="' + (emFavOnly ? '0' : '1') + '">' +
      '⭐ 즐겨찾기 <b>' + favs.length + '</b></button>' +
      '<span class="ep-fav-note">' + (favs.length ? '꾸미기 › 😀 이모티콘에서 카드를 눌러 담아요' : '꾸미기 › 😀 이모티콘에서 카드를 누르면 ⭐ 즐겨찾기에 담깁니다') + '</span></div>';
    body.innerHTML = bar +
      (show.length
        ? '<div class="ep-grid">' + show.map(function (e) { return emoteItemHTML(e, !!favSet[e.id]); }).join('') + '</div>'
        : '<p class="cos-hint">⭐ 즐겨찾기에 담은 이모티콘이 없어요 — 꾸미기 › 😀 이모티콘에서 카드를 누르면 여기 맨 앞에 뜨고, 24개까지 담을 수 있어요.</p>') +
      '<p class="cos-hint">고르면 테이블에 말풍선으로 뜨고 채팅에도 남아요 · 이모티콘은 🛒 상점 › 이모티콘에서 더 살 수 있어요.</p>';
  }
  function openEmotePal() {
    var S = App() && App().S;
    if (!S || !S.table) { toast('게임 중에 보낼 수 있어요'); return; }
    buildModals();
    paintEmotePal();
    openModal('emoteModal');
  }
  HM.openEmotePal = openEmotePal;

  /* ---- 안 가리는 말풍선 ---- */
  function bubbleLayer() {
    var wrap = $('tableWrap');
    if (!wrap) return null;
    var el = $('bubbleLayer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bubbleLayer';
      el.className = 'bubble-layer';
      wrap.appendChild(el);
    }
    return el;
  }
  /* 가리면 안 되는 것 — 좌석(카드·칩·이름·연승) · 팟/보드(가운데) · 스포트라이트
     w(가중치): 1 = 핵심 정보, 0.25 = 잠깐 뜨는 안내 */
  function bubbleBlocks(layer) {
    var fr = layer.getBoundingClientRect();
    var out = [];
    var push = function (el, pad, w) {
      if (!el || el.hidden) return;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      out.push({ l: r.left - fr.left - pad, t: r.top - fr.top - pad, r: r.right - fr.left + pad, b: r.bottom - fr.top + pad, w: w == null ? 1 : w });
    };
    Array.prototype.forEach.call(document.querySelectorAll('#seats .seat'), function (s) {
      push(s, 6, 1);
      /* 좌석 상자 밖으로 나가는 홀카드·베팅 칩·배지도 함께 피한다 */
      ['.hole', '.bet', '.badge', '.win', '.handtag'].forEach(function (sel) {
        var c = s.querySelector(sel);
        if (c) push(c, 4, 1);
      });
    });
    push(document.querySelector('#tableWrap .center'), 8, 1);
    var sd = document.querySelector('#tableWrap .sd-spot');
    if (sd && sd.getAttribute('data-show') === '1') push(sd, 8, 0.3);
    push($('turnBanner'), 4, 0.25);
    push($('tableNote'), 4, 0.25);
    var sd = $('sdSpot');
    if (sd && sd.getAttribute('data-show') === '1') push(sd, 8, 0.3);
    return out;
  }
  function rectOverlap(a, b) {
    var w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
    var h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function safeSlot(layer, w, h, ax, ay) {
    var W0 = layer.clientWidth, H0 = layer.clientHeight, pad = 6;
    var blocks = bubbleBlocks(layer);
    var stepX = Math.max(16, Math.round(W0 / 16));
    var stepY = Math.max(14, Math.round(H0 / 14));
    var best = null;
    for (var y = pad + h / 2; y <= H0 - pad - h / 2; y += stepY) {
      for (var x = pad + w / 2; x <= W0 - pad - w / 2; x += stepX) {
        var box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 };
        var cover = 0;
        for (var i = 0; i < blocks.length; i++) cover += rectOverlap(box, blocks[i]) * (blocks[i].w || 1);
        var dist = Math.abs(x - ax) * 0.5 + Math.abs(y - ay) * 0.5;
        var score = cover * 16 + dist;
        if (!best || score < best.score) best = { x: x, y: y, score: score, cover: cover };
      }
    }
    return best || { x: W0 / 2, y: Math.max(pad + h / 2, ay), cover: 0 };
  }
  function bubbleAt(el, text, sender) {
    if (!el || !text) return;
    var layer = bubbleLayer();
    var wrap = $('tableWrap');
    var host = layer || el;
    if (!host) return;
    /* 같은 사람의 이전 말풍선은 걷어내고 새로 띄운다 */
    var oldSel = layer ? '#bubbleLayer .seat-bubble' : '.seat-bubble';
    Array.prototype.forEach.call(host.querySelectorAll(oldSel), function (o) {
      if (!layer || o.dataset.for === el.dataset.i || !o.dataset.for) o.remove();
    });
    var b = document.createElement('div');
    b.className = 'seat-bubble' + (layer ? ' slot' : '');
    b.dataset.for = el.dataset.i != null ? el.dataset.i : '';
    var em = HM.emoteFromText(text);
    if (em) {
      b.classList.add('pic');
      b.innerHTML = (sender ? '<span class="sb-nm">' + esc(String(sender).slice(0, 10)) + '</span>' : '') +
        '<b class="sb-tx em-pic" title="' + esc(em.name || '') + '">' + HM.emoteImgTag(em, 'sb-img') + '</b>';
    } else {
      b.innerHTML = (sender ? '<span class="sb-nm">' + esc(String(sender).slice(0, 10)) + '</span>' : '') +
        '<b class="sb-tx">' + esc(text) + '</b>';
    }
    host.appendChild(b);
    if (layer && wrap) {
      var place = function () {
        if (!b.parentNode) return;
        var fr = wrap.getBoundingClientRect();
        var tr = el.getBoundingClientRect();
        var w = b.offsetWidth || 90, h = b.offsetHeight || 54;
        var ax = tr && tr.width ? tr.left - fr.left + tr.width / 2 : wrap.clientWidth / 2;
        var ay = tr && tr.height ? tr.top - fr.top + tr.height / 2 : wrap.clientHeight / 2;
        var slot = safeSlot(layer, w, h, ax, ay);
        b.style.setProperty('--bx', Math.round(slot.x) + 'px');
        b.style.setProperty('--by', Math.round(slot.y) + 'px');
        var dx = Math.max(-(w / 2 - 18), Math.min(w / 2 - 18, ax - slot.x));
        b.style.setProperty('--tail', Math.round(dx) + 'px');
        b.classList.toggle('tail-up', ay < slot.y);
        b.classList.toggle('tail-down', ay >= slot.y);
        if (slot.cover > 900) b.classList.add('tight');
      };
      place();
      b.__place = place;
      var bim = b.querySelector('img');
      if (bim) { bim.addEventListener('load', function () { try { place(); } catch (e) { /* ignore */ } }); }
      setTimeout(place, 220);
    }
    setTimeout(function () { b.classList.add('out'); }, 2400);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 3100);
  }
  function bubbleMySeat(text, sender) {
    var seats = document.querySelectorAll('#seats .seat');
    for (var i = 0; i < seats.length; i++) {
      if (seats[i].classList.contains('me')) { bubbleAt(seats[i], text, sender || myNick()); return; }
    }
  }
  HM.bubbleMySeat = bubbleMySeat;
  /* 화면이 바뀌면(회전·리사이즈·패널 열기) 떠 있는 말풍선 자리를 다시 잡는다 */
  HM.reflowBubbles = function () {
    var layer = $('bubbleLayer');
    if (!layer) return;
    Array.prototype.forEach.call(layer.querySelectorAll('.seat-bubble'), function (b) {
      if (b.__place) { try { b.__place(); } catch (e) { /* ignore */ } }
    });
  };
  window.addEventListener('resize', function () { setTimeout(HM.reflowBubbles, 120); });
  window.addEventListener('orientationchange', function () { setTimeout(HM.reflowBubbles, 260); });

  /* 채팅에 새 메시지가 오면 그 좌석에 잠깐 말풍선을 띄운다 */
  var shownIds = {};
  HM.onChat = function (list, myUid) {
    if (!Array.isArray(list)) return;
    var tail = list.slice(-3);
    tail.forEach(function (m) {
      if (!m || !m.id || shownIds[m.id]) return;
      shownIds[m.id] = 1;
      var txt = String(m.text || '').trim();
      if (!txt) return;
      // 사진 이모티콘 토큰([em:m01]) 또는 짧은 이모지만 말풍선으로
      var em = HM.emoteFromText(txt);
      if (!em && Array.from(txt).length > 3) return;
      /* 내가 방금 😀 버튼으로 보낸 것은 이미 띄웠다 — 두 번 뜨지 않게 */
      if (myUid && String(m.uid || '') === myUid && Date.now() - selfEmoteAt < 3000 && txt === selfEmoteText) return;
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
      if (st && seatIdx >= 0 && seats[seatIdx]) bubbleAt(seats[seatIdx], txt, m.name || (st.seats[seatIdx] && st.seats[seatIdx].name) || '');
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
  function seatStreakOf(seat, isMe) {
    if (isMe) return HM.streak();
    if (!seat) return 0;
    var rows = (HM.lb && HM.lb.rows) || [];
    var found = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r) continue;
      if (seat.uid && (r.uid || r.id) === seat.uid) { found = r; break; }
      if (!found && seat.name && r.name === seat.name) found = r;
    }
    if (found) return Math.max(0, Math.round(Number(found.st) || 0));
    return Math.max(0, Math.round(Number(seat.streak) || 0));
  }
  /* 좌석 주인이 관리자인가 — 내 자리는 내 권한, 남의 자리는 공개 순위표(uid/닉네임)에서 찾는다 */
  function adminOfSeat(seat) {
    if (!seat) return false;
    var rows = (HM.lb && HM.lb.rows) || [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r) continue;
      if (seat.uid && (r.uid || r.id) === seat.uid) return !!r.admin;
      if (seat.name && r.name === seat.name) return !!r.admin;
    }
    return false;
  }
  /* 좌석의 성향 태그 — 공개 순위표(uid/닉네임)에서 찾는다 */
  function seatTagOf(seat) {
    var rows = (HM.lb && HM.lb.rows) || [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r) continue;
      if (seat.uid && (r.uid || r.id) === seat.uid) return r.tg || '';
      if (seat.name && r.name === seat.name) return r.tg || '';
    }
    return '';
  }
  /* v8.2.3 — 좌석 배지 한 줄(섯다 v2.22.0 방식)
     · 전에는 연승·성향·관리자·칭호가 이름(.nm) 안에 세로로 쌓여, 배지가 붙은 좌석만
       플레이트가 41px→66px(폰 26px→51px)로 커지고 줄이 어긋났다.
     · 이제 이름 / 배지 한 줄 / 칩 세 줄로 고정하고, 배지 순서는 연승 → 칭호 → 성향 → 관리자.
       (좁은 좌석에서는 앞의 배지부터 보이고 뒤는 잘린다) */
  HM.paintSeat = function (el, seat, isMe) {
    if (!el || !seat) return;
    var av = el.querySelector('.avatar');
    var nm = el.querySelector('.nm');
    var tags = el.querySelector('.seat-tags');
    if (!av) return;
    if (nm) nm.textContent = seat.name == null ? '' : String(seat.name);
    var d = isMe ? HM.decor() : decorOfSeat(seat);
    if (d) {
      av.textContent = avOf(d.av);
      av.className = 'avatar ' + frameClass(d.fr);
      el.dataset.fr = d.fr || 'f0';
      el.dataset.bd = d.bd || 'b0';
    } else {
      av.textContent = initialOf(seat.name);
      av.className = 'avatar fx-f0';
    }
    /* 배지 목록 — 내 자리는 내 기록, 남의 자리는 공개 순위표(uid/닉네임) 기록
       · 순서: 연승 → 칭호 → 성향 → 관리자. 좌석 폭이 좁아 한 줄에 두 개까지만 보인다
         (성향·관리자 전체 정보는 순위표·프로필·결과 창에 그대로 있다) */
    if (!tags) return;
    var list = [];
    var sn = seatStreakOf(seat, isMe);
    if (sn >= 2) list.push(['sk', '🔥' + sn, sn + '연승 중']);
    var t = d ? titleOf(d.ti) : '';
    if (t) list.push(['ti', t, t]);
    var tkey = isMe ? (HM.styleTag ? HM.styleTag().key : '') : seatTagOf(seat);
    var tg = tkey ? HM.styleOf(tkey) : null;
    if (tg && tg.key !== 'rookie') list.push(['st', tg.ic + tg.name, tg.name + ' — ' + tg.note]);
    if (isMe ? isAdmin() : adminOfSeat(seat)) list.push(['ad', '🛡', '관리자 계정']);
    list = list.slice(0, 2);
    var sig = list.map(function (b) { return b[0] + ':' + b[1]; }).join('|');
    if (tags.dataset.sig !== sig) {
      tags.dataset.sig = sig;
      tags.innerHTML = list.map(function (b) {
        return '<i class="seat-badge ' + b[0] + '" title="' + esc(b[2]) + '">' + esc(b[1]) + '</i>';
      }).join('');
    }
    /* 배지가 하나라도 있으면 좌석 판에 has-tags 를 켜서, 배지 없는 좌석도 같은 높이로 맞춘다
       (해제는 render() 가 매번 전체 좌석을 보고 판단한다) */
    if (list.length) {
      var wrap = el.parentNode;
      if (wrap && wrap.id === 'seats' && !wrap.classList.contains('has-tags')) wrap.classList.add('has-tags');
    }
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
      '<p class="be-bank">지갑 <b>' + money(HM.wallet()) + '</b>원 · 통장 <b>' + money(HM.bank()) + '</b>원 · 💎 ' + money(HM.gems()) + '</p>' +
      '<div class="be-btns">' +
        '<button type="button" class="be-home" data-be-close="1">홈으로</button>' +
        '<button type="button" class="be-again" data-be-retry="' + res.lv + '">다시 도전 · ' + money(b.entry) + '원</button>' +
        (canNext ? '<button type="button" class="be-next" data-be-retry="' + nextLv + '">다음 단계</button>' : '') +
      '</div>';
    openModal('bossEndModal');
    HM.sfx(win ? 'rare' : 'lose');
    paintAssets(); paintRank();
  }
  HM.showBossResult = showBossResult;

  /* v8.6.0 — 🚉 보스전 챕터2 「상경 일지」 결과 화면 */
  function showBoss2Result(res, result) {
    buildModals();
    var m = $('boss2EndModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal meta-modal';
      m.id = 'boss2EndModal';
      m.innerHTML = '<div class="sheet bossend"><div class="be-body" id="be2Body"></div></div>';
      document.body.appendChild(m);
    }
    var body = $('be2Body');
    if (!res || !res.ch2) {
      if (body) body.innerHTML = '<h2 class="be-tt">상경 보스전 종료</h2>' +
        '<div class="be-btns"><button type="button" data-be2-close="1">확인</button></div>';
      openModal('boss2EndModal');
      return;
    }
    var win = !!res.win;
    var next = res.next;
    body.innerHTML =
      '<div class="be-hero ' + (win ? 'win' : 'lose') + '">' +
        '<span class="be-mark">' + (win ? '🚉' : '💀') + '</span>' +
        '<b class="be-tt">' + (win ? (res.id === 'seoul' ? '서울 정복!' : esc(res.city) + ' 클리어!') : '상경 패배…') + '</b>' +
        '<span class="be-sub">' + esc((res.ic || '') + ' ' + res.city + ' · ' + res.name) + '</span>' +
      '</div>' +
      (win
        ? '<div class="be-rewards">' +
            (res.chips ? '<div class="be-rw"><span>💰 클리어 보상</span><b>+' + money(res.chips) + '원</b></div>' : '') +
            (res.gems ? '<div class="be-rw"><span>💎 보석</span><b>+' + money(res.gems) + '</b></div>' : '') +
            '<p class="be-note">' + (res.first ? '첫 클리어! 도시가 기록되었습니다' : '재도전 클리어 보상도 함께 지급됩니다') + '</p>' +
          '</div>'
        : '<p class="be-note">입장료 ' + money(res.fee) + '원은 돌려받지 못해요. 같은 도시에 다시 도전할 수 있습니다.</p>') +
      (win && next
        ? '<p class="be-bank">다음 도시 <b>' + esc(next.city + ' · ' + next.name) + '</b> 열림 · 입장료 ' + money(next.fee) + '원</p>'
        : (win && !next ? '<p class="be-bank">🏆 상경 루트를 모두 정복했습니다!</p>' : '')) +
      '<p class="be-bank">지갑 <b>' + money(HM.wallet()) + '</b>원 · 통장 <b>' + money(HM.bank()) + '</b>원 · 💎 ' + money(HM.gems()) + '</p>' +
      '<div class="be-btns">' +
        '<button type="button" class="be-home" data-be2-close="1">홈으로</button>' +
        '<button type="button" class="be-again" data-be2-retry="' + res.id + '">다시 도전 · ' + money(res.fee) + '원</button>' +
        (win && next ? '<button type="button" class="be-next" data-be2-retry="' + next.id + '">다음 도시 · ' + esc(next.city) + '</button>' : '') +
      '</div>';
    openModal('boss2EndModal');
    HM.sfx(win ? 'rare' : 'lose');
    paintAssets(); paintRank();
  }
  HM.showBoss2Result = showBoss2Result;

  function bindBossEnd() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest && t.closest('[data-be-close]')) { closeModal('bossEndModal'); return; }
      if (t.closest && t.closest('[data-be2-close]')) { closeModal('boss2EndModal'); return; }
      var r = t.closest && t.closest('[data-be-retry]');
      if (r) {
        var lv = Number(r.dataset.beRetry) || 0;
        var res = HM.startBoss(lv);
        if (res.err) { toast(res.err); HM.sfx('error'); return; }
        closeModal('bossEndModal');
        toast('보스 ' + res.boss.name + '전 시작!');
        return;
      }
      var r2 = t.closest && t.closest('[data-be2-retry]');
      if (r2) {
        var cid = r2.dataset.be2Retry || '';
        var res2 = HM.startBoss2(cid);
        if (res2.err) { toast(res2.err); HM.sfx('error'); return; }
        closeModal('boss2EndModal');
        toast('🚉 ' + res2.city + ' · ' + res2.boss.name + '전 시작!');
      }
    });
  }

  /* =========================================================
     홈 전체 다시 그리기
     ========================================================= */
  /* =========================================================
     v6 — 📅 7일 출석 · ⚡ 오늘의 특가 · 🎁 무료 상자 배지 · 🔥 연승
     ========================================================= */
  function fmtCool(ms) {
    var s = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + '일 ' + h + '시간';
    if (h > 0) return h + '시간 ' + m + '분';
    return Math.max(1, m) + '분';
  }
  var fmtCoolText = fmtCool;

  function streakBadge(n, cls) {
    var v = Math.max(0, Math.round(Number(n) || 0));
    if (v < 2) return '';
    return '<span class="streak-badge' + (cls ? ' ' + cls : '') + '" title="' + v + '연승 중">🔥 ' + v + '연승</span>';
  }
  HM.streakBadge = streakBadge;

  /* ---- 📅 출석 ---- */
  function paintAttend() {
    var body = $('attendBody');
    if (!body) return;
    var info = HM.attend();
    var days = HM.ATT_DAYS();
    var sub = $('attendSub');
    if (sub) sub.textContent = info.claimedToday ? '오늘 완료 · 내일 다시' : info.nextDay + '일차 보상 준비';
    var cells = days.map(function (r, i) {
      var d = i + 1;
      var done = info.day >= d;
      var now = !info.claimedToday && d === info.nextDay;
      return '<div class="att-day' + (done ? ' done' : '') + (now ? ' now' : '') + (d === 7 ? ' final' : '') + '">' +
        '<span class="ad-top"><b>' + d + '일</b>' + (done ? '<i class="ad-check">✔</i>' : now ? '<i class="ad-now">오늘</i>' : '') + '</span>' +
        '<span class="ad-rew"><em>🪙</em>' + money(r.chips) + '<i>원</i></span>' +
        '<span class="ad-rew gem"><em>💎</em>' + r.gems + '</span>' +
        (r.ti ? '<span class="ad-cos">🏷️ 출석왕 칭호</span>' : '') +
      '</div>';
    }).join('');
    var next = days[Math.max(0, info.nextDay - 1)] || days[0];
    body.innerHTML =
      '<div class="att-hero"><b>' + (info.day >= 7 ? '한 바퀴 완주' : info.day <= 0 ? '아직 0일 — 지금 시작!' : info.day + '일 / 7일') + '</b>' +
        '<span>' + (info.claimedToday ? '오늘 출석 완료 — 내일 다시 오세요' : info.nextDay + '일차 보상이 준비되었습니다') + '</span>' +
        '<div class="att-bar"><i style="width:' + Math.round((info.day / 7) * 100) + '%"></i></div>' +
        '<div class="att-meta"><span>총 출석 <b>' + info.total + '</b>일</span><span>한국 시간 ' + info.today + ' 기준</span></div>' +
      '</div>' +
      '<div class="att-grid">' + cells + '</div>' +
      '<p class="cos-hint">하루에 한 번, 7일을 다 채우면 <b>다음 날 다시 1일차</b>로 돌아갑니다. 하루를 놓쳐도 진행은 이어져요. ' +
        '7일째에는 큰 원·보석과 함께 <b>라운지 출석왕</b> 칭호를 받습니다(이미 있으면 💎 50개로 대신 지급).</p>' +
      '<div class="rowbtns narrow"><button class="btn primary big att-claimbtn" type="button" id="attClaimBtn"' + (info.claimedToday ? ' disabled' : '') + '>' +
        (info.claimedToday ? '오늘 출석 완료 · 내일 다시' : info.nextDay + '일차 출석하기 · 🪙' + money(next.chips) + ' + 💎' + next.gems) +
      '</button></div>';
    var b = $('attClaimBtn');
    if (b) b.onclick = function () {
      var r = HM.claimAttend();
      if (r.err) { toast(r.err); HM.sfx('error'); return; }
      toast(r.day + '일차 출석 · +' + money(r.chips) + '원 · 💎' + r.gems + (r.title ? ' · 🏷️ ' + r.title + ' 획득!' : ''));
      paintAttend(); paintAssets(); paintTop(); renderAttDot(); renderFreeBoxBadges();
      paintRank();
    };
  }
  function openAttend() { buildModals(); paintAttend(); openModal('attendModal'); }
  HM.openAttend = openAttend;
  function renderAttDot() {
    var info = HM.attend();
    var dot = $('attDot');
    if (dot) dot.hidden = info.claimedToday;
    var b = $('homeAttend');
    if (b) {
      b.classList.toggle('has-claim', !info.claimedToday);
      b.title = info.claimedToday ? '오늘 출석 완료 — 내일 다시' : info.nextDay + '일차 출석 보상이 준비되었습니다';
    }
  }

  /* ---- ⚡ 오늘의 특가 배너 ---- */
  var dealIdx = 0;
  function paintDeal() {
    var btn = $('ccDeal');
    if (!btn) return;
    var ds = HM.deals();
    if (!ds.length) { btn.hidden = true; return; }
    dealIdx = dealIdx % ds.length;
    var d = ds[dealIdx];
    var it = HM.itemOf(d.kind, d.id);
    if (!it) { btn.hidden = true; return; }
    var pr = HM.priceNow(d.kind, d.id);
    var nm = $('dealName'), off = $('dealOff'), price = $('dealPrice');
    if (nm) nm.textContent = it.name || it.e || '';
    if (off) off.textContent = d.off + '% OFF';
    if (price) price.innerHTML = it.gem
      ? '원가 💎' + money(pr.base) + ' → 💎' + money(pr.gems)
      : '원가 ' + money(pr.base) + '원 → ' + money(pr.chips) + '원';
    btn.hidden = false;
    btn.dataset.deal = d.kind + ':' + d.id;
    btn.title = '오늘의 특가 · ' + (it.name || '') + ' ' + d.off + '% 할인';
  }
  setInterval(function () {
    var home = $('home');
    if (!home || home.hidden) return;
    var ds = HM.deals ? HM.deals() : [];
    if (ds.length < 2) return;
    dealIdx = (dealIdx + 1) % ds.length;
    paintDeal();
  }, 5200);

  /* ---- 🎁 무료 상자 배지 · 쿨타임 표시 ---- */
  function renderFreeBoxBadges() {
    var ready = HM.anyFreeBox();
    var b = $('ccBoxFree');
    if (b) b.hidden = !ready;
    var card = $('ccBox');
    if (card) {
      card.classList.toggle('has-free', ready);
      card.title = ready ? '무료로 열 수 있는 상자가 있어요' : '상자 뽑기';
    }
  }
  setInterval(function () {
    document.querySelectorAll('[data-freecool]').forEach(function (el) {
      var left = HM.boxFreeLeft(el.dataset.freecool);
      if (left <= 0) { paintBox(); renderFreeBoxBadges(); return; }
      el.textContent = '🎁 무료 ' + fmtCool(left) + ' 뒤';
    });
    renderFreeBoxBadges();
  }, 1000);

  /* =========================================================
     v7 — 🎉 라운지 이벤트 · 🎓 족보 퀴즈 · 🂠 럭키 카드 · 🏷️ 성향 · 📜 최근 10핸드
     ---------------------------------------------------------
     · 오늘의 이벤트 3장(날짜 고정) + 🌙 미드나잇 라운지(21~24시) + 챌린지 2종
     · 모든 카드에 진행도·보상·남은 시간을 한눈에 — 보상 받을 것이 있으면 홈 🎉 배지
     ========================================================= */
  var RANK_LABEL = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  var SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  function qCardHtml(id, hl) {
    var s = String(id || '');
    var rk = s.charAt(0), su = s.charAt(1);
    var lab = RANK_LABEL[{ T: 10, J: 11, Q: 12, K: 13, A: 14 }[rk] || Number(rk)] || rk;
    var red = su === 'h' || su === 'd';
    return '<i class="q-card' + (red ? ' red' : '') + (hl ? ' hl' : '') + '">' +
      '<b>' + lab + '</b><span>' + (SUIT_SYM[su] || '') + '</span></i>';
  }
  function moneyCh(n) { return money(n) + '원'; }
  function evRewardBits(ev) {
    var out = [];
    if (ev.chips) out.push('<span class="ev-rw chip">🪙 ' + moneyCh(ev.chips) + '</span>');
    if (ev.gems) out.push('<span class="ev-rw gem">💎 ' + money(ev.gems) + '</span>');
    return out.join('');
  }
  function evBarHtml(n, goal) {
    var pct = goal > 0 ? Math.min(100, Math.round((n / goal) * 100)) : 0;
    return '<div class="ev-bar"><i style="width:' + pct + '%"></i></div>' +
      '<b class="ev-count">' + money(Math.min(n, goal)) + ' / ' + money(goal) + '</b>';
  }
  function evTimeLeftText() {
    var ms = HM.evLeftMs ? HM.evLeftMs() : 0;
    var s = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return (h > 0 ? h + '시간 ' : '') + m + '분';
  }
  function evCardHtml(ev, opts) {
    opts = opts || {};
    var n = HM.evProg(ev.id);
    var ready = HM.evReady(ev);
    var claimed = HM.evClaimed(ev.id);
    var closed = !!opts.closed;
    var cls = 'ev-card t-' + (ev.tone || 'hand') + (ready ? ' ready' : '') + (claimed ? ' claimed' : '') + (closed ? ' closed' : '');
    return '<section class="' + cls + '" data-evcard="' + esc(ev.id) + '">' +
      '<header class="ev-head">' +
        '<span class="ev-ic" aria-hidden="true">' + esc(ev.ic) + '</span>' +
        '<span class="ev-tt"><b>' + esc(ev.name) + '</b><i>' + esc(ev.desc) + '</i></span>' +
        (claimed ? '<span class="ev-tag done">수령 완료</span>' :
          ready ? '<span class="ev-tag ready">보상 준비!</span>' :
            closed ? '<span class="ev-tag shut">21:00~24:00</span>' : '<span class="ev-tag live">진행 중</span>') +
      '</header>' +
      (ev.kind === 'streak'
        ? '<div class="ev-progline">' + evBarHtml(n, ev.goal) + '</div>'
        : '<div class="ev-progline">' + evBarHtml(n, ev.goal) + '</div>') +
      '<div class="ev-rewards">' + evRewardBits(ev) + '</div>' +
      (ev.tip ? '<p class="ev-tip">' + esc(ev.tip) + '</p>' : '') +
      '<footer class="ev-foot">' +
        (claimed
          ? '<span class="ev-note">오늘 보상을 받았어요 · 내일 새 이벤트가 열려요</span>'
          : ready
            ? '<button class="btn primary ev-claim" type="button" data-claim="' + esc(ev.id) + '">🎁 보상 받기</button>'
            : closed
              ? '<span class="ev-note">🌙 밤 9시가 되면 열려요 (한국 시간)</span>'
              : '<span class="ev-note">' + (ev.goal > 1 ? '게임을 하면 저절로 쌓여요 · 목표 ' + ev.goal + (ev.unit || '회') : '게임에서 조건을 한 번 채우면 바로 보상!') + '</span>') +
      '</footer>' +
    '</section>';
  }

  /* ---- 🎓 족보 퀴즈 ---- */
  function evQuizHtml() {
    var st = HM.quiz();
    var head = '<header class="ev-sec-head"><h3>🎓 족보 퀴즈 <span>하루 ' + st.per + '문제 · 최고 5문제까지 도전</span></h3>' +
      '<b class="ev-sec-tag">오늘 ' + st.done + '/' + st.per + ' · 정답 ' + st.right + '</b></header>';
    if (st.doneAll) {
      var doneTxt = st.claimed
        ? '<p class="ev-note big">오늘 퀴즈 완료 — 정답 ' + st.right + '/' + st.per + ' · 보상 수령 완료</p>'
        : '<div class="ev-quiz-done"><b>오늘 ' + st.per + '문제 완료!</b><span>정답 ' + st.right + '개 · 보상 🪙 ' + money(st.chips) + '원' + (st.gems ? ' + 💎' + st.gems : '') + '</span>' +
          '<button class="btn primary" type="button" data-quizclaim="1">🎁 퀴즈 보상 받기</button></div>';
      return '<section class="ev-box quiz">' + head + doneTxt + '</section>';
    }
    var q = st.q;
    if (!q) {
      return '<section class="ev-box quiz">' + head +
        '<p class="ev-note">7장(내 홀 2 + 보드 5) 중 <b>가장 강한 5장</b>의 족보를 맞히는 퀴즈예요. 하루 ' + st.per + '문제, 다 맞히면 💎5까지!</p>' +
        '<button class="btn primary" type="button" data-quizstart="1">▶ 퀴즈 시작 (' + (st.done + 1) + '번째 문제)</button>' +
        '</section>';
    }
    var answered = st.answered;
    var cards = (q.cards || []).map(function (id, i) { return qCardHtml(id, i < (q.hole || 0)); }).join('');
    var opts = (q.options || []).map(function (name, i) {
      var cls2 = '';
      var mark = '';
      if (answered != null) {
        if (i === q.correct) { cls2 = ' right'; mark = ' ✓'; }
        else if (i === answered) { cls2 = ' wrong'; mark = ' ✕'; }
      }
      return '<button class="quiz-opt' + cls2 + '" type="button" data-quizpick="' + i + '"' + (answered != null ? ' disabled' : '') + '>' +
        '<b>' + String.fromCharCode(65 + i) + '</b>' + esc(name) + mark + '</button>';
    }).join('');
    var result = answered != null
      ? '<div class="quiz-result ' + (answered === q.correct ? 'ok' : 'no') + '">' +
        (answered === q.correct ? '🎉 정답! <b>' + esc(q.name) + '</b>' : '😅 아쉬워요 — 정답은 <b>' + esc(q.name) + '</b>') +
        '</div>' +
        (st.done >= st.per
          ? '<button class="btn primary" type="button" data-quizfinish="1">결과 보기</button>'
          : '<button class="btn primary" type="button" data-quiznext="1">다음 문제 ›</button>')
      : '';
    return '<section class="ev-box quiz">' + head +
      '<div class="quiz-cards">' + cards + '</div>' +
      '<p class="ev-note">금색 테두리 두 장이 내 홀카드예요 · 이 7장에서 가장 강한 5장은?</p>' +
      '<div class="quiz-opts">' + opts + '</div>' + result +
      '</section>';
  }

  /* ---- 🂠 럭키 카드 ---- */
  function evLuckyHtml() {
    var l = HM.luckyCard();
    var head = '<header class="ev-sec-head"><h3>🎴 럭키 카드 <span>하루 1번 · 4장 중 하나</span></h3>' +
      '<b class="ev-sec-tag">' + (l.picked ? '완료' : '1회 남음') + '</b></header>';
    var deck = ['♠', '♥', '♦', '♣'];
    var cells = deck.map(function (sym, i) {
      var picked = l.picked && (l.pick - 1) === i;
      return '<button class="lucky-card' + (picked ? ' picked' : '') + (l.picked && !picked ? ' dim' : '') + '" type="button" data-lucky="' + i + '"' +
        (l.picked ? ' disabled' : '') + '><span>' + sym + '</span></button>';
    }).join('');
    return '<section class="ev-box lucky">' + head +
      '<div class="lucky-row">' + cells + '</div>' +
      (l.picked
        ? '<p class="ev-note big">오늘의 카드 결과 — <b>' + esc(l.rew) + '</b> · 내일 다시 뽑을 수 있어요</p>'
        : '<p class="ev-note">한 장을 고르면 바로 지급돼요 — 최대 200,000원 + 💎5</p>') +
      '</section>';
  }

  function paintEvent() {
    var body = $('eventBody');
    if (!body) return;
    var t = HM.events();
    var sub = $('eventSub');
    if (sub) sub.textContent = (t.d || '') + ' · 자정까지 ' + evTimeLeftText();
    var ready = 0;
    t.list.forEach(function (ev) { if (HM.evReady(ev)) ready++; });
    if (t.night.open && HM.evReady(t.night)) ready++;
    var head = '<div class="ev-hero">' +
      '<div class="ev-hero-tx"><b>오늘의 라운지 이벤트</b><span>한국 시간 날짜로 3장이 열립니다 · 매일 자정에 새로 열려요</span></div>' +
      '<div class="ev-hero-n"><b>' + ready + '</b><span>보상 준비</span></div>' +
      '</div>';
    var night = t.night;
    var nightCard = evCardHtml(night, { closed: !night.open });
    var html = head +
      '<div class="ev-list">' + t.list.map(function (ev) { return evCardHtml(ev); }).join('') + '</div>' +
      '<h3 class="ev-sec-title">🌙 시간 한정 이벤트</h3>' +
      '<div class="ev-list">' + nightCard + '</div>' +
      '<h3 class="ev-sec-title">🎲 라운지 챌린지</h3>' +
      '<div class="ev-challenge">' + evQuizHtml() + evLuckyHtml() + '</div>' +
      '<p class="ev-foot-note">이벤트는 모두 이 기기 기록으로 판정돼요 · 보상은 지갑으로 바로 들어갑니다(오늘 손익에 포함).</p>' +
      '<div class="rowbtns narrow"><button class="btn ghost" type="button" data-evhist="1">📜 최근 10핸드 보기</button>' +
      '<button class="btn ghost" type="button" data-evach="1">🏆 업적 · 챕터 5</button></div>';
    body.innerHTML = html;
  }

  function openEvent() {
    buildModals();
    paintEvent();
    openModal('eventModal');
  }
  HM.openEvent = openEvent;

  /* v8.4.7 — 홈 최상단 이벤트 배너: 오늘의 이벤트 이름 · 보상 준비 개수 · 열기/보상 받기 */
  function paintEventBanner(n) {
    var b = $('homeEvent');
    if (!b) return;
    var t = HM.events();
    var names = t.list.map(function (ev) { return ev.ic + ' ' + ev.name; });
    names.push(t.night.open ? (t.night.ic + ' ' + t.night.name + ' 열림')
      : (t.night.ic + ' ' + t.night.name + ' ' + (t.night.from || 21) + '시 오픈'));
    var sub = $('homeEventSub');
    if (sub) sub.textContent = names.join(' · ');
    var tag = $('homeEventTag');
    if (tag) {
      tag.textContent = n > 0 ? '보상 ' + n + '개 준비!' : '오늘 ' + t.list.length + '장 진행 중';
      tag.classList.toggle('ready', n > 0);
      tag.classList.toggle('live', !(n > 0));
    }
    var go = $('homeEventGo');
    if (go) go.textContent = n > 0 ? '보상 받기 ›' : '열기 ›';
  }

  function renderEvDot() {
    var n = HM.evClaimable();
    var dot = $('evDot');
    if (dot) { dot.hidden = !n; if (n) dot.textContent = String(n); }
    var b = $('homeEvent');
    if (b) {
      b.classList.toggle('has-claim', n > 0);
      b.title = n > 0 ? n + '개의 이벤트 보상이 준비됐어요' : '🎉 오늘의 라운지 이벤트 · 족보 퀴즈 · 럭키 카드';
    }
    paintEventBanner(n);
  }
  HM.renderEvDot = renderEvDot;

  /* ---- 📜 최근 10핸드 ---- */
  function handCatText(cat) {
    if (cat == null || cat < 0) return '—';
    return (HM.CAT_NAMES || [])[cat] || '—';
  }
  function timeAgo(ms) {
    var s = Math.max(0, Math.round((Date.now() - (Number(ms) || 0)) / 1000));
    if (s < 60) return '방금';
    var m = Math.floor(s / 60);
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }
  function paintHist() {
    var body = $('histBody');
    if (!body) return;
    var tag = HM.styleTag();
    var list = HM.recentHands();
    var a = HM.get().ach || {};
    var winRate = a.hands ? Math.round((a.wins / a.hands) * 100) : 0;
    var rows = list.length ? list.map(function (h) {
      var cls = h.won ? 'win' : 'lose';
      return '<div class="hist-row ' + cls + '">' +
        '<span class="hr-res">' + (h.won ? '승' : '패') + '</span>' +
        '<span class="hr-hand"><b>' + esc(handCatText(h.cat)) + '</b><i>' +
        (h.reason === 'fold' ? '폴드 승' : h.reason === 'showdown' ? '쇼다운' : '') +
        (h.pot ? ' · 팟 ' + money(h.pot) : '') + '</i></span>' +
        '<span class="hr-net">' + (h.net > 0 ? '+' : h.net < 0 ? '−' : '') + money(Math.abs(h.net)) + '</span>' +
        '<span class="hr-time">' + timeAgo(h.t) + '</span>' +
      '</div>';
    }).join('') : '<p class="ev-note">아직 기록이 없어요 — 한 판 플레이하면 여기에 쌓입니다.</p>';
    body.innerHTML =
      '<div class="hist-tag"><span class="ht-ic">' + esc(tag.ic) + '</span>' +
        '<div class="ht-tx"><b>나의 플레이 성향 · ' + esc(tag.name) + '</b><span>' + esc(tag.note) + '</span></div>' +
      '</div>' +
      '<div class="hist-stats">' +
        '<div><span>핸드</span><b>' + money(a.hands || 0) + '</b></div>' +
        '<div><span>승리</span><b>' + money(a.wins || 0) + '</b></div>' +
        '<div><span>승률</span><b>' + winRate + '%</b></div>' +
        '<div><span>최고 연승</span><b>' + money(a.bestStreak || 0) + '</b></div>' +
        '<div><span>최고 수익</span><b>' + money(a.maxWin || 0) + '</b></div>' +
        '<div><span>리버 역전</span><b>' + money(a.riverWins || 0) + '</b></div>' +
      '</div>' +
      '<h3 class="ev-sec-title">최근 10핸드</h3>' +
      '<div class="hist-list">' + rows + '</div>' +
      '<p class="ev-foot-note">내 기기에 남는 기록이에요 · 다른 사람에게는 공개되지 않습니다.</p>' +
      '<div class="rowbtns narrow"><button class="btn ghost" type="button" data-histev="1">🎉 이벤트 보기</button></div>';
  }
  function openHist() {
    buildModals();
    paintHist();
    openModal('histModal');
  }
  HM.openHist = openHist;


  function paintHome() {
    buildModals();
    applyTheme();
    paintTop();
    paintAssets();
    paintRank();
    renderAttDot();
    paintDeal();
    renderFreeBoxBadges();
    if (HM.renderEvDot) HM.renderEvDot();
    if (!$('metaModal').hidden) { paintPreview(); }
    if (!$('shopModal').hidden) paintShop();
    if (!$('achModal').hidden) paintAch();
    if (!$('bossModal').hidden) paintBoss();
    if (!$('boxModal').hidden) paintBox();
    if (!$('attendModal').hidden) paintAttend();
    if (!$('eventModal').hidden) paintEvent();
    if (!$('histModal').hidden) paintHist();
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

  HM.onLb = function () { paintTop(); paintRank(); if (HM.paintInviteBar) HM.paintInviteBar(); };
  /* 이벤트 목표를 새로 채우면 — 홈 🎉 배지 + 알림 (v7) */
  HM.onEventProgress = function (list) {
    if (HM.renderEvDot) HM.renderEvDot();
    if ($('eventModal') && !$('eventModal').hidden) paintEvent();
    if (!list || !list.length) return;
    var ev = list[0];
    toast('🎉 이벤트 달성: ' + ev.name + ' — 보상 받으러 이벤트 버튼');
    HM.sfx('gem');
  };  HM.onSound = function () { paintTop(); };
  HM.onEquip = function () {
    applyTheme(); paintTop();
    if (App()) App().render && App().render();
    /* 온라인 방에 앉아 있으면 내 좌석 꾸미기를 상대 화면에도 바로 알린다 */
    try { if (window.Online && typeof window.Online.publishDecor === 'function') window.Online.publishDecor(); } catch (e) { /* ignore */ }
  };
  HM.onChange = function () {
    paintTop(); paintAssets(); paintRank(); paintDeal(); renderFreeBoxBadges(); renderAttDot();
    if (HM.renderEvDot) HM.renderEvDot();
    var g = $('metaGems'); if (g) g.textContent = '💎 ' + money(HM.gems());
    var g0 = $('shopGems'); if (g0) g0.textContent = '💎 ' + money(HM.gems());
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
    on('ccGems', function () { openShop('av'); });
    on('ccShop', function () { openShop('deal'); });
    on('homeAttend', function () { openAttend(); });
    on('ccDeal', function () { openShop('deal'); });
    on('btnEmote', function () { openEmotePal(); });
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
    /* v7 — 🎉 이벤트 · 📜 최근 10핸드 */
    on('homeEvent', function () { openEvent(); });
    on('homeHistoryList', function () { openHist(); });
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
    on('rkRules', function () {
      copyText(HM.LB_RULES || '', '규칙 블록을 복사했어요 · Firebase 콘솔 규칙의 기존 블록 안에 붙여 넣고 게시해 주세요');
    });
  }

  /* =========================================================
     🛠 관리자 콘솔 (v7.2)
     · 쿠폰으로 관리자 권한을 받은 계정에만 열린다 (meta.isAdmin)
     · 재화·전체 해금·진행 초기화는 내 계정에, 공지·뿌리기·개인 지령은
       내 공개 순위표 문서(ad)를 통해 다른 화면에도 전달된다
     ========================================================= */
  function isAdmin() { return !!(HM.adminActive && HM.adminActive()); }

  function paintAdminEntry() {
    var tools = document.querySelector('.home-tools');
    var btn = $('homeAdmin');
    if (isAdmin()) {
      if (!btn && tools) {
        btn = document.createElement('button');
        btn.className = 'pill adm-pill';
        btn.id = 'homeAdmin';
        btn.type = 'button';
        btn.title = '관리자 콘솔';
        btn.textContent = '🛠 관리자';
        btn.addEventListener('click', function () { openAdmin(); });
        tools.insertBefore(btn, tools.firstChild);
      }
      var idBox = document.querySelector('#homeNick .hp-id');
      if (idBox && !idBox.querySelector('.ad-badge')) {
        var bd = document.createElement('span');
        bd.className = 'ad-badge hp';
        bd.textContent = '관리자';
        idBox.appendChild(bd);
      }
    } else {
      if (btn) btn.remove();
      var old = document.querySelector('#homeNick .hp-id .ad-badge');
      if (old) old.remove();
    }
  }

  function admCard(title, sub, inner) {
    return '<section class="adm-card"><h3>' + title + (sub ? ' <small>' + sub + '</small>' : '') + '</h3>' + inner + '</section>';
  }

  function renderAdmin() {
    var body = $('admBody');
    if (!body) return;
    var sub = $('admSub');
    if (sub) sub.textContent = 'v7.2 · ' + (HM.wallet ? money(HM.wallet()) : 0) + '원 · 💎' + money(HM.gems ? HM.gems() : 0);
    var rows = (HM.lbRows ? HM.lbRows().rows : []) || [];
    var users = rows.map(function (r) { return r.name; }).filter(Boolean);
    var lobby = (window.Online && window.Online.O && window.Online.O.lobby) || [];
    var opts = users.length
      ? users.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('')
      : '<option value="">(순위표에 올라온 유저 없음)</option>';

    body.innerHTML =
      '<p class="adm-lead">관리자 권한이 켜져 있습니다. 여기서 바꾼 내 계정 값은 이 기기·계정에 바로 적용되고, ' +
      '<b>공지·전체 뿌리기·개인 지령</b>은 공개 순위표의 내 기록(<b>ad</b>)을 통해 다른 접속 화면에도 전달됩니다.</p>' +

      admCard('💰 재화', '지급 · 차감 · 설정',
        '<div class="adm-row"><input id="admChipAmt" class="adm-in" type="number" min="0" step="1000" placeholder="원">' +
        '<button class="btn primary sm" type="button" data-adm="chips" data-mode="plus">지급</button>' +
        '<button class="btn ghost sm" type="button" data-adm="chips" data-mode="minus">차감</button>' +
        '<button class="btn ghost sm" type="button" data-adm="chips" data-mode="set">설정</button></div>' +
        '<div class="adm-row"><input id="admGemAmt" class="adm-in" type="number" min="0" step="10" placeholder="💎 보석">' +
        '<button class="btn primary sm" type="button" data-adm="gems" data-mode="plus">지급</button>' +
        '<button class="btn ghost sm" type="button" data-adm="gems" data-mode="minus">차감</button>' +
        '<button class="btn ghost sm" type="button" data-adm="gems" data-mode="set">설정</button></div>' +
        '<p class="adm-now">지갑 <b>' + money(HM.wallet()) + '</b> · 통장 <b>' + money(HM.bank()) + '</b> · 보석 <b>💎 ' + money(HM.gems()) + '</b></p>') +

      admCard('🎁 전체 해금', '상점 전 품목',
        '<div class="adm-row"><button class="btn primary sm" type="button" data-adm="unlockAll">모든 꾸미기 · 칭호 · 사진 이모티콘 해금</button>' +
        '<button class="btn ghost sm" type="button" data-adm="resetCos">꾸미기 초기화</button></div>' +
        '<p class="adm-now">아바타·테두리·칭호·배경·사진 이모티콘 20종까지 한 번에 열립니다. 초기화는 재화·전적은 건드리지 않습니다.</p>') +

      admCard('📅 진행 초기화', '출석 · 상자 · 특가 · 퀴즈 · 이벤트 · 업적',
        '<div class="adm-row"><button class="btn ghost sm" type="button" data-adm="resetProg">진행·업적 초기화</button></div>' +
        '<p class="adm-now">7일 출석 · 무료 상자 쿨타임 · 오늘의 특가 · 럭키 카드 · 족보 퀴즈 · 라운지 이벤트 · 최근 10핸드 · 업적 기록을 처음 상태로 되돌립니다.</p>') +

      admCard('📢 공지', '모든 화면 위 띠',
        '<div class="adm-row"><input id="admNoticeIn" class="adm-in grow" maxlength="120" placeholder="예: 오늘 21시 점검 · 잠시 후 다시 열립니다">' +
        '<button class="btn primary sm" type="button" data-adm="notice">공지 띄우기</button>' +
        '<button class="btn ghost sm" type="button" data-adm="noticeOff">내리기</button></div>' +
        '<p class="adm-now">공지는 내 공개 순위표 기록을 통해 다른 화면에도 표시됩니다.</p>') +

      admCard('🎁 전체 뿌리기', '접속 여부와 무관하게 1회',
        '<div class="adm-row"><input id="admGiftTitle" class="adm-in grow" maxlength="40" placeholder="제목 (예: 주말 보너스!)"></div>' +
        '<div class="adm-row"><input id="admGiftChips" class="adm-in" type="number" min="0" step="10000" placeholder="원">' +
        '<input id="admGiftGems" class="adm-in" type="number" min="0" step="10" placeholder="💎 보석">' +
        '<button class="btn primary sm" type="button" data-adm="gift">뿌리기</button></div>' +
        '<p class="adm-now">받는 사람은 다음에 순위표를 읽을 때 한 번만 받습니다(중복 지급 없음).</p>') +

      admCard('👥 유저 관리', '개인 지령',
        '<div class="adm-row"><select id="admUserSel" class="adm-in grow">' + opts + '</select>' +
        '<button class="btn ghost sm" type="button" data-adm="userRefresh">목록 새로고침</button></div>' +
        '<div class="adm-row"><input id="admUserChips" class="adm-in" type="number" step="1000" placeholder="원">' +
        '<button class="btn primary sm" type="button" data-adm="uChips" data-mode="plus">원 지급</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uChips" data-mode="minus">원 차감</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uChips" data-mode="set">원 설정</button></div>' +
        '<div class="adm-row"><input id="admUserGems" class="adm-in" type="number" step="10" placeholder="💎">' +
        '<button class="btn primary sm" type="button" data-adm="uGems" data-mode="plus">보석 지급</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uGems" data-mode="minus">보석 차감</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uGems" data-mode="set">보석 설정</button></div>' +
        '<div class="adm-row"><select id="admUserKind" class="adm-in">' +
        '<option value="em">이모티콘</option><option value="av">아바타</option>' +
        '<option value="fr">테두리</option><option value="ti">칭호</option><option value="bd">배경</option></select>' +
        '<select id="admUserItem" class="adm-in grow"></select>' +
        '<button class="btn primary sm" type="button" data-adm="uItem">꾸미기 지급</button></div>' +
        '<div class="adm-row"><input id="admRenameTo" class="adm-in grow" maxlength="12" placeholder="새 닉네임">' +
        '<button class="btn ghost sm" type="button" data-adm="uRename">닉네임 변경</button></div>' +
        '<div class="adm-row"><input id="admSuspReason" class="adm-in grow" maxlength="60" placeholder="정지 사유(선택)">' +
        '<button class="btn danger sm" type="button" data-adm="uSuspend" data-on="1">정지</button>' +
        '<button class="btn primary sm" type="button" data-adm="uSuspend" data-on="0">해제</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uLogout">강제 로그아웃</button>' +
        '<button class="btn ghost sm" type="button" data-adm="uLb">순위표 숨김/해제</button></div>' +
        '<p class="adm-now">지령은 그 사람이 다음에 접속해 순위표를 읽을 때 한 번 적용됩니다. 순위표에 올라온 유저만 고를 수 있어요.</p>') +

      admCard('🚪 열린 방', '강제 종료',
        '<ul class="adm-list" id="admRooms">' + (lobby.length
          ? lobby.map(function (r) {
            var code = r.code || r.id || '';
            return '<li><b>' + esc(r.name || '방') + '</b> <span class="adm-dim">' + esc(code) + ' · ' +
              esc(r.status || '') + ' · ' + (r.seats ? (Array.isArray(r.seats) ? r.seats.length : r.seats) : 0) + '명</span>' +
              '<button class="btn danger sm" type="button" data-adm="roomClose" data-code="' + esc(code) + '">닫기</button></li>';
          }).join('')
          : '<li class="adm-dim">표시할 방이 없습니다 — 아래 새로고침을 눌러 로비를 다시 읽어 보세요.</li>') + '</ul>' +
        '<div class="adm-row"><button class="btn ghost sm" type="button" data-adm="roomRefresh">방 목록 새로고침</button></div>') +

      admCard('🛠 모드', '관리자 해제',
        '<div class="adm-row"><button class="btn danger sm" type="button" data-adm="adminOff">관리자 모드 해제</button></div>' +
        '<p class="adm-now">해제하면 관리자 전용 꾸미기와 관리자 배지가 함께 내려갑니다. 다시 켜려면 관리자 쿠폰을 입력하세요.</p>');

    paintAdminItemOptions();
    var sel = $('admUserKind');
    if (sel) sel.addEventListener('change', paintAdminItemOptions);
  }

  function paintAdminItemOptions() {
    var kind = ($('admUserKind') || {}).value || 'em';
    var box = $('admUserItem');
    if (!box) return;
    var list = HM.listOf(kind).filter(function (x) { return x && typeof x.id === 'string' && x.id !== ''; });
    box.innerHTML = list.map(function (x) {
      return '<option value="' + esc(x.id) + '">' + esc(x.name || x.id) + '</option>';
    }).join('');
  }

  function openAdmin() {
    if (!isAdmin()) { toast('관리자 전용 기능이에요'); return; }
    buildModals();
    renderAdmin();
    openModal('adminModal');
  }
  HM.openAdmin = openAdmin;

  function bindAdmin() {
    var body = $('admBody');
    if (body) {
      body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-adm]');
        if (!b) return;
        var act = b.dataset.adm;
        var num = function (id) { var el = $(id); return el ? Math.max(0, Math.floor(Number(String(el.value || '0').replace(/[^0-9]/g, '')) || 0)) : 0; };
        var sel = function (id) { var el = $(id); return el ? el.value : ''; };
        if (act === 'chips') {
          var r = HM.adminChips(num('admChipAmt'), b.dataset.mode);
          toast(r.err || ('지갑 ' + (r.delta >= 0 ? '+' : '') + money(r.delta) + '원 → 지갑 ' + money(r.chips)), !!r.err);
        } else if (act === 'gems') {
          var g = HM.adminGems(num('admGemAmt'), b.dataset.mode);
          toast(g.err || ('보석 ' + (g.delta >= 0 ? '+' : '') + money(g.delta) + ' → 💎 ' + money(g.gems)), !!g.err);
        } else if (act === 'unlockAll') {
          var u = HM.adminUnlockAll();
          toast('🎁 전체 해금 — ' + u.added + '종 추가 (보유 ' + u.owned + '종)');
        } else if (act === 'resetCos') {
          HM.adminResetCosmetics(); toast('꾸미기를 처음 상태로 되돌렸어요'); paintTop(); paintHome();
        } else if (act === 'resetProg') {
          HM.adminResetProgress(); toast('출석·상자·특가·퀴즈·이벤트·업적을 초기화했어요'); paintHome();
        } else if (act === 'notice') {
          var n = HM.adminPostNotice(sel('admNoticeIn'));
          if (n.err) toast(n.err, true);
          else { toast('📢 공지를 띄웠어요'); showAdNotice(n.text, '나'); }
        } else if (act === 'noticeOff') {
          HM.adminClearNotice(); hideAdNotice(); toast('공지를 내렸어요');
        } else if (act === 'gift') {
          var gi = HM.adminGift({
            title: sel('admGiftTitle'), chips: num('admGiftChips'), gems: num('admGiftGems'), kind: '', id: ''
          });
          if (gi.err) toast(gi.err, true);
          else toast('🎁 전체 뿌리기 완료 — 받는 사람은 다음 접속 때 1회 받습니다');
        } else if (act === 'uChips' || act === 'uGems') {
          var to = sel('admUserSel'); if (!to) { toast('대상 닉네임을 골라 주세요', true); return; }
          var amt = num(act === 'uChips' ? 'admUserChips' : 'admUserGems');
          var v = b.dataset.mode === 'minus' ? -amt : amt;
          var rr = HM.adminCommand(to, act === 'uChips' ? 'chips' : 'gems', v, { set: b.dataset.mode === 'set' ? 1 : 0 });
          toast(rr.err || ('지령 전송 — ' + to + ' · ' + (act === 'uChips' ? '원' : '보석') + ' ' + money(v)), !!rr.err);
        } else if (act === 'uItem') {
          var to2 = sel('admUserSel'); if (!to2) { toast('대상 닉네임을 골라 주세요', true); return; }
          var rr2 = HM.adminCommand(to2, 'item', 0, { kind: sel('admUserKind'), item: sel('admUserItem') });
          toast(rr2.err || ('꾸미기 지급 지령 — ' + to2), !!rr2.err);
        } else if (act === 'uRename') {
          var to3 = sel('admUserSel'); var nn = sel('admRenameTo');
          if (!to3 || !nn) { toast('대상과 새 닉네임을 입력해 주세요', true); return; }
          var rr3 = HM.adminCommand(to3, 'rename', nn);
          toast(rr3.err || ('닉네임 변경 지령 — ' + to3 + ' → ' + nn), !!rr3.err);
        } else if (act === 'uSuspend') {
          var to4 = sel('admUserSel'); if (!to4) { toast('대상 닉네임을 골라 주세요', true); return; }
          var on = b.dataset.on === '1';
          var rr4 = HM.adminCommand(to4, 'suspend', on ? 1 : 0, { reason: sel('admSuspReason') });
          toast(rr4.err || ((on ? '정지' : '정지 해제') + ' 지령 — ' + to4), !!rr4.err);
        } else if (act === 'uLogout') {
          var to5 = sel('admUserSel'); if (!to5) { toast('대상 닉네임을 골라 주세요', true); return; }
          var rr5 = HM.adminCommand(to5, 'logout', 1);
          toast(rr5.err || ('강제 로그아웃 지령 — ' + to5), !!rr5.err);
        } else if (act === 'uLb') {
          var to6 = sel('admUserSel'); if (!to6) { toast('대상 닉네임을 골라 주세요', true); return; }
          var rr6 = HM.adminCommand(to6, 'lb', 0);
          toast(rr6.err || ('순위표 숨김/해제 지령 — ' + to6), !!rr6.err);
        } else if (act === 'roomRefresh') {
          if (window.Online && window.Online.refreshLobby) window.Online.refreshLobby();
          setTimeout(renderAdmin, 900);
          toast('방 목록을 새로 읽는 중이에요');
        } else if (act === 'roomClose') {
          var code = b.dataset.code || '';
          HM.adminCloseRoom(code).then(function (r) {
            if (r && r.err) toast(r.err, true);
            else toast('방을 닫았어요 — ' + code);
          });
        } else if (act === 'adminOff') {
          HM.setAdmin(false);
          closeModal('adminModal');
          toast('관리자 모드를 해제했어요');
        }
        if (act !== 'roomClose') renderAdmin();
      });
    }
    var bar = $('adNoticeBar');
    if (bar) {
      var x = $('adNoticeX');
      if (x) x.addEventListener('click', function () { bar.hidden = true; });
    }
  }

  /* 관리자 공지 띠 (모든 화면 위) */
  function showAdNotice(text, by) {
    var bar = $('adNoticeBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ad-noticebar';
      bar.id = 'adNoticeBar';
      bar.innerHTML = '<span class="anb-ic">📢</span><span class="anb-tx" id="adNoticeTx"></span>' +
        '<button type="button" class="anb-x" id="adNoticeX" aria-label="공지 닫기">✕</button>';
      document.body.appendChild(bar);
      bar.querySelector('#adNoticeX').addEventListener('click', function () { bar.hidden = true; });
    }
    var tx = $('adNoticeTx');
    if (tx) tx.textContent = (by && by !== '나' ? '[' + by + '] ' : '') + String(text || '');
    bar.hidden = false;
  }
  function hideAdNotice() { var bar = $('adNoticeBar'); if (bar) bar.hidden = true; }

  /* 다른 화면(관리자 문서)에서 온 공지·뿌리기·지령 */
  HM.onAdminNotice = function (info) {
    showAdNotice(info.text, info.by);
    toast('📢 관리자 공지 — ' + String(info.text || '').slice(0, 60));
    HM.sfx('open');
  };
  HM.onAdminGift = function (g) {
    var parts = [];
    if (g.chips) parts.push(money(g.chips) + '원');
    if (g.gems) parts.push('💎' + money(g.gems));
    if (g.kind && g.item) {
      var it = HM.itemOf(g.kind, g.item);
      parts.push((it && (it.name || it.e)) || g.item);
    }
    toast('🎁 관리자 선물' + (g.title ? ' 「' + g.title + '」' : '') + ' — ' + parts.join(' · '));
    HM.sfx('gem');
  };
  HM.onAdminCmd = function (c) {
    var map = { chips: '원', gems: '보석', item: '꾸미기', rename: '닉네임', suspend: '정지', logout: '로그아웃', lb: '순위표' };
    if (c.t === 'suspend') {
      toast(c.v ? ('⛔ 관리자가 계정을 정지했습니다' + (c.reason ? ' — ' + c.reason : '')) : '계정 정지가 해제되었어요', !!c.v);
    } else if (c.t === 'rename') {
      toast('관리자가 닉네임을 바꿨어요 — ' + c.v);
      if (window.Online && window.Online.saveProfile) window.Online.saveProfile({ nickname: String(c.v || '') });
    } else if (c.t === 'logout') {
      toast('관리자가 로그아웃시켰어요', true);
    } else {
      toast('🛠 관리자 지령 — ' + (map[c.t] || c.t) + (c.v != null ? ' ' + money(c.v) : ''));
    }
    paintTop(); paintHome();
  };

  /* 정지 상태면 게임 시작을 막는다 (관리자 지령으로만) */
  HM.isSuspended = function () {
    try { return !!(HM.get && HM.get().susp && HM.get().susp.on); } catch (e) { return false; }
  };

  /* 홈에 필요한 골격(모드 카드 등)을 HTML 에서 못 찾았을 때를 대비한 안전장치 */
  function ensureDom() {
    // meta-ui 는 index.html 의 요소를 그대로 쓴다. 없으면 조용히 넘어간다.
  }

  /* =========================================================
     📩 온라인 친구 초대 (v8.1.0)
     ---------------------------------------------------------
     · 보내기: 친구 목록 · 실시간 접속자 · 상대 프로필의 「📩 초대」 (온라인일 때만 켜진다)
     · 받기: 화면 맨 위 초대 배너 → [수락] 이면 그 방 코드로 바로 입장
     · 초대장은 순위표 문서(holdem_leaderboard)의 inv 필드로 오가므로 규칙 변경이 없다
     ========================================================= */
  var INV_MINI_MS = 12000;      // 배너를 12초 뒤 작은 칩으로 접는다
  var invMiniTimer = null;
  var invShownSid = '';

  function ensureInviteBar() {
    var el = $('roomInviteBar');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'roomInviteBar';
    el.className = 'invite-bar';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<span class="ib-ic" aria-hidden="true">📩</span>' +
      '<div class="ib-tx"><b id="ibWho">친구</b><span id="ibRoom"></span></div>' +
      '<div class="ib-btns">' +
        '<button type="button" class="ib-yes" data-ib-accept>수락</button>' +
        '<button type="button" class="ib-no" data-ib-deny>거절</button>' +
      '</div>' +
      '<button type="button" class="ib-x" data-ib-close aria-label="초대 닫기">✕</button>';
    document.body.appendChild(el);
    return el;
  }

  function paintInviteBar() {
    var el = ensureInviteBar();
    var inv = HM.incomingInvite ? HM.incomingInvite() : null;
    if (!inv) { el.hidden = true; el.classList.remove('mini'); invShownSid = ''; return; }
    var left = HM.inviteSecondsLeft ? HM.inviteSecondsLeft(inv) : 0;
    var who = $('ibWho'), room = $('ibRoom');
    if (who) who.textContent = (inv.from || '친구') + '님이 초대했어요!';
    if (room) {
      var leftTx = left >= 60 ? (Math.floor(left / 60) + '분 남음') : (left + '초 남음');
      room.textContent = (inv.roomName ? '[' + inv.roomName + '] · ' : '') + (inv.room || '') + ' · ' + leftTx;
    }
    el.dataset.sid = String(inv.sid || '');
    el.hidden = false;
    if (invShownSid !== String(inv.sid || '')) {
      invShownSid = String(inv.sid || '');
      el.classList.remove('mini');
      clearTimeout(invMiniTimer);
      invMiniTimer = setTimeout(function () { el.classList.add('mini'); }, INV_MINI_MS);
      try { HM.sfx('gem'); } catch (e) { /* ignore */ }
    }
  }
  HM.paintInviteBar = paintInviteBar;

  function bindInviteBar() {
    var el = ensureInviteBar();
    el.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-ib-accept]')) {
        var r = HM.acceptInvite();
        el.hidden = true;
        if (r && r.err) toast(r.err);
        else if (r && r.ok) toast('🎟 ' + (r.from || '친구') + '님의 방(' + r.code + ')으로 들어갈게요');
        try { HM.sfx('click'); } catch (e2) { /* ignore */ }
        return;
      }
      if (t.closest('[data-ib-deny]')) {
        HM.dismissInvite(el.dataset.sid);
        el.hidden = true;
        toast('초대를 거절했어요');
        return;
      }
      if (t.closest('[data-ib-close]')) { el.hidden = true; return; }
      if (el.classList.contains('mini')) {
        el.classList.remove('mini');
        clearTimeout(invMiniTimer);
        invMiniTimer = setTimeout(function () { el.classList.add('mini'); }, INV_MINI_MS);
      }
    });
  }

  /* 친구·접속자 목록의 초대 버튼 한 개 (온라인일 때만 켜진다) */
  function inviteBtnHtml(target, cls, attr) {
    var chk = HM.inviteCheck ? HM.inviteCheck(target) : { ok: false, why: '' };
    var label = chk.ok ? '📩 초대' : '📩 초대';
    var title = chk.ok ? (target.name || '') + '님을 내 방으로 초대' : chk.why;
    var attrName = attr || 'data-invite-name';
    var val = target.uid ? (' data-invite-uid="' + esc(target.uid) + '"') : '';
    return '<button type="button" class="' + cls + (chk.ok ? '' : ' off') + '" ' +
      attrName + '="' + esc(target.name || '') + '"' + val +
      (chk.ok ? '' : ' disabled') + ' title="' + esc(title) + '" aria-label="' + esc(title) + '">' + label + '</button>';
  }
  HM.inviteBtnHtml = inviteBtnHtml;

  /* 목록에서 온 초대 버튼 처리 */
  function handleInviteClick(btn) {
    var name = btn.getAttribute('data-invite-name') || '';
    var uid = btn.getAttribute('data-invite-uid') || '';
    btn.disabled = true;
    HM.sendInvite({ name: name, uid: uid }).then(function (r) {
      if (r && r.ok) {
        toast('📩 ' + name + '님에게 초대를 보냈어요 · 3분 안에 수락하면 들어와요');
        try { HM.sfx('gem'); } catch (e) { /* ignore */ }
      } else {
        toast((r && r.err) || '초대를 보내지 못했어요');
      }
      if ($('friendModal') && !$('friendModal').hidden) paintFriend();
      if ($('liveModal') && !$('liveModal').hidden) paintLive();
      if ($('userModal') && !$('userModal').hidden) $('userModal').hidden = true;
    });
  }

  function boot() {
    buildModals();
    bindHome();
    bindBossEnd();
    ensureDom();
    ensureInviteBar();
    bindInviteBar();
    if (HM.onInvite) { /* 코어가 이미 훅을 갖고 있으면 그대로 둔다 */ }
    HM.onInvite = function () { paintInviteBar(); };
    setInterval(paintInviteBar, 2000);
    HM.init();
    paintHome();
    setTimeout(paintInviteBar, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
