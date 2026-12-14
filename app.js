/* 텍사스 홀덤 — UI/흐름 제어 */
(function () {
  'use strict';
  var H = window.Holdem;
  var $ = function (id) { return document.getElementById(id); };
  var money = function (n) { return (n || 0).toLocaleString('ko-KR'); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms / (S.speed || 1))); }); };

  function mySeatIdx() { return (typeof S.mySeat === 'number' && S.mySeat >= 0) ? S.mySeat : 0; }
  function mySeatObj() { return S.table ? S.table.seats[mySeatIdx()] : null; }
  function isMyTurn() { return !!(S.table && S.table.toAct === mySeatIdx() && S.table.phase !== 'showdown' && S.table.phase !== 'handover'); }

  var S = {
    table: null,
    mySeat: 0,
    count: 6, stack: 2000, sb: 10, bb: 20,
    helperOn: true,
    speed: 1,
    guideStep: 0,
    raiseValue: 0,
    seatEls: [],
    eqCache: { sig: '', eq: null, best: null },
    lastBoardSig: '',
    loopToken: 0,
    inHand: false,
    pendingStart: false
  };

  /* ---------------- 설정 저장 ---------------- */
  function loadSettings() {
    try {
      var raw = localStorage.getItem('holdem_settings');
      if (raw) {
        var o = JSON.parse(raw);
        if (o.count) S.count = o.count;
        if (o.stack) S.stack = o.stack;
        if (o.sb) { S.sb = o.sb; S.bb = o.sb * 2; }
        if (typeof o.helperOn === 'boolean') S.helperOn = o.helperOn;
      }
    } catch (e) { /* ignore */ }
  }
  function saveSettings() {
    try {
      localStorage.setItem('holdem_settings', JSON.stringify({ count: S.count, stack: S.stack, sb: S.sb, helperOn: S.helperOn }));
    } catch (e) { /* ignore */ }
  }

  /* ---------------- 카드/좌석 DOM ---------------- */
  function cardEl(card, opts) {
    opts = opts || {};
    var el = document.createElement('div');
    el.className = 'card';
    if (opts.placeholder) { el.classList.add('placeholder'); return el; }
    if (opts.faceDown) { el.classList.add('back'); el.dataset.sig = 'back'; return el; }
    el.classList.add(card.s === 'h' || card.s === 'd' ? 'red' : 'black');
    var r = document.createElement('span'); r.className = 'r'; r.textContent = H.rankLabel(card.r);
    var s = document.createElement('span'); s.className = 's'; s.textContent = H.SUIT_SYMBOL[card.s];
    el.appendChild(r); el.appendChild(s);
    el.dataset.card = H.cardId(card);
    if (opts.hl) el.classList.add('hl');
    if (opts.pop) el.classList.add('pop');
    return el;
  }

  function buildSeats() {
    var wrap = $('seats');
    wrap.innerHTML = '';
    S.seatEls = [];
    var st = S.table;
    st.seats.forEach(function (seat, i) {
      var el = document.createElement('div');
      el.className = 'seat' + (i === mySeatIdx() ? ' me' : '');
      el.dataset.i = i;

      var badge = document.createElement('div'); badge.className = 'badge';
      var dealer = document.createElement('div'); dealer.className = 'dealer'; dealer.textContent = 'D';
      var hole = document.createElement('div'); hole.className = 'hole';
      var plate = document.createElement('div'); plate.className = 'plate';
      var av = document.createElement('div'); av.className = 'avatar'; av.textContent = seat.isHuman ? '나' : seat.name.slice(0, 1);
      var meta = document.createElement('div'); meta.className = 'meta';
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = seat.name;
      var ch = document.createElement('div'); ch.className = 'ch'; ch.textContent = money(seat.chips);
      meta.appendChild(nm); meta.appendChild(ch);
      plate.appendChild(av); plate.appendChild(meta);
      var bet = document.createElement('div'); bet.className = 'bet';
      var win = document.createElement('div'); win.className = 'win';

      el.appendChild(badge); el.appendChild(dealer); el.appendChild(hole);
      el.appendChild(plate); el.appendChild(bet); el.appendChild(win);
      wrap.appendChild(el);
      S.seatEls.push({ el: el, hole: hole, ch: ch, badge: badge, bet: bet, win: win, plate: plate });
    });
    positionSeats();
  }

  function positionSeats() {
    var wrap = $('tableWrap');
    var W = wrap.clientWidth, Hh = wrap.clientHeight;
    if (!W || !Hh || !S.seatEls.length) return;
    var maxW = 0, maxH = 0;
    S.seatEls.forEach(function (s) {
      maxW = Math.max(maxW, s.el.offsetWidth);
      maxH = Math.max(maxH, s.el.offsetHeight);
    });
    var n = S.seatEls.length;
    var padX = 2, padY = 12;
    var RX = Math.max(18, 50 - ((maxW / 2 + padX) / W) * 100);
    var RY = Math.max(16, 50 - ((maxH / 2 + padY) / Hh) * 100);
    var rot = mySeatIdx() || 0;   // 내 자리가 항상 아래쪽에 오도록 회전
    S.seatEls.forEach(function (s, i) {
      var theta = (90 + ((i - rot) * (360 / n))) * Math.PI / 180;
      var x = 50 + RX * Math.cos(theta);
      var y = 50 + RY * Math.sin(theta);
      s.el.style.left = x.toFixed(2) + '%';
      s.el.style.top = y.toFixed(2) + '%';
    });
    S.layout = { RX: RX, RY: RY, maxW: maxW, maxH: maxH, W: W, H: Hh };
  }

  /* ---------------- 렌더 ---------------- */
  function bestFive() {
    var st = S.table;
    var mine = st && st.seats[mySeatIdx()];
    if (!st || !mine || !mine.cards.length || st.community.length < 3 || mine.folded) return null;
    var h = H.evaluate7(mine.cards.concat(st.community));
    var set = {};
    if (h.cat >= 1) h.best.forEach(function (c) { set[H.cardId(c)] = true; });
    return { hand: h, set: set };
  }

  function render() {
    var st = S.table;
    if (!st) return;
    if (S.posMySeat !== mySeatIdx() || S.posCount !== st.seats.length) {
      S.posMySeat = mySeatIdx();
      S.posCount = st.seats.length;
      positionSeats();
    }
    var best = bestFive();

    // 내 칩
    $('myChips').innerHTML = '<span>내 칩</span><b>' + money(st.seats[mySeatIdx()].chips) + '</b>';

    // 팟/보드
    $('potVal').textContent = money(H.potOf(st));
    var phaseNames = { idle: '대기', preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버', showdown: '쇼다운', handover: '핸드 종료' };
    $('phaseLine').textContent = phaseNames[st.phase] || '';

    var comm = $('community');
    var boardSig = st.community.map(H.cardId).join('') + '|' + st.handNo;
    if (comm.dataset.sig !== boardSig) {
      var prevBoard = S.lastBoardSig;
      comm.innerHTML = '';
      for (var k = 0; k < 5; k++) {
        var c = st.community[k];
        if (c) {
          var isNew = prevBoard !== undefined && st.community.length > prevBoard.split('|').length - 1 && false;
          comm.appendChild(cardEl(c, { hl: !!(best && best.set[H.cardId(c)]), pop: k >= (S.prevCount || 0) }));
        } else {
          comm.appendChild(cardEl(null, { placeholder: true }));
        }
      }
      comm.dataset.sig = boardSig;
      S.prevCount = st.community.length;
      S.lastBoardSig = boardSig;
    } else {
      // 하이라이트만 갱신
      Array.prototype.forEach.call(comm.children, function (el, idx) {
        var c = st.community[idx];
        if (!c) return;
        el.classList.toggle('hl', !!(best && best.set[H.cardId(c)]));
      });
    }

    // 좌석
    st.seats.forEach(function (seat, i) {
      var ref = S.seatEls[i];
      if (!ref) return;
      var isTurn = st.toAct === i && st.phase !== 'showdown' && st.phase !== 'handover';
      ref.el.classList.toggle('active', isTurn);
      ref.el.classList.toggle('folded', !!seat.folded);
      ref.el.classList.toggle('winner', seat.winAmount > 0);
      ref.el.classList.toggle('is-dealer', st.button === i && st.handNo > 0);
      ref.ch.textContent = money(seat.chips);

      var showFace = i === mySeatIdx() || seat.revealed;
      var holeSig = st.handNo + '|' + seat.cards.map(function (c) { return showFace ? H.cardId(c) : 'x'; }).join('') + '|' + (showFace ? 'f' : 'b') + '|' + (best && i === mySeatIdx() ? best.hand.cat : '');
      if (ref.hole.dataset.sig !== holeSig) {
        ref.hole.innerHTML = '';
        seat.cards.forEach(function (c) {
          var hl = i === mySeatIdx() && best && best.set[H.cardId(c)];
          ref.hole.appendChild(cardEl(c, { faceDown: !showFace, hl: hl }));
        });
        if (!seat.cards.length) {
          ref.hole.style.visibility = 'hidden';
        } else {
          ref.hole.style.visibility = 'visible';
        }
        ref.hole.dataset.sig = holeSig;
      }
      var badgeMap = { fold: '폴드', check: '체크', call: '콜', bet: '벳', raise: '레이즈', allin: '올인' };
      var btxt = badgeMap[seat.lastAction] || '';
      ref.badge.textContent = btxt;
      ref.badge.classList.toggle('show', !!btxt && !seat.folded && !(st.phase === 'showdown' || st.phase === 'handover'));
      ref.bet.textContent = '🪙 ' + money(seat.bet);
      ref.el.classList.toggle('has-bet', seat.bet > 0);
      ref.win.textContent = '+' + money(seat.winAmount);
      ref.win.classList.toggle('show', seat.winAmount > 0);
    });

    renderActions();
    updateHelper(best);
  }

  /* ---------------- 도우미 ---------------- */
  function updateHelper(best) {
    var st = S.table;
    var me = st.seats[mySeatIdx()];
    var handEl = $('helperHand'), hintEl = $('helperHint'), bar = $('strengthBar'), val = $('strengthVal');
    if (!st.handNo || !me.cards.length) {
      handEl.textContent = '—'; hintEl.textContent = '게임을 시작하면 내 족보와 추천 액션을 알려드려요.';
      bar.style.width = '0%'; val.textContent = '—';
      return;
    }
    if (best) handEl.textContent = H.describe(best.hand);
    else handEl.textContent = me.cards.map(function (c) { return H.rankLabel(c.r) + H.SUIT_SYMBOL[c.s]; }).join(' ') + ' (프리플랍)';

    var liveOpp = st.seats.filter(function (s) { return s.i !== mySeatIdx() && !s.folded; }).length;
    var sig = [st.handNo, st.community.map(H.cardId).join(''), st.seats.map(function (s) { return s.folded ? 1 : 0; }).join(''), me.cards.map(H.cardId).join('')].join('|');
    var eq = 0.5;
    if (!me.folded && (st.phase === 'preflop' || st.phase === 'flop' || st.phase === 'turn' || st.phase === 'river')) {
      if (S.eqCache.sig !== sig) {
        eq = H.equity(me.cards, st.community, Math.min(4, Math.max(1, liveOpp)), 110);
        S.eqCache = { sig: sig, eq: eq };
      } else eq = S.eqCache.eq;
    } else if (st.phase === 'showdown' && me.hand) {
      eq = null;
    } else {
      eq = null;
    }

    if (eq === null) {
      bar.style.width = '0%'; val.textContent = '—';
    } else {
      bar.style.width = Math.round(eq * 100) + '%';
      val.textContent = Math.round(eq * 100) + '%';
    }

    var la = st.toAct === mySeatIdx() ? H.legal(st, mySeatIdx()) : null;
    var pot = H.potOf(st);
    var myTurn = st.toAct === mySeatIdx() && st.phase !== 'showdown' && st.phase !== 'handover';
    var hint;
    if (me.folded) hint = '이번 핸드는 폴드했어요. 다음 핸드를 기다려 보세요.';
    else if (myTurn && la) {
      var callTxt = la.toCall > 0 ? '콜 ' + money(la.toCall) + ' 필요' : '체크 가능';
      if (eq > 0.72) hint = callTxt + ' · 강한 패예요. 레이즈로 팟을 키워볼까요?';
      else if (eq > 0.55) hint = callTxt + ' · 괜찮은 패예요. 콜이나 작은 레이즈가 무난해요.';
      else if (eq > 0.4) hint = callTxt + ' · 애매한 패예요. 큰 금액이면 폴드도 괜찮아요.';
      else hint = callTxt + ' · 약한 패예요. 체크로 넘기거나 폴드하세요.';
    } else {
      hint = '팟 ' + money(pot) + ' · ' + (st.phase === 'showdown' ? '쇼다운 결과를 확인하세요.' : '상대 차례를 기다리는 중이에요.');
    }
    hintEl.textContent = hint;
  }

  /* ---------------- 액션 영역 ---------------- */
  function renderActions() {
    var st = S.table;
    var me = st.seats[mySeatIdx()];
    var myTurn = st.toAct === mySeatIdx() && st.phase !== 'showdown' && st.phase !== 'handover';
    var bFold = $('btnFold'), bCall = $('btnCall'), bRaise = $('btnRaise'), box = $('raiseBox');
    if (!myTurn) {
      [bFold, bCall, bRaise].forEach(function (b) { b.disabled = true; });
      bCall.classList.remove('check');
      bCall.textContent = '체크 / 콜';
      bRaise.textContent = '레이즈';
      box.classList.add('off');
      return;
    }
    var la = H.legal(st, mySeatIdx());
    bFold.disabled = false;
    bCall.disabled = false;
    bRaise.disabled = !la.canRaise;
    box.classList.remove('off');
    if (la.toCall <= 0) { bCall.textContent = '체크'; bCall.classList.add('check'); }
    else { bCall.textContent = (la.allInCall ? '올인 콜 ' : '콜 ') + money(la.toCall); bCall.classList.remove('check'); }

    var slider = $('raiseSlider');
    var turnKey = st.handNo + '|' + st.phase + '|' + st.currentBet + '|' + st.toAct;
    if (S.turnKey !== turnKey) { S.turnKey = turnKey; S.raiseValue = 0; }
    slider.min = String(la.minTo);
    slider.max = String(la.maxTo);
    slider.step = String(Math.max(1, Math.min(st.bb, Math.max(1, la.maxTo - la.minTo))));
    if (S.raiseValue < la.minTo || S.raiseValue > la.maxTo) S.raiseValue = la.minTo;
    slider.value = String(S.raiseValue);
    var label = (st.currentBet === 0 ? '벳 ' : '레이즈 ') + money(S.raiseValue);
    $('raiseAmt').textContent = money(S.raiseValue);
    bRaise.textContent = la.canRaise ? label : '레이즈 불가';

    // 퀵버튼 비활성 표시
    Array.prototype.forEach.call($('raiseBox').querySelectorAll('[data-q]'), function (b) {
      b.disabled = !la.canRaise;
      b.style.opacity = la.canRaise ? '1' : '.5';
    });
  }

  function computeQuick(kind) {
    var st = S.table, la = H.legal(st, mySeatIdx());
    var pot = H.potOf(st);
    var target = la.minTo;
    if (kind === 'min') target = la.minTo;
    else if (kind === 'half') target = st.currentBet + Math.round((pot + la.toCall) * 0.5);
    else if (kind === 'pot') target = st.currentBet + Math.round(pot + la.toCall);
    else if (kind === 'allin') target = la.maxTo;
    target = Math.max(la.minTo, Math.min(la.maxTo, Math.round(target / st.bb) * st.bb));
    S.raiseValue = target;
    renderActions();
  }

  /* ---------------- 게임 흐름 ---------------- */
  function startGame() {
    S.mode = 'single';
    S.mySeat = 0;
    S.actionHandler = null;
    S.table = H.createTable({ playerCount: S.count, stack: S.stack, sb: S.sb, bb: S.bb });
    S.table.button = S.count - 1;
    S.eqCache = { sig: '', eq: null, best: null };
    S.prevCount = 0;
    S.raiseValue = 0;
    S.inHand = false;
    buildSeats();
    render();
    closeModal('settingsModal');
    closeModal('guideModal');
    newHand();
  }

  function newHand() {
    var st = S.table;
    // 칩이 없는 AI 는 자동 리바이
    st.seats.forEach(function (s) {
      if (!s.isHuman && s.chips <= 0) s.chips = S.stack;
    });
    if (st.seats[mySeatIdx()].chips <= 0) { openRefill(); return; }
    H.newHand(st);
    S.inHand = true;
    S.prevCount = 0;
    S.raiseValue = 0;
    render();
    runLoop();
  }

  function onHandEnd() {
    var st = S.table;
    S.inHand = false;
    render();
    var res = st.results;
    if (res) showResult(res);
    if (st.seats[mySeatIdx()].chips <= 0) {
      sleep(600).then(function () { openRefill(); });
    }
  }

  function showResult(res) {
    var st = S.table;
    $('resultTitle').textContent = res.reason === 'fold' ? '모두 폴드!' : '쇼다운';
    var body = $('resultBody');
    body.innerHTML = '';
    if (st.community.length) {
      var bd = document.createElement('div'); bd.className = 'res-board';
      st.community.forEach(function (c) { bd.appendChild(cardEl(c)); });
      body.appendChild(bd);
    }
    var potInfo = document.createElement('div'); potInfo.className = 'res-pot';
    var potCount = res.pots.length;
    potInfo.textContent = potCount > 1 ? '메인팟 + 사이드팟 ' + potCount + '개' : '팟 ' + money(res.pots[0] ? res.pots[0].amount : 0);
    body.appendChild(potInfo);

    res.pots.forEach(function (pot, idx) {
      if (res.pots.length > 1) {
        var ph = document.createElement('div'); ph.className = 'res-pot';
        ph.textContent = (idx === 0 ? '메인팟' : '사이드팟 ' + idx) + ' · ' + money(pot.amount);
        body.appendChild(ph);
      }
      pot.winners.forEach(function (w) {
        var line = document.createElement('div');
        line.className = 'res-line win' + (w.i === mySeatIdx() ? ' me' : '');
        var nm = document.createElement('span'); nm.className = 'res-name';
        nm.textContent = (w.i === mySeatIdx() ? '나' : st.seats[w.i].name);
        var hd = document.createElement('span'); hd.className = 'res-hand';
        hd.textContent = w.hand || (res.reason === 'fold' ? '상대 폴드' : '');
        var am = document.createElement('span'); am.className = 'res-amt'; am.textContent = '+' + money(w.amount);
        line.appendChild(nm); line.appendChild(hd); line.appendChild(am);
        body.appendChild(line);
      });
    });

    var myLine = document.createElement('div'); myLine.className = 'res-myhand';
    var me = st.seats[mySeatIdx()];
    if (me.folded) myLine.innerHTML = '이번 핸드는 <b>폴드</b>했어요.';
    else if (me.hand || me.handName) myLine.innerHTML = '내 패: <b>' + (me.hand ? H.describe(me.hand) : me.handName) + '</b>';
    else myLine.innerHTML = '다음 핸드도 화이팅!';
    body.appendChild(myLine);

    // 남은 참가자들의 패 (쇼다운일 때)
    if (res.reason === 'showdown') {
      var others = st.seats.filter(function (s) { return !s.folded && s.i !== mySeatIdx() && (s.hand || s.handName); });
      var winSet = {};
      res.winners.forEach(function (w) { winSet[w.i] = true; });
      others = others.filter(function (s) { return !winSet[s.i]; });
      if (others.length) {
        var head = document.createElement('div'); head.className = 'res-pot';
        head.textContent = '다른 참가자';
        body.appendChild(head);
        others.forEach(function (s) {
          var row = document.createElement('div'); row.className = 'res-live';
          row.innerHTML = '<b>' + s.name + '</b><span>' + (s.hand ? H.describe(s.hand) : s.handName) + '</span>';
          body.appendChild(row);
        });
      }
    }

    openModal('resultModal');
  }

  async function runLoop() {
    var token = ++S.loopToken;
    var st = S.table;
    var guard = 0;
    while (true) {
      if (token !== S.loopToken) return;
      if (!st || st.phase === 'showdown' || st.phase === 'handover') { onHandEnd(); return; }
      if (++guard > 500) return;
      if (st.toAct === null) {
        var evs = H.settle(st);
        if (evs.length) { render(); await animateEvents(evs); }
        if (st.phase === 'showdown' || st.phase === 'handover') { onHandEnd(); return; }
        if (st.toAct === null) { await sleep(650); continue; }
        continue;
      }
      if (st.toAct === mySeatIdx()) { render(); return; } // 내 차례 → 입력 대기
      // AI 차례
      var i = st.toAct;
      render();
      await sleep(520 + Math.random() * 700);
      if (token !== S.loopToken) return;
      var act = H.aiDecide(st, i);
      var events = [];
      try { events = H.applyAction(st, i, act); }
      catch (e) {
        console.warn('AI action fallback', e);
        try { events = H.applyAction(st, i, H.legal(st, i).canCheck ? { type: 'check' } : { type: 'fold' }); } catch (e2) { return; }
      }
      render();
      await sleep(250);
    }
  }

  async function humanAct(action) {
    var st = S.table;
    if (!st || st.toAct !== mySeatIdx()) return;
    if (S.actionHandler) { S.actionHandler(action); S.raiseValue = 0; return; }
    var events = [];
    try { events = H.applyAction(st, mySeatIdx(), action); }
    catch (e) { console.warn(e); toast('지금은 그 행동을 할 수 없어요.'); return; }
    S.raiseValue = 0;
    render();
    await sleep(320);
    runLoop();
  }

  async function animateEvents(events) {
    for (var k = 0; k < events.length; k++) {
      var ev = events[k];
      if (ev.t === 'street') {
        render();
        var label = { flop: '플랍 — 3장 공개', turn: '턴', river: '리버' }[ev.name] || '';
        showNote(label);
        await sleep(620);
        hideNote();
      } else if (ev.t === 'action') {
        render();
        await sleep(160);
      }
    }
  }

  function showNote(text) {
    var el = $('tableNote');
    el.textContent = text; el.classList.add('show');
    clearTimeout(S.noteTimer);
    S.noteTimer = setTimeout(hideNote, 1400);
  }
  function hideNote() { $('tableNote').classList.remove('show'); }

  var toastTimer;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------------- 모달 ---------------- */
  function openModal(id) { var m = $(id); if (m) m.hidden = false; }
  function closeModal(id) { var m = $(id); if (m) m.hidden = true; }

  function syncSegs() {
    Array.prototype.forEach.call($('countSeg').children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.n) === S.count);
    });
    Array.prototype.forEach.call($('stackSeg').children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.v) === S.stack);
    });
    Array.prototype.forEach.call($('blindSeg').children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.v) === S.sb);
    });
  }

  function openSettings(title) {
    $('settingsTitle').textContent = title || '게임 설정';
    syncSegs();
    openModal('settingsModal');
  }

  function setMode(m) {
    Array.prototype.forEach.call($('modeSeg').children, function (b) {
      var on = b.dataset.mode === m;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    S.mode = m;
    if (m === 'online') {
      if (window.Online) window.Online.enter();
      else toast('온라인 기능을 불러오지 못했어요.');
    } else if (window.Online) {
      window.Online.exitToSingle();
    }
  }

  function openRefill() {
    openModal('refillModal');
  }

  /* ---------------- 튜토리얼 ---------------- */
  function mc(txt, cls) { return '<span class="mc ' + (cls || '') + '">' + txt + '</span>'; }
  function mcCard(rank, suit) {
    var red = suit === '♥' || suit === '♦';
    return '<span class="mc' + (red ? ' red' : '') + '">' + rank + '<small>' + suit + '</small></span>';
  }

  var SLIDES = [
    {
      title: '① 홀덤은 7장 중 최고 5장 싸움',
      html: function () {
        return '<p>모두 <b>2장</b>씩 나눠 받고, 가운데에 <b>5장</b>이 차례로 깔려요. 내 2장 + 가운데 5장, 총 7장에서 <b>가장 센 5장 조합</b>을 만들면 팟을 가져갑니다.</p>' +
          '<div class="demo"><div class="demo-cap">내 카드 2장 + 보드 5장</div>' +
          '<div class="demo-row">' + mcCard('A', '♠') + mcCard('K', '♠') + '<span class="arrow">+</span>' + mcCard('Q', '♠') + mcCard('J', '♠') + mcCard('10', '♠') + mcCard('2', '♦') + mcCard('3', '♣') + '</div>' +
          '<div class="demo-cap">→ 골드 테두리 5장이 내 최고 조합: <b style="color:#efcb83">로열 스트레이트 플러시</b></div></div>' +
          '<p style="color:#93a89c">실제 돈은 쓰지 않아요. 전부 가상 칩으로만 놀고, 칩이 0이 되면 무료로 다시 받을 수 있어요.</p>';
      }
    },
    {
      title: '② 베팅은 4번, 카드는 이렇게 깔려요',
      html: function () {
        return '<p>카드는 <b>4번에 나눠서</b> 깔리고, 그 사이사이에 베팅을 해요.</p>' +
          '<div class="demo"><div class="steps">' +
          '<div class="step-item"><span class="kbd">프리플랍</span> 내 카드 2장만 있는 상태 — 첫 베팅</div>' +
          '<div class="demo-row">' + mcCard('A', '♥') + mcCard('K', '♥') + '</div>' +
          '<div class="step-item"><span class="kbd">플랍</span> 가운데 3장 공개</div>' +
          '<div class="demo-row">' + mcCard('A', '♥') + mcCard('K', '♥') + mc('·') + mcCard('7', '♣') + mcCard('2', '♦') + mcCard('J', '♠') + '</div>' +
          '<div class="step-item"><span class="kbd">턴</span> 1장 더 (4장)</div>' +
          '<div class="step-item"><span class="kbd">리버</span> 마지막 1장 (5장) → <b>쇼다운</b>으로 승자 결정</div>' +
          '</div></div>' +
          '<p>각 단계마다 <b>체크·콜·레이즈·폴드</b> 중 하나를 고릅니다. 모두가 같은 금액을 맞추면 다음 단계로 넘어가요.</p>';
      }
    },
    {
      title: '③ 버튼 5개만 알면 돼요',
      html: function () {
        return '<div class="demo" style="align-items:flex-start"><div class="steps" style="gap:9px">' +
          '<div class="step-item"><span class="kbd" style="color:#ffc6c6">폴드</span> 이번 판을 포기하고 빠집니다. 낸 칩은 돌아오지 않아요.</div>' +
          '<div class="step-item"><span class="kbd">체크</span> 돈을 내지 않고 차례를 넘깁니다. <b>아무도 베팅하지 않았을 때만</b> 가능해요.</div>' +
          '<div class="step-item"><span class="kbd">콜</span> 앞사람이 낸 금액만큼 똑같이 냅니다.</div>' +
          '<div class="step-item"><span class="kbd" style="color:#f6d99b">레이즈</span> 금액을 올립니다. 최소 레이즈부터 올인까지, 슬라이더나 ½팟·팟 버튼으로 빠르게 정할 수 있어요.</div>' +
          '<div class="step-item"><span class="kbd">올인</span> 가진 칩을 전부 겁니다. 지면 끝이에요!</div>' +
          '</div></div>';
      }
    },
    {
      title: '④ 딜러 버튼(D)과 블라인드',
      html: function () {
        return '<p>테이블의 <b>D</b> 표시가 이번 핸드의 딜러예요. 매 핸드마다 D가 <b>시계방향으로 한 칸</b>씩 옮겨가고, D 왼쪽 두 명이 의무 베팅을 냅니다.</p>' +
          '<div class="demo"><div class="mini-table">' +
          '<span class="mini-seat d" style="left:50%;top:50%;transform:translate(-50%,-50%)">D 딜러</span>' +
          '<span class="mini-seat" style="left:58%;top:8%">SB</span>' +
          '<span class="mini-seat" style="left:22%;top:8%">BB</span>' +
          '<span class="mini-seat" style="left:4%;top:78%">나</span>' +
          '</div><div class="demo-cap"><b>SB</b> 스몰 블라인드 · <b>BB</b> 빅 블라인드 — 아무것도 안 해도 판이 커지는 이유</div></div>' +
          '<p>내 차례가 오면 버튼이 켜지고, <b>폴드 / 체크·콜 / 레이즈</b>를 고를 수 있어요. 내 차례가 아닐 때는 잠시 기다리면 됩니다.</p>';
      }
    },
    {
      title: '⑤ 도우미가 내 패를 읽어줘요',
      html: function () {
        return '<p>💡 <b>도우미</b>가 켜져 있으면 내가 지금 만든 족보, 승률(강도), 지금 할 만한 행동을 아래에 표시해 줘요.</p>' +
          '<div class="demo" style="align-items:stretch;gap:4px;padding:10px">' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px"><span style="color:#93a89c">내 패</span><b style="color:#efcb83">원 페어 (에이스)</b><span style="margin-left:auto;color:#cfe0d6">62%</span></div>' +
          '<div style="height:5px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden"><i style="display:block;width:62%;height:100%;background:linear-gradient(90deg,#7ad3a1,#efcb83)"></i></div>' +
          '<div style="font-size:10.5px;color:#c6d6cb">콜 200 필요 · 괜찮은 패예요. 콜이나 작은 레이즈가 무난해요.</div>' +
          '</div>' +
          '<p>🏆 <b>족보</b> 버튼을 누르면 1위~10위 족보표가 열리고, 지금 내가 만든 족보가 강조됩니다. 언제든 다시 볼 수 있어요.</p>';
      }
    },
    {
      title: '⑥ 친구와 온라인 방',
      html: function () {
        return '<p>상단 <b>온라인</b>을 누르면 친구와 같은 테이블에서 칠 수 있어요. 최대 8명까지 들어옵니다.</p>' +
          '<ul><li><b>방 만들기</b> — 이름·인원·블라인드를 정하면 6자리 코드가 생겨요.</li>' +
          '<li><b>코드로 입장</b> — 친구에게 받은 6자리 코드나 링크(<b>?room=코드</b>)로 들어와요.</li>' +
          '<li><b>AI 추가</b> — 빈 자리를 봇으로 채워 2명만 있어도 시작할 수 있어요.</li>' +
          '<li>방장이 게임을 진행하고, 내 홀카드는 <b>나만</b> 볼 수 있어요.</li></ul>' +
          '<div class="demo"><div class="demo-row"><span class="kbd">방 ABC123</span><span class="arrow">→</span><span class="kbd">친구 입장</span><span class="arrow">→</span><span class="kbd">AI 채우기</span><span class="arrow">→</span><span class="kbd">시작</span></div></div>' +
          '<p style="color:#93a89c">로그인 없이도 싱글 플레이는 그대로 즐길 수 있어요.</p>';
      }
    },
    {
      title: '⑦ 준비 완료!',
      html: function () {
        return '<p>이제 시작해 볼까요? 처음엔 <b>6명 테이블</b>이 연습하기 좋아요. 설정에서 최대 8명까지 늘릴 수 있습니다.</p>' +
          '<ul><li>내 차례가 되면 아래 버튼이 켜져요.</li><li>레이즈는 슬라이더 또는 <b>½팟 · 팟</b> 버튼으로 빠르게.</li><li>칩이 0이 되면 무료로 다시 받을 수 있어요.</li></ul>' +
          '<div class="demo"><div class="demo-row">' + mcCard('A', '♠') + mcCard('A', '♥') + '<span class="arrow">+</span>' + mcCard('A', '♦') + mcCard('K', '♣') + mcCard('9', '♠') + '<span class="arrow">=</span><b style="color:#efcb83;font-size:11px">트리플</b></div></div>';
      }
    }
  ];

  function renderGuide() {
    var s = SLIDES[S.guideStep];
    $('guideBody').innerHTML = '<h3>' + s.title + '</h3>' + s.html();
    var dots = $('guideDots');
    dots.innerHTML = '';
    SLIDES.forEach(function (_, i) {
      var d = document.createElement('i');
      if (i === S.guideStep) d.className = 'on';
      dots.appendChild(d);
    });
    $('guidePrev').style.visibility = S.guideStep === 0 ? 'hidden' : 'visible';
    $('guideNext').textContent = S.guideStep === SLIDES.length - 1 ? '시작하기' : '다음';
    $('guideBody').scrollTop = 0;
  }

  function openGuide(step) {
    S.guideStep = step || 0;
    renderGuide();
    openModal('guideModal');
  }

  var RANKS = [
    { n: 1, name: '로열 스트레이트 플러시', desc: '같은 무늬로 A·K·Q·J·10 — 최강의 패', cards: [['A', '♠'], ['K', '♠'], ['Q', '♠'], ['J', '♠'], ['10', '♠']], cat: 8, royal: true },
    { n: 2, name: '스트레이트 플러시', desc: '같은 무늬 5장이 숫자로 이어짐', cards: [['9', '♥'], ['8', '♥'], ['7', '♥'], ['6', '♥'], ['5', '♥']], cat: 8 },
    { n: 3, name: '포카드 (포 오브 어 카인드)', desc: '같은 숫자 4장 + 아무 카드', cards: [['A', '♠'], ['A', '♥'], ['A', '♦'], ['A', '♣'], ['K', '♠']], cat: 7 },
    { n: 4, name: '풀 하우스', desc: '트리플 + 원 페어', cards: [['K', '♠'], ['K', '♥'], ['K', '♦'], ['7', '♣'], ['7', '♠']], cat: 6 },
    { n: 5, name: '플러시', desc: '같은 무늬 5장 (숫자는 제각각)', cards: [['A', '♣'], ['J', '♣'], ['8', '♣'], ['5', '♣'], ['3', '♣']], cat: 5 },
    { n: 6, name: '스트레이트', desc: '무늬 상관없이 숫자 5장이 이어짐', cards: [['9', '♠'], ['8', '♥'], ['7', '♦'], ['6', '♣'], ['5', '♠']], cat: 4 },
    { n: 7, name: '트리플 (쓰리 오브 어 카인드)', desc: '같은 숫자 3장 + 아무 카드 2장', cards: [['Q', '♠'], ['Q', '♥'], ['Q', '♦'], ['9', '♣'], ['4', '♠']], cat: 3 },
    { n: 8, name: '투 페어', desc: '같은 숫자 두 쌍', cards: [['A', '♠'], ['A', '♦'], ['8', '♥'], ['8', '♣'], ['K', '♠']], cat: 2 },
    { n: 9, name: '원 페어', desc: '같은 숫자 한 쌍', cards: [['J', '♠'], ['J', '♥'], ['A', '♦'], ['7', '♣'], ['3', '♠']], cat: 1 },
    { n: 10, name: '하이카드', desc: '아무것도 맞지 않으면 가장 높은 카드로 비교', cards: [['A', '♠'], ['Q', '♦'], ['9', '♣'], ['6', '♥'], ['3', '♠']], cat: 0 }
  ];

  function renderRanks() {
    var list = $('ranksList');
    list.innerHTML = '';
    var mine = null;
    var best = bestFive();
    if (best) mine = H.rankIndex(best.hand);
    else if (S.table && S.table.seats[mySeatIdx()].hand) mine = H.rankIndex(S.table.seats[mySeatIdx()].hand);
    RANKS.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'rank-row' + (mine === r.n ? ' mine' : '');
      var no = document.createElement('div'); no.className = 'rank-no'; no.textContent = r.n;
      var cs = document.createElement('div'); cs.className = 'rank-cards';
      r.cards.forEach(function (c) { cs.insertAdjacentHTML('beforeend', mcCard(c[0], c[1])); });
      var tx = document.createElement('div'); tx.className = 'rank-text';
      var nm = document.createElement('div'); nm.className = 'rank-name';
      nm.innerHTML = r.name + (mine === r.n ? '<span class="mine-tag">지금 내 패</span>' : '');
      var ds = document.createElement('div'); ds.className = 'rank-desc'; ds.textContent = r.desc;
      tx.appendChild(nm); tx.appendChild(ds);
      row.appendChild(no); row.appendChild(cs); row.appendChild(tx);
      list.appendChild(row);
    });
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    $('modeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      setMode(b.dataset.mode);
    });
    $('btnAccount').addEventListener('click', function () {
      if (window.Online) window.Online.openAccount();
      else toast('계정 기능을 불러오지 못했어요.');
    });
    $('btnGuide').addEventListener('click', function () { openGuide(0); });
    $('btnOpenGuide').addEventListener('click', function () { openGuide(0); });
    $('btnRanks').addEventListener('click', function () { renderRanks(); openModal('ranksModal'); });
    $('btnSettings').addEventListener('click', function () {
      if (S.mode === 'online') { toast('온라인 방에서는 방장이 다음 핸드를 시작해요'); return; }
      openSettings('게임 설정');
    });
    $('btnNew').addEventListener('click', function () {
      if (S.mode === 'online') { toast('온라인 방을 나가려면 방 나가기를 눌러 주세요'); return; }
      openSettings('새 게임');
    });
    $('btnHelper').addEventListener('click', function (e) {
      S.helperOn = !S.helperOn;
      $('helper').classList.toggle('on', S.helperOn);
      e.currentTarget.classList.toggle('on', S.helperOn);
      e.currentTarget.setAttribute('aria-pressed', String(S.helperOn));
      e.currentTarget.innerHTML = S.helperOn ? '💡 도우미' : '💡 도우미 꺼짐';
      saveSettings();
    });

    // 모달 닫기
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.close;
        closeModal(id);
        if (id === 'settingsModal' && !S.table) openSettings('게임 설정');
      });
    });
    // 배경 클릭 닫기 (설정은 게임 전이면 유지)
    ['guideModal', 'ranksModal'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        if (e.target === $(id)) closeModal(id);
      });
    });

    // 설정 세그먼트
    $('countSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.count = Number(b.dataset.n); syncSegs();
    });
    $('stackSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.stack = Number(b.dataset.v); syncSegs();
    });
    $('blindSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.sb = Number(b.dataset.v); S.bb = S.sb * 2; syncSegs();
    });
    $('btnStart').addEventListener('click', function () { saveSettings(); startGame(); });

    // 튜토리얼
    $('guidePrev').addEventListener('click', function () {
      if (S.guideStep > 0) { S.guideStep--; renderGuide(); }
    });
    $('guideNext').addEventListener('click', function () {
      if (S.guideStep < SLIDES.length - 1) { S.guideStep++; renderGuide(); }
      else {
        try { localStorage.setItem('holdem_tutorial_seen', '1'); } catch (e) { /* ignore */ }
        closeModal('guideModal');
      }
    });

    // 액션
    $('btnFold').addEventListener('click', function () { humanAct({ type: 'fold' }); });
    $('btnCall').addEventListener('click', function () {
      var st = S.table; if (!st || st.toAct !== mySeatIdx()) return;
      var la = H.legal(st, mySeatIdx());
      humanAct(la.toCall <= 0 ? { type: 'check' } : { type: 'call' });
    });
    $('btnRaise').addEventListener('click', function () {
      var st = S.table; if (!st || st.toAct !== mySeatIdx()) return;
      var la = H.legal(st, mySeatIdx());
      if (!la.canRaise) return;
      if (S.raiseValue >= la.maxTo) humanAct({ type: 'allin' });
      else humanAct({ type: 'raise', to: S.raiseValue });
    });
    $('raiseSlider').addEventListener('input', function (e) {
      S.raiseValue = Number(e.target.value);
      renderActions();
    });
    $('raiseBox').addEventListener('click', function (e) {
      var b = e.target.closest('[data-q]'); if (!b) return;
      computeQuick(b.dataset.q);
    });

    // 결과/리필
    $('btnNextHand').addEventListener('click', function () {
      closeModal('resultModal');
      if (S.nextHandHandler) { S.nextHandHandler(); return; }
      newHand();
    });
    $('btnRefill').addEventListener('click', function () {
      if (S.mode === 'online' && S.onlineRefill) { S.onlineRefill(); closeModal('refillModal'); return; }
      S.table.seats[mySeatIdx()].chips = S.stack > 0 ? S.stack : 2000;
      closeModal('refillModal');
      render();
      toast('무료 칩 ' + money(S.table.seats[mySeatIdx()].chips) + '을 받았어요!');
      if (S.table.phase === 'showdown' || S.table.phase === 'handover' || !S.table.handNo) newHand();
    });

    window.addEventListener('resize', function () { positionSeats(); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { positionSeats(); });
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    loadSettings();
    $('helper').classList.toggle('on', S.helperOn);
    var hb = $('btnHelper');
    hb.classList.toggle('on', S.helperOn);
    hb.setAttribute('aria-pressed', String(S.helperOn));
    hb.innerHTML = S.helperOn ? '💡 도우미' : '💡 도우미 꺼짐';
    bind();
    syncSegs();

    // 테스트/디버그 훅
    window.__holdem = {
      get state() { return S.table; },
      get S() { return S; },
      api: H,
      startGame: startGame,
      newHand: newHand,
      isMyTurn: isMyTurn,
      setSpeed: function (v) { S.speed = v || 1; },
      act: humanAct
    };

    window.HoldemApp = {
      S: S, H: H, money: money, toast: toast, sleep: sleep,
      render: render, buildSeats: buildSeats, positionSeats: positionSeats,
      openModal: openModal, closeModal: closeModal, showResult: showResult,
      mySeatIdx: mySeatIdx, isMyTurn: isMyTurn, setMode: setMode,
      startGame: startGame, newHand: newHand, openSettings: openSettings, openRefill: openRefill,
      setTable: function (view) {
        var sameCount = S.seatEls.length === (view.seats || []).length;
        S.table = view;
        S.prevCount = (view.community || []).length;
        S.eqCache = { sig: '', eq: null, best: null };
        if (sameCount) render();
        else { S.lastBoardSig = ''; buildSeats(); render(); }
      },
      setMySeat: function (i) { S.mySeat = i; S.raiseValue = 0; S.turnKey = null; positionSeats(); },
      setActionHandler: function (fn) { S.actionHandler = fn || null; },
      setNextHandHandler: function (fn) { S.nextHandHandler = fn || null; },
      setOnlineRefill: function (fn) { S.onlineRefill = fn || null; },
      hideResult: function () { closeModal('resultModal'); },
      setModeUI: function (m) {
        Array.prototype.forEach.call($('modeSeg').children, function (b) {
          var on = b.dataset.mode === m;
          b.classList.toggle('on', on);
          b.setAttribute('aria-selected', String(on));
        });
        S.mode = m;
      }
    };

    var seen = null;
    try { seen = localStorage.getItem('holdem_tutorial_seen'); } catch (e) { /* ignore */ }
    openSettings('게임 설정');
    if (!seen) openGuide(0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
