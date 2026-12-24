/* 부저 잭팟 — 화면(UI) · 상태 연결 (v8.6.0 · 홀덤 미니게임 · 온라인 전용)
 *  홈 카드 → (홀덤 로그인 확인) → 입장 화면(바이인·방 만들기·코드 입장) → 대기실 → 게임 진행 → 결과
 *  AI 대전/연습 모드는 없다. 실제 로그인된 홀덤 계정 + 원화 통장 연동, 최대 5인 온라인 방 전용.
 */
(function () {
  'use strict';
  var E = window.BuzzerEngine, A = window.BuzzerAudio, N = window.BuzzerOnline;
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function ico(id, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }
  function setLabel(btn, iconId, text) {
    btn.innerHTML = (iconId ? ico(iconId) : '') + '<span>' + esc(text) + '</span>';
  }
  function moneyShort(n) {
    n = Math.round(Number(n) || 0);
    if (Math.abs(n) >= 1000000) return Math.round(n / 10000).toLocaleString('ko-KR') + '만';
    return n.toLocaleString('ko-KR');
  }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }

  /* 단순 2D 배지 아바타 — 닉네임 첫 글자 + 골드/에메랄드/루비/실버 톤 */
  function avatarFor(room, uid) {
    var players = (room && room.players) || {};
    var round = (room && room.round) || {};
    var rp = round.players || {};
    var order = Object.keys(players).sort(function (a, b) {
      return (Number(players[a].joinedAt) || 0) - (Number(players[b].joinedAt) || 0);
    });
    var idx = order.indexOf(uid);
    if (idx < 0) idx = Object.keys(rp).indexOf(uid);
    if (idx < 0) {
      var s = String(uid || ''), h = 2166136261;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      idx = h % 4;
    }
    var p = players[uid] || rp[uid] || {};
    var nm = String(p.name || '').trim();
    var initial = nm ? nm.charAt(0).toUpperCase() : '?';
    return '<span class="bz-av bz-av-' + (Math.abs(idx) % 4) + '" aria-hidden="true">' + esc(initial) + '</span>';
  }

  var S = {
    open: false, screen: 'entry', room: null, uid: null,
    lastTickSec: -1, potStr: '', multStr: '', elStr: '', drainStr: '', heat: -1,
    playersSig: '', lastBuzzKey: '', bustRoundKey: '', bustsSeen: {}, announcedResultKey: '', resultSoundPlayedKey: '',
    resultShownKey: '', hashVerifyKey: '',
    toastTimer: null, flashTimer: null, ptoastTimer: null,
    raf: 0, authSig: '', settleInfo: null
  };

  function roomNow(room) { return N.serverNow(); }

  /* ================= 오버레이 열기 / 닫기 ================= */
  function open() {
    var ov = $('bzOverlay'); if (!ov) return;
    A.unlock();
    ov.hidden = false;
    S.open = true;
    if (N.getCode && N.getCode() && S.room) enterScreen(currentRoomScreen(S.room), S.room);
    else { S.room = null; enterScreen('entry'); }
    S.raf = requestAnimationFrame(tick);
  }
  function close() {
    var ov = $('bzOverlay'); if (!ov) return;
    ov.hidden = true;
    S.open = false;
    cancelAnimationFrame(S.raf);
  }

  function currentRoomScreen(room) {
    if (!room) return 'entry';
    if (room.meta && room.meta.status === 'lobby') return 'lobby';
    if (room.round) {
      if (room.round.phase === 'ended' && room.round.result) return 'result';
      if (room.round.phase === 'playing') return 'play';
    }
    return 'lobby';
  }

  function enterScreen(name, snap) {
    ['entry', 'lobby', 'play', 'result'].forEach(function (n) {
      var el = $('bz-scr-' + n);
      if (el) el.hidden = (n !== name);
    });
    S.screen = name;
    ['bz-scr-entry', 'bzLobbyScroll', 'bzResultScroll'].forEach(function (id) {
      var el = $(id); if (el) { try { el.scrollTop = 0; } catch (e) { /* ignore */ } }
    });
    if (name === 'entry') { S.lastBuzzKey = ''; S.playersSig = ''; renderEntry(); return; }
    if (name === 'lobby') { renderLobby(); return; }
    if (name === 'play') {
      S.playersSig = ''; S.potStr = ''; S.multStr = ''; S.elStr = ''; S.drainStr = ''; S.heat = -1; S.lastTickSec = -1; S.lastBuzzKey = '';
      var sc = $('bz-scr-play');
      if (sc) { sc.style.setProperty('--heat', '0'); sc.style.setProperty('--pulse', '1.05s'); }
      renderPlay(snap, true);
      return;
    }
    if (name === 'result') { enterResult(snap); }
  }

  function refreshScreen(room) {
    if (S.screen === 'lobby') renderLobby();
    else if (S.screen === 'play') renderPlay(room, false);
    else if (S.screen === 'result') refreshResult(room);
  }

  /* ================= 방 스냅샷 수신 ================= */
  function handleRoom(room) {
    if (!room) {
      S.room = null;
      if (S.open) enterScreen('entry');
      return;
    }
    S.room = room; S.uid = room.myUid;
    detectEvents(room);
    var target = currentRoomScreen(room);
    if (!S.open) return;
    if (target !== S.screen) enterScreen(target, room);
    else if (target === 'play') renderPlay(room, false);
    else refreshScreen(room);
  }

  /* 탈락·우승 순간 연출 (방 데이터 변화만으로 감지) */
  function detectEvents(room) {
    var r = room.round; if (!r) return;
    var key = room.code + ':' + r.no;
    if (key !== S.bustRoundKey) {
      S.bustRoundKey = key; S.bustsSeen = {};
      if (r.busts) for (var u in r.busts) S.bustsSeen[u] = true;
      if (r.phase === 'ended' && r.result) {
        var en = r.result.entries || [];
        for (var i = 0; i < en.length; i++) if (en[i].outcome === 'bust') S.bustsSeen[en[i].uid] = true;
        S.announcedResultKey = key;
      }
      return;
    }
    var bustMap = {};
    if (r.phase === 'ended' && r.result) {
      var list = r.result.entries || [];
      for (var j = 0; j < list.length; j++) if (list[j].outcome === 'bust') bustMap[list[j].uid] = list[j];
    } else if (r.busts) {
      bustMap = r.busts;
    }
    for (var uid in bustMap) {
      if (S.bustsSeen[uid]) continue;
      S.bustsSeen[uid] = true;
      var b = bustMap[uid];
      var line = (b.name || '플레이어') + ' 탈락! +' + E.won(b.penalty) + ' 추가';
      if (uid === room.myUid) { showFlash('bust'); showPressToast(line); A.bust(); }
      else { showPressToast(line); A.tap(); }
    }
    if (r.phase === 'ended' && r.result && S.announcedResultKey !== key) {
      S.announcedResultKey = key;
      S.resultSoundPlayedKey = key;
      if (r.result.winnerUid === room.myUid) {
        showFlash('win'); showPressToast('우승! +' + E.won(r.result.winPot), true); A.win();
      } else A.reveal();
    }
  }

  function showFlash(kind) {
    var el = $('bzFlash'); if (!el) return;
    el.className = 'flash';
    void el.offsetWidth;
    el.className = 'flash ' + kind;
    clearTimeout(S.flashTimer);
    S.flashTimer = setTimeout(function () { el.className = 'flash'; }, 1400);
  }
  function showPressToast(text, isWin) {
    var el = $('bzPressToast'); if (!el) return;
    el.className = 'press-toast' + (isWin ? ' win' : '');
    el.textContent = text;
    void el.offsetWidth;
    el.className = 'press-toast show' + (isWin ? ' win' : '');
    clearTimeout(S.ptoastTimer);
    S.ptoastTimer = setTimeout(function () { el.className = 'press-toast' + (isWin ? ' win' : ''); }, 1700);
  }

  /* ================= 로그인 ================= */
  function isLoggedIn() { return !!(N.isLoggedIn && N.isLoggedIn()); }
  function openLogin() {
    try { if (window.Online && window.Online.openAccount) window.Online.openAccount(); } catch (e) { /* ignore */ }
  }
  function needLogin() {
    toast('온라인 부저 잭팟은 홀덤 로그인 후 이용할 수 있어요', { action: '홀덤 로그인', onAction: openLogin, ms: 9000 });
    openLogin();
  }

  /* ================= 입장 화면 (바이인 · 방 만들기 · 코드 입장) ================= */
  function defaultBuyIn(bank) {
    bank = Math.max(0, Math.floor(Number(bank) || 0));
    if (bank < E.MIN_BUYIN) return 0;
    var v = Math.floor(bank * 0.25 / 1000) * 1000;
    if (v < E.MIN_BUYIN) v = Math.min(bank, E.MIN_BUYIN);
    return Math.min(bank, v);
  }
  function buyInValue() {
    var inp = $('bzBuyIn');
    return Math.floor(Number(digits(inp && inp.value)) || 0);
  }
  function renderEntry() {
    if (!S.open) return;
    var bank = N.bankNow();
    var logged = isLoggedIn();
    var chip = $('bzBankChip');
    if (chip) chip.textContent = logged ? ('🏦 통장 ' + E.num(bank) + '원') : '🏦 통장 —';
    var note = $('bzLoginNote'); if (note) note.hidden = logged;
    var inp = $('bzBuyIn');
    if (inp) {
      if (!inp.value && logged && bank >= E.MIN_BUYIN) inp.value = String(defaultBuyIn(bank));
      inp.disabled = !logged;
    }
    renderBuyInPreview();
  }
  function renderBuyInPreview() {
    var bank = N.bankNow();
    var logged = isLoggedIn();
    var v = buyInValue();
    var pv = $('bzBuyInPreview');
    if (!pv) return;
    var chips = document.querySelectorAll('#bzQuickRow [data-bz-quick]');
    for (var i = 0; i < chips.length; i++) {
      var pct = Number(chips[i].getAttribute('data-bz-quick'));
      var amt = pct >= 100 ? bank : Math.max(0, Math.floor(bank * pct / 100 / 1000) * 1000);
      chips[i].classList.toggle('on', logged && v > 0 && amt === v);
      chips[i].disabled = !logged || bank < E.MIN_BUYIN;
      chips[i].title = E.won(amt);
    }
    if (!logged) { pv.className = 'buyin-preview'; pv.innerHTML = '<span>홀덤 로그인 후 통장 잔액에서 들고 들어갈 금액을 정할 수 있어요</span>'; return; }
    if (bank < E.MIN_BUYIN) { pv.className = 'buyin-preview bad'; pv.innerHTML = '<span>통장 잔액이 최소 바이인(1,000원)보다 적어요 · 💱 환전소에서 통장을 채워 주세요</span>'; return; }
    var chk = E.checkBuyIn(v, bank);
    if (!chk.ok) { pv.className = 'buyin-preview bad'; pv.innerHTML = '<span>' + esc(chk.msg) + '</span>'; return; }
    pv.className = 'buyin-preview';
    pv.innerHTML = '<span>들고 들어갈 금액 <b>' + E.won(v) + '</b></span><span>남은 통장 <b>' + E.won(bank - v) + '</b></span>';
  }
  function onQuick(pct) {
    var bank = N.bankNow();
    var amt = pct >= 100 ? bank : Math.max(0, Math.floor(bank * pct / 100 / 1000) * 1000);
    if (amt < E.MIN_BUYIN) amt = Math.min(bank, E.MIN_BUYIN);
    $('bzBuyIn').value = String(amt);
    renderBuyInPreview();
  }

  function handleActionError(err) {
    var kind = (err && err.kind) || N.errorKind(err);
    var msg = (err && err.message) || '';
    if (kind === 'login') { needLogin(); return; }
    if (kind === 'permission-denied' || /규칙|PERMISSION/i.test(msg)) {
      toast(msg || '온라인 부저 서버 규칙(buzzer_rooms)이 아직 게시되지 않았어요.', { link: { href: (N.CONSOLE && N.CONSOLE.rules) || '', label: '콘솔 열기' }, ms: 16000 });
    } else if (kind === 'network' || kind === 'unknown' || kind === 'sdk') {
      toast(msg || '연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.', { ms: 12000 });
    } else {
      toast(msg || '입장할 수 없어요.');
    }
  }

  function onCreate() {
    A.unlock();
    if (!isLoggedIn()) { needLogin(); return; }
    var bank = N.bankNow();
    var chk = E.checkBuyIn(buyInValue(), bank);
    if (!chk.ok) { toast(chk.msg); try { $('bzBuyIn').focus(); } catch (e) { /* ignore */ } return; }
    showBusy('방 만드는 중…');
    N.createRoom(chk.amount).then(function () {
      hideBusy();
    }).catch(function (err) {
      hideBusy();
      handleActionError(err);
    });
  }

  function onJoin() {
    A.unlock();
    if (!isLoggedIn()) { needLogin(); return; }
    var code = E.normalizeCode($('bzCodeInput').value);
    if (code.length < 4) { toast('방 코드 4자리를 입력해 주세요.'); try { $('bzCodeInput').focus(); } catch (e) { /* ignore */ } return; }
    var chk = E.checkBuyIn(buyInValue(), N.bankNow());
    if (!chk.ok) { toast(chk.msg); try { $('bzBuyIn').focus(); } catch (e) { /* ignore */ } return; }
    showBusy('방 들어가는 중…');
    N.joinRoom(code, chk.amount).then(function () {
      hideBusy();
    }).catch(function (err) {
      hideBusy();
      handleActionError(err);
    });
  }

  function onOnlineError(kind, err, where) {
    if (!S.open || !S.room) return;
    var msg = kind === 'permission-denied'
      ? '온라인 부저 서버 규칙(buzzer_rooms)을 아직 게시하지 않았거나 권한이 없어요.'
      : kind === 'network' ? '네트워크 연결을 확인해 주세요.'
      : (err && err.message) || '잠시 뒤 다시 시도해 주세요.';
    var link = kind === 'permission-denied' ? { href: (N.CONSOLE && N.CONSOLE.rules) || '', label: '콘솔 열기' } : null;
    toast(msg, { link: link, ms: 14000 });
  }

  /* ================= 대기실 ================= */
  function renderLobby() {
    var room = S.room; if (!room || !room.meta) return;
    $('bzLobbyCodeChip').textContent = room.code;
    $('bzLobbyCodeBig').textContent = room.code;
    var list = Object.keys(room.players).map(function (u) { return room.players[u]; })
      .sort(function (a, b) { return (Number(a.joinedAt) || 0) - (Number(b.joinedAt) || 0); });
    $('bzLobbyCount').textContent = list.length + '/' + E.MAX_PLAYERS;
    $('bzLobbyPlayers').innerHTML = list.map(function (p) {
      var isHost = p.uid === room.hostUid;
      var stack = Math.max(0, Math.floor(Number(p.stack) || 0));
      var bank = p.uid === room.myUid ? N.bankNow() : Math.max(0, Math.floor(Number(p.bank) || 0));
      return '<div class="bz-lrow' + (p.uid === room.myUid ? ' me' : '') + '" data-uid="' + esc(p.uid) + '">' +
        '<span class="pav">' + avatarFor(room, p.uid) + '</span>' +
        '<div class="lmain"><div class="lname">' + esc(p.name || '플레이어') + (isHost ? '<span class="badge-host">방장</span>' : '') +
          (p.online === false ? '<span class="badge-off">오프라인</span>' : '') + (p.uid === room.myUid ? ' <span class="badge-off">(나)</span>' : '') + '</div>' +
          '<div class="lsub">남은 통장 ' + E.won(bank) + '</div></div>' +
        '<div class="lmoney' + (stack <= 0 ? ' low' : '') + '" title="부저 보유금(stack)">' + (stack > 0 ? E.won(stack) : '보유금 0') + '</div></div>';
    }).join('') || '<p class="tiny">아직 아무도 없어요.</p>';

    var me = room.players[room.myUid] || {};
    var myStack = Math.max(0, Math.floor(Number(me.stack) || 0));
    var myBank = N.bankNow();
    setText('bzMyStack', E.won(myStack));
    setText('bzMyBank', E.won(myBank));

    var isHost = !!room.isHost;
    var inLobby = room.meta.status === 'lobby';
    var refill = $('bzRefillRow');
    if (refill) refill.hidden = !inLobby;
    var addBtn = $('bzBtnAddStack');
    if (addBtn) { addBtn.disabled = !inLobby || myBank < 1; }
    var note = $('bzStackNote');
    if (note) note.textContent = inLobby
      ? '추가 충전은 대기실에서만 돼요(라운드 중에는 변경 불가). 방을 나가면 남은 보유금 전액이 통장으로 돌아갑니다.'
      : '라운드 중에는 충전·변경할 수 없어요. 방을 나가면 남은 보유금 전액이 통장으로 돌아갑니다.';

    /* 자동 초기 베팅 안내 */
    var parts = N.participantsNow();
    var plan = E.planRound(parts);
    var body = $('bzAutoBetBody');
    if (body) {
      if (plan.count < 1) {
        body.innerHTML = '<div class="ab-row"><span>참가자</span><b>보유금이 있는 참가자가 아직 없어요</b></div>';
      } else {
        var rate = plan.drainPerPlayerPerSec;
        var secPot = plan.startPot;
        body.innerHTML =
          '<div class="ab-row"><span>참가자 ' + plan.count + '명 · 평균 보유금</span><b>' + E.won(plan.avgStack) + '</b></div>' +
          '<div class="ab-row hero"><span>자동 초기 베팅 (평균의 ' + Math.round(E.BASE_BET_RATIO * 100) + '%)</span><b>' + E.won(plan.baseBet) + '</b></div>' +
          '<div class="ab-row"><span>초당 차감 · 상금 상승</span><b>각자 -' + E.num(rate) + '원/초 → 상금 +' + E.num(plan.drainPerSec) + '원/초</b></div>' +
          '<div class="ab-row"><span>시작 상금 (참가자 베팅 합계)</span><b>' + E.won(secPot) + '</b></div>' +
          '<div class="ab-row"><span>비밀 최소 상금 (시작 상금의 100%~1,000%)</span><b>' + E.won(secPot) + ' ~ ' + E.won(secPot * E.SECRET_MULT_MAX) + '</b></div>' +
          '<p class="ab-note">들고 온 보유금이 평균의 ' + Math.round(E.BASE_BET_RATIO * 100) + '%보다 적으면 본인 보유금만큼 올인 베팅돼요. 모든 차감은 보유금(stack)에서만 빠지고 남은 통장은 그대로예요.</p>';
      }
    }

    var startBtn = $('bzBtnStartRound');
    if (startBtn) startBtn.hidden = !isHost;
    if (startBtn) startBtn.disabled = !inLobby || plan.count < 2;
    var hint = $('bzLobbyHint');
    if (hint) {
      if (!inLobby) hint.textContent = '라운드가 진행 중이에요…';
      else if (isHost) {
        hint.textContent = plan.count >= 2
          ? '자동 초기 베팅 ' + E.won(plan.baseBet) + ' · 시작 상금 ' + E.won(plan.startPot) + ' — 준비되면 라운드 시작!'
          : '보유금이 있는 참가자가 2명 이상 있어야 시작할 수 있어요 (현재 ' + plan.count + '명)';
      } else hint.textContent = '방장이 라운드를 시작하기를 기다리는 중…';
      if (inLobby && myStack <= 0) hint.textContent += ' · 내 보유금이 0원이에요 — 추가 충전하거나 나가면 남은 통장으로 돌려받아요';
    }
  }

  function setText(id, txt) {
    var el = $(id); if (el && el.textContent !== txt) el.textContent = txt;
  }

  function copyInvite() {
    var code = S.room && S.room.code; if (!code) return;
    var url = location.origin + location.pathname + '?buzzer=' + code;
    var done = function () { toast('초대 링크를 복사했어요. 친구에게 보내면 바로 들어와요.'); };
    var fail = function () { toast('초대 링크: ' + url, { ms: 12000 }); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(fail);
        return;
      }
    } catch (e) { /* ignore */ }
    fail();
  }

  function onAddStack() {
    if (!S.room || S.room.meta.status !== 'lobby') { toast('라운드 중에는 충전할 수 없어요.'); return; }
    var amt = Math.floor(Number(digits(($('bzAddInput') || {}).value)) || 0);
    if (amt <= 0) { toast('충전할 금액을 입력해 주세요.'); try { $('bzAddInput').focus(); } catch (e) { /* ignore */ } return; }
    N.addStack(amt).then(function (res) {
      if (!res.ok) { toast(res.msg || '충전하지 못했어요.'); return; }
      $('bzAddInput').value = '';
      toast(E.won(amt) + '을 보유금에 충전했어요 (통장에서 차감)');
    });
  }

  function onStartRound() {
    if (!S.room || !S.room.isHost) return;
    A.unlock();
    var btn = $('bzBtnStartRound');
    if (btn) btn.disabled = true;
    N.startRound().then(function (res) {
      if (!res.ok) {
        renderLobby();
        if (res.message) toast(res.message);
      }
    });
  }

  function onNextRound() {
    var room = S.room; if (!room || !room.round || !room.round.result) return;
    A.unlock();
    var pend = N.pendingSettlement(room.round);
    if (pend && pend.length) { toast('참가자 정산을 기다리는 중이에요. 잠깐 뒤 다시 눌러 주세요.'); return; }
    var btn = $('bzBtnNextRound');
    if (btn) btn.disabled = true;
    N.nextRound().then(function (res) {
      if (!res.ok) { if (btn) btn.disabled = false; if (res.message) toast(res.message); }
    });
  }

  /* ================= 게임 진행 ================= */
  function playerStatus(room, uid, sp) {
    var r = room.round, res = r && r.result;
    if (res) {
      var en = null, list = res.entries || [];
      for (var i = 0; i < list.length; i++) if (list[i].uid === uid) { en = list[i]; break; }
      if (!en) return { key: 'out', text: '관전', cls: 'spectate' };
      if (en.outcome === 'winner' || en.outcome === 'auto-winner') return { key: 'win', text: '우승', cls: 'win' };
      if (en.outcome === 'bust') return { key: 'bust', text: '탈락 -' + E.num(en.penalty), cls: 'bust' };
      return { key: 'lost', text: '생존', cls: '' };
    }
    if (!r || !r.players || !r.players[uid]) return { key: 'out', text: '관전', cls: 'spectate' };
    if (r.busts && r.busts[uid]) return { key: 'bust', text: '탈락 -' + E.num(r.busts[uid].penalty), cls: 'bust' };
    if (r.presses && r.presses[uid]) return { key: 'press', text: '판정 중', cls: '' };
    return { key: 'alive', text: '생존', cls: 'alive' };
  }

  function renderPlayers(room, snap) {
    var r = room.round; if (!r) return;
    var uids = Object.keys(r.players || {});
    if (!uids.length) uids = Object.keys(room.players || {});
    uids = uids.slice(0, E.MAX_PLAYERS);
    var cards = uids.map(function (uid) {
      var p = (r.players && r.players[uid]) || {};
      var sp = (snap.players && snap.players[uid]) || { stack: 0, alive: false };
      var st = playerStatus(room, uid, sp);
      var drain = (sp.alive && sp.stack > 0) ? ('-' + E.num(snap.drainPerPlayerPerSec) + '/초') : '';
      return { uid: uid, name: p.name || '플레이어', stack: sp.stack, st: st, drain: drain };
    });
    var sig = cards.map(function (c) { return c.uid + '|' + c.name + '|' + c.stack + '|' + c.st.key + '|' + c.st.text; }).join('~');
    if (sig === S.playersSig) return;
    S.playersSig = sig;
    $('bzPlayersStrip').innerHTML = cards.map(function (c) {
      return '<div class="pcard ' + c.st.cls + (c.uid === room.myUid ? ' me' : '') + '" data-uid="' + esc(c.uid) + '">' +
        '<div class="pav">' + avatarFor(room, c.uid) + '</div>' +
        '<div class="pname">' + esc(c.name) + '</div>' +
        '<div class="pmoney">' + moneyShort(c.stack) + '원</div>' +
        '<div class="pdrain">' + (c.st.key === 'alive' ? esc(c.drain) : '') + '</div>' +
        '<div class="pstat">' + esc(c.st.text) + '</div></div>';
    }).join('');
  }

  function myPlayState(room, now) {
    var r = room.round; if (!r) return { key: 'none', canPress: false, title: '대기', sub: '', hint: '', banner: null };
    var uid = room.myUid;
    if (r.phase !== 'playing') return { key: r.no + ':ended', canPress: false, title: '종료', sub: '', hint: '', banner: null };
    if (now < Number(r.startAt)) {
      return { key: r.no + ':up', canPress: false, title: '준비', sub: '곧 시작', hint: '부저를 누를 준비를 하세요', banner: '곧 시작! 준비하세요…', bannerClass: 'info' };
    }
    if (!r.players || !r.players[uid]) {
      return { key: r.no + ':spectate', canPress: false, title: '관전', sub: '이번 판 관전', hint: '다음 라운드부터 참가할 수 있어요', banner: '관전 중 — 다음 라운드부터 참가', bannerClass: 'info' };
    }
    if (r.busts && r.busts[uid]) {
      return { key: r.no + ':bust:' + r.busts[uid].penalty, canPress: false, title: '탈락', sub: '관전 중', hint: '패널티 ' + E.won(r.busts[uid].penalty) + '가 상금에 보태졌어요', banner: '탈락! 관전 중…', bannerClass: 'bust' };
    }
    if (r.presses && r.presses[uid]) {
      return { key: r.no + ':pressed', canPress: false, title: '눌렀어요!', sub: '판정 중…', hint: '판정을 기다리는 중이에요', banner: '판정 중…', bannerClass: 'info' };
    }
    return { key: r.no + ':ready', canPress: true, title: '부저', sub: '지금 누르기', hint: '너무 일찍 누르면 탈락! · 비밀 최소 상금은 아무도 몰라요', banner: null };
  }

  function renderPlay(room, full) {
    var r = room.round; if (!r) return;
    if (full) {
      $('bzPlayRoundNo').textContent = r.no;
      $('bzPlayCodeChip').textContent = room.code;
      S.potStr = ''; S.multStr = ''; S.elStr = ''; S.drainStr = ''; S.heat = -1; S.lastBuzzKey = ''; S.playersSig = '';
    }
    var now = roomNow(room);
    updatePot(room, now);
    updateBuzzer(room, now);
  }

  function updatePot(room, now) {
    var r = room.round; if (!r) return null;
    var elapsed = Math.max(0, now - Number(r.startAt));
    var snap = E.snapshot(r, elapsed);
    var potStr = Math.floor(snap.pot).toLocaleString('ko-KR');
    if (potStr !== S.potStr) {
      S.potStr = potStr;
      $('bzPotAmount').innerHTML = potStr + '<span class="pot-won">원</span>';
    }
    var mult = snap.mult;
    var multStr = '×' + (mult < 10 ? mult.toFixed(2) : mult.toFixed(1));
    if (multStr !== S.multStr) { S.multStr = multStr; $('bzPotMult').textContent = multStr; }
    var elStr = (elapsed / 1000).toFixed(1) + '초 경과';
    if (elStr !== S.elStr) { S.elStr = elStr; $('bzPotElapsed').textContent = elStr; }

    /* 생존 N명 · 각자 -X/초 → 상금 +Y/초 (실제 차감 중인 생존자 수 기준) */
    var active = 0;
    for (var uid in (snap.players || {})) {
      var sp = snap.players[uid];
      if (sp && sp.alive && sp.stack > 0) active++;
    }
    var actualRate = active * snap.drainPerPlayerPerSec;
    var drainStr = '생존 ' + snap.aliveCount + '명 · 각자 -' + E.num(snap.drainPerPlayerPerSec) + '원/초 → 상금 +' + E.num(actualRate) + '원/초';
    if (snap.aliveCount === 0) drainStr = '생존 0명 · 차감 없음';
    else if (active === 0) drainStr = '생존 ' + snap.aliveCount + '명 · 보유금 0원 → 추가 차감 없음';
    if (drainStr !== S.drainStr) { S.drainStr = drainStr; $('bzPotDrain').textContent = drainStr; }
    var rateEl = $('bzPotRate');
    if (rateEl) { var rt = '매초 +' + E.num(actualRate) + '원'; if (rateEl.textContent !== rt) rateEl.textContent = rt; }

    var heat = Math.max(0, Math.min(1, (mult - 1) / 9));
    if (Math.abs(heat - S.heat) > 0.003) {
      S.heat = heat;
      var sc = $('bz-scr-play');
      if (sc) {
        sc.style.setProperty('--heat', heat.toFixed(3));
        sc.style.setProperty('--pulse', (1.05 - 0.62 * heat).toFixed(2) + 's');
      }
    }
    renderPlayers(room, snap);
    return { elapsed: elapsed, pot: snap.pot, mult: mult, heat: heat, snap: snap };
  }

  function updateBuzzer(room, now) {
    var st = myPlayState(room, now);
    if (st.key === S.lastBuzzKey) return;
    S.lastBuzzKey = st.key;
    var btn = $('bzBuzzerBtn');
    if (btn) btn.disabled = !st.canPress;
    setText('bzBuzzerTitle', st.title);
    setText('bzBuzzerSub', st.sub);
    setText('bzBuzzerHint', st.hint || '');
    var ps = $('bzPlayStatus');
    if (ps) {
      if (st.banner) { ps.hidden = false; ps.className = 'play-status' + (st.bannerClass ? ' ' + st.bannerClass : ''); ps.textContent = st.banner; }
      else ps.hidden = true;
    }
  }

  function onBuzz() {
    if (S.screen !== 'play' || !S.room || !S.room.round || S.room.round.phase !== 'playing') return;
    var btn = $('bzBuzzerBtn');
    if (btn && btn.disabled) return;
    A.unlock();
    if (btn) { btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit'); }
    A.buzz();
    if (btn) btn.disabled = true;
    S.lastBuzzKey = '';
    N.press().then(function () { S.lastBuzzKey = ''; }).catch(function () { S.lastBuzzKey = ''; });
  }

  /* 매 프레임: 상금·보유금 감소·심장박동 틱 */
  function tick() {
    if (!S.open) return;
    S.raf = requestAnimationFrame(tick);
    if (S.screen === 'entry') { watchAuth(); return; }
    if (S.screen !== 'play' || !S.room || !S.room.round) return;
    var room = S.room, r = room.round;
    var now = roomNow(room);
    var info = updatePot(room, now);
    if (r.phase === 'playing' && now >= Number(r.startAt) && info) {
      var sec = Math.floor(info.elapsed / 1000);
      if (sec !== S.lastTickSec) {
        S.lastTickSec = sec;
        if (sec >= 0) A.tick(sec, info.heat);
      }
    }
    updateBuzzer(room, now);
  }

  /* 로그인 상태·통장 잔액이 바뀌면 입장 화면 갱신 */
  function watchAuth() {
    if (S.screen !== 'entry') return;
    var sig = (isLoggedIn() ? '1' : '0') + '|' + N.bankNow();
    if (sig !== S.authSig) { S.authSig = sig; renderEntry(); }
  }

  /* ================= 결과 ================= */
  function enterResult(room) {
    var r = room.round, res = r.result; if (!res) return;
    var key = room.code + ':' + r.no;
    S.resultShownKey = key;
    S.hashVerifyKey = '';
    try { $('bzResultScroll').scrollTop = 0; } catch (e) { /* ignore */ }
    $('bzResRoundNo').textContent = res.roundNo || r.no;
    $('bzResCodeChip').textContent = room.code;
    var iWon = res.winnerUid === room.myUid;
    $('bzResultHero').classList.toggle('lose', !iWon);
    $('bzResKicker').textContent = '라운드 ' + (res.roundNo || r.no) + ' 종료';
    $('bzResWinner').textContent = (res.winnerName || '우승자') + ' 우승!';
    $('bzResWinPot').textContent = '+' + E.won(res.winPot);
    var sec = (Number(res.winElapsedMs) / 1000).toFixed(2);
    $('bzResWinSub').textContent = res.autoWin
      ? sec + '초에 모두 탈락 → 최후 생존자 자동 우승'
      : sec + '초에 부저 · 비밀 최소 상금 돌파 후 첫 누름';

    var maxVal = E.gaugeScale(res.startPot, res.winPot, res.secretMin);
    var pct = function (v) { return Math.max(0, Math.min(100, (Number(v) || 0) / maxVal * 100)); };
    var winPct = pct(res.winPot), startPct = pct(res.startPot), capPct = pct(res.startPot * E.SECRET_MULT_MAX);
    $('bzMarkStart').style.left = startPct.toFixed(2) + '%';
    $('bzMarkCap').style.left = capPct.toFixed(2) + '%';
    $('bzMarkSecret').style.left = pct(res.secretMin).toFixed(2) + '%';
    $('bzMarkWin').style.left = winPct.toFixed(2) + '%';
    /* 1,000% 상한 라벨이 시작/우승 라벨과 겹치면 라벨만 숨긴다(눈금은 유지) */
    $('bzMarkCap').classList.toggle('nolabel', Math.abs(capPct - winPct) < 13 || Math.abs(capPct - startPct) < 13);
    ['bzMarkStart', 'bzMarkCap', 'bzMarkSecret', 'bzMarkWin'].forEach(function (id) { $(id).classList.remove('shown', 'pop'); });
    $('bzGaugeFill').style.width = '0%';
    $('bzGaugeSecret').textContent = '???';
    $('bzGaugeSecretMult').textContent = '×?';
    $('bzLgStart').textContent = E.won(res.startPot);
    $('bzLgSecret').textContent = '? ? ?';
    $('bzLgWin').textContent = '? ? ?';
    $('bzLgPenalty').textContent = E.won(res.penaltyTotal || 0);
    var gv = $('bzGaugeVerify'); gv.className = 'gauge-verify pending'; gv.textContent = '커밋 해시 검증 중…';
    renderResultEntries(room);
    $('bzResHashLine').textContent = '라운드 해시 ' + E.shortHash(res.hash || r.hash) + ' — 라운드 시작 때 커밋한 해시를, 종료 후 공개된 비밀 최소 상금과 솔트로 다시 계산해 대조합니다.';
    renderResultActions(room);

    var secretMult = res.secretMin / res.startPot;
    var winMult = res.winPot / res.startPot;
    function still() { return S.resultShownKey === key && S.screen === 'result'; }

    setTimeout(function () {
      if (!still()) return;
      $('bzGaugeFill').style.width = winPct.toFixed(2) + '%';
      $('bzMarkStart').classList.add('shown');
      $('bzMarkCap').classList.add('shown');
    }, 60);
    setTimeout(function () {
      if (!still()) return;
      $('bzMarkSecret').classList.add('shown', 'pop');
      $('bzGaugeSecret').textContent = E.won(res.secretMin);
      $('bzGaugeSecretMult').textContent = '×' + secretMult.toFixed(2);
      $('bzLgSecret').textContent = E.won(res.secretMin) + ' (×' + secretMult.toFixed(2) + ')';
      if (S.resultSoundPlayedKey !== key) A.reveal();
    }, 520);

    var t0 = 0, dur = 1000, target = res.winPot;
    function step(ts) {
      if (!still()) return;
      if (!t0) t0 = ts + 110;
      var p = Math.max(0, Math.min(1, (ts - t0) / dur));
      var eased = 1 - Math.pow(1 - p, 3);
      var v = target * eased;
      $('bzLgWin').textContent = E.won(v) + ' (×' + (winMult * eased).toFixed(2) + ')';
      if (p < 1) requestAnimationFrame(step);
      else {
        $('bzLgWin').textContent = E.won(target) + ' (×' + winMult.toFixed(2) + ')';
        $('bzMarkWin').classList.add('shown');
      }
    }
    requestAnimationFrame(step);
    verifyHash(room);
  }

  function verifyHash(room) {
    var r = room.round, res = r.result;
    var key = room.code + ':' + r.no;
    if (S.hashVerifyKey === key) return;
    S.hashVerifyKey = key;
    var gv = $('bzGaugeVerify');
    E.verifyReveal(room.code, res.roundNo || r.no, res.secretMin, res.salt, res.hash || r.hash).then(function (v) {
      if (!S.room || !S.room.round || S.resultShownKey !== key) return;
      if (v.ok) {
        gv.className = 'gauge-verify';
        gv.textContent = '커밋 해시 검증 ✓ 일치 — 라운드 시작 때 커밋한 해시와 공개된 비밀 최소 상금이 정확히 일치합니다. (' + E.shortHash(res.hash || r.hash) + ')';
      } else {
        gv.className = 'gauge-verify bad';
        gv.textContent = '해시 불일치 — 비밀 최소 상금이 조작됐을 수 있어요. (' + E.shortHash(v.hash) + ')';
      }
    });
  }

  function renderResultEntries(room) {
    var r = room.round, res = r.result, me = room.myUid;
    var list = (res.entries || []).slice();
    $('bzResEntries').innerHTML = list.map(function (e) {
      var cls, tag, detail, amt, amtCls;
      var sec = e.elapsedMs != null ? (Number(e.elapsedMs) / 1000).toFixed(2) + '초' : '';
      var parts = [];
      parts.push('<span class="e-part minus">베팅 -' + E.won(e.entry) + '</span>');
      if (Number(e.drained) > 0) parts.push('<span class="e-part minus">시간 차감 -' + E.won(e.drained) + '</span>');
      if (Number(e.penalty) > 0) parts.push('<span class="e-part minus">패널티 -' + E.won(e.penalty) + ' (10%)</span>');
      if (Number(e.awarded) > 0) parts.push('<span class="e-part plus">우승 수령 +' + E.won(e.awarded) + '</span>');
      var delta = Number(e.delta) || 0;
      if (e.outcome === 'winner' || e.outcome === 'auto-winner') {
        cls = 'winner'; tag = '우승';
        detail = e.outcome === 'auto-winner'
          ? '최후 생존자 자동 우승 · ' + sec + '에 마지막 탈락'
          : sec + '에 부저 · 비밀 최소 상금 ' + E.won(res.secretMin) + ' 돌파 후 첫 누름';
        amt = '+' + E.won(res.winPot); amtCls = 'plus';
      } else if (e.outcome === 'bust') {
        cls = 'bust'; tag = '탈락';
        detail = sec + '에 조기 부저 · 실시간 보유금 ' + E.won(e.stackBefore - e.entry - e.drained) + '의 10% 패널티 → 상금에 추가';
        amt = '-' + E.won(-delta); amtCls = 'minus';
      } else {
        cls = 'lost'; tag = '생존';
        detail = '부저를 누르지 못함 · 베팅·시간 차감만';
        amt = '-' + E.won(-delta); amtCls = 'minus';
      }
      return '<div class="entry ' + cls + (e.uid === me ? ' me' : '') + '">' +
        '<span class="e-av">' + avatarFor(room, e.uid) + '</span>' +
        '<div class="e-main"><div class="e-name">' + esc(e.name || '플레이어') +
        ' <em class="e-tag">' + tag + '</em>' + (e.uid === me ? ' <em class="e-tag" style="background:rgba(255,255,255,.16);color:#fff">나</em>' : '') +
        '</div><div class="e-detail">' + detail + '</div>' +
        '<div class="e-parts">' + parts.join('') + '</div>' +
        '<div class="e-stackline">보유금 <b>' + E.won(e.stackBefore) + '</b> → <b>' + E.won(e.stackAfter) + '</b> · 순증감 <b class="' + (delta >= 0 ? 'up' : 'down') + '">' + (delta >= 0 ? '+' : '') + E.won(delta) + '</b></div>' +
        '</div>' +
        '<div class="e-amt ' + amtCls + '">' + amt + '</div></div>';
    }).join('');
  }

  function renderResultActions(room) {
    var r = room.round, res = r.result, me = room.myUid;
    var isHost = !!room.isHost;
    var nextBtn = $('bzBtnNextRound'), toLobby = $('bzBtnToLobby'), leave = $('bzBtnResultLeave');
    var wait = $('bzResWait'), bankLine = $('bzResBank');
    var pend = N.pendingSettlement(r);
    var mySettled = N.hasLocalSettled(room.code, r.no) || (room.players[me] && room.players[me].settledRounds && room.players[me].settledRounds[String(r.no)] != null);
    nextBtn.hidden = !isHost;
    nextBtn.disabled = !isHost || (pend && pend.length > 0);
    setLabel(nextBtn, 'i-play', (pend && pend.length > 0) ? '정산 중…' : '다음 라운드');
    toLobby.hidden = !isHost;
    setLabel(toLobby, 'i-home', '대기실로');
    leave.hidden = false;
    setLabel(leave, 'i-arrow-left', isHost ? '방 나가기' : '방 나가기 (통장 반환)');
    if (!isHost) {
      wait.hidden = false; wait.textContent = '방장이 다음 라운드를 시작하기를 기다리는 중…';
    } else { wait.hidden = true; wait.textContent = ''; }

    var mine = null, list = res.entries || [];
    for (var i = 0; i < list.length; i++) if (list[i].uid === me) { mine = list[i]; break; }
    if (bankLine) {
      if (mine) {
        var st = S.settleInfo && S.settleInfo.roundNo === r.no ? S.settleInfo : null;
        var after = st && st.stack != null ? st.stack : (room.players[me] ? Math.floor(Number(room.players[me].stack) || 0) : null);
        bankLine.hidden = false;
        bankLine.textContent = '내 몫 정산 ' + (mine.delta >= 0 ? '+' : '') + E.won(mine.delta) +
          (after != null ? ' · 부저 보유금 ' + E.won(after) : '') +
          (mySettled ? ' ✓ 반영됨' : ' · 반영 중…') +
          ' — 방을 나가면 남은 보유금 전액이 통장으로 돌아갑니다.';
      } else {
        bankLine.hidden = false;
        bankLine.textContent = '이번 라운드는 관전했어요 — 보유금은 그대로예요. 방을 나가면 통장으로 돌아갑니다.';
      }
    }
  }

  function refreshResult(room) {
    var r = room.round; if (!r || !r.result) return;
    var key = room.code + ':' + r.no;
    if (key !== S.resultShownKey) { enterResult(room); return; }
    renderResultActions(room);
  }

  /* ================= 나가기 ================= */
  function leaveToEntry(msg) {
    A.tap();
    if (S.room) {
      S.room = null;
      enterScreen('entry');
      showBusy('보유금을 통장으로 돌려보내는 중…');
      N.leaveRoom().then(function (res) {
        hideBusy();
        if (res && res.stack > 0) toast('남은 보유금 ' + E.won(res.stack) + '을(를) 통장으로 돌려받았어요.');
        else toast(msg || '방에서 나왔어요.');
        renderEntry();
      }).catch(function () { hideBusy(); renderEntry(); });
    } else {
      close();
    }
  }
  function onBackEntry() {
    A.tap();
    if (S.room) { leaveToEntry(); return; }
    close();
  }

  /* ================= 토스트 · 로딩 · 효과음 ================= */
  function toast(msg, opts) {
    opts = opts || {};
    var t = $('bzToast'), msgEl = $('bzToastMsg'), act = $('bzToastAct');
    if (!t || !msgEl) return;
    msgEl.textContent = msg;
    if (opts.action) {
      act.hidden = false; act.textContent = opts.action;
      act.onclick = function () { hideToast(); if (opts.onAction) opts.onAction(); };
    } else { act.hidden = true; act.onclick = null; }
    t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(hideToast, opts.ms || (opts.action ? 12000 : 4200));
  }
  function hideToast() { var t = $('bzToast'); if (t) t.hidden = true; clearTimeout(S.toastTimer); }
  function showBusy(msg) { var m = $('bzBusyMsg'); if (m) m.textContent = msg || '연결 중…'; var b = $('bzBusy'); if (b) b.hidden = false; }
  function hideBusy() { var b = $('bzBusy'); if (b) b.hidden = true; }
  function updateSoundIcons() {
    var list = document.querySelectorAll('#bzOverlay .sound-toggle');
    for (var i = 0; i < list.length; i++) {
      list[i].classList.toggle('is-muted', !!A.muted);
      list[i].setAttribute('aria-label', A.muted ? '효과음 켜기' : '효과음 끄기');
    }
  }
  function toggleSound() { A.setMuted(!A.muted); updateSoundIcons(); if (!A.muted) A.tap(); }

  /* ================= 초기화 ================= */
  function bind() {
    var sounds = document.querySelectorAll('#bzOverlay .sound-toggle');
    for (var i = 0; i < sounds.length; i++) sounds[i].addEventListener('click', toggleSound);
    $('bzBtnClose').addEventListener('click', onBackEntry);
    $('bzBtnLogin').addEventListener('click', openLogin);
    $('bzBtnCreate').addEventListener('click', onCreate);
    $('bzBtnJoin').addEventListener('click', onJoin);
    $('bzCodeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') onJoin(); });
    $('bzCodeInput').addEventListener('input', function () { this.value = E.normalizeCode(this.value); });
    $('bzBuyIn').addEventListener('input', function () {
      var v = digits(this.value); if (v !== this.value) this.value = v;
      renderBuyInPreview();
    });
    $('bzBuyIn').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { if (E.normalizeCode($('bzCodeInput').value).length >= 4) onJoin(); else onCreate(); }
    });
    var quick = $('bzQuickRow');
    if (quick) quick.addEventListener('click', function (e) {
      var b = e.target.closest('[data-bz-quick]'); if (!b) return;
      A.tap(); onQuick(Number(b.getAttribute('data-bz-quick')));
    });
    $('bzBtnCopyLink').addEventListener('click', copyInvite);
    $('bzBtnAddStack').addEventListener('click', onAddStack);
    $('bzAddInput').addEventListener('input', function () { var v = digits(this.value); if (v !== this.value) this.value = v; });
    $('bzBtnStartRound').addEventListener('click', onStartRound);
    $('bzBtnLobbyLeave').addEventListener('click', onBackEntry);
    $('bzBtnLeaveRoom').addEventListener('click', function () { leaveToEntry(); });
    $('bzBtnPlayLeave').addEventListener('click', onBackEntry);
    $('bzBtnResLeave').addEventListener('click', onBackEntry);
    $('bzBtnResultLeave').addEventListener('click', function () { leaveToEntry(); });
    $('bzBtnNextRound').addEventListener('click', onNextRound);
    $('bzBtnToLobby').addEventListener('click', function () {
      if (!S.room) return;
      var pend = N.pendingSettlement(S.room.round);
      if (pend && pend.length) { toast('참가자 정산을 기다리는 중이에요. 잠깐 뒤 다시 눌러 주세요.'); return; }
      N.returnToLobby();
    });
    $('bzBuzzerBtn').addEventListener('click', onBuzz);
    $('bzToastClose').addEventListener('click', hideToast);
    var homeBtn = $('homeBuzzer');
    if (homeBtn) homeBtn.addEventListener('click', function () { open(); });
    document.addEventListener('pointerdown', function once() { A.unlock(); document.removeEventListener('pointerdown', once); }, { passive: true });
  }

  function init() {
    if (!$('bzOverlay')) return;
    bind();
    N.onRoom = handleRoom;
    N.onError = onOnlineError;
    N.onToast = function (m) { if (S.open) toast(m); else toast(m); };
    N.onSettled = function (info) {
      S.settleInfo = info;
      if (S.room && S.room.round && S.room.round.result) renderResultActions(S.room);
      if (S.room && S.room.meta && S.room.meta.status === 'lobby') renderLobby();
      renderEntry();
    };
    if (N.init) N.init();
    A.unlock = A.unlock || function () { };
    updateSoundIcons();

    /* ?buzzer=CODE 초대 링크 */
    var m = /[?&]buzzer=([A-Za-z0-9]+)/.exec(location.search);
    if (m) {
      var code = E.normalizeCode(m[1]);
      setTimeout(function () {
        open();
        var ci = $('bzCodeInput'); if (ci) ci.value = code;
        if (!isLoggedIn()) {
          $('bzLoginNote').hidden = false;
          toast('초대 링크로 들어왔어요. 온라인 부저 잭팟은 홀덤 로그인 후 이용할 수 있어요', { action: '홀덤 로그인', onAction: openLogin, ms: 12000 });
        } else {
          toast('초대 링크로 들어왔어요. 들고 들어갈 금액을 정하고 「코드로 입장」을 눌러 주세요.');
        }
      }, 700);
    }
  }

  window.BuzzerUI = {
    open: open, close: close, state: S, screen: function () { return S.screen; }, room: function () { return S.room; },
    toast: toast, leaveToEntry: leaveToEntry, renderEntry: renderEntry
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
