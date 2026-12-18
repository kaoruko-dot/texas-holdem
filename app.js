/* 텍사스 홀덤 — UI/흐름 제어 */
(function () {
  'use strict';
  var H = window.Holdem;
  var $ = function (id) { return document.getElementById(id); };
  var money = function (n) { return (n || 0).toLocaleString('ko-KR'); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms * (S.tempo || 1) / (S.speed || 1))); }); };
  var TEMPO = { slow: 1.55, normal: 1, fast: 0.55 };

  function mySeatIdx() { return (typeof S.mySeat === 'number' && S.mySeat >= 0) ? S.mySeat : 0; }
  function mySeatObj() { return S.table ? S.table.seats[mySeatIdx()] : null; }
  function isMyTurn() { return !!(S.table && S.table.toAct === mySeatIdx() && S.table.phase !== 'showdown' && S.table.phase !== 'handover'); }

  var S = {
    table: null,
    mySeat: 0,
    count: 6, stack: 300000, sb: 10000, bb: 20000,
    helperOn: true,
    anim: true,
    tempoKey: 'normal',   // 진행 속도: slow | normal | fast
    tempo: 1,              // 위 값의 배율 (느리게 1.55 · 보통 1 · 빠르게 0.55)
    turnLimitOn: true,
    turnLimitMs: 30000,
    localDeadline: 0,
    localTurnKey: '',
    autoActedFor: '',
    speed: 1,
    guideStep: 0,
    raiseValue: 0,
    seatEls: [],
    extraSeats: [],       // 중도 입장해 '다음 핸드부터' 기다리는 사람 (엔진 좌석에는 아직 없다)
    extraSig: '',
    seatSig: '',          // 좌석 DOM 구성 서명 (좌석 수·사람·대기석이 바뀌면 다시 만든다)
    eqCache: { sig: '', eq: null, best: null },
    anCache: { sig: '', data: null },
    lastBoardSig: '',
    loopToken: 0,
    inHand: false,
    pendingStart: false,
    stats: {},            // 좌석별 { wins, hands, delta }
    matchHands: 10,       // 한 매치 판수 (0 = 무제한)
    matchDone: false,     // 이번 매치 결산까지 끝났는지
    walletApplied: 0,     // 이번 판에서 자산에 이미 반영한 손익 (중복 정산 방지)
    walletPendingDelta: 0, // 계정 프로필을 읽기 전에 더한 적립분 (도착하면 다시 반영)
    quick: false,         // ⚡ 빠른 8인 대전 진행 중 (수익만 잔고에 적립)
    quickBaseWallet: 0,   // 빠른 대전을 시작한 순간의 내 잔고 (W)
    quickCreditedGain: 0, // 이번 빠른 대전에서 이미 잔고에 적립한 수익
    quickHands: 10,       // 빠른 대전 판수 (설정이 무제한이어도 한 매치로 진행)
    handBase: null,       // 핸드 시작 시점 칩
    handBaseKey: '',      // 이 기준값이 속한 판(모드·방·핸드번호)
    statsDoneKey: '',
    statsHand: 0,
    lastTotalBet: [],
    potFlewFor: 0,
    dealtHand: 0,
    dealtSeats: {},
    seenFace: {},
    turnKeyFor: '',
    anOpen: false,
    anSort: 'chips',
    anVsOpen: { better: true, worse: true },
    deadline: null,
    pendingResult: null,  // 홈으로 나간 사이 끝난 판 (돌아올 때 결과 창을 띄운다)
    leaveReserve: false,  // v8.5.1 — 이번 판 결과가 뜬 뒤 1초 뒤 자동으로 나가기 예약 (판 진행 중에만 켬)
    leaveReserveHand: 0,  // 예약을 켠 판 번호
    leaveReserveRoom: '', // 예약을 켠 온라인 방 코드 ('' = 싱글)
    mode: 'single',
    runoutHand: 0,        // 올인 런아웃 중인 핸드 번호 (0 = 아님)
    boardLimit: 0,        // 런아웃 중 화면에 보이는 공통패 수
    runoutRevealedHand: 0, // 런아웃에서 핸드를 먼저 공개한 핸드 번호 (쇼다운 순차 공개 생략)
    runoutGap: 0,         // 테스트용 간격 오버라이드 (0 = 2000ms)
    prevHand: null,       // 직전 핸드 결과 { handNo, reason, rows: [...] }
    panelTab: 'analysis', // 오른쪽 패널: analysis | chat
    rejoinChips: 0,       // 관전 중 통장에서 꺼내 다음 핸드부터 다시 앉을 칩
    spectate: false,      // 지금 관전자 모드인지 (파산)
    chat: [],             // 싱글 모드 로컬 채팅
    chatSeq: 0,
    chatSeenAt: 0,        // 마지막으로 채팅 탭을 보던 시각 (안 읽은 메시지 계산)
    chatAI: 0,
    boss: null,           // 1:1 보스전 진행 중 { lv, name, entry, bb }
    posMySeat: -1,
    posCount: 0
  };

  /* v8.5.1 — 나가기 예약: 결과 창이 뜬 뒤 자동으로 나가기까지(ms) · 타이머는 하나만 두고 세대(token)로 늦은 울림을 무시한다 */
  var RESERVE_LEAVE_MS = 1000;
  var leaveReserveTimer = null, leaveReserveToken = 0;

  /* 메타(보석·업적·효과음) 연동 — meta-core.js 가 없어도 게임은 그대로 동작한다 */
  function meta() { return window.HM || null; }
  function metaCall(fn) {
    var m = meta();
    if (!m || typeof m[fn] !== 'function') return null;
    try { return m[fn].apply(m, Array.prototype.slice.call(arguments, 1)); } catch (e) { return null; }
  }
  function sfx(name) { metaCall('sfx', name); }

  /* ---------------- 설정 저장 ---------------- */
  function loadSettings() {
    try {
      var raw = localStorage.getItem('holdem_settings');
      if (raw) {
        var o = JSON.parse(raw);
        if (o.count) S.count = o.count;
        if (o.stack) S.stack = o.stack;
        if (o.sb) {
          var sbv = Number(o.sb) || 10000;
          if (sbv < 10000 || sbv % 10000 !== 0) sbv = 10000;     // v8 — 만원 단위 블라인드
          S.sb = sbv; S.bb = sbv * 2;
        }
        if (typeof o.helperOn === 'boolean') S.helperOn = o.helperOn;
        if (typeof o.anim === 'boolean') S.anim = o.anim;
        if (typeof o.turnLimitOn === 'boolean') S.turnLimitOn = o.turnLimitOn;
        if (typeof o.matchHands === 'number' && o.matchHands >= 0) S.matchHands = o.matchHands;
        if (o.tempo && TEMPO[o.tempo]) S.tempoKey = o.tempo;
      }
    } catch (e) { /* ignore */ }
  }
  function saveSettings() {
    try {
      localStorage.setItem('holdem_settings', JSON.stringify({ count: S.count, stack: S.stack, sb: S.sb, helperOn: S.helperOn, anim: S.anim, turnLimitOn: S.turnLimitOn, tempo: S.tempoKey, matchHands: S.matchHands }));
    } catch (e) { /* ignore */ }
  }
  function applyAnim() {
    document.body.classList.toggle('no-anim', !S.anim);
  }
  function applyTempo() {
    S.tempo = TEMPO[S.tempoKey] || 1;
    document.body.dataset.tempo = S.tempoKey;
  }

  /* ---------------- 카드/좌석 DOM ---------------- */
  /* 카드 = 슬롯(딜링 이동) > 카드(3D 뒤집기) > 앞/뒷면 */
  function cardEl(card, opts) {
    opts = opts || {};
    var slot = document.createElement('div');
    slot.className = 'card-slot';
    var el = document.createElement('div');
    el.className = 'card';
    slot.appendChild(el);
    if (opts.placeholder) { el.classList.add('placeholder'); slot.classList.add('placeholder'); return slot; }
    var front = document.createElement('div'); front.className = 'cf';
    var back = document.createElement('div'); back.className = 'cb';
    el.appendChild(front); el.appendChild(back);
    if (opts.faceDown) el.classList.add('down');
    if (!opts.placeholder && card) {
      el.classList.add(card.s === 'h' || card.s === 'd' ? 'red' : 'black');
      var r = document.createElement('span'); r.className = 'r'; r.textContent = H.rankLabel(card.r);
      var s = document.createElement('span'); s.className = 's'; s.textContent = H.SUIT_SYMBOL[card.s];
      front.appendChild(r); front.appendChild(s);
      el.dataset.card = H.cardId(card);
    }
    if (opts.hl) el.classList.add('hl');
    if (opts.ch2Mask) el.classList.add('ch2-card-' + opts.ch2Mask);
    if (opts.strong) {
      el.classList.add('strong');
      if (opts.tier) el.dataset.tier = String(opts.tier);
    }
    if (opts.flip != null) {
      el.classList.add('revealing');
      el.style.setProperty('--flip-delay', Math.max(0, opts.flip) + 'ms');
    }
    if (opts.deal) {
      slot.classList.add('dealing');
      slot.style.setProperty('--dx', Math.round(opts.deal.dx) + 'px');
      slot.style.setProperty('--dy', Math.round(opts.deal.dy) + 'px');
      slot.style.setProperty('--rot', (opts.deal.rot || 0) + 'deg');
      slot.style.setProperty('--deal-delay', Math.max(0, opts.deal.delay || 0) + 'ms');
    }
    return slot;
  }

  /* 덱(테이블 중앙)에서 좌석까지의 이동 벡터 */
  function dealVec(seatEl) {
    var wrap = $('tableWrap');
    if (!wrap || !seatEl) return { dx: 0, dy: 0 };
    var w = wrap.getBoundingClientRect(), s = seatEl.getBoundingClientRect();
    return {
      dx: (w.left + w.width / 2) - (s.left + s.width / 2),
      dy: (w.top + w.height / 2) - (s.top + s.height / 2)
    };
  }

  // 아바타 글자 — 각자 닉네임의 첫 글자 (한글·이모지 모두 안전하게)
  function avatarChar(name) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return '?';
    var ch = Array.from(s)[0] || '?';
    return ch.toUpperCase();
  }

  /* 지금 테이블 DOM 이 가져야 하는 좌석 수 = 엔진 좌석 + 기다리는 사람 */
  function seatDomCount(st) {
    return (st && st.seats ? st.seats.length : 0) + (S.extraSeats ? S.extraSeats.length : 0);
  }

  /* 좌석 DOM 구성 서명 — 수만 비교하면 '대기 1명이 실좌석 1명으로 승격'처럼
   *  총 개수가 그대로인 변화를 놓친다(새 사람이 테이블에 안 보이던 원인). */
  function seatLayoutSig(st) {
    var parts = [];
    var seats = (st && st.seats) ? st.seats : [];
    seats.forEach(function (s, i) {
      parts.push('e' + i + ':' + (s && s.uid ? s.uid : '') + '/' + (s && s.name ? s.name : ''));
    });
    (S.extraSeats || []).forEach(function (x, k) {
      parts.push('x' + k + ':' + (x && x.name ? x.name : ''));
    });
    return seats.length + '+' + (S.extraSeats || []).length + '#' + parts.join('|');
  }

  function makeSeatEl(name, chips) {
    var el = document.createElement('div');
    var badge = document.createElement('div'); badge.className = 'badge';
    var dealer = document.createElement('div'); dealer.className = 'dealer'; dealer.textContent = 'D';
    var hole = document.createElement('div'); hole.className = 'hole';
    var plate = document.createElement('div'); plate.className = 'plate';
    var turn = document.createElement('i'); turn.className = 'turnbar';
    var wait = document.createElement('span'); wait.className = 'waittime';
    var av = document.createElement('div'); av.className = 'avatar'; av.textContent = avatarChar(name);
    var meta = document.createElement('div'); meta.className = 'meta';
    var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = name;
    /* v8.2.3 — 이름 아래 한 줄(.seat-tags)에 배지(연승·성향·관리자·칭호)를 모은다 (섯다 v2.22.0 방식)
       · 전에는 .nm 안에 배지가 세로로 쌓여, 배지가 붙은 좌석만 플레이트가 커지고 이름·칩 줄이 어긋났다 */
    var tags = document.createElement('div'); tags.className = 'seat-tags';
    var ch = document.createElement('div'); ch.className = 'ch'; ch.textContent = money(chips);
    meta.appendChild(nm); meta.appendChild(tags); meta.appendChild(ch);
    plate.appendChild(av); plate.appendChild(meta); plate.appendChild(turn); plate.appendChild(wait);
    var bet = document.createElement('div'); bet.className = 'bet';
    var win = document.createElement('div'); win.className = 'win';
    var handtag = document.createElement('div'); handtag.className = 'handtag';
    el.appendChild(badge); el.appendChild(dealer); el.appendChild(hole);
    el.appendChild(plate); el.appendChild(bet); el.appendChild(win); el.appendChild(handtag);
    return { el: el, hole: hole, ch: ch, badge: badge, bet: bet, win: win, plate: plate, turn: turn, wait: wait, nm: nm, tags: tags, handtag: handtag };
  }

  function buildSeats() {
    var wrap = $('seats');
    wrap.innerHTML = '';
    S.seatEls = [];
    var st = S.table;
    S.seatSig = seatLayoutSig(st);
    S.posSig = '';            // 좌석 요소를 새로 만들었으니 위치도 반드시 다시 잡는다
    st.seats.forEach(function (seat, i) {
      var ref = makeSeatEl(seat.name, seat.chips);
      ref.el.className = 'seat' + (i === mySeatIdx() ? ' me' : '');
      ref.el.dataset.i = i;
      wrap.appendChild(ref.el);
      S.seatEls.push(ref);
    });
    // 엔진에 아직 없는 사람(중도 입장 · 다음 핸드부터)도 테이블에 보이게 앉힌다
    (S.extraSeats || []).forEach(function (ex, k) {
      var ref = makeSeatEl(ex.name, ex.chips);
      ref.el.className = 'seat extra waiting';
      ref.el.dataset.extra = String(k);
      ref.badge.textContent = '참가 대기';
      ref.badge.classList.add('show');
      ref.handtag.textContent = '다음 핸드부터';
      ref.handtag.classList.add('show', 'waiting-tag');
      wrap.appendChild(ref.el);
      ref.extra = true;
      S.seatEls.push(ref);
    });
    positionSeats();
  }

  function positionSeats() {
    var wrap = $('tableWrap');
    var W = wrap.clientWidth, Hh = wrap.clientHeight;
    if (!W || !Hh || !S.seatEls.length) return;
    // 좌석 구성·내 자리·화면 크기가 그대로면 다시 계산하지 않는다
    //  (참가자 화면은 방 스냅샷마다 이 함수를 부르거나, 좌석마다 offsetWidth 를 읽으면
    //   레이아웃이 강제로 재계산되어 폰에서 버벅인다)
    var quickSig = S.seatEls.length + '|' + mySeatIdx() + '|' + W + 'x' + Hh + '|' + (S.seatSig || '');
    if (quickSig === (S.posSig || '')) return;
    S.posSig = quickSig;
    var maxW = 0, maxH = 0;
    S.seatEls.forEach(function (s) {
      maxW = Math.max(maxW, s.el.offsetWidth);
      maxH = Math.max(maxH, s.el.offsetHeight);
    });
    var n = S.seatEls.length;
    var padX = 2;
    /* v8.4.1 — 위·아래 여백을 따로 둔다.
       · 아래: 좌석 판 아래로 내려오는 베팅금(.bet bottom:-15px · 760px 이상 -19px)·족보 배지
         (.handtag -16/-19px)가 테이블 경계를 넘어 「내 패 · 도우미」 줄을 덮던 문제.
         배지가 내려오는 만큼 미리 비워 두어 어떤 화면에서도 겹치지 않게 한다.
       · 위: 「남은 시간」 칩(.waittime top:-17px)이 테이블 위로 넘치지 않을 만큼만.
       두 값을 따로 두어 아래만 넓히고, 좌석 타원은 예전처럼 최대한 크게 유지한다. */
    var padTop = 18;
    var padBot = (window.innerWidth >= 760 ? 19 : 15) + 10;
    var RX = Math.max(18, 50 - ((maxW / 2 + padX) / W) * 100);
    var availY = Hh - padTop - padBot;
    var RY = Math.max(16, (availY / 2 - maxH / 2) / Hh * 100);   // 예전처럼 최소 16%는 벌린다
    var cyPct = (padTop + availY / 2) / Hh * 100;                // 타원 중심 (위아래 여백 차이만큼 살짝 내려온다)
    var rot = mySeatIdx() || 0;   // 내 자리가 항상 아래쪽에 오도록 회전
    S.seatEls.forEach(function (s, i) {
      var theta = (90 + ((i - rot) * (360 / n))) * Math.PI / 180;
      var x = 50 + RX * Math.cos(theta);
      var y = cyPct + RY * Math.sin(theta);
      s.el.style.left = x.toFixed(2) + '%';
      s.el.style.top = y.toFixed(2) + '%';
      // 폴드할 때 카드가 중앙(덱) 쪽으로 빠지는 방향
      s.el.style.setProperty('--fx', ((50 - x) / 50).toFixed(2));
      s.el.style.setProperty('--fy', ((50 - y) / 50).toFixed(2));
    });
    S.layout = { RX: RX, RY: RY, maxW: maxW, maxH: maxH, W: W, H: Hh };
    /* v8.4.1 — 마지막 안전장치: 내 자리(항상 맨 아래)는 베팅금·족보 배지가 내려오는 만큼까지
       계산해 테이블 밖으로 나가지 않게 한 번 더 올린다. (좌석 높이가 나중에 조금 달라져도
       「내 패 · 도우미」 줄을 덮지 않게 — 폰에서 1~6px 새던 것을 막는다) */
    (function clampBottomSeat() {
      var meEl = S.seatEls[mySeatIdx()] && S.seatEls[mySeatIdx()].el;
      if (!meEl || !meEl.style.top) return;
      var hang = (window.innerWidth >= 760 ? 19 : 15) + 2;
      var yNow = parseFloat(meEl.style.top) / 100 * Hh;
      var over = yNow + meEl.offsetHeight / 2 + hang - Hh;
      if (over > 0) meEl.style.top = ((yNow - over) / Hh * 100).toFixed(2) + '%';
    })();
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

  // 내 패가 강조할 만큼 좋은지 (프리플랍 프리미엄 · 트리플 이상 메이드)
  function strongInfo(best) {
    var st = S.table;
    var me = st && st.seats[mySeatIdx()];
    if (!st || !me || !me.cards || me.cards.length < 2 || me.folded) return null;
    try { return H.strongHand(me.cards, st.community, best ? best.hand : null); } catch (e) { return null; }
  }

  function dealOrder(st, i) {
    var n = st.seats.length;
    var sb = (typeof st.sbIdx === 'number') ? st.sbIdx : 0;
    return ((i - sb + n) % n);
  }

  function recordStats(st, hkey) {
    if (!st || !S.handBase || S.statsDoneKey === hkey) return;
    S.statsDoneKey = hkey;
    S.statsDone = st.handNo;
    /* v8.6.0 — 판 엎기로 무효가 된 판은 전적·업적에 세지 않는다 (칩 변동도 0) */
    if (st.results && st.results.voidHand) { settleWallet(st); return; }
    var winners = {};
    (st.results.winners || []).forEach(function (w) { winners[w.i] = 1; });
    st.seats.forEach(function (s, i) {
      var e = S.stats[i] || (S.stats[i] = { wins: 0, hands: 0, delta: 0 });
      if (s.cards && s.cards.length) e.hands += 1;
      e.delta += (s.chips || 0) - (S.handBase[i] == null ? s.chips : S.handBase[i]);
      if (winners[i]) e.wins += 1;
    });
    capturePrevHand(st);
    settleWallet(st);
    metaHandSummary(st, winners);
  }

  /* 업적·오늘 손익·이벤트용 한 판 요약 (내 패 족보·올인·쇼다운·역전·블러프) */
  function metaHandSummary(st, winners) {
    if (!meta() || !st) return;
    var i = mySeatIdx();
    var me = st.seats[i];
    if (!me) return;
    var base = (S.handBase && S.handBase[i] != null) ? S.handBase[i] : me.chips;
    var res = st.results || {};
    // 실제 홀카드 + 보드가 있으면 그 카드로 새로 계산한다 (지난 판 s.hand 재사용 방지 — v8.4.6)
    var hand = null;
    if (me.cards && me.cards.length >= 2 && st.community && st.community.length >= 3) {
      try { hand = H.evaluate7(me.cards.slice(0, 2).concat(st.community)); } catch (e) { hand = null; }
    }
    if (!hand) hand = me.hand || null;
    var cat = hand ? hand.cat : null;
    var royal = !!(hand && hand.cat === 8 && hand.tie && hand.tie[0] === 14);
    var potTotal = (res.pots || []).reduce(function (a, p) { return a + (p.amount || 0); }, 0);
    var won = !!winners[i];
    var showdown = res.reason === 'showdown';
    var board = st.community || [];

    /* 🌊 리버 대역전 — 리버에서 내 패가 좋아졌고, 턴까지는 까본 상대에게 뒤지고 있었다 */
    var comeback = false;
    if (won && showdown && board.length >= 5 && hand && me.cards && me.cards.length === 2) {
      try {
        var turnBoard = board.slice(0, 4);
        var mineTurn = H.evaluate7(me.cards.concat(turnBoard));
        if (H.compare(hand, mineTurn) > 0) {
          st.seats.forEach(function (s, j) {
            if (j === i || s.folded || !s.cards || s.cards.length !== 2) return;
            if (H.compare(H.evaluate7(s.cards.concat(turnBoard)), mineTurn) > 0) comeback = true;
          });
        }
      } catch (e) { comeback = false; }
    }
    /* 🦈 숏스택 — 시작 칩이 다른 사람들 평균보다 적었는가 */
    var myStart = base;
    var others = [];
    st.seats.forEach(function (s, j) {
      if (j === i || !s.cards || !s.cards.length) return;
      others.push((S.handBase && S.handBase[j] != null) ? S.handBase[j] : (s.chips || 0));
    });
    var avg = others.length ? others.reduce(function (a, b) { return a + b; }, 0) / others.length : 0;

    /* 🎯 넛츠 판정 — 보드 기준 최강 패(그 보드에서 나올 수 있는 가장 센 5장)와 같은가 */
    var nuts = false;
    if (won && showdown && me.cards && me.cards.length === 2 && board.length >= 5 && hand) {
      try {
        var used = {};
        me.cards.concat(board).forEach(function (c) { used[H.cardId(c)] = 1; });
        var rest = [];
        var SUITS = ['s', 'h', 'd', 'c'], RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
        SUITS.forEach(function (su) {
          RANKS.forEach(function (rk) {
            var c = { r: rk, s: su };
            if (!used[H.cardId(c)]) rest.push(c);
          });
        });
        nuts = true;
        for (var x = 0; x < rest.length && nuts; x++) {
          for (var y = x + 1; y < rest.length; y++) {
            if (H.compare(H.evaluate7([rest[x], rest[y]].concat(board)), hand) > 0) { nuts = false; break; }
          }
        }
      } catch (e) { nuts = false; }
    }
    /* 👑 칩 리더 — 이 핸드를 시작할 때 내가 테이블에서 가장 많은 칩을 들고 있었는가 */
    var chipLead = false;
    try {
      var bases = st.seats.map(function (s, j) { return (S.handBase && S.handBase[j] != null) ? S.handBase[j] : (s.chips || 0); });
      var myStartChips = bases[i] || 0;
      chipLead = bases.every(function (v, j) { return j === i || myStartChips > v; });
    } catch (e) { chipLead = false; }

    metaCall('onHand', {
      handNo: st.handNo,
      reason: res.reason || '',
      pot: potTotal,
      players: st.seats.length,
      me: {
        won: won,
        net: (me.chips || 0) - base,
        folded: !!me.folded,
        allin: !!me.allIn,
        sd: showdown && won,
        cat: cat, royal: royal,
        /* v7 — 이벤트·성향 판정용 */
        comeback: comeback,
        bluff: !!(won && showdown && cat != null && cat <= 1),
        pocket: !!(me.cards && me.cards.length === 2 && me.cards[0].r === me.cards[1].r),
        short: !!(avg > 0 && myStart < avg * 0.85),
        /* v7.3 — 칭호 업적용 */
        nuts: nuts,
        chipLead: chipLead,
        foldPhase: me.folded ? (S.myFoldPhase || '') : ''
      }
    });
  }

  /* ---------------- 전 핸드 결과 (승리 순위 아래) ---------------- */
  var FOLD_ROUND = { preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버' };

  function capturePrevHand(st) {
    if (!st || !st.results) return;
    var base = S.handBase || [];
    var winSet = {};
    (st.results.winners || []).forEach(function (w) { winSet[w.i] = w.amount || 0; });
    var combos = (st.community.length >= 3) ? combosOf(st) : {};
    var rows = st.seats.map(function (s, i) {
      var b = base[i] == null ? (s.chips || 0) : base[i];
      var combo = '';
      if (!s.folded && s.revealed && s.cards && s.cards.length && st.community.length >= 3) {
        combo = combos[i] || (s.hand ? handComboText(s.hand) : '');
      }
      return {
        i: i, name: s.name, me: i === mySeatIdx(), folded: !!s.folded,
        foldAt: s.foldAt || (s.folded ? '' : ''), combo: combo,
        net: (s.chips || 0) - b, won: !!winSet[i], winAmount: winSet[i] || 0,
        revealed: !!s.revealed, left: !!s.left, allIn: !!s.allIn
      };
    });
    rows.sort(function (a, b) {
      if (a.won !== b.won) return a.won ? -1 : 1;
      if (a.won && b.won) return b.winAmount - a.winAmount;
      return b.net - a.net;
    });
    var reason = (st.results && st.results.reason) || '';
    var prevNo = S.prevHand ? S.prevHand.handNo : 0;
    // 같은 판을 두 번 잡지 않는다 (쇼다운에서 렌더가 여러 번 불릴 수 있다)
    if (prevNo === st.handNo) return;
    S.prevHand = { handNo: st.handNo, reason: reason, rows: rows, at: Date.now() };
  }

  function prevHandRowHtml(r) {
    var handTxt, handCls;
    if (r.folded) {
      handTxt = '폴드' + (FOLD_ROUND[r.foldAt] ? ' · ' + FOLD_ROUND[r.foldAt] : '');
      handCls = 'fold';
    } else if (r.combo) {
      handTxt = r.combo;
      handCls = 'revealed';
    } else {
      handTxt = r.won ? '상대 전원 폴드' : '패 공개 안 됨';
      handCls = '';
    }
    if (r.left) handTxt = '나감 · ' + handTxt;
    var dcls = r.net > 0 ? 'plus' : r.net < 0 ? 'minus' : 'zero';
    return '<div class="an-prev-row' + (r.won ? ' won' : '') + (r.folded ? ' folded' : '') + '">' +
      '<span class="pv-no">' + (r.won ? '👑' : '') + '</span>' +
      '<span class="pv-who">' + esc(r.name) + (r.me ? '<b class="me-tag">나</b>' : '') +
        (r.won ? '<span class="pv-win">승</span>' : '') + '</span>' +
      '<span class="pv-net ' + dcls + '">' + netTxt(r.net) + '</span>' +
      '<span class="pv-hand ' + handCls + (handTxt.length >= 13 ? ' long' : '') + '">' + esc(handTxt) + '</span>' +
      '</div>';
  }

  function renderPrevHand() {
    var box = $('anPrevList');
    if (!box) return;
    var ph = S.prevHand;
    setText('anPrevNo', ph ? (ph.handNo + '번째 핸드 · ' + (ph.reason === 'fold' ? '폴드 승부' : '쇼다운')) : '');
    if (!ph) {
      paint(box, '<div class="an-empty">새 핸드가 시작되면 직전 판의 결과가 여기에 남아요.</div>');
      return;
    }
    paint(box, ph.rows.map(prevHandRowHtml).join(''));
  }

  // 모드·방·핸드 번호로 한 판을 구분 (방을 옮겨도 정산이 섞이지 않게)
  function handKey(st) {
    var O = onlineState();
    var room = (S.mode === 'online' && O && O.roomId) ? String(O.roomId) : '';
    return S.mode + ':' + room + ':' + (st.handNo || 0);
  }

  // 이번 판에서 얻거나 잃은 만큼을 내 보유 칩(자산)에 반영한다.
  //  · 기준점(S.handBase)은 핸드 시작 시점의 스택 — 베팅으로 칩이 빠질 때마다 그만큼이 자산에서 차감된다.
  //  · 이미 반영한 변동(S.walletApplied)과의 차이만 더하므로 여러 번 불러도 중복 정산이 없다.
  function syncWallet(st) {
    st = st || S.table;
    if (!st || !st.seats) return 0;
    // 빠른 대전은 번 만큼만 적립(손해 반영 없음) — S.quick 이 먼저 풀려도 테이블에 남긴 표시로 판단한다
    if (S.quick || st.quickStack) return syncQuickWallet(st);
    var i = mySeatIdx();
    var me = st.seats[i];
    if (!me || !S.handBase || S.handBase[i] == null) return 0;
    var want = (me.chips || 0) - S.handBase[i];
    var d = want - (S.walletApplied || 0);
    if (!d) return 0;
    S.walletApplied = want;
    walletAdd(d);
    paintHome();
    return d;
  }

  // 핸드가 끝난 시점의 정산 (기존 호출부 호환)
  function settleWallet(st) {
    st = st || S.table;
    if (!st || !st.seats) return;
    syncWallet(st);
    paintHome();
  }

  /* ---------------- ⚡ 빠른 8인 대전 정산 ---------------- */
  // 규칙: 들어가면 잔고와 상관없이 항상 2,000원으로 시작하고,
  //       테이블에서 (2,000원 - 남은 칩)만큼 잃어도 내 잔고는 그대로, 번 만큼만 적립된다.
  function resetQuick() {
    repairQuickWallet(S.table);   // 어떤 이유로 잔고가 줄었어도 기준점 + 적립분으로 되돌리고 접는다
    S.quick = false;
    S.quickBaseWallet = 0;
    S.quickCreditedGain = 0;
  }

  // 빠른 대전은 내 지갑을 줄이지 않는다 — 이번 대전에서 내 지갑은 '기준점 + 적립분'이어야 한다.
  //  (프로필 스냅샷·기본값 2,000 같은 바깥 이유로 잔고가 낮아졌다면 여기서 되돌린다)
  function quickStackOf(st) { return (st && st.quickStack) || QUICK_STACK; }

  // ⚡ 빠른 대전: 들어갈 때 지갑 기준점 — 지갑(S.quickBaseWallet)과 테이블(st.quickBase)에 같이 남긴다
  function setQuickBase(st, n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    S.quickBaseWallet = n;
    st = st || S.table;
    if (st && (S.quick || st.quickStack)) st.quickBase = n;
    return n;
  }

  function quickBaseOf(st) {
    if (S.quick) return Math.max(0, Math.floor(S.quickBaseWallet || 0));
    if (st && typeof st.quickBase === 'number') return Math.max(0, Math.floor(st.quickBase));
    return Math.max(0, Math.floor(S.quickBaseWallet || 0));
  }

  function quickCreditedOf(st) {
    if (typeof (st && st.quickCredited) === 'number') return st.quickCredited;
    return S.quickCreditedGain || 0;
  }

  function quickWalletFloor(st) {
    return Math.max(0, quickBaseOf(st) + quickCreditedOf(st));
  }

  function repairQuickWallet(st) {
    st = st || S.table;
    if (!S.quick && !(st && st.quickStack)) return 0;
    var want = quickWalletFloor(st);
    if (walletChips() >= want) return 0;
    var d = want - walletChips();
    walletSet(want);
    flushWallet();
    paintHome();
    return d;
  }

  // 테이블에 남아 있는 내 칩 — 판 도중 베팅으로 팟에 나간 칩은 뺀, 화면에 보이는 '내 칩'
  function tableStack(seat) {
    if (!seat) return 0;
    return Math.max(0, (seat.chips || 0));
  }

  /* ⚡ 빠른 대전 — 지금 지갑에 있어야 할 금액
   *  · 기본(무료 스택 300,000원): 스택이 300,000원을 넘은 만큼(만원 단위)만 지갑에 적립된다. 잃어도 지갑은 줄지 않는다.
   *  · 파산 후 지갑/통장에서 내 돈을 꺼내 다시 앉은 뒤: 꺼낸 돈은 내 것이므로 스택 전체가 지갑 몫이다.
   *    (다시 파산하면 꺼낸 만큼 지갑이 줄어든다 — 예전에는 꺼내 쓴 돈이 지갑에 그대로 남아 있었다) */
  function quickDesiredWallet(st) {
    st = st || S.table;
    var base = quickBaseOf(st);
    var ownW = Math.max(0, Math.floor((st && st.quickOwnW) || 0));
    var own = ownW + Math.max(0, Math.floor((st && st.quickOwnB) || 0));
    var stack = (st && st.seats) ? tableStack(st.seats[mySeatIdx()]) : 0;
    if (own > 0) return Math.max(0, base - ownW + stack);
    return Math.max(0, base + Math.floor(Math.max(0, stack - quickStackOf(st)) / MIN_UNIT) * MIN_UNIT);
  }

  // (테이블 스택 - 기준)에서 이미 적립한 금액과의 차이만 더하므로 여러 번 불러도 중복 가산이 없고,
  // 잃은 만큼은 적립분에서만 돌아가 빠른 대전의 무료 기준선 밑으로는 지갑이 내려가지 않는다.
  function syncQuickWallet(st) {
    st = st || S.table;
    if (!st || !st.seats) return 0;
    var me = st.seats[mySeatIdx()];
    if (!me) return 0;
    var want = quickDesiredWallet(st) - quickBaseOf(st);
    var credited = quickCreditedOf(st);
    var d = want - credited;
    if (!d) { repairQuickWallet(st); return 0; }
    st.quickCredited = want;
    S.quickCreditedGain = want;
    walletAdd(d);
    paintHome();
    return d;
  }

  // 빠른 대전을 확정하고 접는다 (이미 적립된 수익은 그대로 남는다)
  function endQuickSession() {
    if (!S.quick && !(S.table && S.table.quickStack)) return;
    if (S.table) syncQuickWallet(S.table);
    flushWallet();
    resetQuick();
  }

  /* ---------------- 순차 쇼다운 공개 ---------------- */
  // 쇼다운 때 살아 있는 참가자의 패를 한 번에 열지 않고, 딜러 다음 좌석부터
  // 한 사람씩 카드를 까면서 그 사람이 완성한 최종 족보(조합)를 알려준다.
  var REVEAL_MS = { slow: 2400, normal: 1600, fast: 900 };   // 한 사람당 공개 간격 (조합을 읽을 시간)
  var REVEAL_HOLD_MS = 1000;                                 // 마지막 공개 → 결과 창 전 텀
  var seq = { key: '', order: [], shown: {}, step: 0, current: -1, active: false, timer: null, waiters: [], halt: '' };

  function revealGap() { return REVEAL_MS[S.tempoKey] || REVEAL_MS.normal; }

  // 딜러 다음 좌석부터 — 폴드하지 않고 카드가 남아 있는 좌석만
  function showdownOrderOf(st) {
    var n = st.seats.length, out = [];
    for (var k = 1; k <= n; k++) {
      var j = (st.button + k) % n, s = st.seats[j];
      if (!s || s.folded) continue;
      if (!s.cards || !s.cards.length) continue;
      out.push(j);
    }
    return out;
  }

  /* 쇼다운 공개 기준 키 — 중도 입장 대기석(extra)은 세지 않는다 */
  function seqKeyOf(st) {
    if (!st || !st.seats) return '0#0';
    var n = st.seats.filter(function (s) { return !s.sittingOut; }).length;
    return (st.handNo || 0) + '#' + n;
  }

  function seqStop() {
    if (seq.timer) { clearTimeout(seq.timer); seq.timer = null; }
    seq.active = false;
    seq.current = -1;
    seq.shown = {};
    seq.step = 0;
    seq.order = [];
  }

  function seqResolve() {
    var w = seq.waiters.slice();
    seq.waiters = [];
    w.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
  }

  // 순차 공개가 끝날 때까지 기다리는 프로미스 (쇼다운이 아니면 바로 통과)
  function revealWait() {
    return new Promise(function (resolve) {
      if (!seq.active) { resolve(); return; }
      seq.waiters.push(resolve);
    });
  }

  // 지금 이 좌석의 패를 보여도 되는지 (순차 공개 중에는 아직 차례가 아닌 좌석을 가린다)
  function seqShowFace(i) {
    if (!seq.active) return true;
    return !!seq.shown[i];
  }

  // 새 쇼다운을 감지해 순차 공개를 시작한다 (render 맨 앞에서 호출)
  function seqEnsure(st) {
    if (!st) return;
    if (st.phase !== 'showdown') {
      if (seq.active || seq.key) { seqStop(); seq.key = ''; seqResolve(); }
      return;
    }
    var key = seqKeyOf(st);
    if (seq.key === key) return;              // 이미 이번 판 공개를 시작했거나 끝냈다
    seq.key = key;
    seq.halt = '';
    seq.order = showdownOrderOf(st);
    seq.shown = {}; seq.step = 0; seq.current = -1;
    // 올인 런아웃에서 이미 모두의 패를 깠으면 사람별로 다시 까지 않는다 (바로 조합·결과로)
    if (S.runoutRevealedHand && S.runoutRevealedHand === st.handNo) {
      seq.order.forEach(function (i) { seq.shown[i] = 1; });
      seq.active = false;
      seqResolve();
      return;
    }
    seq.active = seq.order.length > 0;
    if (!seq.active) { seqResolve(); return; }
    seq.timer = setTimeout(function () { seq.timer = null; seqStep(key); }, 60);
  }

  function seqStep(key) {
    // 온라인 참가자는 방 상태가 갱신될 때마다 새 테이블 객체를 받는다 —
    // 객체 동일성이 아니라 판(핸드) 키로 이어서 진행해야 공개가 끊기지 않는다.
    var cur = S.table;
    if (!cur || seq.key !== key || seqKeyOf(cur) !== key || !seq.active) { seqAbort(key); return; }
    if (seq.step >= seq.order.length) { seqFinish(key); return; }
    var i = seq.order[seq.step++];
    seq.current = i;
    seq.shown[i] = 1;
    render();                                  // 카드 뒤집기 + 조합 배지
    if (seq.step >= seq.order.length) {
      seq.timer = setTimeout(function () { seq.timer = null; seqFinish(key); }, REVEAL_HOLD_MS);
    } else {
      seq.timer = setTimeout(function () { seq.timer = null; seqStep(key); }, revealGap());
    }
  }

  function seqFinish(key) {
    if (key && seq.key !== key) return;
    seq.active = false;
    seq.current = -1;
    seqResolve();
    render();                                  // 승자 표시 · 팟 이동은 마지막에
  }

  function seqAbort(key) {
    if (key && seq.key !== key) return;
    seqStop();
    seq.key = '';
    seqResolve();
  }

  // 방을 나가거나 테이블을 접을 때: 돌고 있던 공개 타이머를 즉시 정리
  // (이 판의 결과 창은 늦게 뜨지 않도록 halt 로 표시한다)
  function stopShowdownReveal() {
    if (seq.key) seq.halt = seq.key;
    var keepKey = seq.key;
    seqAbort('');
    seq.key = keepKey;          // 같은 판에서 다시 공개가 시작되지 않게 키를 남긴다
    endRunout();
    var el = $('sdSpot');
    if (el) { el.dataset.show = '0'; el.setAttribute('aria-hidden', 'true'); }
    spotKey = '';
    document.body.classList.remove('sd-on');
    // 남아 있는 공개 강조도 즉시 벗긴다 (다음 렌더를 기다리지 않는다)
    S.seatEls.forEach(function (se) {
      se.el.classList.remove('revealing');
      if (se.el.dataset.spot) delete se.el.dataset.spot;
    });
  }

  /* ---------------- 올인 런아웃: 핸드 먼저 → 공통패를 한 장씩 ---------------- */
  // 전원 올인(더 베팅할 사람이 1명 이하)으로 더 이상 베팅이 없을 때만,
  // 1) 폴드하지 않은 모든 사람의 홀카드를 먼저 앞면으로 공개하고(잠깐 보여 준다)
  // 2) 남은 공통패를 1장 공개 → 2초 → 다음 1장 순으로 깔아 긴장감을 만든다.
  var RUNOUT_GAP_MS = 2000;
  var RUNOUT_HANDS_MS = 1200;      // 홀카드를 다 깐 뒤 첫 공통패까지의 텀
  function runoutGap() { return S.runoutGap || RUNOUT_GAP_MS; }
  function runoutHandsGap() { return S.runoutGap ? Math.min(RUNOUT_HANDS_MS, S.runoutGap) : RUNOUT_HANDS_MS; }
  function waitMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function runoutSituation(st) {
    try { return !!(H.isRunout && H.isRunout(st)); } catch (e) { return false; }
  }

  function beginRunout(st, from) {
    S.runoutHand = st.handNo;
    S.boardLimit = Math.max(0, from || 0);
    document.body.classList.add('running-out');
    // 남은 공통패보다 먼저 모두의 핸드를 깐다 (온라인은 방장 엔진 → 방 문서 → 참가자 화면 순서로 전달)
    try {
      if (H.revealLiveCards) H.revealLiveCards(st);
      S.runoutRevealedHand = st.handNo;
    } catch (e) { /* ignore */ }
  }

  function endRunout() {
    S.runoutHand = 0;
    S.boardLimit = 0;
    document.body.classList.remove('running-out');
  }

  // 화면에 보이는 공통패 수 — 런아웃 중에는 아직 안 깐 카드를 가린다
  function communityVisible(st) {
    if (!st || !st.community) return 0;
    // 참가자 화면(방장이 깐 만큼만 받은 상태)은 그대로 보여 준다
    if (typeof st.boardLimit === 'number') return Math.min(st.community.length, Math.max(0, st.boardLimit));
    if (!S.runoutHand || S.runoutHand !== st.handNo) return st.community.length;
    return Math.min(st.community.length, Math.max(0, S.boardLimit || 0));
  }

  // 아직 안 깐 공통패가 있는 동안에는 분석도 숨긴다 (결과 미리보기 방지)
  function runoutHiding() {
    var st = S.table;
    if (!st || !st.community) return false;
    // v8.2.1 — 참가자 화면: 방장이 아직 다 안 깔았다고 알려 준 상태(runout)
    if (st.runout) return true;
    if (!S.runoutHand || S.runoutHand !== st.handNo) return false;
    return st.community.length > communityVisible(st);
  }

  // 한 스트리트 진행 — 올인 런아웃이면 남은 스트리트를 모두 정산해 두고 화면에는 한 장씩만 깐다.
  //  v8.2.1 — 예전에는 스트리트가 바뀔 때마다 hostLoop 가 settleStep 을 다시 불러,
  //   플랍 3장째와 턴 카드가 붙어 나오거나(간격 없음), 화면 복귀·워치독이 hostLoop 를 다시 부르면
  //   두 루프가 겹쳐 카드가 뒤로 갔다 앞으로 가는 문제가 있었다. 이제 한 번에 정산하고 한 루프로만 깐다.
  async function settleStep(st, paint) {
    var before = (st.community || []).length;
    var run = runoutSituation(st);
    var evs = H.settle(st);
    /* v8.6.0 — 상경 '판 엎기': 쇼다운 직전에 보스가 판을 무효로 엎는다 */
    if (st.phase === 'showdown' && ch2MaybeFlip(st)) evs = [];
    if (!run) { if (paint) paint(); return evs; }
    if (S.runoutHand !== st.handNo) {
      beginRunout(st, before);   // 홀카드 전원 공개 (이미 깐 공통패는 그대로 두고 나머지는 가림)
      if (paint) paint();
      await waitMs(runoutHandsGap());
      if (S.table !== st) return evs;
    }
    // 남은 스트리트(플랍·턴·리버)를 미리 모두 정산 — 보드는 S.boardLimit 으로 가려 둔다
    var guard = 0;
    while (guard++ < 5 && runoutSituation(st)) {
      var n0 = st.community.length;
      evs = evs.concat(H.settle(st));
      if (st.phase === 'showdown' && ch2MaybeFlip(st)) { evs = []; break; }
      if (st.community.length === n0) break;
    }
    if (st.phase === 'handover' && st.results && st.results.voidHand) { endRunout(); S.boardLimit = 0; return evs; }
    for (var k = Math.max(1, (S.boardLimit || 0) + 1); k <= st.community.length; k++) {
      if (S.table !== st) return evs;          // 방을 나갔거나 테이블을 쳤으면 중단
      S.boardLimit = Math.max(S.boardLimit || 0, k);   // 뒤로 가지 않는다
      if (paint) paint();
      await waitMs(runoutGap());
    }
    if (S.table !== st) return evs;
    S.boardLimit = st.community.length;
    return evs;
  }

  // 족보의 주인공(핵심 카드)이 제목만 봐도 보이는 이름
  //  '8 원 페어' · '9 & 6 투 페어' · 'K 트리플' · '하트 8 플러시' · '8 & K 풀 하우스' · 'Q 포카드'
  //  'J 하이 스트레이트' · '하트 9 스트레이트 플러시' · '스페이드 로열 스트레이트 플러시' · 'A 하이'
  function handTitleOf(h) {
    if (!h) return '';
    var t = h.tie || [], L = H.rankLabel, SN = H.SUIT_NAME || {};
    var suit = SN[h.suit] || '';
    var rank = function (r) { return L(r); };
    switch (h.cat) {
      case 8:
        return (suit ? suit + ' ' : '') + (t[0] === 14 ? '로열 스트레이트 플러시' : rank(t[0]) + ' 스트레이트 플러시');
      case 7: return L(t[0]) + ' 포카드';
      case 6: return L(t[0]) + ' & ' + L(t[1]) + ' 풀 하우스';
      case 5: return (suit ? suit + ' ' : '') + L(t[0]) + ' 플러시';
      case 4: return rank(t[0]) + ' 하이 스트레이트';
      case 3: return L(t[0]) + ' 트리플';
      case 2: return L(t[0]) + ' & ' + L(t[1]) + ' 투 페어';
      case 1: return L(t[0]) + ' 원 페어';
      default: return L(t[0]) + ' 하이';
    }
  }

  // 족보 → 짧은 조합 이름 (좌석 배지·직전 판 목록) — 핵심 카드가 그대로 보인다
  function handComboText(h) {
    return handTitleOf(h);
  }

  // 좌석별 최종 조합 (판이 바뀌기 전까지 캐시)
  var comboCache = { sig: '', map: {} };
  function combosOf(st) {
    // 홀카드는 온라인 참가자 화면에서 쇼다운 직전에야 도착한다 — 카드까지 서명에 넣어야 캐시가 상하지 않는다
    var sig = (st.handNo || 0) + '|' + st.phase + '|' + st.community.map(H.cardId).join('') +
      '|' + st.seats.map(function (s) { return s.folded ? 'f' : (s.cards || []).map(H.cardId).join(''); }).join(',');
    if (comboCache.sig === sig) return comboCache.map;
    var map = {};
    var hands = {};
    if (st.community.length >= 3) {
      st.seats.forEach(function (s, i) {
        if (s.folded || !s.cards || s.cards.length < 2) return;
        var h = seatHandOf(st, i);
        if (h) hands[i] = h;
        var txt = handComboText(h);
        if (txt) map[i] = txt;
      });
    }
    comboCache = { sig: sig, map: map, hands: hands };
    return map;
  }

  // 좌석의 최종 족보 — combosOf 캐시를 재사용해 매 렌더마다 다시 계산하지 않는다
  function seatHandCached(st, i) {
    combosOf(st);
    var h = comboCache.hands && comboCache.hands[i];
    return h || seatHandOf(st, i);
  }

  /* ---------------- 중앙 조합 스포트라이트 ---------------- */
  // 쇼다운에서 지금 패를 까는 사람의 최종 조합을 테이블 가운데에 띄운다.
  // 족보 등급(1~4)이 올라갈수록 연출이 세련되게 강해진다.
  var SPOT_TIER_LABEL = { 1: '베이직', 2: '클래식', 3: '프리미엄', 4: '시그니처' };

  function spotTierOfHand(h) {
    if (!h) return 1;
    if (h.cat >= 6) return 4;        // 풀 하우스 · 포카드 · 스트레이트 플러시 · 로열
    if (h.cat >= 3) return 3;        // 트리플 · 스트레이트 · 플러시
    if (h.cat >= 1) return 2;        // 원 페어 · 투 페어
    return 1;                        // 하이카드
  }

  function spotNameOf(h) {
    return handTitleOf(h);
  }

  // 스트레이트 계열 5장을 읽기 좋은 순서로 (휠은 A·2·3·4·5)
  function straightRanks(t) {
    var L = H.rankLabel;
    if (!t || !t.length) return '';
    if (t[0] === 5) return 'A·2·3·4·5';
    var out = [];
    for (var r = t[0] - 4; r <= t[0]; r++) out.push(L(r));
    return out.join('·');
  }

  // 제목 아래에 붙는 한 줄 — 무엇이 몇 장이고 키커가 무엇인지
  //  '8 한 쌍 · 키커 A·J·4' · '8 트리플 + K 페어' · '하트 5장 · 8·7·5·4·2' · '키커 K·Q·8·5'
  function spotDetailOf(h) {
    if (!h) return '';
    var t = h.tie || [], L = H.rankLabel, SN = H.SUIT_NAME || {};
    var kick = function (from, n) { return t.slice(from, from + n).map(L).join('·'); };
    var suit = SN[h.suit] || '';
    switch (h.cat) {
      case 8:
        return (suit ? suit + ' 5장 · ' : '') + straightRanks(t);
      case 7: return L(t[0]) + ' 4장 · 키커 ' + L(t[1]);
      case 6: return L(t[0]) + ' 트리플 + ' + L(t[1]) + ' 페어';
      case 5: return (suit ? suit + ' 5장 · ' : '') + t.slice(0, 5).map(L).join('·');
      case 4: return straightRanks(t) + ' · ' + L(t[0]) + ' 하이';
      case 3: return L(t[0]) + ' 세 장 · 키커 ' + kick(1, 2);
      case 2: return L(t[0]) + '·' + L(t[1]) + ' 두 쌍 · 키커 ' + L(t[2]);
      case 1: return L(t[0]) + ' 한 쌍 · 키커 ' + kick(1, 3);
      default: return '키커 ' + kick(1, 4);
    }
  }

  // 이 좌석의 조합을 스포트라이트에 올릴 정보로 정리한다
  function spotInfoOf(st, i) {
    var seat = st && st.seats && st.seats[i];
    if (!seat) return null;
    var hand = seatHandCached(st, i);
    var hole = seatHole(st, i) || [];
    var holes = {};
    hole.forEach(function (c) { holes[H.cardId(c)] = 1; });
    var used = (hand && hand.best) ? hand.best.slice() : [];
    used.sort(function (a, b) { return b.r - a.r || 0; });
    var holeN = 0;
    var chips = used.map(function (c) {
      var isHole = !!holes[H.cardId(c)];
      if (isHole) holeN++;
      return {
        r: H.rankLabel(c.r), s: H.SUIT_SYMBOL[c.s] || '',
        red: c.s === 'h' || c.s === 'd', hole: isHole
      };
    });
    var tier = spotTierOfHand(hand);
    return {
      seat: i, hand: hand, tier: tier, tierLabel: SPOT_TIER_LABEL[tier],
      name: spotNameOf(hand), detail: spotDetailOf(hand), chips: chips, holeN: holeN,
      src: !used.length ? '' : (holeN === 0 ? '보드 5장으로 완성' : '홀카드 ' + holeN + ' + 보드 ' + (5 - holeN))
    };
  }

  var spotKey = '';

  // 카드 자리 — 기본은 팟 위(카드 → 팟 → 보드 순으로 가지런히).
  // 지금 까는 사람의 패를 가리게 되면 보드 아래로 내린다. 까는 사람의 카드는 어떤 경우에도 가리지 않는다.
  function spotPlace(el) {
    var wrap = $('tableWrap');
    var comm = $('community');
    if (!wrap || !comm) return;
    var w = wrap.getBoundingClientRect();
    if (!w.height || !el.offsetHeight) return;
    var h = el.offsetHeight;
    var commR = comm.getBoundingClientRect();
    var pot = document.querySelector('.pot-pill');
    var potR = pot ? pot.getBoundingClientRect() : commR;

    var high = potR.top - w.top - 5 - h;                      // 팟 위 — 기본 자리
    var low = commR.bottom - w.top + 10;                      // 보드 아래
    var cur = (seq.current >= 0 && S.seatEls[seq.current]) ? S.seatEls[seq.current].el : null;
    var cover = function (top) {
      if (!cur) return 0;
      var b = cur.getBoundingClientRect();
      var cx0 = w.left + w.width / 2 - el.offsetWidth / 2 + 6;
      var cx1 = w.left + w.width / 2 + el.offsetWidth / 2 - 6;
      if (b.right < cx0 || b.left > cx1) return 0;            // 가로로 안 겹치면 상관없다
      var o = Math.min(top + h, b.bottom - w.top) - Math.max(top, b.top - w.top);
      return o > 0 ? o : 0;
    };
    var pos = 'high';
    var hiC = cover(high);
    if (hiC > 6 && cover(low) < hiC) pos = 'low';
    var top = Math.max(4, Math.min(w.height - h - 4, Math.round(pos === 'high' ? high : low)));
    el.style.top = top + 'px';
    el.dataset.pos = pos;
  }

  function spotEnter(el) {
    var inner = el.querySelector('.sd-in');
    if (!inner) return;
    inner.classList.remove('in');
    if (!S.anim) return;
    void inner.offsetWidth;                    // 등장 동작을 처음부터 다시 시작
    inner.classList.add('in');
  }

  function paintSpot(el, st, i, info) {
    var seat = st.seats[i];
    setText('sdAv', avatarChar(seat.name));
    setText('sdNm', seat.name);
    var me = $('sdMe');
    if (me) me.hidden = (i !== mySeatIdx() || String(seat.name || '').trim() === '나');
    setText('sdStep', Math.min(seq.step, seq.order.length) + ' / ' + seq.order.length);
    setText('sdBadge', info.tierLabel);
    var nm = $('sdName');
    if (nm) {
      nm.textContent = info.name || '패 공개';
      var nlen = (info.name || '').length;
      nm.classList.toggle('long', nlen >= 8);
      nm.classList.toggle('xlong', nlen >= 13);     // '스페이드 로열 스트레이트 플러시' — 한 줄 유지
    }
    setText('sdDetail', info.detail || '');
    setText('sdSrc', info.src || '');
    var box = $('sdChips');
    if (box) {
      paint(box, info.chips.map(function (c) {
        return '<span class="sd-chip' + (c.hole ? ' hole' : '') + (c.red ? ' red' : '') + '">' +
          esc(c.r) + '<i class="s">' + esc(c.s) + '</i></span>';
      }).join(''));
    }
  }

  // render()에서 호출 — 지금 까는 좌석의 조합 카드를 갱신/표시/숨김
  function renderSpotlight(st) {
    var el = $('sdSpot');
    if (!el) return;
    var live = !!(seq.active && seq.current >= 0 && st && st.seats && st.seats[seq.current]);
    if (!live) {
      if (el.dataset.show !== '0') {
        el.dataset.show = '0';
        el.setAttribute('aria-hidden', 'true');
      }
      document.body.classList.remove('sd-on');
      spotKey = '';
      return;
    }
    var i = seq.current;
    var info = spotInfoOf(st, i);
    var key = (st.handNo || 0) + '|' + i + '|' + seq.step + '|' + (info.hand ? info.hand.cat : 'x');
    document.body.classList.add('sd-on');
    if (spotKey === key && el.dataset.show === '1') { spotPlace(el); return; }   // 같은 사람 · 같은 차례: 그대로
    spotKey = key;
    paintSpot(el, st, i, info);
    el.dataset.tier = String(info.tier);
    el.dataset.cat = info.hand ? String(info.hand.cat) : '';
    el.dataset.seat = String(i);
    el.dataset.show = '1';
    el.setAttribute('aria-hidden', 'false');
    spotPlace(el);
    spotEnter(el);
  }

  function render() {
    var st = S.table;
    if (!st) return;
    // 좌석 구성(수 + 사람 + 대기석)이 바뀌었으면 좌석 DOM 을 다시 만든다 —
    //  방장 엔진에 중도 입장 좌석이 늘어도 화면에는 안 생기던 문제(새 사람이 테이블에 안 보임)를 막는다.
    //  개수가 같아도(대기석 1명 → 실좌석 1명 승격) 반드시 다시 만든다.
    if (S.seatEls.length !== seatDomCount(st) || S.seatSig !== seatLayoutSig(st)) {
      buildSeats();
      S.posCount = -1;
    }
    seqEnsure(st);                             // 쇼다운이면 한 사람씩 공개 시작
    if (S.runoutHand && S.runoutHand !== st.handNo) endRunout();   // 새 핸드 → 런아웃 표시 해제
    if (S.posMySeat !== mySeatIdx() || S.posCount !== seatDomCount(st)) {
      S.posMySeat = mySeatIdx();
      S.posCount = seatDomCount(st);
      positionSeats();
    }
    var best = bestFive();
    var strong = strongInfo(best);
    /* v8.6.0 — 🚉 상경 일기: 기억상실(전체 가림) · 깜깜이(프리플랍 1장 가림) 중에는 족보 힐트를 숨김 */
    var ch2m = ch2MaskInfo(st);
    if (ch2m.all || ch2m.one >= 0) { best = null; strong = null; }
    // 올인 런아웃: 아직 안 깐 카드가 있으면 내 패 강조·분석을 잠시 숨긴다
    if (runoutHiding()) { best = null; strong = null; }
    var strongOnBoard = false;
    if (strong && best && best.hand.cat >= 1) {
      var meS = st.seats[mySeatIdx()];
      var usesHole = (meS.cards || []).some(function (c) { return best.set[H.cardId(c)]; });
      strongOnBoard = !usesHole;      // 보드만으로 완성된 패 → 보드 카드를 강조
    }

    // 새 핸드: 통계 기본값(블라인드 내기 전 칩)과 칩 애니메이션 기준점
    var hkey = handKey(st);
    if (S.handBaseKey !== hkey) {
      S.handBaseKey = hkey;
      S.statsHand = st.handNo;
      S.handBase = st.seats.map(function (s) { return (s.chips || 0) + (s.totalBet || 0); });
      S.walletApplied = 0;          // 새 판: 자산 반영 기준점도 새로
      S.lastTotalBet = st.seats.map(function () { return 0; });
      S.potFlewFor = 0;
    }
    if (st.phase === 'showdown' || st.phase === 'handover') recordStats(st, hkey);
    syncWallet(st);                 // 베팅·쇼다운으로 내 칩이 바뀔 때마다 즉시 자산에 반영

    // 내 칩
    $('myChips').innerHTML = '<span>칩</span><b>' + money(st.seats[mySeatIdx()].chips) + '</b><i>원</i>';

    // 파산 → 관전자 모드 (내 좌석은 카드를 받지 않고, 상대 패가 앞면으로 보인다)
    S.spectate = isSpectating();
    if (((st.seats[mySeatIdx()] || {}).chips || 0) > 0) {
      spectateTold = false;                 // 다시 앉았으니 다음 파산 때 한 번 더 안내
      if (S.rejoinChips > 0) S.rejoinChips = 0;   // 대기 중이던 재참여는 이미 반영됨
    }
    renderLeaveReserve();                   // v8.5.1 — 나가기 예약 버튼·띠 상태를 판 단계에 맞춘다
    paintSpectatorBar();

    // 팟/보드
    $('potVal').textContent = money(H.potOf(st));
    var phaseNames = { idle: '대기', preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버', showdown: '쇼다운', handover: '핸드 종료' };
    var phaseTxt = phaseNames[st.phase] || '';
    /* v8.2.1 — 올인 런아웃 중에는 화면에 깐 만큼만 단계를 부른다 (방장·참가자 화면이 같은 말을 쓰게) */
    if (S.runoutHand === st.handNo && st.phase !== 'showdown' && st.phase !== 'handover') {
      var visNow = communityVisible(st);
      phaseTxt = visNow >= 5 ? '리버' : visNow >= 4 ? '턴' : visNow >= 3 ? '플랍' : '프리플랍';
    }
    var matchOn = S.mode !== 'online' && matchLimit() > 0 && st.handNo > 0;
    var combos = combosOf(st);
    var pl = $('phaseLine');
    if (st.phase === 'showdown') {
      // 쇼다운: 지금 까는 사람의 조합은 테이블 가운데 스포트라이트 카드가 설명하고,
      // 이 줄은 공개 진행 상황만 담담하게 보여 준다.
      pl.classList.add('showdown');
      var total = seq.order.length;
      if (seq.active && seq.current >= 0 && total) {
        pl.innerHTML = '<b class="rev-who">패 공개</b><span class="rev-hand">' +
          Math.min(seq.step, total) + ' / ' + total + '</span>';
      } else {
        pl.innerHTML = '<b class="rev-who">쇼다운</b><span class="rev-hand">' +
          (total ? '전원 공개 완료' : '패 공개') + '</span>';
      }
      renderSpotlight(st);                    // 가운데 조합 설명 카드
    } else {
      renderSpotlight(st);
      pl.classList.remove('showdown');
      var runNote = (S.runoutHand === st.handNo && st.community.length > communityVisible(st))
        ? '<span class="run-note">카드 공개 중</span>' : '';
      pl.innerHTML = phaseTxt + (matchOn
        ? '<span class="match-tag">매치 ' + Math.min(st.handNo, matchLimit()) + '/' + matchLimit() + '</span>'
        : '') + runNote;
    }

    var comm = $('community');
    var visCount = communityVisible(st);
    var boardSig = st.community.slice(0, visCount).map(H.cardId).join('') + '|' + st.handNo + '|' + visCount;
    if (comm.dataset.sig !== boardSig) {
      var sameHand = comm.dataset.hand === String(st.handNo);
      var prevCount = Number(comm.dataset.count || 0);
      comm.innerHTML = '';
      for (var k = 0; k < 5; k++) {
        var c = k < visCount ? st.community[k] : null;
        if (c) {
          var fresh = !sameHand || k >= prevCount;
          var opts = { hl: !!(best && best.set[H.cardId(c)]) };
          if (strongOnBoard && opts.hl && strong) { opts.strong = true; opts.tier = strong.tier; }
          if (fresh && S.anim) opts.flip = Math.round((k - (sameHand ? prevCount : 0)) * 120 * (S.tempo || 1));
          comm.appendChild(cardEl(c, opts));
        } else {
          comm.appendChild(cardEl(null, { placeholder: true }));
        }
      }
      comm.dataset.sig = boardSig;
      comm.dataset.hand = String(st.handNo);
      comm.dataset.count = String(visCount);
      S.prevCount = visCount;
      S.lastBoardSig = boardSig;
    } else {
      // 하이라이트만 갱신
      Array.prototype.forEach.call(comm.children, function (slot, idx) {
        var c = idx < visCount ? st.community[idx] : null;
        if (!c) return;
        var el = slot.classList.contains('card') ? slot : slot.querySelector('.card');
        if (!el) return;
        var inSet = !!(best && best.set[H.cardId(c)]);
        el.classList.toggle('hl', inSet);
        var hot = !!(inSet && strongOnBoard);
        el.classList.toggle('strong', hot);
        if (hot && strong) el.dataset.tier = String(strong.tier);
      });
    }

    // 좌석
    var turnKey = st.handNo + '|' + st.phase + '|' + st.toAct;
    var myTurnNow = isMyTurnNow(st);
    document.body.classList.toggle('my-turn', myTurnNow);
    var actBar = $('actions');
    if (actBar) actBar.classList.toggle('my-turn', myTurnNow);
    // 지금 까는 좌석의 족보 등급 — 좌석 연출의 강도도 등급을 따른다
    var spotTierNow = (seq.active && seq.current >= 0) ? spotInfoOf(st, seq.current).tier : 0;
    st.seats.forEach(function (seat, i) {
      var ref = S.seatEls[i];
      if (!ref) return;
      var isTurn = st.toAct === i && st.phase !== 'showdown' && st.phase !== 'handover';
      var seqLive = seq.active;                       // 순차 공개가 진행 중인가
      var waiting = !!seat.sittingOut && !seat.folded;
      var isOut = !!seat.out || (i === mySeatIdx() && S.spectate);   // 칩이 없어 이번 판을 관전 중
      ref.el.classList.toggle('active', isTurn);
      ref.el.classList.toggle('folded', !!seat.folded);
      ref.el.classList.toggle('waiting', waiting);
      // 승자 표시·팟 이동은 모든 패가 까진 뒤에 (공개 순서가 미리 새지 않도록)
      ref.el.classList.toggle('winner', seat.winAmount > 0 && !seqLive);
      ref.el.classList.toggle('revealing', seqLive && seq.current === i);
      // 등급별 좌석 연출 (1: 발광 없음 · 2: 은은한 링 · 3: 골드 링 · 4: 골드 스포트라이트)
      if (seqLive && seq.current === i) ref.el.dataset.spot = String(spotTierNow || 1);
      else if (ref.el.dataset.spot) delete ref.el.dataset.spot;
      ref.el.classList.toggle('is-dealer', st.button === i && st.handNo > 0);
      ref.el.classList.toggle('left', !!seat.left);
      ref.el.classList.toggle('busted', isOut);
      ref.ch.textContent = money(seat.chips);
      // 좌석 아바타·테두리·칭호 (꾸미기 반영 — 내 좌석은 장착 아이템, 상대는 공개된 꾸미기)
      metaCall('paintSeat', ref.el, seat, i === mySeatIdx());

      // 턴 타이머 바
      if (isTurn) {
        if (S.turnKeyFor !== turnKey) {
          S.turnKeyFor = turnKey;
          ref.turn.classList.remove('run');
          void ref.turn.offsetWidth;
          ref.turn.classList.add('run');
          ref.turn.style.setProperty('--turn-ms', ((st.turnLimit || 60) * 1000) + 'ms');
        }
      } else {
        ref.turn.classList.remove('run');
        ref.wait.classList.remove('show');
      }

      var showFace = i === mySeatIdx()
        ? (!isOut && !!(seat.cards && seat.cards.length))
        : ((seat.revealed && seqShowFace(i)) || S.spectate);
      var seenKey = i + '|' + st.handNo;
      var myStrong = (i === mySeatIdx() && strong) ? strong : null;
      /* v7.4.2 — 카드 값이 없는 좌석(참가자 화면의 상대)도 이번 판에 살아 있으면 뒷면 2장을 그린다 */
      var holeCards = seat.cards || [];
      var backs = holeCards.length ? 0 : Math.max(0, Number(seat.backs) || 0);
      var holeCount = holeCards.length + backs;
      var maskKey = (i === mySeatIdx() && (ch2m.all || ch2m.one >= 0)) ? (ch2m.all ? 'A' : 'd' + ch2m.one) : '';
      var holeSig = st.handNo + '|' + holeCards.map(function (c) { return showFace ? H.cardId(c) : 'x'; }).join('') + '|' + backs + '|' + (showFace ? 'f' : 'b') + '|' + maskKey + '|' + (best && i === mySeatIdx() ? best.hand.cat : '') + '|' + (myStrong ? myStrong.tier + (strongOnBoard ? 'b' : 'h') : 0);
      if (ref.hole.dataset.sig !== holeSig) {
        ref.hole.innerHTML = '';
        var sdPhase = st.phase === 'showdown' || st.phase === 'handover';
        var firstDeal = !sdPhase && S.dealtSeats[i] !== st.handNo && holeCount > 0;
        var dv = S.anim ? dealVec(ref.el) : { dx: 0, dy: 0 };
        var order = dealOrder(st, i);
        var tp = (S.tempo || 1);
        holeCards.forEach(function (c, k) {
          var hl = i === mySeatIdx() && best && best.set[H.cardId(c)];
          var o = { hl: hl };
          // 좋은 패 강조: 내 홀카드(베스트 5장에 쓰인 장)에 금빛 발광
          if (myStrong && !strongOnBoard && (!best || best.hand.cat < 1 || best.set[H.cardId(c)])) {
            o.strong = true; o.tier = myStrong.tier;
          }
          if (S.anim && firstDeal) {
            var delay = Math.round((order * 85 + k * 40) * tp);
            o.deal = { dx: dv.dx, dy: dv.dy, rot: (i % 2 ? 9 : -9), delay: delay };
            if (showFace) o.flip = delay + Math.round(300 * tp);      // 뒷면으로 도착 → 3D 플립
            else o.faceDown = true;
          } else if (S.anim && showFace && !S.seenFace[seenKey]) {
            o.flip = Math.round((order * 60 + k * 60) * tp);          // 쇼다운 공개
          } else if (!showFace) {
            o.faceDown = true;
          }
          /* v8.6.0 — 상경 기믹: 내 홀카드 가림 (기억상실 전체 · 깜깜이/밀가루 1장) */
          if (i === mySeatIdx() && (ch2m.all || ch2m.one === k)) {
            o.faceDown = true;
            delete o.flip;
            o.ch2Mask = ch2m.all ? 'mask' : ((ch2B() && ch2B().id === 'daejeon') ? 'flour' : 'dark');
          }
          ref.hole.appendChild(cardEl(c, o));
        });
        for (var bk = 0; bk < backs; bk++) {
          var bo = { faceDown: true };
          if (S.anim && firstDeal) {
            bo.deal = { dx: dv.dx, dy: dv.dy, rot: (i % 2 ? 9 : -9), delay: Math.round((order * 85 + (holeCards.length + bk) * 40) * tp) };
          }
          ref.hole.appendChild(cardEl(null, bo));
        }
        ref.hole.style.visibility = holeCount ? 'visible' : 'hidden';
        ref.hole.dataset.sig = holeSig;
        if (holeCount) S.dealtSeats[i] = st.handNo;
        if (showFace) S.seenFace[seenKey] = 1;
      }
      var badgeMap = { fold: '폴드', check: '체크', call: '콜', bet: '벳', raise: '레이즈', allin: '올인' };
      // 폴드한 좌석도 무슨 행동을 했는지 배지로 보여 준다 (흐려진 좌석 + '폴드' 배지)
      var btxt = isOut ? '관전' : (badgeMap[seat.lastAction] || '');
      ref.badge.textContent = btxt;
      if (isOut) ref.badge.dataset.act = 'out';
      else if (btxt && seat.lastAction) ref.badge.dataset.act = seat.lastAction;
      else if (ref.badge.dataset.act) delete ref.badge.dataset.act;
      ref.badge.classList.toggle('show', !!btxt && !(st.phase === 'showdown' || st.phase === 'handover'));
      ref.bet.textContent = '🪙 ' + money(seat.bet);
      ref.el.classList.toggle('has-bet', seat.bet > 0 && !(st.phase === 'showdown' || st.phase === 'handover'));
      ref.win.textContent = '👑 +' + money(seat.winAmount) + '원';
      ref.win.classList.toggle('show', seat.winAmount > 0 && !seqLive);
      // 공개된 좌석의 최종 조합 배지 (예: '투 페어 · A·Q') — 중도 입장 대기 좌석은 안내 배지
      var combo = '';
      if (st.phase === 'showdown' && seat.revealed && !seat.folded && seat.cards.length && seqShowFace(i)) {
        combo = combos[i] || '';
      }
      if (ref.handtag) {
        var tagTxt = isOut ? '관전 중' : (waiting ? '다음 핸드부터' : combo);
        if (ref.handtag.textContent !== tagTxt) ref.handtag.textContent = tagTxt;
        ref.handtag.classList.toggle('long-name', (tagTxt || '').length >= 9);
        ref.handtag.classList.toggle('xlong', (tagTxt || '').length >= 13);
        ref.handtag.classList.toggle('waiting-tag', waiting);
        ref.handtag.classList.toggle('bust', isOut);
        ref.handtag.classList.toggle('show', !!tagTxt);
      }
      ref.el.classList.toggle('revealed', !!combo);
    });
    /* v8.2.3 — 한 좌석이라도 배지를 달고 있으면 모든 좌석에 배지 줄 높이를 잡아
       플레이트 높이를 같게 맞춘다(배지 없는 좌석만 짧아 보이던 문제) */
    (function () {
      var wrap = $('seats');
      if (!wrap) return;
      var any = false;
      for (var k = 0; k < S.seatEls.length; k++) {
        var tg = S.seatEls[k] && S.seatEls[k].tags;
        if (tg && tg.childElementCount > 0) { any = true; break; }
      }
      if (wrap.classList.contains('has-tags') !== any) wrap.classList.toggle('has-tags', any);
    })();

    // 베팅 칩이 팟으로 날아가는 효과
    if (S.anim) {
      var potEl = $('potVal').parentNode;
      st.seats.forEach(function (seat, i) {
        var prev = S.lastTotalBet[i] || 0;
        var now = seat.totalBet || 0;
        if (now > prev && S.seatEls[i]) flyChip(S.seatEls[i].el, potEl, now - prev, 0);
        S.lastTotalBet[i] = now;
      });
      // 쇼다운: 팟이 승자에게 모여 날아간다 (패를 다 깐 뒤)
      if ((st.phase === 'showdown' || st.phase === 'handover') && !seq.active && S.potFlewFor !== st.handNo) {
        S.potFlewFor = st.handNo;
        st.seats.forEach(function (seat, i) {
          if (seat.winAmount > 0 && S.seatEls[i]) {
            for (var k = 0; k < 4; k++) flyChip(potEl, S.seatEls[i].el, k === 0 ? seat.winAmount : 0, k * 100, true);
          }
        });
      }
    } else {
      S.lastTotalBet = st.seats.map(function (s) { return s.totalBet || 0; });
    }

    // 참가자(친구) 화면에서도 방장 화면처럼 액션 배지·칩 이동과 함께 효과음을 들려준다 (v8 · 섯다 v2.20.0 방식)
    //  · 서버 상태를 받아 그리는 참가자(isHost=false)만 — 방장은 자기 행동 때 이미 효과음을 낸다
    if (S.mode === 'online' && window.Online && window.Online.O && window.Online.O.user && window.Online.O.isHost === false) {
      var gActSig = st.handNo + '|' + st.phase + '|' + st.seats.map(function (s) { return (s.lastAction || '·') + (s.folded ? 'f' : '') + (s.allIn ? 'a' : ''); }).join(',');
      if (S._guestActSig && S._guestActSig !== gActSig) {
        if (S._guestHandNo && S._guestHandNo !== st.handNo) { sfx('deal'); }
        else if (S._guestPhase !== 'showdown' && (st.phase === 'showdown' || st.phase === 'handover')) { sfx('showdown'); }
        else {
          var changedAct = null;
          st.seats.forEach(function (s, i) {
            var key = st.handNo + '|' + (s.lastAction || '') + (s.folded ? 'f' : '') + (s.allIn ? 'a' : '');
            if (S._guestSeatAct && S._guestSeatAct[i] !== key && s.lastAction) changedAct = s.lastAction;
          });
          if (changedAct) sfx(changedAct === 'allin' ? 'allin' : changedAct === 'fold' ? 'fold' : changedAct === 'check' ? 'check' : (changedAct === 'bet' || changedAct === 'raise') ? 'raise' : 'call');
        }
      }
      S._guestActSig = gActSig;
      S._guestHandNo = st.handNo;
      S._guestPhase = st.phase;
      S._guestSeatAct = st.seats.map(function (s) { return st.handNo + '|' + (s.lastAction || '') + (s.folded ? 'f' : '') + (s.allIn ? 'a' : ''); });
    }

    renderActions();
    updateHelper(best, strong);
    renderAnalysis(best);
    renderPrevHand();
    renderChat();
    updateCountdown();
    /* v8.6.0 — 🚉 상경 일기: 도시별 배경·상단 보스 자금 바·기믹 HUD */
    ch2ApplyBoard(st);
    renderCh2Hud(st);
    ch2ApplyBtnOrder();
  }

  /* 좌석 → 팟(또는 팟 → 좌석)으로 칩이 날아가는 효과 */
  function flyChip(fromEl, toEl, amount, delay, big) {
    if (!S.anim || !fromEl || !toEl) return;
    var wrap = $('tableWrap');
    if (!wrap) return;
    var w = wrap.getBoundingClientRect();
    var a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    if (!a.width || !b.width) return;
    var chip = document.createElement('span');
    chip.className = 'chip-fly' + (big ? ' big' : '');
    if (amount) chip.textContent = '+' + money(amount);
    var ax = a.left + a.width / 2 - w.left, ay = a.top + a.height / 2 - w.top;
    var bx = b.left + b.width / 2 - w.left, by = b.top + b.height / 2 - w.top;
    chip.style.left = ax + 'px';
    chip.style.top = ay + 'px';
    wrap.appendChild(chip);
    setTimeout(function () {
      if (!chip.isConnected) return;
      chip.style.transform = 'translate(' + (bx - ax) + 'px,' + (by - ay) + 'px) scale(' + (big ? 1.05 : 0.72) + ')';
      chip.style.opacity = '0';
    }, 24 + (delay || 0));
    setTimeout(function () { if (chip.isConnected) chip.remove(); }, 900 + (delay || 0));
  }

  function turnKeyNow(st) { return st.handNo + '|' + st.phase + '|' + st.toAct; }
  function isMyTurnNow(st) {
    return st.toAct === mySeatIdx() && st.phase !== 'showdown' && st.phase !== 'handover';
  }
  function modalOpen() {
    return !!document.querySelector('.modal:not([hidden])');
  }

  // 싱글: 내 턴에 30초 제한 (모달을 열어 둔 동안은 잠시 멈춤)
  function syncLocalDeadline() {
    var st = S.table;
    if (!st || S.mode === 'online') return;
    if (!isMyTurnNow(st) || !S.turnLimitOn) { S.localTurnKey = ''; S.localDeadline = 0; return; }
    var key = turnKeyNow(st);
    if (S.localTurnKey !== key) { S.localTurnKey = key; S.localDeadline = Date.now() + S.turnLimitMs; }
    else if (modalOpen() || document.hidden || onHome()) S.localDeadline = Date.now() + S.turnLimitMs;
  }

  function activeDeadline(st) {
    if (st.turnDeadline) return st.turnDeadline;
    if (S.mode !== 'online' && isMyTurnNow(st) && S.localDeadline) return S.localDeadline;
    return null;
  }

  function updateCountdown() {
    var st = S.table;
    if (!st || !S.seatEls.length) return;
    syncLocalDeadline();
    var dl = activeDeadline(st);
    var secs = dl ? Math.max(0, Math.ceil((dl - Date.now()) / 1000)) : null;
    var urgent = secs !== null && secs <= 10;
    var warn = secs !== null && secs <= 15;
    var awayGrace = !!(st.turnDeadline && (st.turnLimit || 30) >= 60);
    var myTurn = isMyTurnNow(st);
    // 내 차례가 되면: 모바일에서 채팅 시트가 액션 버튼을 가리지 않게 잠시 접는다
    if (S.wasMyTurn !== myTurn) {
      S.wasMyTurn = myTurn;
      var wrapEl = $('analysis');
      if (myTurn && !isWide() && S.panelTab === 'chat' && wrapEl && wrapEl.classList.contains('open')) {
        closeAnalysis();
        toast('내 차례예요 · 채팅은 턴이 끝난 뒤에 이어서 해요');
      }
    }
    var total = Math.max(1, Number(st.turnLimit || 30)) * 1000;
    var left = dl ? Math.max(0, dl - Date.now()) : 0;

    /* 내 턴 배너 — 화면에 확실히 보이게 */
    var banner = $('turnBanner');
    if (banner) {
      var showBanner = myTurn && !onHome();
      banner.hidden = !showBanner;
      if (showBanner) {
        var sub = $('turnBannerSub');
        if (sub) sub.textContent = secs !== null ? ('남은 ' + secs + '초 · 지금 고르세요') : '액션을 골라 주세요';
        banner.classList.toggle('urgent', urgent);
      }
    }

    /* 남은 시간 진행 바 — 넓게, 줄어들고, 마지막 5초에는 색과 맥박으로 강조 */
    var prog = $('turnProgress'), bar = $('turnProgressBar');
    if (prog && bar) {
      var showBar = myTurn && secs !== null;
      prog.hidden = !showBar;
      prog.classList.toggle('urgent', urgent);
      prog.classList.toggle('warn', warn && !urgent);
      prog.classList.toggle('critical', secs !== null && secs <= 5);
      if (showBar) {
        var pct = Math.max(0, Math.min(100, (left / total) * 100));
        bar.style.width = pct.toFixed(1) + '%';
        var numEl = $('turnProgressNum');
        if (numEl) numEl.textContent = (awayGrace ? '대기 ' : '') + secs + '초';
      }
    }

    st.seats.forEach(function (seat, i) {
      var ref = S.seatEls[i];
      if (!ref || !ref.wait) return;
      var turn = st.toAct === i && st.phase !== 'showdown' && st.phase !== 'handover';
      if (turn && secs !== null) {
        ref.wait.textContent = (seat.left ? '나감 ' : awayGrace ? '재접속 대기 ' : '남은 시간 ') + secs + '초';
        ref.wait.classList.add('show');
        ref.wait.classList.toggle('urgent', urgent);
        ref.el.classList.toggle('urgent', urgent);
      } else {
        ref.wait.classList.remove('show');
        ref.el.classList.remove('urgent');
      }
    });
    var chip = $('turnChip');
    if (chip) {
      if (myTurn && secs !== null) {
        chip.hidden = false;
        chip.innerHTML = '<span>' + (awayGrace ? '재접속 대기' : '남은 시간') + '</span><b>' + secs + '</b><span>초</span>';
        chip.classList.toggle('urgent', urgent);
      } else {
        chip.hidden = true;
      }
    }
    var bar = $('roomWait');
    if (bar) {
      if (S.mode === 'online' && secs !== null && st.toAct !== null && st.phase !== 'showdown' && st.phase !== 'handover') {
        var who = st.seats[st.toAct] ? (st.toAct === mySeatIdx() ? '내 턴' : st.seats[st.toAct].name) : '';
        bar.textContent = who + ' ' + secs + '초';
        bar.hidden = false;
      } else {
        bar.hidden = true;
      }
    }
  }

  // 0.5초마다: 카운트다운 갱신 + 싱글 모드 자동 체크/폴드
  function tickTurn() {
    var st = S.table;
    if (!st) return;
    updateCountdown();
    if (S.mode === 'online') return;
    if (!S.turnLimitOn || !S.localDeadline || Date.now() < S.localDeadline) return;
    if (!isMyTurnNow(st)) return;
    var key = turnKeyNow(st);
    if (S.autoActedFor === key) return;
    S.autoActedFor = key;
    var la = H.legal(st, mySeatIdx());
    var sil3 = ch2Silenced(st);   // v8.6.0 — 분노 침묵 판: 시간 초과 시에도 폴드 대신 콜
    var act = la.canCheck ? { type: 'check' } : (sil3 ? { type: 'call' } : { type: 'fold' });
    toast('30초가 지나 자동으로 ' + (la.canCheck ? '체크' : act.type === 'call' ? '콜' : '폴드') + '했어요');
    humanAct(act);
  }

  /* ---------------- 도우미 ---------------- */
  function updateHelper(best, strong) {
    var st = S.table;
    var me = st.seats[mySeatIdx()];
    var handEl = $('helperHand'), hintEl = $('helperHint'), bar = $('strengthBar'), val = $('strengthVal');
    var badge = $('helperStrong');
    if (runoutHiding()) {
      handEl.textContent = '카드 공개 중…';
      hintEl.textContent = '남은 공통패를 한 장씩 까고 있어요 · 잠시만 기다려 주세요';
      bar.style.width = '0%'; val.textContent = '—';
      if (badge) badge.hidden = true;
      return;
    }
    /* v8.6.0 — 상경 기믹: 기억상실·깜깜이 중에는 내 패 도우미를 가린다 */
    var ch2mh = ch2MaskInfo(st);
    if (ch2mh.all || ch2mh.one >= 0) {
      handEl.textContent = ch2mh.all ? '🧠 기억상실 — 패를 잊었습니다' : '🌑 깜깜이 — 홀카드 1장 가려짐';
      hintEl.textContent = ch2mh.all ? '이번 판은 내 홀카드를 볼 수 없어요 · 다음 판을 기약하세요' : '프리플랍 동안 홀카드 1장이 뒷면으로 가려져 있어요';
      bar.style.width = '0%'; val.textContent = '??%';
      if (badge) badge.hidden = true;
      return;
    }
    if (!st.handNo || !me.cards.length) {
      handEl.textContent = '—'; hintEl.textContent = '게임을 시작하면 내 족보와 추천 액션을 알려드려요.';
      bar.style.width = '0%'; val.textContent = '—';
      if (badge) badge.hidden = true;
      return;
    }
    if (best) handEl.textContent = H.describe(best.hand);
    else handEl.textContent = me.cards.map(function (c) { return H.rankLabel(c.r) + H.SUIT_SYMBOL[c.s]; }).join(' ') + ' (프리플랍)';

    // 좋은 패 배지 — 티어가 바뀔 때만 팝 애니메이션을 다시 튼다
    if (badge) {
      if (strong && !me.folded) {
        var label = '🔥 ' + strong.tag + '!';
        if (badge.hidden || badge.dataset.tier !== String(strong.tier) || badge.textContent !== label) {
          badge.hidden = false;
          badge.dataset.tier = String(strong.tier);
          badge.textContent = label;
          badge.classList.remove('pop');
          void badge.offsetWidth;
          badge.classList.add('pop');
        }
      } else if (!badge.hidden) {
        badge.hidden = true;
        badge.dataset.tier = '';
      }
    }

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
      /* v8.6.0 — 🌀 어지러움: 승률·추천이 무작위로 흩어져 믿을 수 없게 된다 */
      if (ch2DizzyNow(st)) eq = 0.12 + Math.abs(Math.sin((Date.now() % 1200) / 170 + st.handNo * 1.7)) * 0.8;
      bar.style.width = Math.round(eq * 100) + '%';
      val.textContent = Math.round(eq * 100) + '%' + (ch2DizzyNow(st) ? ' 🌀' : '');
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
    if (ch2DizzyNow(st)) hint = '🌀 어지러움 — 승률과 추천이 흔들립니다 · ' + hint;
    hintEl.textContent = hint;
  }

  /* ---------------- 패 분석 패널 (내 패 vs 족보 · 승리 순위) ---------------- */
  function cardsText(cards) {
    return (cards || []).map(function (c) { return H.rankLabel(c.r) + H.SUIT_SYMBOL[c.s]; }).join(' ');
  }

  function analysisData() {
    var st = S.table;
    var me = st && st.seats[mySeatIdx()];
    if (!st || !me) return null;
    var sig = [st.handNo, st.community.map(H.cardId).join(''), (me.cards || []).map(H.cardId).join(''), me.folded ? 1 : 0].join('|');
    if (S.anCache.sig === sig) return S.anCache.data;
    var data = { idle: !st.handNo || !me.cards.length, folded: !!me.folded, cards: me.cards || [], an: null, eq: null };
    if (!data.idle) data.an = H.analyze(me.cards, st.community);
    data.eq = S.eqCache && S.eqCache.eq != null ? S.eqCache.eq : null;
    S.anCache = { sig: sig, data: data };
    return data;
  }

  function statOf(i) {
    var st = S.table;
    var fromView = st && st.stats && st.stats[i];
    var local = S.stats[i];
    return fromView || local || { wins: 0, hands: 0, delta: 0 };
  }

  function heroHtml(data) {
    if (!data) return '<div class="an-empty">게임을 시작하면 내 패와 족보 순위를 보여드려요.</div>';
    if (data.idle) return '<div class="an-empty">카드를 받으면 내 족보·승률·아웃츠를 세세하게 분석해 드려요.</div>';
    var an = data.an;
    if (an.stage === 'preflop') {
      var pk = an.hand && an.hand.pocket;
      return '<div class="an-hero-card">' +
        '<div class="an-hero-top"><b class="an-hand">' + cardsText(data.cards) + '</b>' +
        '<span class="an-tier soft">프리플랍</span></div>' +
        '<div class="an-sub">' + (pk ? '포켓 페어 — 한 장만 더 맞으면 트리플' : '아직 족보가 완성되지 않았어요. 보드 3장이 깔리면 순위가 나옵니다.') + '</div>' +
        '</div>';
    }
    var tier = an.tier;
    var tag = data.folded ? '<span class="an-tier fold">폴드</span>' : '<span class="an-tier">' + tier.n + ' / 10위</span>';
    return '<div class="an-hero-card">' +
      '<div class="an-hero-top"><b class="an-hand">' + an.label + '</b>' + tag + '</div>' +
      '<div class="an-sub">' + cardsText(data.cards) + ' + 보드 ' + S.table.community.length + '장 · ' + (an.goods[0] || tier.sample) + '</div>' +
      '</div>';
  }

  function gaugeHtml(data) {
    if (!data || data.idle) return '';
    var an = data.an;
    if (an.stage === 'preflop') {
      var eqPct = data.eq != null ? Math.round(data.eq * 100) : null;
      if (eqPct == null) return '';
      return '<div class="an-bar"><i style="width:' + eqPct + '%"></i></div>' +
        '<div class="an-bar-lbl"><span>약함</span><span class="mid">지금 승률 ' + eqPct + '%</span><span>강함</span></div>';
    }
    var n = an.tier.n;
    var p = Math.round(((10 - n) / 9) * 100);
    return '<div class="an-bar"><i style="width:' + p + '%"></i><span class="an-pin" style="left:' + p + '%"></span></div>' +
      '<div class="an-bar-lbl"><span>최강 · 로티플</span><span class="mid">10개 중 ' + n + '번째</span><span>최악 · 하이카드</span></div>';
  }

  function vsHtml(data) {
    if (!data || data.idle) return '';
    var an = data.an;
    if (an.stage === 'preflop') {
      return '<div class="an-tip">보드가 3장 깔리면 <b>나를 이기는 족보 / 내가 이기는 족보</b>가 여기에 나눠져요.</div>';
    }
    var hot = {};
    if (an.outs) an.outs.groups.forEach(function (g) { hot[g.cat] = g.n; });
    function rows(list, kind) {
      if (!list.length) return '<li class="none">' + (kind === 'better' ? '없음 — 내가 최강이에요' : '없음') + '</li>';
      return list.map(function (t) {
        var h = hot[t.cat] ? '<span class="hot">가능 ' + hot[t.cat] + '장</span>' : '';
        return '<li><span class="no">' + t.n + '</span><span class="nm">' + t.name + '</span>' +
          '<span class="ex">' + t.sample + '</span>' + h + '</li>';
      }).join('');
    }
    var openB = S.anVsOpen.better, openW = S.anVsOpen.worse;
    return '<div class="vs-group loss' + (openB ? ' open' : '') + '">' +
      '<button type="button" class="vs-head" data-vs="better"><b>▲ 나를 이기는 족보 <em>' + an.better.length + '</em></b><i>▾</i></button>' +
      '<ul>' + rows(an.better, 'better') + '</ul></div>' +
      '<div class="vs-group gain' + (openW ? ' open' : '') + '">' +
      '<button type="button" class="vs-head" data-vs="worse"><b>▼ 내가 이기는 족보 <em>' + an.worse.length + '</em></b><i>▾</i></button>' +
      '<ul>' + rows(an.worse, 'worse') + '</ul></div>';
  }

  function boardHtml(data) {
    if (!data || data.idle) return '';
    var an = data.an;
    if (an.stage === 'preflop') return '';
    var out = '<div class="an-sec">보드 위험</div>';
    if (!an.threats.length) out += '<div class="an-note-line">지금 보드에서 큰 위험은 보이지 않아요.</div>';
    else out += '<ul class="an-notes">' + an.threats.slice(0, 4).map(function (t) {
      return '<li class="' + t.level + '"><i>⚠</i>' + t.text + '</li>';
    }).join('') + '</ul>';
    if (an.goods.length) {
      out += '<ul class="an-good">' + an.goods.slice(0, 3).map(function (g) { return '<li><i>✓</i>' + g + '</li>'; }).join('') + '</ul>';
    }
    out += '<div class="an-sec">발전 가능성</div>';
    var o = an.outs;
    if (!o) {
      out += '<div class="an-note-line">리버까지 끝났어요. 지금 족보로 승부가 갈립니다.</div>';
    } else if (!o.n) {
      out += '<div class="an-note-line">더 좋아질 카드가 없어요 (아웃츠 0장). 지금 족보로만 이길 수 있어요.</div>';
    } else {
      var pctTxt = (o.pct * 100).toFixed(o.pct < 0.1 ? 1 : 0);
      out += '<div class="an-outs"><b>아웃츠 ' + o.n + '장</b>' +
        '<span>' + (o.toCome === 1 ? '다음 카드 ' : '턴·리버 ') + pctTxt + '% 확률</span></div>' +
        '<div class="an-out-chips">' + o.groups.map(function (g) {
          return '<span>' + g.name + ' <b>' + g.n + '</b></span>';
        }).join('') + '</div>' +
        '<div class="an-note-line">' + (o.toCome === 2 ? '리버까지 2장 남음 · ' : '') + '남은 카드 ' + o.left + '장 중 ' + o.n + '장이 내 족보를 올려줘요.</div>';
    }
    return out;
  }

  function rankHtml() {
    var st = S.table;
    if (!st) return '';
    var rows = st.seats.map(function (s, i) {
      var stt = statOf(i);
      return {
        i: i, name: s.name, me: i === mySeatIdx(), left: !!s.left,
        chips: s.chips || 0, wins: stt.wins || 0, hands: stt.hands || 0, delta: stt.delta || 0
      };
    });
    var mode = S.anSort;
    rows.sort(function (a, b) {
      if (mode === 'wins') {
        if (b.wins !== a.wins) return b.wins - a.wins;
        var ra = a.hands ? a.wins / a.hands : -1, rb = b.hands ? b.wins / b.hands : -1;
        if (rb !== ra) return rb - ra;
      } else if (mode === 'rate') {
        var xa = a.hands ? a.wins / a.hands : -1, xb = b.hands ? b.wins / b.hands : -1;
        if (xb !== xa) return xb - xa;
        if (b.wins !== a.wins) return b.wins - a.wins;
      }
      if (b.delta !== a.delta) return b.delta - a.delta;
      return b.chips - a.chips;
    });
    return rows.map(function (r, k) {
      var cls = 'an-rank' + (r.me ? ' me' : '') + (r.left ? ' gone' : '');
      var dcls = r.delta > 0 ? 'plus' : r.delta < 0 ? 'minus' : 'zero';
      var dtxt = (r.delta > 0 ? '+' : r.delta < 0 ? '-' : '') + money(Math.abs(r.delta));
      var rate = r.hands ? Math.round((r.wins / r.hands) * 100) : 0;
      return '<div class="' + cls + '">' +
        '<span class="no">' + (k + 1) + '</span>' +
        '<span class="who">' + r.name + meBadge(r.i, r.name) + (r.left ? '<b class="gone-tag">나감</b>' : '') + '</span>' +
        '<span class="delta ' + dcls + '">' + dtxt + '</span>' +
        '<span class="wl">' + r.wins + '승 <i>(' + r.hands + '판 · ' + rate + '%)</i></span>' +
        '</div>';
    }).join('');
  }

  function paint(el, html) {
    if (!el) return;
    if (el.dataset.sig === html) return;
    el.dataset.sig = html;
    el.innerHTML = html;
  }

  function renderAnalysis() {
    if (runoutHiding()) {
      paint($('anHero'), '<div class="an-empty">🃏 남은 공통패를 한 장씩 까는 중이에요.<br>모두 공개되면 내 패 분석이 나옵니다.</div>');
      paint($('anGauge'), '');
      paint($('anVs'), '');
      paint($('anBoard'), '');
      paint($('anRankList'), rankHtml());
      return;
    }
    var stA = S.table;
    /* v8.6.0 — 🚉 상경 기믹: 카드를 가린 판은 패 분석을 숨긴다 */
    var cmA = ch2MaskInfo(stA);
    if (cmA.all || cmA.one >= 0) {
      paint($('anHero'), '<div class="an-empty">' + (cmA.all
        ? '🧠 기억상실 — 패를 잊었습니다.<br>3초 뒤 뒤집혀 이번 판은 다시 볼 수 없어요.'
        : '🌑 깜깜이 — 프리플랍 동안 홀카드 1장이 가려져 있어요.') + '</div>');
      paint($('anGauge'), '');
      paint($('anVs'), '');
      paint($('anBoard'), '');
      paint($('anRankList'), rankHtml());
      return;
    }
    var data = analysisData();
    paint($('anHero'), heroHtml(data));
    if (ch2DizzyNow(stA)) {
      var dr = Math.round(20 + Math.abs(Math.sin(Date.now() / 300 + stA.handNo)) * 75);
      paint($('anGauge'), '<div class="an-bar"><i style="width:' + dr + '%"></i></div>' +
        '<div class="an-bar-lbl"><span>약함</span><span class="mid">🌀 어지러움 — 승률 ' + dr + '%</span><span>강함</span></div>');
      paint($('anVs'), '<div class="an-tip ch2-dizzy-note">🌀 어지러움 — 상대 비교와 추천이 무작위로 흔들려 믿을 수 없습니다.</div>');
      paint($('anBoard'), '');
    } else {
      paint($('anGauge'), gaugeHtml(data));
      paint($('anVs'), vsHtml(data));
      paint($('anBoard'), boardHtml(data));
    }
    paint($('anRankList'), rankHtml());
  }

  /* ---------------- 채팅 (패널 전환: 패 분석 ↔ 채팅) ---------------- */
  // 온라인 방: holdem_rooms/{roomId}.chat 배열(최근 40개)으로 실시간 동기화 (규칙 변경 없이 동작)
  // 싱글: 로컬 채팅 + 가끔 AI 한마디
  function chatIsOnline() {
    var O = onlineState();
    return !!(O && O.roomId && window.Online && window.Online.chatMessages);
  }

  function myChatName() {
    var O = onlineState();
    if (O && O.profile && O.profile.nickname) return O.profile.nickname;
    return '나';
  }

  function myChatUid() {
    var O = onlineState();
    return (O && O.uid) ? String(O.uid) : 'local-me';
  }

  function chatMessages() {
    if (chatIsOnline()) return window.Online.chatMessages() || [];
    return S.chat || [];
  }

  var AI_CHAT_LINES = [
    '좋은 패 같네요!', '이번 판은 접을게요', '콜!', '레이즈 한번 가볼까요?',
    '보드가 무섭네요…', '운이 없었어요', '아깝다!', '다음 판에 봐요', '체크로 갈게요', '올인 각인가요?'
  ];

  function localChatPush(msg) {
    S.chat = (S.chat || []).concat([msg]);
    if (S.chat.length > 40) S.chat = S.chat.slice(-40);
    renderChat();
    if (S.panelTab === 'chat' && analysisVisible()) S.chatSeenAt = Date.now();
  }

  function maybeAIReply() {
    var st = S.table;
    if (!st || !st.seats) return;
    var others = st.seats.filter(function (s, i) { return i !== mySeatIdx() && !s.isHuman; });
    if (!others.length) return;
    if (Math.random() > 0.6) return;
    var who = others[Math.floor(Math.random() * others.length)];
    var line = AI_CHAT_LINES[Math.floor(Math.random() * AI_CHAT_LINES.length)];
    clearTimeout(S.chatAI);
    S.chatAI = setTimeout(function () {
      localChatPush({ id: 'ai-' + Date.now() + '-' + (++S.chatSeq), uid: 'ai-' + (who.i || 0), name: who.name, text: line, ts: Date.now() });
    }, 1200 + Math.random() * 1600);
  }

  function sendChat(raw) {
    var text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!text) return false;
    if (text.length > 120) text = text.slice(0, 120);
    if (chatIsOnline()) {
      var p = window.Online.sendChat(text);
      if (p && p.catch) p.catch(function () { toast('채팅을 보내지 못했어요'); });
    } else {
      localChatPush({ id: 'me-' + Date.now() + '-' + (++S.chatSeq), uid: myChatUid(), name: myChatName(), text: text, ts: Date.now() });
      maybeAIReply();
    }
    S.chatSeenAt = Date.now();
    return true;
  }

  function analysisVisible() {
    var wrap = $('analysis');
    if (!wrap) return false;
    return isWide() || wrap.classList.contains('open');
  }

  function chatUnreadCount() {
    var me = myChatUid();
    var seen = S.chatSeenAt || 0;
    return chatMessages().filter(function (m) {
      return m && m.ts > seen && String(m.uid || '') !== me;
    }).length;
  }

  function chatRowHtml(m) {
    var me = String(m.uid || '') === myChatUid();
    var t = Number(m.ts || 0);
    var hhmm = '';
    if (t) {
      var d = new Date(t);
      hhmm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }
    return '<div class="chat-msg' + (me ? ' me' : '') + '">' +
      (me ? '' : '<span class="cm-who">' + esc(m.name || '?') + '</span>') +
      chatBodyHtml(m) +
      '<span class="cm-time">' + hhmm + '</span></div>';
  }

  /* 채팅 본문 — 사진 이모티콘 토큰([em:m01])은 그림으로, 일반 텍스트는 글자 그대로 */
  function chatBodyHtml(m) {
    var txt = String(m && m.text != null ? m.text : '');
    var em = (window.HM && window.HM.emoteFromText) ? window.HM.emoteFromText(txt) : null;
    if (em && em.img) {
      return '<span class="cm-body cm-emote" title="' + esc(em.name || '') + '">' +
        '<img class="cm-pic" src="' + esc(em.img) + '" alt="' + esc(em.name || '') + '" draggable="false"></span>';
    }
    return '<span class="cm-body">' + esc(txt) + '</span>';
  }

  function renderChat(force) {
    var box = $('chatList');
    if (!box) return;
    var list = chatMessages();
    // 목록이 그대로면 HTML 문자열을 새로 만들지 않는다 (렌더마다 40줄을 다시 만들던 비용)
    var quick = list.length + '|' + (list.length ? (list[list.length - 1].id || '') : '') + '|' + (myChatUid() || '');
    if (force || box.dataset.qsig !== quick) {
      var html = list.length
        ? list.map(chatRowHtml).join('')
        : '<div class="chat-empty">' + (chatIsOnline()
          ? '방에 있는 사람들과 이야기해 보세요. 보낸 메시지는 방 사람 모두에게 보여요.'
          : 'AI와 한마디 해 보세요. 보낸 말은 이 기기에만 저장돼요.') + '</div>';
      if (force || box.dataset.sig !== html) {
        var stick = true;
        if (box.scrollHeight > box.clientHeight + 4) {
          stick = (box.scrollHeight - box.scrollTop - box.clientHeight) < 40;
        }
        box.dataset.sig = html;
        box.innerHTML = html;
        if (stick || force) box.scrollTop = box.scrollHeight;
      }
      box.dataset.qsig = quick;
    }
    // 안 읽은 메시지 점 (패널 탭 + 상단 채팅 버튼)
    var dot = $('chatDot');
    var topDot = $('topChatDot');
    var n = (S.panelTab === 'chat' && analysisVisible()) ? 0 : chatUnreadCount();
    var label = n > 9 ? '9+' : String(n);
    [dot, topDot].forEach(function (d) {
      if (!d) return;
      d.hidden = n <= 0;
      if (d.textContent !== label) d.textContent = label;
    });
    metaCall('onChat', list, myChatUid());
  }

  function setPanelTab(tab) {
    S.panelTab = tab === 'chat' ? 'chat' : 'analysis';
    var wrap = $('analysis');
    if (wrap) wrap.classList.toggle('an-chat', S.panelTab === 'chat');
    var pane = $('chatPane');
    if (pane) pane.hidden = S.panelTab !== 'chat';
    Array.prototype.forEach.call(document.querySelectorAll('#anTabs .an-tab'), function (b) {
      var on = b.dataset.anTab === S.panelTab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (S.panelTab === 'chat') {
      S.chatSeenAt = Date.now();
      renderChat(true);
      if (!isWide()) setTimeout(function () { var el = $('chatInput'); if (el) { try { el.focus(); } catch (e) { /* ignore */ } } }, 80);
    } else {
      renderAnalysis();
    }
  }

  function isWide() {
    return window.matchMedia && window.matchMedia('(min-width:1080px)').matches;
  }

  function openAnalysis() {
    if (isWide()) {                       // 데스크톱: 오른쪽 패널은 늘 보이므로 탭만 패 분석으로
      document.body.classList.remove('an-hidden');
      setPanelTab('analysis');
      positionSeats();
      return;
    }
    renderAnalysis();
    setPanelTab('analysis');
    S.anOpen = true;
    $('analysis').classList.add('open');
    var bd = $('anBackdrop');
    if (bd) bd.hidden = false;
  }

  // 상단 💬 채팅 버튼 — 모바일은 채팅 시트를 바로, 데스크톱은 오른쪽 패널을 채팅 탭으로
  function openChatPanel() {
    document.body.classList.remove('an-hidden');
    setPanelTab('chat');
    if (isWide()) {
      positionSeats();
      setTimeout(function () { var el = $('chatInput'); if (el) { try { el.focus(); } catch (e) { /* ignore */ } } }, 40);
      return;
    }
    S.anOpen = true;
    $('analysis').classList.add('open');
    var bd = $('anBackdrop');
    if (bd) bd.hidden = false;
  }

  function closeAnalysis() {
    S.anOpen = false;
    /* v8.4.4 — 채팅 입력칸에 포커스가 남으면 폰 소프트 키보드가 내려가지 않아 베팅 버튼을 가린다 */
    var anEl = $('analysis');
    var ae = document.activeElement;
    if (anEl && ae && anEl.contains(ae) && ae.blur) { try { ae.blur(); } catch (e) { /* ignore */ } }
    $('analysis').classList.remove('open');
    var bd = $('anBackdrop');
    if (bd) bd.hidden = true;
    var btn = $('btnChat');
    if (btn) btn.setAttribute('aria-pressed', 'false');
  }

  /* ---------------- 홈(타이틀) 화면 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function onlineState() { return (window.Online && window.Online.O) ? window.Online.O : null; }

  function stampMs(v) {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'object') {
      if (typeof v.seconds === 'number') return v.seconds * 1000;
      if (typeof v.toMillis === 'function') { try { return v.toMillis(); } catch (e) { /* ignore */ } }
    }
    return 0;
  }

  function setText(id, txt) {
    var el = $(id);
    if (el && el.textContent !== String(txt)) el.textContent = String(txt);
  }

  function myChipBalance() {
    return walletChips();
  }

  /* =========================================================
     💱 원화 통장 + 4종류 칩 (v8 · 2026-12-17 개편)
     ---------------------------------------------------------
     · 모든 돈의 단위는 원(₩)이다. 기존 계정의 칩은 1칩 = 2원으로 일괄 환전했다.
     · 통장(bank): 원화 잔액. 게임에 걸리지 않고 안전하게 보관된다.
     · 지갑(wallet): 환전소에서 통장의 원을 바꾼 4종류 칩의 합계 금액.
         만원칩(10,000) · 10만원칩(100,000) · 50만원칩(500,000) · 100만원칩(1,000,000)
     · 지갑 금액은 항상 만원(10,000원) 단위로 유지된다. 게임 정산에서 만원 미만의
       잔돈이 생기면 자동으로 통장(원)으로 보낸다.
     ========================================================= */
  var MIN_UNIT = 10000;
  var CHIP_TYPES = [
    { key: 'c1', v: 10000, name: '만원칩', short: '1만', tone: 'red',
      body: '#c0392b', deep: '#8f2318', edge: '#f7efe0', ring: '#f7efe0', center: '#fbf4e6', ink: '#9b2418', text: '1만' },
    { key: 'c10', v: 100000, name: '10만원칩', short: '10만', tone: 'black',
      body: '#15191e', deep: '#0b0e11', edge: '#e6bf63', ring: '#e6bf63', center: '#f6e8c0', ink: '#1a1a1a', text: '10만' },
    { key: 'c50', v: 500000, name: '50만원칩', short: '50만', tone: 'purple',
      body: '#5b2a86', deep: '#3d1a5e', edge: '#ecdeff', ring: '#d8bdff', center: '#f4ecff', ink: '#48217a', text: '50만' },
    { key: 'c100', v: 1000000, name: '100만원칩', short: '100만', tone: 'gold',
      body: '#6e1423', deep: '#4a0c17', edge: '#f1d58a', ring: '#d9b45c', center: '#fbf1d2', ink: '#6e1423', text: '100만' }
  ];
  var START_CHIP_VALUE = 300000;    // 신규 계정·비로그인 시작 칩 (300,000원 = 10만원칩 3장)
  var QUICK_STACK = 300000;         // ⚡ 빠른 8인 대전은 잔고와 상관없이 항상 300,000원으로 시작
  var WALLET_KEY = 'holdem_chips_won';     // 비로그인 지갑(원)
  var BANK_KEY = 'holdem_bank_won';        // 비로그인 통장(원)
  var WALLET_BACKUP_KEY = 'holdem_chips_backup';   // 로그인 계정용 로컬 백업 { chips, at }
  var BANK_BACKUP_KEY = 'holdem_bank_backup';      // 로그인 계정용 통장 로컬 백업 { bank, at }
  var walletMem = null;
  var bankMem = null;

  function wonFmt(n) { return money(n) + '원'; }
  function snapUnit(n) { n = Math.floor(Number(n) || 0); return n - (n % MIN_UNIT); }

  /* 금액(원) → 4종류 칩 개수 [만원, 10만, 50만, 100만] (큰 칩부터 그리디) */
  function breakdownChips(won) {
    var left = Math.max(0, snapUnit(won));
    var out = [0, 0, 0, 0];
    for (var i = CHIP_TYPES.length - 1; i >= 0; i--) {
      var v = CHIP_TYPES[i].v;
      out[i] = Math.floor(left / v);
      left -= out[i] * v;
    }
    return out;
  }
  function chipsValueOf(counts) {
    var v = 0;
    for (var i = 0; i < CHIP_TYPES.length; i++) v += Math.max(0, Math.floor(Number(counts && counts[i]) || 0)) * CHIP_TYPES[i].v;
    return v;
  }
  /* 홈·환전소에서 보여 주는 보유 칩 개수 */
  function chipCounts() { return breakdownChips(walletChips()); }

  /* ---- 4종 칩 디자인 (실제 카지노 홀덤 칩: 엣지 스팟 · 안쪽 링 · 중앙 액면가) ---- */
  function chipSvg(i, cls) {
    var t = CHIP_TYPES[i];
    if (!t) return '';
    var fs = i === 3 ? 9.6 : (i === 2 ? 11.2 : 12.2);
    return '<svg class="pchip ' + (cls || '') + '" viewBox="0 0 64 64" role="img" aria-label="' + t.name + '" focusable="false">' +
      '<circle cx="32" cy="32" r="30" fill="' + t.deep + '"/>' +
      '<circle cx="32" cy="32" r="29.4" fill="' + t.body + '"/>' +
      '<circle cx="32" cy="32" r="27.3" fill="none" stroke="' + t.edge + '" stroke-width="6.2" pathLength="120" stroke-dasharray="7 8"/>' +
      '<circle cx="32" cy="32" r="22.6" fill="' + t.deep + '"/>' +
      '<circle cx="32" cy="32" r="21.6" fill="none" stroke="' + t.ring + '" stroke-width="1.5"/>' +
      '<circle cx="32" cy="32" r="18.4" fill="' + t.center + '"/>' +
      '<circle cx="32" cy="32" r="18.4" fill="none" stroke="' + t.body + '" stroke-width="1.1" opacity=".55"/>' +
      '<text x="32" y="' + (fs > 11 ? 36.2 : 35.6) + '" text-anchor="middle" font-size="' + fs + '" font-weight="800" font-family="-apple-system,BlinkMacSystemFont,Pretendard,Apple SD Gothic Neo,sans-serif" fill="' + t.ink + '" letter-spacing="-.4">' + t.text + '</text>' +
      '<path d="M32 8.4l1.8 2.6-1.8 2.6-1.8-2.6z" fill="' + t.edge + '" opacity=".9"/>' +
      '</svg>';
  }

  /* ---- 비로그인(기기 저장) ---- */
  function guestChips() {
    var raw = null;
    try { raw = localStorage.getItem(WALLET_KEY); } catch (e) { raw = null; }
    if (raw == null || raw === '' || !isFinite(Number(raw))) {
      // 예전(v7) 비로그인 저장값이 있으면 1원 = 2원으로 통장으로 옮긴다
      var oldC = null, oldB = null;
      try { oldC = localStorage.getItem('holdem_chips'); oldB = localStorage.getItem('holdem_bank'); } catch (e2) { /* ignore */ }
      if (oldC != null || oldB != null) {
        var bank0 = ((Number(oldC) || 0) + (Number(oldB) || 0)) * 2;
        try { localStorage.setItem(BANK_KEY, String(bank0)); localStorage.setItem(WALLET_KEY, '0'); } catch (e3) { /* ignore */ }
        bankMem = bank0; walletMem = 0;
        return 0;
      }
      return walletMem == null ? START_CHIP_VALUE : Math.max(0, Math.floor(walletMem));
    }
    walletMem = snapUnit(Number(raw));
    return walletMem;
  }

  function guestSetChips(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    var chips = snapUnit(n);
    var odd = n - chips;
    walletMem = chips;
    try { localStorage.setItem(WALLET_KEY, String(walletMem)); } catch (e) { /* ignore */ }
    if (odd > 0) guestSetBank(guestBank() + odd);       // 만원 미만 잔돈은 통장(원)으로 자동 환산
    return walletMem;
  }

  // 로그인 상태의 로컬 백업 — 서버 저장이 늦거나 실패해도 다음 접속에 마지막 값을 되살린다
  function writeChipsBackup(n) {
    try { localStorage.setItem(WALLET_BACKUP_KEY, JSON.stringify({ chips: Math.max(0, Math.floor(n || 0)), at: Date.now() })); } catch (e) { /* ignore */ }
  }

  /* 예전(v7) 프로필 → 원화 프로필 변환 (서버 마이그레이션 전에도 화면이 맞도록 메모리에서 처리) */
  function profileIsLegacy(p) {
    return !!p && p.wonV !== 2 && typeof p.bank !== 'number';
  }
  function syncProfileWon(p) {
    if (!p) return p;
    if (profileIsLegacy(p)) {
      var oldChips = Math.max(0, Math.floor(Number(p.chips) || 0));
      var oldBank = Math.max(0, Math.floor(Number(p.bankChips) || 0));
      p.bank = (oldChips + oldBank) * 2;
      p.chips = 0;
      p.wonV = 2;
    }
    if (typeof p.chips !== 'number' || !isFinite(p.chips)) p.chips = 0;
    if (typeof p.bank !== 'number' || !isFinite(p.bank)) p.bank = 0;
    p.chips = snapUnit(p.chips);
    p.bank = Math.max(0, Math.floor(p.bank));
    return p;
  }

  function walletChips() {
    var O = onlineState();
    if (O && O.user && O.profile) {
      syncProfileWon(O.profile);
      return Math.max(0, Math.floor(O.profile.chips || 0));
    }
    return guestChips();
  }

  function walletSet(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    var O = onlineState();
    if (O && O.user && O.profile) {
      syncProfileWon(O.profile);
      var chips = snapUnit(n);
      var odd = n - chips;
      writeChipsBackup(chips);
      if (odd > 0) bankSet(bankChips() + odd);       // 만원 미만 잔돈은 통장으로 자동 환산
      if (Math.floor(O.profile.chips || 0) !== chips) {
        O.profile.chips = chips;
        O.profile.wonV = 2;
        if (window.Online && window.Online.queueChips) window.Online.queueChips(chips);
        else if (window.Online && window.Online.saveProfile) window.Online.saveProfile({ chips: chips });
      }
      return chips;
    }
    return guestSetChips(n);
  }

  function walletAdd(delta) {
    if (!delta || !isFinite(delta)) return walletChips();
    var O = onlineState();
    // 계정 프로필을 아직 읽지 못했으면, 이번에 더한 만큼을 기억해 두었다가 프로필이 도착하면 다시 반영한다
    if (O && O.user && O.profile && O.chipsReady === false) S.walletPendingDelta = (S.walletPendingDelta || 0) + Math.round(delta);
    return walletSet(walletChips() + Math.round(delta));
  }

  // 온라인(계정) 프로필이 도착한 뒤 — 읽기 전에 더해 둔 적립분을 실제 잔고 위에 다시 얹는다
  function applyPendingWallet() {
    var d = S.walletPendingDelta || 0;
    S.walletPendingDelta = 0;
    if (!d) { paintHome(); return 0; }
    walletAdd(d);
    flushWallet();
    paintHome();
    return d;
  }

  // 보류 중인 자산 저장을 지금 서버로 보낸다 (앱을 닫거나 화면을 벗어날 때)
  function flushWallet() {
    var O = onlineState();
    if (O && O.user && O.profile && window.Online) {
      if (window.Online.flushChips) window.Online.flushChips();
      else if (window.Online.saveProfile) window.Online.saveProfile({ chips: Math.floor(O.profile.chips || 0) });
      if (window.Online.flushBank) window.Online.flushBank();
    }
  }

  /* ---------------- 통장(원화) ---------------- */
  // 로그인: holdem_users/{uid}.bank (원) · 비로그인: localStorage['holdem_bank_won']
  function guestBank() {
    var raw = null;
    try { raw = localStorage.getItem(BANK_KEY); } catch (e) { raw = null; }
    if (raw == null || raw === '' || !isFinite(Number(raw))) {
      return bankMem == null ? 0 : Math.max(0, Math.floor(bankMem));
    }
    bankMem = Math.max(0, Math.floor(Number(raw)));
    return bankMem;
  }

  function guestSetBank(n) {
    bankMem = Math.max(0, Math.floor(Number(n) || 0));
    try { localStorage.setItem(BANK_KEY, String(bankMem)); } catch (e) { /* ignore */ }
    return bankMem;
  }

  function writeBankBackup(n) {
    try { localStorage.setItem(BANK_BACKUP_KEY, JSON.stringify({ bank: Math.max(0, Math.floor(n || 0)), at: Date.now() })); } catch (e) { /* ignore */ }
  }

  function bankChips() {
    var O = onlineState();
    if (O && O.user && O.profile) {
      syncProfileWon(O.profile);
      return Math.max(0, Math.floor(O.profile.bank || 0));
    }
    return guestBank();
  }

  function bankSet(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    var O = onlineState();
    if (O && O.user && O.profile) {
      syncProfileWon(O.profile);
      writeBankBackup(n);
      if (Math.floor(O.profile.bank || 0) !== n) {
        O.profile.bank = n;
        O.profile.wonV = 2;
        if (window.Online && window.Online.queueBank) window.Online.queueBank(n);
        else if (window.Online && window.Online.saveProfile) window.Online.saveProfile({ bank: n });
      }
      return n;
    }
    return guestSetBank(n);
  }

  function bankAdd(delta) {
    if (!delta || !isFinite(delta)) return bankChips();
    return bankSet(bankChips() + Math.round(delta));
  }

  /* 보상·환급(원)은 통장으로 — 예전 walletAdd 자리를 대신한다 */
  function rewardWon(delta) { return bankAdd(delta); }

  // 전체 자산 = 지갑 칩 + 통장(원)
  function totalAssets() { return walletChips() + bankChips(); }

  /* ---------------- 💱 환전소: 통장(원) ↔ 4종류 칩 ---------------- */
  // 칩 사기: 통장에서 count×단가 원을 빼고 그 칩을 count장 산다
  function exchangeBuy(idx, count) {
    var t = CHIP_TYPES[idx];
    count = Math.floor(Number(count) || 0);
    if (!t) return { ok: false, msg: '없는 칩이에요.' };
    if (count <= 0) return { ok: false, msg: '바꿀 칩 개수를 1장 이상 넣어 주세요.' };
    var cost = t.v * count;
    var bank = bankChips();
    if (bank < cost) return { ok: false, msg: '통장이 부족해요 — ' + t.name + ' ' + count + '장에 ' + money(cost) + '원이 필요해요 (통장 ' + money(bank) + '원)' };
    bankSet(bank - cost);
    walletSet(walletChips() + cost);
    flushWallet();
    paintHome();
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();
    return { ok: true, idx: idx, count: count, cost: cost, bank: bankChips(), wallet: walletChips(), counts: chipCounts(),
      msg: '💱 통장 ' + money(cost) + '원 → ' + t.name + ' ' + count + '장으로 바꿨어요' };
  }

  // 칩 팔기: 가진 칩 count장을 통장(원)으로 되돌린다
  function exchangeSell(idx, count) {
    var t = CHIP_TYPES[idx];
    count = Math.floor(Number(count) || 0);
    if (!t) return { ok: false, msg: '없는 칩이에요.' };
    if (count <= 0) return { ok: false, msg: '되돌릴 칩 개수를 1장 이상 넣어 주세요.' };
    var have = breakdownChips(walletChips())[idx] || 0;
    if (have < count) return { ok: false, msg: t.name + '이 ' + have + '장뿐이에요.' };
    var won = t.v * count;
    walletSet(walletChips() - won);
    bankSet(bankChips() + won);
    flushWallet();
    paintHome();
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();
    return { ok: true, idx: idx, count: count, won: won, bank: bankChips(), wallet: walletChips(), counts: chipCounts(),
      msg: '💱 ' + t.name + ' ' + count + '장 → 통장 ' + money(won) + '원으로 되돌렸어요' };
  }

  function exchangeSellAll() {
    var counts = chipCounts();
    var totalWon = 0, n = 0;
    for (var i = 0; i < CHIP_TYPES.length; i++) { if (counts[i] > 0) { totalWon += counts[i] * CHIP_TYPES[i].v; n += counts[i]; } }
    if (!n) return { ok: false, msg: '되돌릴 칩이 없어요.' };
    walletSet(0);
    bankSet(bankChips() + totalWon);
    flushWallet();
    paintHome();
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();
    return { ok: true, count: n, won: totalWon, bank: bankChips(), wallet: walletChips(), counts: chipCounts(),
      msg: '💱 칩 ' + n + '장을 모두 통장 ' + money(totalWon) + '원으로 되돌렸어요' };
  }

  /* 통장 전액 → 칩 계획: 만원 단위만 큰 칩부터 나누고, 만원 미만 잔돈은 통장에 남긴다 */
  function exchangeBuyAllPlan() {
    var bank = bankChips();
    var won = snapUnit(bank);
    var counts = breakdownChips(won);
    var n = 0;
    for (var i = 0; i < counts.length; i++) n += counts[i];
    return { bank: bank, won: won, counts: counts, count: n, rest: Math.max(0, bank - won), ok: won >= MIN_UNIT };
  }

  // 통장 전액을 한 번에 칩으로 환전 (모든 칩을 통장으로 되돌리기의 짝)
  function exchangeBuyAll() {
    var plan = exchangeBuyAllPlan();
    if (!plan.ok) return { ok: false, msg: '통장에 만원(10,000원) 이상 있어야 칩으로 바꿀 수 있어요 — 지금 통장 ' + money(plan.bank) + '원' };
    var parts = [];
    for (var i = CHIP_TYPES.length - 1; i >= 0; i--) { if (plan.counts[i] > 0) parts.push(CHIP_TYPES[i].name + '×' + plan.counts[i]); }
    bankSet(plan.bank - plan.won);
    walletSet(walletChips() + plan.won);
    flushWallet();
    paintHome();
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();
    return { ok: true, won: plan.won, counts: plan.counts, count: plan.count, rest: plan.rest,
      bank: bankChips(), wallet: walletChips(), countsAfter: chipCounts(),
      msg: '💱 통장 ' + money(plan.won) + '원 전액을 칩으로 바꿨어요 — ' + parts.join(' · ') +
        (plan.rest ? ' (만원 미만 ' + money(plan.rest) + '원은 통장에 남음)' : '') };
  }

  function exchangeInfo() {
    var counts = chipCounts();
    return { bank: bankChips(), wallet: walletChips(), total: totalAssets(), counts: counts, chips: CHIP_TYPES };
  }

  // 통장 ↔ 지갑 이동 (칩 환전의 옛 이름 호환) — 만원(10,000원) 단위
  function bankMove(dir, amountRaw) {
    var amount = Math.floor(Number(String(amountRaw == null ? '' : amountRaw).replace(/[^0-9]/g, '')) || 0);
    amount = snapUnit(amount);
    var wallet = walletChips(), bank = bankChips();
    if (!amount) return { ok: false, msg: '옮길 금액을 만원(10,000원) 이상으로 입력해 주세요.' };
    if (dir === 'in') {
      if (wallet <= 0) return { ok: false, msg: '지갑에 환전할 칩이 없어요.' };
      if (amount > wallet) return { ok: false, msg: '지갑에는 ' + money(wallet) + '원까지 있어요.' };
      walletSet(wallet - amount);
      bankSet(bank + amount);
      if (S.quick) setQuickBase(S.table, quickBaseOf(S.table) - amount);
      flushWallet();
      return { ok: true, amount: amount, wallet: wallet - amount, bank: bank + amount, msg: '🏦 통장에 ' + money(amount) + '원을 넣었어요' };
    }
    if (bank <= 0) return { ok: false, msg: '통장이 비어 있어요.' };
    if (amount > bank) return { ok: false, msg: '통장에는 ' + money(bank) + '원까지 있어요.' };
    bankSet(bank - amount);
    walletSet(wallet + amount);
    if (S.quick) setQuickBase(S.table, quickBaseOf(S.table) + amount);
    flushWallet();
    return { ok: true, amount: amount, wallet: wallet + amount, bank: bank - amount, msg: '💵 통장에서 ' + money(amount) + '원을 꺼내 칩으로 바꿨어요' };
  }

  /* ---------------- 💱 환전소 모달 ---------------- */
  function exchangeBuyRowHtml(i, counts) {
    var t = CHIP_TYPES[i];
    var can = Math.floor(bankChips() / t.v);
    return '<div class="ex-row" data-ex-row="' + i + '">' +
      '<span class="ex-chip">' + chipSvg(i) + '</span>' +
      '<span class="ex-info"><b>' + t.name + '</b><i>' + money(t.v) + '원</i>' +
        '<small>통장으로 최대 ' + can + '장</small></span>' +
      '<span class="ex-ctl"><button type="button" class="ex-dec" data-ex-dec="' + i + '" aria-label="한 장 줄이기">−</button>' +
        '<input class="ex-in" id="exBuy' + i + '" type="number" inputmode="numeric" min="0" step="1" value="1" aria-label="' + t.name + ' 바꿀 개수">' +
        '<button type="button" class="ex-inc" data-ex-inc="' + i + '" aria-label="한 장 늘리기">+</button>' +
        '<button type="button" class="ex-go buy" data-ex-buy="' + i + '">환전</button></span></div>';
  }
  function exchangeSellRowHtml(i, counts) {
    var t = CHIP_TYPES[i];
    var have = counts ? counts[i] : 0;
    return '<div class="ex-row' + (have ? '' : ' empty') + '" data-ex-row="' + i + '">' +
      '<span class="ex-chip">' + chipSvg(i) + '</span>' +
      '<span class="ex-info"><b>' + t.name + '</b><i>' + money(have) + '장 · ' + money(have * t.v) + '원</i>' +
        '<small>가진 칩</small></span>' +
      '<span class="ex-ctl"><button type="button" class="ex-go sell" data-ex-sell="' + i + '"' + (have ? '' : ' disabled') + '>1장 되돌리기</button>' +
        '<button type="button" class="ex-go all" data-ex-sellall="' + i + '"' + (have ? '' : ' disabled') + '>전부</button></span></div>';
  }

  /* 통장 → 칩 영역 맨 아래의 ‘전액 환전’ 상자 — 바뀔 칩 구성과 남는 잔돈을 미리 보여 준다 */
  function exchangeBuyAllHtml() {
    var p = exchangeBuyAllPlan();
    var chips = CHIP_TYPES.map(function (t, i) {
      return '<span class="ex-plan-chip' + (p.counts[i] ? '' : ' zero') + '">' + chipSvg(i) + '<b>×' + p.counts[i] + '</b></span>';
    }).join('');
    var note = p.ok
      ? '통장 ' + money(p.won) + '원 → 칩 ' + p.count + '장' + (p.rest ? ' · 잔돈 ' + money(p.rest) + '원은 통장에 그대로 남아요' : ' · 남는 잔돈 없음')
      : '통장에 만원(10,000원) 이상 있어야 칩으로 바꿀 수 있어요 (지금 ' + money(p.bank) + '원)';
    return '<div class="ex-buy-all' + (p.ok ? '' : ' off') + '" id="exBuyAllBox">' +
      '<div class="ex-buy-all-head"><b>💰 통장 전액 한 번에 환전</b><small>만원 미만 잔돈은 통장에 남아요</small></div>' +
      '<div class="ex-plan-chips">' + chips + '</div>' +
      '<p class="ex-plan-note">' + note + '</p>' +
      '<button type="button" class="ex-buy-all-btn" id="exBuyAll"' + (p.ok ? '' : ' disabled') + '>💱 통장 전액 칩으로 환전</button>' +
      '</div>';
  }

  function paintExchange() {
    var info = exchangeInfo();
    var sum = $('exSummary');
    if (sum) {
      sum.innerHTML =
        '<div class="ex-sum-item bank"><span>🏦 통장</span><b>' + money(info.bank) + '원</b></div>' +
        '<div class="ex-sum-item wallet"><span>🪙 지갑 칩</span><b>' + money(info.wallet) + '원</b></div>' +
        '<div class="ex-sum-item total"><span>총 자산</span><b>' + money(info.total) + '원</b></div>' +
        '<div class="ex-wallet-chips">' + CHIP_TYPES.map(function (t, i) {
          return '<span class="ex-have' + (info.counts[i] ? '' : ' zero') + '">' + chipSvg(i) + '<b>×' + info.counts[i] + '</b></span>';
        }).join('') + '</div>';
    }
    var body = $('exBody');
    if (!body) return;
    body.innerHTML =
      '<section class="ex-sec"><h3>🏦 통장 → 칩 <span>통장의 원으로 4종류 칩을 삽니다</span></h3>' +
        [0, 1, 2, 3].map(function (i) { return exchangeBuyRowHtml(i, info.counts); }).join('') +
        exchangeBuyAllHtml() +
      '</section>' +
      '<section class="ex-sec"><h3>🪙 칩 → 통장 <span>가진 칩을 원으로 되돌립니다</span></h3>' +
        [0, 1, 2, 3].map(function (i) { return exchangeSellRowHtml(i, info.counts); }).join('') +
        '<button type="button" class="ex-sell-all" id="exSellAll"' + (info.wallet > 0 ? '' : ' disabled') + '>모든 칩을 통장으로 되돌리기</button>' +
      '</section>' +
      '<p class="ex-note">※ 칩은 액면가 그대로 통장과 오갑니다. 실제 돈은 오가지 않는 가상 칩이에요. 게임에서는 4종류 칩을 만원(10,000원) 단위로 베팅하고, 만원 미만 잔돈은 자동으로 통장(원)에 들어갑니다.</p>';
  }

  function openExchange() {
    paintExchange();
    openModal('exchangeModal');
  }

  function exCountVal(i) {
    var el = $('exBuy' + i);
    return Math.max(0, Math.floor(Number(el && el.value) || 0));
  }
  function exSetCount(i, n) {
    var el = $('exBuy' + i);
    if (el) el.value = String(Math.max(0, Math.floor(Number(n) || 0)));
  }
  function exDoBuy(i) {
    var res = exchangeBuy(i, exCountVal(i));
    toast(res.msg);
    if (res.ok) exSetCount(i, 1);
  }
  function exDoSell(i, all) {
    var have = chipCounts()[i] || 0;
    var res = exchangeSell(i, all ? have : 1);
    toast(res.msg);
  }

  /* ---------------- 통장 입출금 UI (옛 함수 호환) ---------------- */
  function setBankInput(v) {
    var el = $('bankAmount');
    if (el) el.value = v ? money(v) : '';
  }

  function bankInputValue() {
    var el = $('bankAmount');
    return el ? Math.floor(Number(String(el.value || '').replace(/[^0-9]/g, '')) || 0) : 0;
  }

  function doBankMove(dir) {
    var res = bankMove(dir, bankInputValue());
    var note = $('bankNote');
    toast(res.msg);
    if (res.ok) {
      setBankInput(0);
      paintHome();
    } else if (note) {
      note.textContent = res.msg;
      note.classList.add('bad');
    }
  }

  /* ---------------- 쿠폰 ---------------- */
  // 사용할 수 있는 쿠폰 코드 — 대소문자·공백은 무시한다
  // v8 — 쿠폰 보상은 원(₩)이며 통장으로 들어간다. 예전 5,000원 쿠폰 6종 = 10,000원
  var COUPONS = {
    'WELCOME': 4000,
    'CHUNSAM777': 10000,
    'LUCKY2026': 6000,
    'HOLDEM10000': 20000,
    'ROYAL5000': 10000,
    'FLUSH5000': 10000,
    'ALLIN5000': 10000,
    'WINTER5000': 10000,
    'ACE5000': 10000
  };
  var USED_COUPON_KEY = 'holdem_used_coupons';

  function usedCoupons() {
    var O = onlineState();
    if (O && O.user && O.profile) {
      var list = O.profile.usedCoupons || O.profile.used_coupons || [];
      return Array.isArray(list) ? list.slice() : [];
    }
    try {
      var v = JSON.parse(localStorage.getItem(USED_COUPON_KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  function addUsedCoupon(code) {
    var list = usedCoupons();
    if (list.indexOf(code) < 0) list.push(code);
    var O = onlineState();
    if (O && O.user && O.profile) {
      O.profile.usedCoupons = list;
      if (window.Online && window.Online.saveProfile) window.Online.saveProfile({ usedCoupons: list });
    } else {
      try { localStorage.setItem(USED_COUPON_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
    }
    return list;
  }

  function normalizeCoupon(v) {
    return String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase();
  }

  /* 쿠폰 카탈로그 찾기 — 상점 해금 쿠폰(UNLOCK_COUPONS) · 사진 이모티콘 즉시 지급 쿠폰(EMOTES[].coupon) */
  function couponUnlockPack(code) {
    var cat = window.HMCat;
    return (cat && cat.UNLOCK_COUPONS && cat.UNLOCK_COUPONS[code]) || '';
  }
  function couponEmoteByCode(code) {
    var cat = window.HMCat;
    var list = (cat && cat.EMOTES) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].coupon === code) return list[i];
    return null;
  }

  // 쿠폰 사용 — { ok, msg, amount, balance }
  function useCoupon(raw) {
    var code = normalizeCoupon(raw);
    if (!code) return { ok: false, msg: '쿠폰 코드를 입력해 주세요.' };
    /* 🛠 관리자 권한 쿠폰 (v7.2) — 코드가 맞으면 이 계정에 관리자 권한이 붙는다 */
    var adminCode = String((window.HMCat && window.HMCat.ADMIN_COUPON) || '').toUpperCase();
    if (adminCode && code === adminCode) {
      var AM = window.HM;
      if (!AM || !AM.setAdmin) return { ok: false, msg: '잠시 뒤에 다시 시도해 주세요.' };
      if (AM.adminActive && AM.adminActive()) {
        return { ok: true, already: true, admin: true, code: code, msg: '🛠 이미 관리자 권한이 있어요 — 홈 위 🛠 관리자 버튼에서 콘솔을 열 수 있어요' };
      }
      if (usedCoupons().indexOf(code) < 0) addUsedCoupon(code);
      AM.setAdmin(true);
      if (AM.sfx) AM.sfx('gem');
      paintHome();
      return { ok: true, admin: true, code: code, msg: '🛠 관리자 권한이 부여되었어요! 홈 위 🛠 관리자 버튼에서 콘솔을 열 수 있어요' };
    }
    var isChip = Object.prototype.hasOwnProperty.call(COUPONS, code);
    var packKey = isChip ? '' : couponUnlockPack(code);
    var em = (isChip || packKey) ? null : couponEmoteByCode(code);
    if (!isChip && !packKey && !em) {
      return { ok: false, msg: '사용할 수 없는 쿠폰이에요. 코드를 다시 확인해 주세요.' };
    }
    if (usedCoupons().indexOf(code) >= 0) return { ok: false, msg: '이미 사용한 쿠폰이에요. 한 쿠폰은 한 번만 쓸 수 있어요.' };
    /* ---- 🔓 상점 해금 쿠폰 — 사진 이모티콘 20종을 상점에서 살 수 있게 영구 해금 ---- */
    if (packKey) {
      var UM = window.HM;
      if (!UM || !UM.unlockPack) return { ok: false, msg: '잠시 뒤에 다시 시도해 주세요.' };
      if (UM.packUnlocked(packKey)) {
        addUsedCoupon(code);
        paintHome();
        return { ok: true, unlockPack: packKey, code: code, msg: '🔓 사진 이모티콘 20종 상점은 이미 해금되어 있어요!' };
      }
      addUsedCoupon(code);
      UM.unlockPack(packKey);
      UM.save(true);
      if (UM.sfx) UM.sfx('gem');
      paintHome();
      return { ok: true, unlockPack: packKey, code: code, msg: '🔓 사진 이모티콘 20종 상점 해금! 이제 🛒 상점 › 😀 이모티콘에서 살 수 있어요' };
    }
    /* ---- 🖼️ 사진 이모티콘 즉시 지급 쿠폰 — 칩 소모·상점 해금과 무관하게 바로 지급 ---- */
    if (em) {
      var EM = window.HM;
      if (!EM || !EM.grant) return { ok: false, msg: '잠시 뒤에 다시 시도해 주세요.' };
      if (EM.owns('em', em.id)) {
        addUsedCoupon(code);
        paintHome();
        return { ok: false, already: true, emoteId: em.id, code: code, msg: '🖼️ 이미 보유 중인 이모티콘이에요 「' + em.name + '」 — 중복 지급되지 않았어요' };
      }
      addUsedCoupon(code);
      EM.grant('em', em.id);
      EM.save(true);
      if (EM.sfx) EM.sfx('gem');
      paintHome();
      return { ok: true, emoteId: em.id, code: code, msg: '🖼️ 사진 이모티콘 「' + em.name + '」 지급 완료! 게임 중 😀 버튼에서 보낼 수 있어요' };
    }
    var amount = COUPONS[code];
    addUsedCoupon(code);
    // v8 — 쿠폰 보상은 전액 통장(원)으로 들어간다 (5천칩 쿠폰 → 10,000원)
    var next = bankAdd(amount);
    paintHome();
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();
    return { ok: true, amount: amount, code: code, balance: next, bank: bankChips(),
      msg: '🎉 통장에 ' + money(amount) + '원을 받았어요! 💱 환전소에서 칩으로 바꿔 보세요' };
  }

  function paintCouponBox() {
    setText('couponBalance', money(bankChips()));
    var list = usedCoupons();
    var box = $('couponUsed');
    if (box) {
      box.innerHTML = list.length
        ? list.map(function (c) { return '<span class="cp-chip">' + esc(c) + '</span>'; }).join('')
        : '<span class="cp-none">아직 사용한 쿠폰이 없어요</span>';
    }
    var dot = $('couponDot');
    if (dot) dot.hidden = list.length > 0;
  }

  /* QR 초대 시트 (대기실·홈 초대 영역에서 공용) */
  function openQr() {
    var box = $('qrBody');
    var url = (window.Online && window.Online.inviteUrl) ? window.Online.inviteUrl() : (location.origin + location.pathname);
    var svg = (window.Online && window.Online.qrSvg) ? window.Online.qrSvg() : '';
    if (box) {
      box.innerHTML = '<div class="qr-box big">' + svg + '</div>' +
        '<p class="qr-cap">옆에 있는 친구가 폰 카메라로 이 QR을 찍으면 코드 입력 없이 바로 들어와요.</p>' +
        '<code class="qr-url">' + esc(url) + '</code>' +
        '<button class="btn primary block" type="button" data-qr-copy="1">주소 복사</button>';
    }
    openModal('qrModal');
  }

  function openCoupons() {
    paintCouponBox();
    var msg = $('couponMsg');
    if (msg) { msg.textContent = ''; msg.className = 'coupon-msg'; }
    var input = $('couponCode');
    if (input) input.value = '';
    openModal('couponModal');
    setTimeout(function () { var el = $('couponCode'); if (el && !isWide()) el.focus(); }, 80);
  }

  function myRecord() {
    var O = onlineState();
    if (O && O.user && O.profile) {
      return { wins: O.profile.handsWon || 0, hands: O.profile.handsPlayed || 0 };
    }
    var s = S.stats[mySeatIdx()] || { wins: 0, hands: 0 };
    return { wins: s.wins || 0, hands: s.hands || 0 };
  }

  function homeUrl() {
    var O = onlineState();
    var base = location.origin + location.pathname;
    if (O && O.room) return base + '?room=' + (O.room.code || O.roomId || '');
    return base;
  }

  /* 온라인 로비: 열린 방 (대기 중 + 진행 중 · 90초 넘게 신호가 없는 유령 방은 숨김) */
  function openRooms() {
    var O = onlineState();
    if (!O || !O.lobby || !O.lobby.length) return [];
    var now = Date.now();
    return O.lobby.filter(function (r) {
      if (!r) return false;
      if (r.status && r.status !== 'waiting' && r.status !== 'playing') return false;
      if (O.roomId && (r.code === O.roomId || r.id === O.roomId)) return false;
      var seats = (r.seats || []).filter(function (s) { return !s.left; });
      if (!seats.length || seats.length >= (r.maxPlayers || 8)) return false;
      var last = Math.max(stampMs(r.updatedAt), stampMs(r.createdAt));
      var pres = r.presence || {};
      Object.keys(pres).forEach(function (k) { last = Math.max(last, stampMs(pres[k])); });
      return last > 0 && (now - last) < 90 * 1000;
    }).sort(function (a, b) {
      // 대기 중인 방을 먼저, 그 다음 최근 활동순
      var aw = a.status === 'waiting' ? 0 : 1, bw = b.status === 'waiting' ? 0 : 1;
      if (aw !== bw) return aw - bw;
      return stampMs(b.updatedAt) - stampMs(a.updatedAt);
    }).slice(0, 8);
  }

  function lobbyRow(room) {
    var seats = (room.seats || []).filter(function (s) { return !s.left; });
    var max = room.maxPlayers || 8;
    var code = room.code || room.id || '';
    var host = room.hostName || (seats[0] && seats[0].name) || '방장';
    var sb = room.sb || 10;
    var bb = room.bb || sb * 2;
    var playing = room.status === 'playing';
    return '<div class="lrow' + (playing ? ' playing' : '') + '">' +
      '<span class="lav">' + esc(String(host).slice(0, 1).toUpperCase()) + '</span>' +
      '<span class="lmeta"><b>' + esc(room.name || (host + '의 방')) + (playing ? '<i class="lplay">게임 중</i>' : '') + '</b>' +
      '<span>' + esc(code) + ' · ' + seats.length + '/' + max + '명 · ' + money(sb) + '/' + money(bb) + '</span></span>' +
      '<button class="ljoin' + (playing ? ' mid' : '') + '" type="button" data-join="' + esc(code) + '">' + (playing ? '중도 입장' : '입장') + '</button></div>';
  }

  function codeRowHtml() {
    return '<div class="lc-code"><input id="homeCode" maxlength="6" placeholder="방 코드 6자리" ' +
      'inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false">' +
      '<button type="button" data-join-input="1">입장</button></div>';
  }

  function lobbyBodyHtml() {
    var O = onlineState();
    var rooms = openRooms();
    setText('lobbyTitle', O && O.room ? '현재 열린 방' : '온라인 로비');
    setText('lobbyCount', String(rooms.length + (O && O.room ? 1 : 0)));
    if (!O) return '<div class="lc-note">온라인 기능을 불러오는 중이에요…</div>';
    if (!O.user) {
      return '<div class="lc-note">로그인하면 친구가 연 방이 여기에 바로 보여요.</div>' +
        '<button class="lc-primary" type="button" data-home="account">로그인 / 계정 만들기</button>' + codeRowHtml();
    }
    var out = '';
    if (O.room) {
      var code = O.room.code || O.roomId || '';
      var seats = (O.room.seats || []).filter(function (s) { return !s.left; });
      var playing = O.phase === 'playing';
      out += '<div class="lroom">' +
        '<div class="lr-top"><b>' + esc(code) + '</b><span class="lr-state">' + (playing ? '게임 중' : '대기 중') + '</span></div>' +
        '<div class="lr-meta">' + esc(O.room.name || '내 방') + ' · ' + seats.length + '/' + (O.room.maxPlayers || 8) + '명' + (O.isHost ? ' · 방장' : '') + '</div>' +
        (playing
          ? '<button class="lc-primary" type="button" data-room-act="table">테이블로 돌아가기</button>'
          : '<button class="lc-primary" type="button" data-room-act="waiting">대기실 열기</button>') +
        '<button class="lc-ghost" type="button" data-room-act="qr">📱 QR로 초대</button>' +
        '<button class="lc-ghost" type="button" data-room-act="leave">방 나가기</button>' +
        '</div>';
    }
    if (O.nearbyMode) {
      var items = (window.Online && window.Online.nearbyList) ? window.Online.nearbyList() : [];
      out += '<div class="near-head"><b>📍 내 주변 ' + ((window.Online && window.Online.nearbyRadiusKm) || 5) + 'km</b>' +
        '<button type="button" class="near-toggle" data-nearby="off">전체 방 보기</button></div>' +
        ((window.Online && window.Online.nearbyRowsHtml) ? window.Online.nearbyRowsHtml() : '');
      if (items.length) out += '<div class="lc-note">가까운 순으로 보여줘요. 방 이름을 누르지 않고도 <b>입장</b> 한 번이면 들어가요.</div>';
    } else {
      if (O.lobbyState === 'loading' || O.lobbyState === 'idle') {
        out += '<div class="lc-note">열린 방을 찾는 중…</div>';
      } else if (O.lobbyState === 'error') {
        out += '<div class="lc-note">방 목록을 불러오지 못했어요. 코드로 입장하거나 새 방을 만들어 주세요.</div>';
      } else if (!rooms.length) {
        out += '<div class="lc-note">지금 열린 방이 없어요. 새 방을 열고 친구를 초대해 보세요.</div>';
      } else {
        out += rooms.map(lobbyRow).join('');
      }
      out += '<button class="lc-ghost near-btn" type="button" data-nearby="on">📍 근처 방 찾기</button>';
    }
    return out + codeRowHtml() + '<button class="lc-ghost" type="button" data-create="1">새 방 만들기</button>';
  }

  function paintLobby(html) {
    var el = $('lobbyBody');
    if (!el || el.dataset.sig === html) return;
    var codeEl = $('homeCode');
    var keep = codeEl ? codeEl.value : '';
    var focused = !!(codeEl && document.activeElement === codeEl);
    el.dataset.sig = html;
    el.innerHTML = html;
    if (keep) {
      var c = $('homeCode');
      if (c) {
        c.value = keep;
        if (focused) { try { c.focus(); c.setSelectionRange(keep.length, keep.length); } catch (e) { /* ignore */ } }
      }
    }
  }

  function paintHome() {
    var homeEl = $('home');
    if (!homeEl) return;
    var O = onlineState();
    var u = O && O.user;
    var p = O && O.profile;
    var nick = u ? ((p && p.nickname) || '나') : '';
    setText('homeNickName', u ? nick : '로그인');
    setText('homeNickAv', u ? avatarChar(nick) : '?');
    var chip = $('homeNick');
    if (chip) chip.classList.toggle('on', !!u);
    var live = !!(u && O.sdk === 'ready');
    var retry = live && O && O.net === 'retry';
    var liveEl = $('homeLive');
    if (liveEl) { liveEl.classList.toggle('off', !live); liveEl.classList.toggle('retry', !!retry); }
    setText('homeLiveText', !live ? '오프라인' : (retry ? '연결 재시도 중…' : '실시간 연결됨'));

    var rec = myRecord();
    setText('homeRecordText', rec.hands ? '전적 ' + Math.round((rec.wins / rec.hands) * 100) + '%' : '전적 —');
    var bal = myChipBalance();
    setText('chipsValue', money(bal));
    var cv = $('chipsValue');
    if (cv) {
      cv.classList.toggle('long', String(money(bal)).length >= 7);
      cv.classList.toggle('xlong', String(money(bal)).length >= 9);
    }
    setText('chipsTag', u ? '계정' : '연습');
    var bank = bankChips();
    setText('bankValue', money(bank));
    var bv2 = $('bankValue');
    if (bv2) {
      bv2.classList.toggle('long', String(money(bank)).length >= 7);
      bv2.classList.toggle('xlong', String(money(bank)).length >= 9);
    }
    var wcEl = $('walletChips');
    if (wcEl) {
      var cc = chipCounts();
      wcEl.innerHTML = CHIP_TYPES.map(function (t, i) {
        return '<span class="wchip' + (cc[i] ? '' : ' zero') + '" title="' + t.name + ' ' + cc[i] + '장 · ' + money(t.v) + '원">' +
          chipSvg(i) + '<b>×' + cc[i] + '</b></span>';
      }).join('');
    }
    setText('chipsRecord', rec.wins + '승 ' + Math.max(0, rec.hands - rec.wins) + '패');
    setText('chipsManageText', bal <= 0 ? '환전소 가기' : (u ? '내 지갑·계정' : '계정 연동'));
    var note = $('bankNote');
    if (note) {
      note.classList.remove('bad');
      note.textContent = bank > 0
        ? '통장의 ' + money(bank) + '원은 게임에 걸리지 않아요 · 💱 환전소에서 칩으로 바꿔 베팅하세요'
        : '지갑 칩 ' + money(bal) + '원으로 베팅해요 · 💱 환전소에서 통장의 원을 칩으로 바꿀 수 있어요';
    }
    setText('stackInfo', '지갑에 있는 칩 ' + money(bal) + '원 전부를 들고 테이블에 앉아요 · AI도 같은 금액으로 시작');
    if ($('exchangeModal') && !$('exchangeModal').hidden) paintExchange();

    var inRoom = !!(O && O.room);
    var soloLive = !!(S.table && S.table.handNo > 0 && S.mode !== 'online');
    if (inRoom && O.phase === 'playing') {
      setText('quickTag', '이어하기');
      setText('quickTitle', '온라인 방으로');
      setText('quickSub', (O.room.code || '') + ' · ' + (S.table ? S.table.seats.length : 0) + '인 테이블');
    } else if (soloLive) {
      setText('quickTag', '이어하기');
      setText('quickTitle', '이어하기');
      setText('quickSub', S.table.seats.length + '인 테이블 · ' + S.table.handNo + '번째 핸드');
    } else {
      setText('quickTag', '손해 없음');
      setText('quickTitle', '빠른 8인 대전');
      setText('quickSub', '30만원 시작 · 딴 만큼만 지갑에 적립');
    }
    setText('soloSub', S.matchHands > 0 ? ('2~8명 AI와 ' + S.matchHands + '판 매치') : '2~8명 AI와 자유롭게 연습');

    setText('inviteUrl', homeUrl().replace(/^https?:\/\//, ''));
    paintCouponBox();
    paintLobby(lobbyBodyHtml());
    metaCall('paintHome');
  }

  function openHome() {
    var h = $('home');
    if (!h) return;
    dropLeaveReserve(true);         // v8.5.1 — 홈으로 나가면 나가기 예약·타이머는 내린다
    repairQuickWallet(S.table);     // 빠른 대전 중 홈으로 나와도 지갑은 기준점 + 적립분 아래로 내려가지 않는다
    paintHome();
    h.hidden = false;
    document.body.classList.add('on-home');
    updateLeaveBtn();
    closeAnalysis();
    closeModal('settingsModal');
    closeModal('guideModal');
    closeModal('resultModal');      // 홈으로 나가면 결과 창은 닫고, 판은 '이어하기'로 남긴다
    closeModal('refillModal');
    closeModal('matchModal');
  }

  function closeHome() {
    var h = $('home');
    if (h) h.hidden = true;
    document.body.classList.remove('on-home');
    updateLeaveBtn();
    // 홈에 있는 동안 끝난 판이 있으면, 테이블로 돌아올 때 결과 창을 띄운다
    var pr = S.pendingResult;
    S.pendingResult = null;
    if (pr && pr.table === S.table && S.table.handNo === pr.handNo &&
      (S.table.phase === 'showdown' || S.table.phase === 'handover') &&
      !document.querySelector('.modal:not([hidden])')) {
      showResult(S.table.results || { reason: 'fold', pots: [], winners: [] });
    }
  }

  function onHome() { var h = $('home'); return !!(h && !h.hidden); }

  /* ---------------- 나가기 ---------------- */
  function inOnlineRoom() {
    var O = onlineState();
    return !!(O && O.roomId);
  }

  // 게임 중(또는 방에 있을 때만) 상단 나가기 버튼을 보여 준다
  function updateLeaveBtn() {
    var b = $('btnLeave');
    if (!b) return;
    var inGame = !!(S.table && S.table.handNo > 0) || inOnlineRoom();
    b.hidden = !inGame || onHome();
    renderLeaveReserve();
  }

  /* ---------------- 나가기 예약 (섯다 v2.25.2 방식) ----------------
   * 판이 돌아가는 중에 상단 「나가기」를 누르면 바로 나가지 않고 예약으로 바뀐다.
   * 이번 판 결과 창이 뜬 뒤 정확히 1초(1000ms) 후 자동으로 나가고,
   * 결과 창의 「다음 핸드/결과 닫기」를 누르거나 예약을 취소하면 나가지 않는다.
   * 온라인 방장은 남은 사람 중 첫 번째 사람에게 방장을 넘기고 나가며(백엔드 leave 규칙),
   * 혼자 남으면 방이 닫힌다. 판·방이 바뀌면 늦게 울린 타이머는 무시하고 예약도 내린다. */
  function handLiveForReserve() {
    var st = S.table;
    if (!st || !st.handNo || S.matchDone || onHome() || S.spectate) return false;
    var ph = st.phase;
    return ph === 'preflop' || ph === 'flop' || ph === 'turn' || ph === 'river';
  }
  function reserveRoomCode() {
    var O = onlineState();
    return (O && O.roomId) ? String(O.roomId) : '';
  }
  function clearLeaveReserveTimer() {
    leaveReserveToken = (leaveReserveToken | 0) + 1;
    if (leaveReserveTimer) { clearTimeout(leaveReserveTimer); leaveReserveTimer = null; }
  }
  function dropLeaveReserve(silent) {
    S.leaveReserve = false;
    clearLeaveReserveTimer();
    if (!silent) renderLeaveReserve();
  }
  function renderLeaveReserve() {
    /* 새 판·다른 방으로 바뀌었으면 지난 판 예약은 내린다 */
    if (S.leaveReserve && ((S.table && S.leaveReserveHand && S.table.handNo && S.table.handNo !== S.leaveReserveHand) ||
      reserveRoomCode() !== (S.leaveReserveRoom || ''))) {
      S.leaveReserve = false;
      clearLeaveReserveTimer();
    }
    var live = handLiveForReserve();
    var b = $('btnLeave');
    var arrow = b ? b.querySelector('.lp-arrow') : null;
    var tx = $('btnLeaveTxt');
    if (b) {
      b.classList.toggle('reserve', live && !S.leaveReserve);
      b.classList.toggle('on', live && S.leaveReserve);
      b.setAttribute('aria-pressed', live ? String(!!S.leaveReserve) : 'false');
      b.title = !live ? '' : (S.leaveReserve ? '누르면 나가기 예약을 취소해요' : '이번 판 결과가 뜨고 1초 뒤 자동으로 나가요');
      b.setAttribute('aria-label', live ? (S.leaveReserve ? '나가기 예약 취소' : '이번 판 끝나고 나가기 예약') : '게임에서 나가기');
    }
    if (arrow) arrow.textContent = !live ? '←' : (S.leaveReserve ? '✓' : '⏳');
    if (tx) tx.textContent = !live ? '나가기' : (S.leaveReserve ? '예약됨 ✕' : '나가기 예약');
    var bar = $('leaveBar');
    if (bar) bar.hidden = !(S.leaveReserve && !onHome());
  }
  function toggleLeaveReserve() {
    if (!handLiveForReserve()) return false;
    S.leaveReserve = !S.leaveReserve;
    S.leaveReserveHand = S.table ? (S.table.handNo || 0) : 0;
    S.leaveReserveRoom = reserveRoomCode();
    if (!S.leaveReserve) clearLeaveReserveTimer();
    renderLeaveReserve();
    /* 예약할 때는 바로 아래 예약 띠(예약 띠와 버튼 라벨)이 안내를 대신한다 — 토스트가 띠를 가리지 않게 띄우지 않는다 */
    if (!S.leaveReserve) toast('나가기 예약을 취소했어요');
    return S.leaveReserve;
  }
  /* 결과 창이 뜨면 호출 — 예약돼 있으면 1초 뒤 자동 퇴장 타이머를 건다 */
  function scheduleLeaveReserve(st) {
    if (!S.leaveReserve) return;
    if (onHome()) return;
    var handNo = (st && st.handNo) || (S.table && S.table.handNo) || 0;
    var room = reserveRoomCode();
    if (S.leaveReserveHand !== handNo || (S.leaveReserveRoom || '') !== room) { dropLeaveReserve(); return; }
    clearLeaveReserveTimer();
    var token = leaveReserveToken;
    leaveReserveTimer = setTimeout(function () {
      leaveReserveTimer = null;
      if (token !== leaveReserveToken || !S.leaveReserve) return;
      if (onHome()) return;
      if (reserveRoomCode() !== room) { dropLeaveReserve(); return; }
      var cur = S.table;
      var ended = !!(cur && cur.handNo === handNo && (cur.phase === 'showdown' || cur.phase === 'handover'));
      if (!ended) { dropLeaveReserve(); return; }      // 새 판이 시작됐거나 화면이 바뀜 → 예약 해제
      executeLeaveReserve();
    }, RESERVE_LEAVE_MS);
  }
  /* 예약한 퇴장 실행 — 온라인은 방에서 정상 퇴장(방장이면 백엔드가 다음 사람에게 위임/혼자면 방 종료),
     싱글은 홈으로(이어하기 가능). 보스전에서 승패가 갈렸으면 보상·결과 확정까지 마치고 홈으로. */
  function executeLeaveReserve() {
    dropLeaveReserve(true);
    if (inOnlineRoom()) {
      leaveToHome();
      toast('예약대로 이번 판을 마치고 나갔어요');
      return;
    }
    if (S.boss && S.table) {
      var br = bossCheck(S.table);
      if (br) { finishBoss(br); toast('예약대로 이번 판을 마치고 나갔어요'); return; }
    }
    leaveToHome();
    toast('예약대로 이번 판을 마치고 나갔어요');
  }

  function clearTableForHome() {
    S.leaveReserve = false; clearLeaveReserveTimer();   // v8.5.1 — 테이블을 접으면 나가기 예약도 내린다
    endQuickSession();          // 빠른 대전이면 수익만 확정하고 접는다
    stopShowdownReveal();       // 순차 공개가 돌고 있었으면 타이머 정리
    endRunout();
    S.table = null;
    S.mode = 'single';
    S.mySeat = 0;
    S.inHand = false;
    S.raiseValue = 0;
    S.turnKey = null;
    S.turnKeyFor = null;
    S.stats = {}; S.statsHand = 0; S.statsDone = 0; S.handBase = null;
    S.handBaseKey = ''; S.statsDoneKey = ''; S.walletApplied = 0; S.matchDone = false;
    S.prevHand = null;
    S.chat = [];
    S.rejoinChips = 0;
    S.spectate = false;
    spectateTold = false;
    paintSpectatorBar();
    var banner = $('turnBanner');
    if (banner) banner.hidden = true;
    var prog = $('turnProgress');
    if (prog) prog.hidden = true;
    document.body.classList.remove('my-turn');
    closeModal('resultModal');
    closeModal('refillModal');
    ch2CleanupBoard();          // v8.6.0 — 🚉 상경 일기: 도시 배경·HUD 정리
  }

  function leaveToHome() {
    closeModal('leaveModal');
    if (inOnlineRoom()) {
      if (window.Online) {
        window.Online.leaveRoom(false);
        toast('방에서 나왔어요');
      }
      clearTableForHome();
    } else {
      // 쇼다운이 끝난 판을 홈에서 돌아올 때 결과로 볼 수 있게 남겨 둔다
      var st = S.table;
      if (st && (st.phase === 'showdown' || st.phase === 'handover') && st.results) {
        S.pendingResult = { table: st, handNo: st.handNo };
      }
      stopShowdownReveal();     // 공개 타이머·강조를 즉시 정리 (홈에서 남지 않게)
      repairQuickWallet(S.table);   // 빠른 대전은 패 유지 + 지갑도 줄지 않게
      toast('홈으로 돌아왔어요 · 이어하기로 이어서 할 수 있어요');
    }
    openHome();
    updateLeaveBtn();
  }

  /* v8.4.4 — 지금 베팅 컨트롤 바의 높이를 CSS 변수(--actions-h)에 적어 둔다.
     분석·채팅 바텀시트가 내 차례에 베팅 버튼 줄을 가리지 않도록, 시트를 그 높이만큼 위로 올리는 데 쓴다 */
  function syncActionsHeight() {
    var a = $('actions'), root = document.documentElement;
    if (!a || !root) return;
    var h = Math.round(a.getBoundingClientRect().height);
    if (h < 0) h = 0;
    if (root.style.getPropertyValue('--actions-h') !== h + 'px') root.style.setProperty('--actions-h', h + 'px');
  }

  /* ---------------- 액션 영역 ---------------- */
  function renderActions() {
    updateLeaveBtn();
    syncActionsHeight();
    var st = S.table;
    var me = st.seats[mySeatIdx()];
    var myTurn = st.toAct === mySeatIdx() && st.phase !== 'showdown' && st.phase !== 'handover';
    var bFold = $('btnFold'), bCall = $('btnCall'), bRaise = $('btnRaise'), box = $('raiseBox');
    if (isSpectating()) {                      // 관전 중: 베팅 버튼 대신 관전자 컨트롤 바
      [bFold, bCall, bRaise].forEach(function (b) { b.disabled = true; });
      bCall.classList.remove('check');
      bCall.textContent = '체크 / 콜';
      bRaise.textContent = '레이즈';
      bFold.textContent = '폴드';
      bFold.classList.remove('silenced');
      box.classList.add('off');
      ch2ApplyBtnOrder();
      return;
    }
    if (!myTurn) {
      [bFold, bCall, bRaise].forEach(function (b) { b.disabled = true; });
      bCall.classList.remove('check');
      bCall.textContent = '체크 / 콜';
      bRaise.textContent = '레이즈';
      bFold.textContent = '폴드';
      bFold.classList.remove('silenced');
      box.classList.add('off');
      ch2ApplyBtnOrder();
      return;
    }
    var la = H.legal(st, mySeatIdx());
    var sil2 = ch2Silenced(st);          // v8.6.0 — 🤫 분노 침묵 판: 폴드 금지
    bFold.disabled = sil2;
    bFold.textContent = sil2 ? '🚫 폴드' : '폴드';
    bFold.classList.toggle('silenced', sil2);
    bFold.title = sil2 ? '🤫 분노 침묵 — 이번 판은 폴드할 수 없습니다' : '';
    bCall.disabled = false;
    bRaise.disabled = !la.canRaise;
    ch2ApplyBtnOrder();
    box.classList.remove('off');
    if (la.toCall <= 0) { bCall.textContent = '체크'; bCall.classList.add('check'); }
    else { bCall.textContent = (la.allInCall ? '올인 콜 ' : '콜 ') + money(la.toCall); bCall.classList.remove('check'); }

    // 같은 내 턴 안에서는 사용자가 고른 레이즈 금액을 유지한다 (타이머·상태 갱신으로 초기화 금지)
    var turnKey = st.handNo + '|' + st.phase + '|' + st.currentBet + '|' + st.toAct + '|' + la.minTo + '|' + la.maxTo;
    if (S.turnKey !== turnKey) { S.turnKey = turnKey; S.raiseValue = 0; }
    if (!isFinite(S.raiseValue) || S.raiseValue <= 0) S.raiseValue = la.minTo;
    else if (S.raiseValue < la.minTo) S.raiseValue = la.minTo;
    else if (S.raiseValue > la.maxTo) S.raiseValue = la.maxTo;
    var stepUnit = raiseUnit(la, st);
    $('raiseAmt').textContent = money(S.raiseValue);
    var label = (st.currentBet === 0 ? '벳 ' : '레이즈 ') + money(S.raiseValue);
    bRaise.textContent = la.canRaise ? label : '레이즈 불가';

    // 슬라이더도 같은 금액을 가리킨다 (프리셋 · 스텝 버튼과 100% 동기화)
    var slider = $('raiseSlider');
    if (slider) {
      slider.min = String(la.minTo);
      slider.max = String(Math.max(la.minTo, la.maxTo));
      slider.step = String(MIN_UNIT);
      if (Number(slider.value) !== S.raiseValue) slider.value = String(S.raiseValue);
      slider.disabled = !la.canRaise;
      var pct = la.maxTo > la.minTo ? ((S.raiseValue - la.minTo) / (la.maxTo - la.minTo)) * 100 : 100;
      slider.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(1) + '%');
      slider.setAttribute('aria-valuetext', money(S.raiseValue) + '원');
    }

    // 스텝 버튼: 만원(10,000원) 단위 라벨 · 한계에서 비활성
    Array.prototype.forEach.call($('raiseBox').querySelectorAll('[data-dir]'), function (b) {
      var dir = Number(b.dataset.dir) < 0 ? -1 : 1;
      var amt = Math.min(stepUnit * (Number(b.dataset.mult) || 1), Math.max(1, la.maxTo - la.minTo));
      var num = b.querySelector('.step-num');
      if (num) num.textContent = (dir > 0 ? '+' : '−') + money(amt);
      b.setAttribute('aria-label', money(amt) + '원 ' + (dir > 0 ? '늘리기' : '줄이기'));
      b.disabled = !la.canRaise || (dir < 0 ? S.raiseValue <= la.minTo : S.raiseValue >= la.maxTo);
    });

    // 칩 버튼(만원·10만·50만·100만원칩): 누르면 그 칩 한 장을 베팅 금액에 더한다
    Array.prototype.forEach.call($('raiseBox').querySelectorAll('[data-chip]'), function (b) {
      b.disabled = !la.canRaise || S.raiseValue >= la.maxTo;
      var on = la.canRaise && (S.raiseValue >= Number(b.dataset.chip));
      b.classList.toggle('on', on);
    });

    // 퀵 프리셋: 비활성 표시 + 지금 고른 금액이면 활성 하이라이트
    Array.prototype.forEach.call($('raiseBox').querySelectorAll('[data-q]'), function (b) {
      b.disabled = !la.canRaise;
      var on = la.canRaise && quickTarget(b.dataset.q, st, la) === S.raiseValue;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // 최소 베팅 단위 = 만원칩(10,000원). 레이즈 가능 범위가 그보다 좁으면 범위에 맞춤
  function raiseUnit(la, st) {
    var span = Math.max(1, la.maxTo - la.minTo);
    return Math.max(1, Math.min(MIN_UNIT, span));
  }

  function setRaiseValue(v) {
    var st = S.table; if (!st) return;
    var la = H.legal(st, mySeatIdx());
    var unit = raiseUnit(la, st);
    if (v >= la.maxTo) v = la.maxTo;
    else if (v <= la.minTo) v = la.minTo;
    else {
      v = Math.round(v / unit) * unit;
      v = Math.max(la.minTo, Math.min(la.maxTo, v));
    }
    S.raiseValue = v;
    renderActions();
  }

  function stepRaise(dir, mult) {
    var st = S.table; if (!st) return;
    if (st.toAct !== mySeatIdx() || st.phase === 'showdown' || st.phase === 'handover') return;
    var la = H.legal(st, mySeatIdx());
    if (!la.canRaise) return;
    var amt = Math.min(raiseUnit(la, st) * (mult || 1), Math.max(1, la.maxTo - la.minTo));
    setRaiseValue(S.raiseValue + (dir < 0 ? -amt : amt));
  }

  // 스텝 버튼: 짧게 누르면 한 칸, 0.4초 이상 누르면 계속 증감
  function bindStepRepeat(btn) {
    var delay = null, rep = null;
    function stop() {
      if (delay) { clearTimeout(delay); delay = null; }
      if (rep) { clearInterval(rep); rep = null; }
      btn.classList.remove('holding');
    }
    function fire() {
      if (btn.disabled) { stop(); return; }
      stepRaise(Number(btn.dataset.dir), Number(btn.dataset.mult));
    }
    function start() {
      stop();
      fire();
      delay = setTimeout(function () {
        btn.classList.add('holding');
        rep = setInterval(fire, 90);
      }, 380);
    }
    btn.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      start();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
      btn.addEventListener(ev, stop);
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fire(); }
    });
    btn.addEventListener('blur', stop);
  }

  function quickTarget(kind, st, la) {
    var pot = H.potOf(st);
    var target = la.minTo;
    if (kind === 'min') target = la.minTo;
    else if (kind === '2x') target = (st.currentBet || st.bb) * 2;
    else if (kind === '3x') target = (st.currentBet || st.bb) * 3;
    else if (kind === 'half') target = st.currentBet + Math.round((pot + la.toCall) * 0.5);
    else if (kind === 'pot') target = st.currentBet + Math.round(pot + la.toCall);
    else if (kind === 'allin') target = la.maxTo;
    return Math.max(la.minTo, Math.min(la.maxTo, Math.round(target / MIN_UNIT) * MIN_UNIT));
  }

  // 칩 버튼(만원·10만·50만·100만칩) — 지금 올리려는 금액에 그 칩 한 장을 더한다
  function addChipToRaise(val) {
    var st = S.table; if (!st) return;
    if (st.toAct !== mySeatIdx() || st.phase === 'showdown' || st.phase === 'handover') return;
    var la = H.legal(st, mySeatIdx());
    if (!la.canRaise) return;
    var base = (S.raiseValue && isFinite(S.raiseValue)) ? S.raiseValue : la.minTo;
    setRaiseValue(base + Number(val || 0));
    sfx('chip');
  }

  function computeQuick(kind) {
    var st = S.table; if (!st) return;
    var la = H.legal(st, mySeatIdx());
    if (!la.canRaise) return;
    S.raiseValue = quickTarget(kind, st, la);
    renderActions();
  }

  /* ---------------- 파산 → 관전자 모드 ---------------- */
  // 칩을 모두 잃어 이번 핸드에 참가하지 못하는 상태인지 (올인으로 판에 남아 있는 것은 제외)
  function meBustedNow() {
    var st = S.table;
    var me = mySeatObj();
    if (!st || !me || !st.handNo) return false;
    if (me.sittingOut) return false;                                      // 중도 입장 대기
    if ((me.chips || 0) > 0) return false;
    if (me.cards && me.cards.length && !me.folded) return false;          // 올인으로 판에 남아 있음
    return true;
  }

  function isSpectating() {
    if (S.matchDone || onHome()) return false;
    return meBustedNow();
  }

  // 'waiting'(다음 핸드 대기) | 'cash'(지갑/통장에서 꺼내 재참여 가능) | 'empty'
  function specUsable() { return walletChips() + snapUnit(bankChips()); }
  function specPhase() {
    if (S.rejoinChips > 0) return 'waiting';
    if (specUsable() >= MIN_UNIT) return 'cash';
    return 'empty';
  }

  function spectateHint() {
    var phase = specPhase();
    if (phase === 'waiting') return { txt: '꺼낸 ' + money(S.rejoinChips) + '원으로 다음 핸드부터 다시 참여합니다', good: true };
    if (phase === 'empty') return { txt: '통장·지갑이 비었어요 · ⚡ 빠른 8인 대전이나 쿠폰으로 돈을 모아 보세요', good: false };
    return { txt: '꺼낼 금액을 입력하세요 (최대 ' + money(specUsable()) + '원)', good: true };
  }

  function paintSpecAvail() {
    var el = $('specAvail');
    if (!el) return;
    var w = walletChips(), bk = bankChips(), b = snapUnit(bk);
    var parts = [];
    if (w > 0) parts.push('🪙 지갑 ' + money(w) + '원');
    if (b > 0) parts.push('🏦 통장 ' + money(bk) + '원');
    var txt = parts.length ? parts.join(' + ') + ' · 만원(10,000원) 단위로 꺼낼 수 있어요' : '꺼낼 수 있는 돈이 없어요';
    if (el.textContent !== txt) el.textContent = txt;
  }

  function paintSpectatorBar() {
    var bar = $('specBar');
    var act = $('actions');
    var spec = isSpectating();
    if (bar) bar.hidden = !spec;
    if (act) act.classList.toggle('spectate', spec);
    document.body.classList.toggle('spectating', spec);
    syncActionsHeight();
    if (!spec) return;
    var phase = specPhase();
    setText('specBank', money(bankChips()));
    var note = $('specNote');
    if (note) {
      var hint = spectateHint();
      if (note.textContent !== hint.txt) note.textContent = hint.txt;
      note.classList.toggle('good', hint.good);
    }
    var cash = $('specCash'), alt = $('specAlt'), out = $('specWithdraw');
    if (cash) cash.hidden = phase !== 'cash';
    if (alt) alt.hidden = phase !== 'empty';
    if (out) {
      out.disabled = phase !== 'cash';
      var label = '💱 꺼내서 다시 참여';
      if (out.textContent !== label) out.textContent = label;
    }
    paintSpecAvail();
  }

  // 다음 핸드부터 다시 앉기 — 꺼낸 금액을 테이블 스택으로 되돌린다
  function requestRejoin(amount, fromWallet, fromBank) {
    amount = Math.max(0, Math.floor(Number(amount) || 0));
    if (!amount) return false;
    S.rejoinChips = amount;
    if (S.mode === 'online' && window.Online && window.Online.requestRejoin) {
      try { window.Online.requestRejoin(amount); } catch (e) { /* ignore */ }
    }
    var src = (fromWallet > 0 && fromBank > 0) ? '지갑·통장에서 꺼낸 '
      : (fromBank > 0 ? '통장에서 꺼낸 ' : '지갑 칩 ');
    toast(src + money(amount) + '원으로 다음 핸드부터 다시 참여합니다');
    paintSpectatorBar();
    return true;
  }

  /* 관전 컨트롤 바의 재참여 — 꺼낼 금액을 직접 정한다(만원 단위).
   *  · 지갑 칩을 먼저 쓰고, 모자라면 통장에서 꺼낸다.
   *  · 일반 게임: 꺼낸 돈이 다음 핸드 스택이 되고, 지갑은 그 스택과 함께 움직인다(다시 파산하면 꺼낸 만큼 사라짐).
   *  · ⚡ 빠른 대전: 꺼낸 돈은 지갑/통장에서 실제로 차감되고, 다시 파산하면 돌아오지 않는다. */
  function spectateCashOut(amountRaw) {
    var wallet = walletChips(), bank = bankChips();
    var usable = wallet + snapUnit(bank);
    if (usable < MIN_UNIT) { toast('돈이 없어요 · ⚡ 빠른 8인 대전이나 쿠폰으로 모아 보세요'); return false; }
    var want = Math.floor(Number(String(amountRaw == null ? '' : amountRaw).replace(/[^0-9]/g, '')) || 0);
    want = snapUnit(want);
    if (want < MIN_UNIT) { toast('꺼낼 금액을 만원(10,000원) 이상 입력해 주세요'); return false; }
    if (want > usable) { toast('꺼낼 수 있는 금액은 ' + money(usable) + '원까지예요'); return false; }
    var fromWallet = Math.min(wallet, want);
    var fromBank = want - fromWallet;
    if (S.quick || (S.table && S.table.quickStack)) {
      var st = S.table;
      if (st) {
        if (fromBank > 0) bankSet(bank - fromBank);
        st.quickOwnW = Math.max(0, Math.floor(st.quickOwnW || 0)) + fromWallet;
        st.quickOwnB = Math.max(0, Math.floor(st.quickOwnB || 0)) + fromBank;
        syncQuickWallet(st);      // 지갑 차감(꺼낸 만큼)을 여기서 한 번에 반영
      }
      flushWallet();
      paintHome();
      return requestRejoin(want, fromWallet, fromBank);
    }
    if (fromBank > 0) { bankSet(bank - fromBank); walletAdd(fromBank); }
    flushWallet();
    paintHome();
    return requestRejoin(want, fromWallet, fromBank);
  }

  // 새 핸드 시작 전에 대기 중인 재참여 칩을 내 좌석에 앉힌다 (지갑에서 한 번만 빠지도록 handBase보다 먼저)
  function applyRejoin(st) {
    st = st || S.table;
    if (!st || !(S.rejoinChips > 0)) return 0;
    if (S.matchDone) { S.rejoinChips = 0; return 0; }
    var me = st.seats[mySeatIdx()];
    if (!me) { S.rejoinChips = 0; return 0; }
    var add = Math.floor(S.rejoinChips);
    me.chips = (me.chips || 0) + add;
    me.out = false; me.allIn = false; me.folded = false; me.acted = false;
    me.mayRaise = true; me.cards = []; me.lastAction = null; me.foldAt = null;
    S.rejoinChips = 0;
    return add;
  }

  var spectateTold = false;
  function spectateNotice() {
    if (spectateTold) return;
    spectateTold = true;
    toast('파산했어요 · 관전 모드로 상대 패를 볼 수 있어요 · 통장에서 꺼내면 다음 핸드부터 다시 나가요');
  }

  /* ---------------- 게임 흐름 ---------------- */
  // opts.quick = true 이면 ⚡ 빠른 8인 대전 (2,000원 고정 시작 · 수익만 적립)
  function startGame(opts) {
    opts = opts || {};
    dropLeaveReserve(true);
    /* ⛔ 관리자 지령으로 정지된 계정은 새 게임을 시작할 수 없다 */
    var sp = metaCall('suspended');
    if (sp && sp.on) {
      toast('⛔ 관리자가 계정을 정지했습니다' + (sp.reason ? ' — ' + sp.reason : ''));
      return;
    }
    var quick = !!opts.quick;
    S.boss = null;
    // 이전 판에서 베팅한 칩까지 자산에 정산하고 새 판을 연다
    if (S.table && S.table.handNo) {
      if (S.quick) syncQuickWallet(S.table);
      else syncWallet(S.table);
      flushWallet();
    }
    S.mode = 'single';
    S.mySeat = 0;
    S.actionHandler = null;
    var buy;
    var quickBase = 0;
    if (quick) {
      // 잔고와 무관하게 항상 2,000원 — 0원이어도 들어갈 수 있다
      S.quick = true;
      S.quickBaseWallet = walletChips();
      S.quickCreditedGain = 0;
      S.quickHands = S.matchHands > 0 ? S.matchHands : 10;
      S.count = 8;
      buy = QUICK_STACK;
      quickBase = S.quickBaseWallet;
    } else {
      if (S.quick) { S.table = null; }      // 이전 빠른 대전 테이블은 접는다 (수익은 이미 적립됨)
      resetQuick();
      // 일반 게임(연습·온라인)은 고정 바이인이 아니라 내 지갑 칩 전체를 들고 테이블에 앉는다.
      //  · 통장에 넣어 둔 칩은 게임에 걸리지 않는다(= 잃지 않는다)
      var bal = walletChips();
      if (bal < MIN_UNIT) { openNeedChips(); return; }
      buy = bal;
      S.stack = buy;
    }
    S.table = H.createTable({ playerCount: S.count, stack: buy, sb: S.sb, bb: S.bb });
    S.table.stack = buy;
    S.table.button = S.count - 1;
    if (quick) {                       // 이 테이블이 빠른 대전임을 테이블에도 남긴다 (정산 근거)
      S.table.quickStack = QUICK_STACK;
      S.table.quickBase = quickBase;
      S.table.quickCredited = 0;
      S.table.quickOwnW = 0; S.table.quickOwnB = 0;     // 지갑/통장에서 꺼내 다시 앉은 내 돈 (처음엔 0)
    }
    S.eqCache = { sig: '', eq: null, best: null };
    S.anCache = { sig: '', data: null };
    S.stats = {}; S.statsHand = 0; S.statsDone = 0; S.handBase = null;
    S.handBaseKey = ''; S.statsDoneKey = ''; S.walletApplied = 0; S.matchDone = false;
    S.dealtSeats = {}; S.seenFace = {}; S.lastTotalBet = []; S.potFlewFor = 0;
    S.prevCount = 0;
    S.raiseValue = 0;
    S.inHand = false;
    S.extraSeats = []; S.extraSig = '';      // 혼자 하기: 방에서 기다리던 좌석은 지운다
    closeAnalysis();
    closeHome();
    buildSeats();
    render();
    closeModal('settingsModal');
    closeModal('guideModal');
    newHand();
  }

  function newHand() {
    S.myFoldPhase = '';                      // v7.3 — 핸드마다 폴드 단계 초기화
    var st = S.table;
    if (!st) return;
    if (S.matchDone) return;
    // 1:1 보스전 — 한쪽이 칩을 모두 잃으면 바로 끝난다
    if (S.boss) {
      var br = bossCheck(st);
      if (br) { finishBoss(br); return; }
    }
    // 매치(10판) 종료 조건 — 판수 완료 · 상대 전원 파산 · 내 파산
    var endWhy = matchEndReason(st);
    if (endWhy) { showMatchEnd(endWhy); return; }
    // 칩이 없는 AI 는 자동 리바이 (무제한 연습에서만 — 매치에서는 파산하면 탈락)
    if (!(matchLimit() > 0) && !S.boss) {
      st.seats.forEach(function (s) {
        if (!s.isHuman && s.chips <= 0) s.chips = st.stack || S.stack;
      });
    }
    // 관전 중 통장에서 환전한 칩이 있으면 이번 핸드부터 다시 앉는다
    var rejoined = applyRejoin(st);
    if (rejoined) {
      toast('통장에서 환전한 ' + money(rejoined) + '원으로 이번 핸드부터 다시 참여해요');
      paintSpectatorBar();
    }
    // 파산해도 나가지 않고 관전자 모드 — 남은 플레이어끼리 계속 진행한다
    if (st.seats[mySeatIdx()].chips <= 0) spectateNotice();
    H.newHand(st);
    sfx('deal');
    S.inHand = true;
    S.prevCount = 0;
    S.raiseValue = 0;
    ch2OnNewHand(st);   // v8.6.0 — 🚉 상경 일기: 판 기믹 확정 · 부적 · 기억상실 타이머
    render();
    runLoop();
  }

  /* =========================================================
     🚉 보스전 챕터2 「상경 일지」 (v8.6.0 · 섯다 v2.26.0 반영)
     ---------------------------------------------------------
     · 기믹은 판마다 굴림(b.roll)으로 정해지고, 카드 분배·족보 판정은 엔진 그대로 공정하다
     · 손떨림=버튼 순서 섞임 · 기억상실=홀카드 3초 뒤 뒤집힘 · 깜깜이=프리플랍 1장 가림
       출혈=판 종료 시 스택 2% 차감 · 흡혈=보스 승리 시 판돈 20% 회복 · 어지러움=분석 흔들림
       판 엎기=지기 직전 판 무효(대결당 1회) · 분신=3인 테이블(둘 다 파산) · 분노 침묵=폴드 금지
     ========================================================= */
  var CH2_IDS = ['busan', 'daegu', 'daejeon', 'cheonan', 'suwon', 'seoul'];
  function ch2Cat() { return (window.HMCat && window.HMCat.BOSS2) || null; }
  function ch2Cfg(id) {
    var c = ch2Cat();
    if (c && c.gimmicks && c.gimmicks[id]) return c.gimmicks[id];
    return { id: id, name: id, icon: '', chance: 0, showMs: 3000, rate: 0.02, potRatio: 0.3 };
  }
  function ch2B() { return (S.boss && S.boss.ch2) ? S.boss.ch2 : null; }
  function ch2BossSeats(st) {
    var out = [];
    if (!st || !st.seats) return out;
    st.seats.forEach(function (s, i) { if (i !== mySeatIdx() && s.isBot) out.push(i); });
    return out;
  }
  function ch2BossAllOut(st) {
    var seats = ch2BossSeats(st);
    if (!seats.length) return false;
    return seats.every(function (i) { return (st.seats[i].chips || 0) <= 0; });
  }
  function ch2Shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function ch2Roll() {
    var b = ch2B(); if (!b) return {};
    var r = { tremble: false, amnesia: false, dark: false, bleed: false, drain: false, dizzy: false, silence: false };
    ['tremble', 'amnesia', 'dark', 'bleed', 'drain', 'dizzy'].forEach(function (k) {
      if ((b.gimmicks || []).indexOf(k) >= 0 && Math.random() < (ch2Cfg(k).chance || 0)) r[k] = true;
    });
    if (b.enrage) {
      if (b.silenceFirst) { r.silence = true; b.silenceFirst = false; }
      else if (Math.random() < 0.20) r.silence = true;
    }
    return r;
  }
  function ch2RollNames(roll) {
    if (!roll) return '';
    var out = [];
    ['tremble', 'amnesia', 'dark', 'bleed', 'drain', 'dizzy', 'silence'].forEach(function (k) {
      if (roll[k]) { var c = ch2Cfg(k); out.push(c.icon + ' ' + c.name); }
    });
    return out.join(' · ');
  }
  function ch2MaskInfo(st) {
    st = st || S.table;
    var none = { all: false, one: -1 };
    var b = ch2B();
    if (!b || !st || !st.seats) return none;
    if (st.phase === 'showdown' || st.phase === 'handover' || st.phase === 'idle') return none;
    if (st.handNo !== b.rollHandNo) return none;
    var roll = b.roll || {};
    if (b.memHide && roll.amnesia) return { all: true, one: -1 };
    if (roll.dark && st.phase === 'preflop' && st.seats[mySeatIdx()] && (st.seats[mySeatIdx()].cards || []).length > b.darkIdx) return { all: false, one: b.darkIdx };
    return none;
  }
  function ch2DizzyNow(st) {
    st = st || S.table;
    var b = ch2B();
    if (!b || !st) return false;
    if (st.phase === 'showdown' || st.phase === 'handover' || st.phase === 'idle') return false;
    if (st.handNo !== b.rollHandNo) return false;
    return !!(b.roll && b.roll.dizzy);
  }
  function ch2Silenced(st) {
    st = st || S.table;
    var b = ch2B();
    if (!b || !st) return false;
    if (st.phase === 'showdown' || st.phase === 'handover' || st.phase === 'idle') return false;
    return !!b.silenceThisHand && st.handNo === b.rollHandNo;
  }

  /* 한 판 시작 — 기믹 확정 · 정화 부적 적용 · 기억상실 타이머 */
  function ch2OnNewHand(st) {
    var b = ch2B();
    if (!b || !st) return;
    b.memHide = false; b.memShowAt = Date.now(); b.silenceThisHand = false;
    b.collude = false; b.strongSeat = -1; b.weakSeat = -1; b.raiseDone = {};
    var roll = b.pending || ch2Roll();
    b.pending = null;
    var purified = [];
    ['tremble', 'amnesia', 'dark', 'bleed', 'drain', 'dizzy', 'silence'].forEach(function (k) {
      if (roll[k] && b.purifyLeft > 0) { b.purifyLeft--; roll[k] = false; purified.push(k); }
    });
    b.roll = roll; b.purified = purified;
    b.darkIdx = Math.random() < 0.5 ? 0 : 1;
    b.btnOrder = roll.tremble ? ch2Shuffle(['fold', 'call', 'raise']) : null;
    b.silenceThisHand = !!roll.silence;
    b.rollHandNo = st.handNo;
    var announced = [];
    if (purified.length) announced.push('🧿 정화 부적 — ' + purified.map(function (k) { return ch2Cfg(k).name; }).join(', ') + ' 해제');
    var keys = ['tremble', 'amnesia', 'dark', 'bleed', 'drain', 'dizzy'].filter(function (k) { return roll[k]; });
    if (keys.length) announced.push('기믹 발동 — ' + keys.map(function (k) { var c = ch2Cfg(k); return c.icon + ' ' + c.name; }).join(' · '));
    if (b.silenceThisHand) announced.push('🤫 분노 침묵 — 이번 판은 폴드 금지 · 보스는 올인 불가');
    if (announced.length) {
      showNote(announced.join(' · '));
      toast(announced.join(' · '));
    }
    if (roll.tremble) {
      var felt = document.querySelector('.felt');
      if (felt) { felt.classList.remove('ch2-tremble'); void felt.offsetWidth; felt.classList.add('ch2-tremble'); setTimeout(function () { felt.classList.remove('ch2-tremble'); }, 900); }
    }
    if (roll.amnesia) {
      var ms = Math.max(80, Number(b.amnesiaMs) || Number(ch2Cfg('amnesia').showMs) || 3000);
      var handNo = st.handNo;
      clearTimeout(b.memTimer);
      b.memTimer = setTimeout(function () {
        if (ch2B() !== b || S.table !== st || st.handNo !== handNo) return;
        b.memHide = true;
        if (!onHome()) { render(); toast('🧠 기억상실 — 패를 잃었습니다 (다시 볼 수 없음)'); }
      }, ms);
    }
  }

  /* 판 종료 정산 — 출혈 · 흡혈 · 극복 카운터 · 분신 파산/분노 · 서울 2페이즈 */
  function ch2OnHandEnd(st) {
    var b = ch2B();
    if (!b || !st || b.doneHandNo === st.handNo) return;
    b.doneHandNo = st.handNo;
    var res = st.results || {};
    if (res.voidHand) { b.pending = ch2Roll(); return; }
    var roll = b.roll || {};
    var me = st.seats[mySeatIdx()];
    var bossSeats = ch2BossSeats(st);
    var winners = (res.winners || []).map(function (w) { return w.i; });
    var meWon = winners.indexOf(mySeatIdx()) >= 0;
    var bossWonIdx = -1;
    bossSeats.forEach(function (i) { if (winners.indexOf(i) >= 0) bossWonIdx = i; });
    if (roll.bleed && me && me.chips > 0) {
      var amt = Math.min(me.chips, Math.max(1, Math.round(me.chips * (ch2Cfg('bleed').rate || 0.02))));
      me.chips -= amt;
      toast('🩸 출혈 — ' + money(amt) + '원이 빠져나갔어요' + (b.bleedLine ? ' 「' + b.bleedLine + '」' : ''));
    }
    if (roll.drain && bossWonIdx >= 0) {
      var bs = st.seats[bossWonIdx];
      var pot = 0;
      (res.pots || []).forEach(function (p) { pot += p.amount || 0; });
      var want = Math.round(pot * (ch2Cfg('drain').rate || 0.20));
      var cap = bs.startStack || b.funds || bs.chips;
      var heal = Math.min(Math.max(0, cap - bs.chips), want);
      if (heal > 0) {
        bs.chips += heal;
        toast('🧛 흡혈 — 보스가 ' + money(heal) + '원을 회복했어요' + (b.drainLine ? ' 「' + b.drainLine + '」' : ''));
      }
    }
    if (meWon) {
      if (roll.amnesia) metaCall('ch2CntAdd', 'memoryWin');
      if (roll.dizzy) metaCall('ch2CntAdd', 'dizzyWin');
      if (roll.silence) metaCall('ch2CntAdd', 'silenceWin');
      if (roll.tremble) metaCall('ch2CntAdd', 'trembleWin');
      if (roll.dark) metaCall('ch2CntAdd', 'darkWin');
      if (roll.bleed) metaCall('ch2CntAdd', 'bleedWin');
      if (roll.drain) metaCall('ch2CntAdd', 'drainWin');
    }
    if (b.twins) {
      var alive = [];
      bossSeats.forEach(function (i) {
        var s = st.seats[i];
        if ((s.chips || 0) > 0) alive.push(i);
        else if (!b.outSeats[i]) { b.outSeats[i] = true; toast('👥 ' + s.name + ' 파산 — 탈락'); }
      });
      if (!b.enrage && alive.length === 1) {
        b.enrage = true; b.enrageSeat = alive[0]; b.silenceFirst = true;
        var tw = b.twins[alive[0] - 1];
        var line = (b.rage && tw && b.rage[tw.key]) || '';
        toast('🤫 ' + st.seats[alive[0]].name + ' 분노 — ' + line + ' · 다음 판은 확정 침묵!');
      }
    }
    if (b.id === 'seoul' && b.phase < 2) {
      var left = 0;
      bossSeats.forEach(function (i) { left += Math.max(0, st.seats[i].chips); });
      if (left <= (b.funds || 1) * 0.30) {
        b.phase = 2; b.phase2Reached = true;
        if (b.gimmicks.indexOf('dizzy') < 0) b.gimmicks.push('dizzy');
        toast('🔥 장회장 2페이즈! — ' + (b.phase2Line || '이제 진짜를 보여 주지') + ' (매 베팅 ½팟 이상 · 어지러움 추가)');
      }
    }
    b.pending = ch2Roll();
  }

  /* 판 엎기 — 보스가 지기 직전이고 판돈이 보스 남은 자금의 30% 이상(또는 파산)이면 판을 무효로 엎는다 */
  function ch2MaybeFlip(st) {
    var b = ch2B();
    if (!b || !b.flipAvail || b.flipUsed) return false;
    var res = st.results;
    if (!res || res.reason !== 'showdown') return false;
    var winners = (res.winners || []).map(function (w) { return w.i; });
    if (!winners.length) return false;
    var bossSeats = ch2BossSeats(st);
    if (winners.some(function (i) { return bossSeats.indexOf(i) >= 0; })) return false;
    if (winners.indexOf(mySeatIdx()) < 0) return false;
    var pot = 0;
    (res.pots || []).forEach(function (p) { pot += p.amount || 0; });
    var trigger = false;
    bossSeats.forEach(function (i) {
      var s = st.seats[i];
      if (s.folded || s.out) return;
      var left = Math.max(0, s.chips) + Math.max(0, s.totalBet);
      if (s.chips <= 0 || pot >= left * (ch2Cfg('flip').potRatio || 0.30)) trigger = true;
    });
    if (!trigger) return false;
    /* 쇼다운 정산 되돌리기 — 판돈을 모두 주인에게 돌려준다 */
    (res.pots || []).forEach(function (p) {
      (p.winners || []).forEach(function (w) { st.seats[w.i].chips -= w.amount; });
    });
    st.seats.forEach(function (s) {
      s.winAmount = 0; s.revealed = false; s.hand = null; s.handName = null;
      s.chips += Math.max(0, s.totalBet || 0);
      s.totalBet = 0; s.bet = 0; s.acted = false; s.lastAction = null;
      if ((s.chips || 0) > 0 && !s.out) s.allIn = false;
    });
    st.currentBet = 0; st.results = null; st.pots = []; st.toAct = null; st.needsAdvance = false;
    b.flipUsed = true; b.flipSurvived = true; b.pending = null;
    st.results = { reason: 'flip', voidHand: true, flip: true, pots: [], winners: [] };
    st.phase = 'handover';
    var line = b.flipLine || '이 판은 무효다 — 판을 엎는다!';
    var title = b.id === 'daejeon' ? '🃏 다시 굽기!' : '🃏 판 엎기!';
    showNote(title);
    toast(title + ' ' + line);
    var felt = document.querySelector('.felt');
    if (felt) { felt.classList.remove('ch2-flip'); void felt.offsetWidth; felt.classList.add('ch2-flip'); setTimeout(function () { felt.classList.remove('ch2-flip'); }, 1050); }
    return true;
  }

  /* 분신 협공 — 두 형제 중 한 명이 강한 패면 약한 쪽은 한 번 판돈을 키우고 다이 */
  function ch2ColludeScan(st) {
    var b = ch2B();
    if (!b || !b.twins) return;
    var seats = ch2BossSeats(st);
    if (seats.length < 2) return;
    var vals = seats.map(function (i) {
      var s = st.seats[i];
      if (s.folded || s.out || (s.chips || 0) <= 0 || !s.cards || s.cards.length < 2) return { i: i, v: -1 };
      var liveOpp = st.seats.filter(function (o) { return o.i !== i && !o.folded; }).length;
      var eq = 0;
      try { eq = H.equity(s.cards, st.community, Math.min(3, Math.max(1, liveOpp)), 44); } catch (e) { eq = 0; }
      return { i: i, v: eq };
    }).sort(function (a, c) { return c.v - a.v; });
    if (vals[0].v >= 0.68 && vals[1].v >= 0 && vals[0].v - vals[1].v >= 0.08) {
      b.collude = true; b.strongSeat = vals[0].i; b.weakSeat = vals[1].i;
    } else {
      b.collude = false; b.strongSeat = -1; b.weakSeat = -1;
    }
  }
  function ch2RaiseTo(st, la, frac) {
    var pot = H.potOf(st) + (la.toCall || 0);
    var target = st.currentBet + Math.max(st.lastRaiseSize || st.bb, Math.round(pot * frac));
    target = Math.round(target / st.bb) * st.bb;
    target = Math.max(la.minTo, Math.min(la.maxTo, target));
    if (target <= st.currentBet) return 0;
    return target;
  }
  function ch2NoAllin(st, i, act, la) {
    var s = st.seats[i];
    var allinLike = act.type === 'allin' ||
      (act.type === 'raise' && Number(act.to) >= la.maxTo) ||
      (act.type === 'call' && la.allInCall);
    if (!allinLike) return act;
    if (la.canRaise && la.minTo < la.maxTo) {
      var target = ch2RaiseTo(st, la, 0.5);
      if (target > st.currentBet && target < la.maxTo) return { type: 'raise', to: target };
      if (la.minTo < la.maxTo) return { type: 'raise', to: Math.min(la.maxTo - 1, la.minTo) };
    }
    if (la.canCheck) return { type: 'check' };
    if (la.toCall > 0 && la.toCall < (s.chips || 0)) return { type: 'call' };
    return { type: 'fold' };
  }
  /* 보스 AI 보정 — 분신 협공 · 분노 침묵(보스 올인 금지) · 서울 2페이즈(½팟 이상) */
  function ch2AiAct(st, i, act) {
    var b = ch2B();
    if (!b) return act;
    var s = st.seats[i];
    if (!s || !s.isBot) return act;
    var la = H.legal(st, i);
    if (b.twins) {
      if (!b.collude) ch2ColludeScan(st);
      if (b.collude && i === b.weakSeat) {
        if (!b.raiseDone[i] && la.canRaise) {
          var t = ch2RaiseTo(st, la, 0.5);
          if (t > st.currentBet) { b.raiseDone[i] = true; return { type: 'raise', to: t }; }
        }
        if (la.canCheck) return { type: 'check' };
        return { type: 'fold' };
      }
    }
    if (b.silenceThisHand) act = ch2NoAllin(st, i, act, la);
    if (b.id === 'seoul' && b.phase >= 2) {
      if ((act.type === 'check' || act.type === 'call') && la.canRaise) {
        var target = ch2RaiseTo(st, la, 0.5);
        if (target > st.currentBet) act = { type: 'raise', to: target };
      }
    }
    return act;
  }

  /* ---- 상단 HUD · 도시별 게임판 배경 ---- */
  function ch2SceneHTML(id) {
    if (id === 'busan') {
      return '<div class="c2-bu-sky"></div><div class="c2-bu-moon"></div>' +
        '<div class="c2-bu-sea"><i></i><i></i><i></i></div>' +
        '<svg class="c2-bu-bridge" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><path class="br-deck" d="M0 60 H300"/><path class="br-cable" d="M0 60 Q22 20 42 20 Q82 4 120 12 Q162 2 200 16 Q242 6 282 26 Q292 46 300 60"/><path class="br-tower" d="M42 60 V20 M120 60 V12 M200 60 V16 M282 60 V26"/></svg>' +
        '<div class="c2-bu-dock"></div>' +
        '<span class="c2-bu-gull g1" aria-hidden="true">🕊️</span><span class="c2-bu-gull g2" aria-hidden="true">🕊️</span>';
    }
    if (id === 'daegu') {
      return '<div class="c2-dg-sky"></div><div class="c2-dg-stands"><i></i><i></i><i></i><i></i></div>' +
        '<div class="c2-dg-lights"><i></i><i></i><i></i><i></i></div>' +
        '<div class="c2-dg-beam b1"></div><div class="c2-dg-beam b2"></div>' +
        '<div class="c2-dg-grass"></div><div class="c2-dg-mound"></div>' +
        '<span class="c2-dg-ball" aria-hidden="true">⚾</span>';
    }
    if (id === 'daejeon') {
      var shelf = '', fl = '';
      for (var i = 0; i < 8; i++) shelf += '<i style="--i:' + i + '"></i>';
      for (var j = 0; j < 7; j++) fl += '<i style="--i:' + j + '"></i>';
      return '<div class="c2-dj-wall"></div><div class="c2-dj-shelf">' + shelf + '</div>' +
        '<div class="c2-dj-oven"><i class="ovenfire"></i><i class="ovendoor"></i></div>' +
        '<div class="c2-dj-counter"><i></i><i></i><i></i></div>' +
        '<div class="c2-dj-flour">' + fl + '</div>';
    }
    if (id === 'cheonan') {
      return '<div class="c2-cn-sky"></div>' +
        '<div class="c2-cn-fork"><i class="road a"></i><i class="road b"></i><i class="road c"></i></div>' +
        '<div class="c2-cn-shop"><i class="awn"></i><span class="walnut">🌰</span><b class="shop-sign">호두과자</b></div>' +
        '<div class="c2-cn-table"><i class="half l"></i><i class="half r"></i><i class="crack cl"></i><i class="crack cr"></i></div>';
    }
    if (id === 'suwon') {
      var em = '';
      for (var k = 0; k < 10; k++) em += '<i style="--i:' + k + '"></i>';
      return '<div class="c2-sw-sky"></div><div class="c2-sw-moon"></div>' +
        '<div class="c2-sw-castle"><i class="t1"></i><i class="t2"></i><i class="wall"></i><i class="gate"></i></div>' +
        '<div class="c2-sw-grill"><div class="coals"></div><div class="grates"></div></div>' +
        '<div class="c2-sw-embers">' + em + '</div>';
    }
    var dots = '';
    for (var d = 0; d < 24; d++) dots += '<i style="--i:' + d + '"></i>';
    return '<div class="c2-se-window"><div class="c2-se-sky"></div><div class="c2-se-river"></div>' +
      '<div class="c2-se-city">' + dots + '</div><div class="c2-se-bridge"></div>' +
      '<div class="c2-se-tower"><i class="body"></i><i class="light"></i></div></div>' +
      '<div class="c2-se-marble"><i class="g1"></i><i class="g2"></i><i class="g3"></i><i class="shine"></i></div>' +
      '<div class="c2-se-crack"><i></i><i></i><i></i><i></i><i></i></div><div class="c2-se-red"></div>';
  }
  function ch2ApplyBoard(st) {
    var felt = document.querySelector('.felt');
    var scene = $('ch2Scene');
    var b = ch2B();
    if (!felt) return;
    var on = !!(b && st);
    felt.classList.toggle('ch2-on', on);
    CH2_IDS.forEach(function (id) { felt.classList.remove('ch2-board-' + id); });
    if (!on) {
      if (scene) { scene.hidden = true; scene.innerHTML = ''; scene.dataset.board = ''; }
      felt.classList.remove('ch2-p2', 'ch2-enrage', 'ch2-crack', 'ch2-silence');
      return;
    }
    felt.classList.add('ch2-board-' + b.id);
    if (scene) {
      if (scene.dataset.board !== b.id) { scene.dataset.board = b.id; scene.innerHTML = ch2SceneHTML(b.id); }
      scene.hidden = false;
    }
    felt.classList.toggle('ch2-p2', b.id === 'seoul' && b.phase >= 2);
    felt.classList.toggle('ch2-enrage', !!b.enrage);
    felt.classList.toggle('ch2-crack', !!b.twins && Object.keys(b.outSeats || {}).length > 0);
    felt.classList.toggle('ch2-silence', !!b.silenceThisHand && st.phase !== 'showdown' && st.phase !== 'handover');
  }
  function ch2CleanupBoard() {
    var felt = document.querySelector('.felt');
    var scene = $('ch2Scene');
    if (felt) {
      felt.classList.remove('ch2-on', 'ch2-p2', 'ch2-enrage', 'ch2-crack', 'ch2-silence', 'ch2-tremble', 'ch2-flip');
      CH2_IDS.forEach(function (id) { felt.classList.remove('ch2-board-' + id); });
    }
    if (scene) { scene.hidden = true; scene.innerHTML = ''; scene.dataset.board = ''; }
    var hud = $('ch2Hud');
    if (hud) { hud.hidden = true; hud.innerHTML = ''; hud.dataset.sig = ''; }
  }
  function renderCh2Hud(st) {
    var el = $('ch2Hud');
    if (!el) return;
    var b = ch2B();
    if (!b || !st) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; } return; }
    el.hidden = false;
    var bossSeats = ch2BossSeats(st);
    var left = 0, start = 0;
    bossSeats.forEach(function (i) {
      var s = st.seats[i];
      if (!s) return;
      var inHand = !(st.phase === 'showdown' || st.phase === 'handover' || st.phase === 'idle');
      left += Math.max(0, s.chips || 0) + (inHand ? Math.max(0, s.totalBet || 0) : 0);
      start += (s.startStack || b.funds || 0);
    });
    var pct = start ? Math.max(0, Math.min(100, Math.round((left / start) * 100))) : 0;
    var roll = b.roll || {};
    var chips = [];
    ['tremble', 'amnesia', 'dark', 'bleed', 'drain', 'dizzy'].forEach(function (k) {
      if (roll[k]) { var c = ch2Cfg(k); chips.push('<span class="c2g on" title="' + esc(c.desc || '') + '"><i>' + c.icon + '</i>' + esc(c.name) + '</span>'); }
    });
    if (b.silenceThisHand) chips.push('<span class="c2g on"><i>🤫</i>분노 침묵</span>');
    else if (b.enrage) chips.push('<span class="c2g enraged"><i>🤫</i>분노</span>');
    if (b.twins) chips.push('<span class="c2g persist"><i>👥</i>분신</span>');
    if (b.flipAvail) {
      if (b.flipUsed) chips.push('<span class="c2g used"><i>🃏</i>판 엎기 사용함</span>');
      else chips.push('<span class="c2g"><i>🃏</i>판 엎기</span>');
    }
    (b.gimmicks || []).forEach(function (k) {
      if (k === 'flip' || k === 'twin' || k === 'silence' || roll[k]) return;
      var c = ch2Cfg(k);
      chips.push('<span class="c2g off" title="' + esc(c.desc || '') + '"><i>' + c.icon + '</i>' + esc(c.name) + '</span>');
    });
    if (!chips.length) chips.push('<span class="c2g off"><i>·</i>이번 판 기믹 없음</span>');
    var fate = b.foresightOn ? ch2RollNames(b.pending) : '';
    var charm = b.purifyLeft > 0 ? '<span class="c2h-charm" title="남은 정화 부적">🧿 ×' + b.purifyLeft + '</span>' : '';
    var html = '<div class="c2h-row1">' +
      '<span class="c2h-city">🚉 ' + esc(b.city) + '<i>' + esc(b.name) + (b.twins && b.enrage ? ' · 분노' : '') + '</i></span>' +
      '<span class="c2h-hp' + (b.id === 'seoul' && b.phase >= 2 ? ' p2' : '') + '"><b>남은 자금 ' + pct + '%</b>' +
        '<span class="c2h-bar"><i style="width:' + pct + '%"></i></span>' +
        '<em>' + money(left) + ' / ' + money(start) + '원</em></span>' +
      '</div>' +
      '<div class="c2h-row2"><span class="c2h-gims">' + chips.join('') + charm + '</span>' +
        (b.foresightOn ? '<span class="c2h-fate">🔮 다음 판: <b>' + (fate || '조용함') + '</b></span>' : '') +
      '</div>';
    if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  }
  function ch2ApplyBtnOrder() {
    var b = ch2B();
    var order = b && b.btnOrder;
    var map = { fold: 'btnFold', call: 'btnCall', raise: 'btnRaise' };
    ['fold', 'call', 'raise'].forEach(function (k) {
      var el = $(map[k]);
      if (!el) return;
      el.style.order = (order && order.length === 3) ? String(order.indexOf(k)) : '';
    });
    var row = document.querySelector('.main-row');
    if (row) row.classList.toggle('ch2-tremble', !!(order && order.length === 3));
  }
  function ch2ShowFlipResult(st, res) {
    var b = ch2B() || {};
    var titleEl = $('resultTitle');
    if (titleEl) titleEl.textContent = (b.id === 'daejeon' ? '🃏 다시 굽기 — 무효' : '🃏 판 엎기 — 무효');
    var body = $('resultBody');
    body.innerHTML = '';
    var hero = document.createElement('div');
    hero.className = 'res-hero';
    hero.innerHTML = '<div class="res-crown">🃏</div><div class="res-winner">' + esc(b.id === 'daejeon' ? '다시 굽기!' : '판 엎기!') + '</div>' +
      '<div class="res-handname">' + esc(b.flipLine || '이 판은 무효다 — 판을 엎는다!') + '</div>' +
      '<div class="res-pot">베팅을 모두 돌려받았습니다</div>';
    body.appendChild(hero);
    var banner = document.createElement('div');
    banner.className = 'res-banner even';
    banner.innerHTML = '이번 판은 무효예요 · 칩 변동 <b>0</b>';
    body.appendChild(banner);
    openModal('resultModal');
    var sheet = $('resultModal').querySelector('.sheet');
    if (sheet) sheet.scrollTop = 0;
    var nb = $('btnNextHand');
    if (nb) { nb.disabled = false; nb.textContent = '다음 핸드'; }
    var hold = $('resultHold');
    if (hold) { hold.hidden = S.mode === 'online'; hold.textContent = '보스가 판을 엎었어요 · 판돈은 그대로 돌려받았습니다'; }
    renderLeaveReserve();
    scheduleLeaveReserve(st);
  }

  /* ---------------- 1:1 보스전 ---------------- */
  // 입장료는 meta-core 가 지갑→통장 순서로 미리 냈다. 테이블은 그 금액만큼의 스택으로 시작하고,
  //  보스도 같은 칩을 들고 앉는다. 한쪽이 전부 잃으면 끝나고, 이기면 보스 칩을 모두 가져온다.
  function startBossGame(o) {
    o = o || {};
    dropLeaveReserve(true);
    var entry = Math.max(1, Math.floor(Number(o.entry) || 0));
    if (!entry) return { err: '입장료가 없어 보스전을 열 수 없어요' };
    if (S.table && S.table.handNo) {
      if (S.quick) syncQuickWallet(S.table);
      else syncWallet(S.table);
      flushWallet();
    }
    resetQuick();
    S.mode = 'single';
    S.mySeat = 0;
    S.actionHandler = null;
    S.matchDone = false;
    S.boss = { lv: Number(o.lv) || 1, name: String(o.name || '보스'), entry: entry, bb: Number(o.bb) || 0 };
    var ch2 = o.ch2 || null;
    if (ch2) {
      var funds = Math.max(1, Math.floor(Number(ch2.funds) || entry));
      S.boss.ch2 = {
        id: ch2.id, city: ch2.city || '', cityTag: ch2.cityTag || '', name: ch2.name || S.boss.name, face: ch2.face || '👑',
        fee: entry, mult: Number(ch2.mult) || 1, funds: funds, gimmicks: (ch2.gimmicks || []).slice(),
        twins: ch2.twins || null, rage: ch2.rage || null,
        flipLine: ch2.flipLine || '', bleedLine: ch2.bleedLine || '', drainLine: ch2.drainLine || '', phase2Line: ch2.phase2Line || '',
        flipAvail: (ch2.gimmicks || []).indexOf('flip') >= 0, flipUsed: false, flipSurvived: false,
        brought: ch2.brought || { purify: 0, foresight: 0 },
        purifyLeft: (ch2.brought && ch2.brought.purify) || 0,
        foresightOn: !!(ch2.brought && ch2.brought.foresight > 0),
        roll: null, pending: null, purified: [],
        memHide: false, memShowAt: 0, memTimer: 0, darkIdx: 0, amnesiaMs: Number(o.amnesiaMs) || 0,
        silenceThisHand: false, enrage: false, enrageSeat: -1, silenceFirst: false,
        phase: 1, phase2Reached: false,
        btnOrder: null, collude: false, strongSeat: -1, weakSeat: -1, raiseDone: {},
        outSeats: {}, doneHandNo: 0, rollHandNo: 0,
        bossStart: funds * ((ch2.twins && ch2.twins.length) ? ch2.twins.length : 1)
      };
    }
    var bb = Math.max(MIN_UNIT * 2, Math.floor(S.boss.bb));
    var sb = Math.max(MIN_UNIT, Math.floor(Number(o.sb) || bb / 2));
    S.sb = sb; S.bb = bb;
    var defs;
    if (ch2) {
      defs = [{ name: '나', isBot: false, chips: entry }];
      if (ch2.twins && ch2.twins.length) {
        ch2.twins.forEach(function (tw) {
          defs.push({ name: tw.name || '보스', isBot: true, chips: Math.max(1, Math.floor(Number(ch2.funds) || entry)), style: tw.style || o.style || H.AI_STYLES[0] });
        });
      } else {
        defs.push({ name: S.boss.name, isBot: true, chips: Math.max(1, Math.floor(Number(ch2.funds) || entry)), style: o.style || H.AI_STYLES[0] });
      }
    } else {
      defs = [
        { name: '나', isBot: false, chips: entry },
        { name: S.boss.name, isBot: true, chips: entry, style: o.style || H.AI_STYLES[0] }
      ];
    }
    S.count = defs.length;
    var st = H.createTableFromSeats(defs, { sb: sb, bb: bb });
    st.stack = entry;
    st.bossLevel = S.boss.lv;
    st.bossName = S.boss.name;
    st.ch2 = !!ch2;
    st.seats.forEach(function (s) { s.startStack = s.chips; });
    S.table = st;
    S.eqCache = { sig: '', eq: null, best: null };
    S.anCache = { sig: '', data: null };
    S.stats = {}; S.statsHand = 0; S.statsDone = 0; S.handBase = null;
    S.handBaseKey = ''; S.statsDoneKey = ''; S.walletApplied = 0;
    S.dealtSeats = {}; S.seenFace = {}; S.lastTotalBet = []; S.potFlewFor = 0;
    S.prevCount = 0;
    S.raiseValue = 0;
    S.inHand = false;
    S.spectate = false;
    S.rejoinChips = 0;
    S.extraSeats = []; S.extraSig = '';
    if (S.boss.ch2) S.boss.ch2.pending = ch2Roll();
    closeAnalysis();
    closeHome();
    closeModal('settingsModal');
    closeModal('guideModal');
    buildSeats();
    render();
    newHand();
    return { ok: true };
  }

  // '' = 계속, 'win' = 보스 파산, 'lose' = 내 파산
  function bossCheck(st) {
    if (!S.boss || !st || !st.handNo || !st.seats || st.seats.length < 2) return '';
    // 핸드가 끝난 뒤(또는 대기)에만 파산을 판정한다
    if (st.phase !== 'showdown' && st.phase !== 'handover' && st.phase !== 'idle') return '';
    var me = st.seats[mySeatIdx()];
    if (!me) return '';
    if (ch2B()) {
      if (ch2BossSeats(st).length && ch2BossAllOut(st)) return 'win';
      if ((me.chips || 0) <= 0) return 'lose';
      return '';
    }
    var foe = st.seats[1];
    if (!foe) return '';
    if ((me.chips || 0) <= 0) return 'lose';
    if ((foe.chips || 0) <= 0) return 'win';
    return '';
  }

  function finishBoss(result) {
    var b = S.boss;
    var ch2 = b && b.ch2 ? b.ch2 : null;
    var lv = b ? b.lv : 0;
    var st = S.table;
    S.boss = null;
    stopShowdownReveal();
    endRunout();
    if (st) syncWallet(st);
    flushWallet();
    clearTableForHome();
    if (ch2) {
      var res2 = metaCall('onBoss2End', result, {
        id: ch2.id, brought: ch2.brought, flipUsed: !!ch2.flipUsed, flipSurvived: !!ch2.flipSurvived, phase2Reached: !!ch2.phase2Reached
      });
      openHome();
      paintHome();
      updateLeaveBtn();
      metaCall('showBoss2Result', res2, result);
      return;
    }
    var res = metaCall('onBossEnd', result, { lv: lv });
    openHome();
    paintHome();
    updateLeaveBtn();
    metaCall('showBossResult', res, result);
  }

  /* ---------------- 매치(10판) ---------------- */
  // 이번 판의 매치 판수 — 빠른 대전은 설정이 '무제한'이어도 한 매치(기본 10판)로 친다
  function matchLimit() { return S.quick ? (S.quickHands || 10) : S.matchHands; }

  // '' = 계속, 'hands' = 판수 완료, 'sweep' = 상대 전원 파산
  //  (내 파산은 매치를 끝내지 않는다 — 관전자 모드로 남아 통장에서 꺼내 다시 참여할 수 있다)
  function matchEndReason(st) {
    if (!st || S.mode === 'online' || S.boss || !(matchLimit() > 0)) return '';
    if (!st.handNo) return '';                     // 아직 첫 핸드 전
    if (st.handNo >= matchLimit()) return 'hands';
    var me = st.seats[mySeatIdx()];
    if (me && (me.chips || 0) <= 0) return '';      // 관전 중 — 남은 판을 계속 본다
    var alive = st.seats.filter(function (s, i) { return i !== mySeatIdx() && (s.chips || 0) > 0; });
    if (!alive.length) return 'sweep';
    return '';
  }

  function matchStandings(st) {
    return st.seats.map(function (s, i) {
      var e = S.stats[i] || { wins: 0, hands: 0, delta: 0 };
      return {
        i: i, name: s.isHuman ? (s.name || '나') : (s.name || ('AI ' + (i + 1))),
        chips: Math.max(0, s.chips || 0), net: e.delta || 0, wins: e.wins || 0, hands: e.hands || 0,
        me: i === mySeatIdx()
      };
    }).sort(function (a, b) {
      return (b.chips - a.chips) || (b.net - a.net) || (b.wins - a.wins) || (a.i - b.i);
    });
  }

  function showMatchEnd(reason) {
    var st = S.table;
    if (!st) return;
    S.matchDone = true;
    S.inHand = false;
    syncWallet(st);
    flushWallet();
    var rows = matchStandings(st);
    var meRow = rows.filter(function (r) { return r.me; })[0] || null;
    var champ = rows[0] || null;
    var hands = Math.min(st.handNo || 0, matchLimit() || st.handNo || 0);
    setText('matchTitle', matchLimit() + '판 매치 결과');
    setText('matchSub', {
      hands: hands + '판을 모두 마쳤어요',
      sweep: '상대를 모두 물리쳤어요',
      bust: '돈을 모두 잃어 매치가 끝났어요'
    }[reason] || (hands + '판 매치가 끝났어요'));

    var hero = $('matchHero');
    if (hero && champ) {
      hero.className = 'res-hero' + (champ.me ? ' mine' : '');
      hero.innerHTML = '<div class="res-crown">' + (champ.me ? '🏆' : '👑') + '</div>' +
        '<div class="res-winner">' + esc(champ.name) + (champ.me ? '<b class="match-champ">우승!</b>' : '') + '</div>' +
        '<div class="res-prize">' + money(champ.chips) + ' 원</div>' +
        '<div class="res-split">최종 보유 금액 · ' + (champ.net >= 0 ? '+' : '-') + money(Math.abs(champ.net)) + ' 손익</div>';
    }

    var box = $('matchRanks');
    if (box) {
      box.innerHTML = '<div class="res-rhead"><span>순위</span><span>플레이어</span><span>최종 금액</span><span>손익</span></div>' +
        rows.map(function (r, k) {
          var cls = r.net > 0 ? 'plus' : (r.net < 0 ? 'minus' : 'zero');
          return '<div class="res-row' + (r.me ? ' me' : '') + (k === 0 ? ' won' : '') + '">' +
            '<span class="rno">' + (k + 1) + '위</span>' +
            '<span class="rname">' + esc(r.name) + (r.me ? '<b class="me-tag">나</b>' : '') +
            '<i class="match-wins">' + r.wins + '승</i></span>' +
            '<span class="rhand">' + money(r.chips) + '</span>' +
            '<span class="rnet ' + cls + '">' + netTxt(r.net) + '</span>' +
            '</div>';
        }).join('');
    }

    var meEl = $('matchMe');
    if (meEl && meRow) {
      var rank = rows.indexOf(meRow) + 1;
      meEl.innerHTML = '내 최종 순위 <b>' + rank + '위</b> · ' + money(hands) + '판 합산 <b>' +
        netTxt(meRow.net) + '원</b> · <b>' + meRow.wins + '승</b>';
    }
    var again = $('btnMatchAgain');
    if (again) again.textContent = matchLimit() > 0 ? ('다시 ' + matchLimit() + '판 하기') : '한 판 더 하기';
    openModal('matchModal');
  }

  function onHandEnd() {
    var st = S.table;
    S.inHand = false;
    ch2OnHandEnd(st);                           // v8.6.0 — 🚉 상경 일기: 출혈·흡혈·카운터·분노·2페이즈
    render();                                   // 쇼다운: 한 사람씩 카드 공개 + 조합 안내
    if (st && st.results && st.results.reason === 'showdown') sfx('showdown');
    var hadSeq = seq.active;                    // 순차 공개가 돌고 있었는지 (폴드 승부면 바로 결과)
    var seqKey = seq.key;
    return revealWait().then(function () {      // 모든 패가 까질 때까지 기다린다
      if (S.table !== st) return;
      if (seqKey && seq.halt === seqKey) return;   // 방 나가기 등으로 공개가 중단됨
      if (onHome()) { S.pendingResult = { table: st, handNo: st.handNo }; return; }  // 홈에 있으면 돌아왔을 때 보여 준다
      return sleep(hadSeq ? 380 : 1050).then(function () {   // 결과 창 전에 테이블을 읽을 시간을 둔다
        if (S.table !== st) return;
        if (seqKey && seq.halt === seqKey) return;
        if (onHome()) { S.pendingResult = { table: st, handNo: st.handNo }; return; }
        var res = st.results;
        if (res) showResult(res);
        // 칩이 0이어도 결과 창 위에 리필 창을 겹치지 않는다 — '다음 핸드'를 누를 때 리필을 띄운다
      });
    });
  }

  function seatName(i) {
    var st = S.table;
    var s = st && st.seats[i];
    return s ? s.name : '';
  }

  function meBadge(i, name) {
    return (i === mySeatIdx() && name !== '나') ? '<b class="me-tag">나</b>' : '';
  }

  function handNets(st) {
    var base = S.handBase || st.seats.map(function (s) { return (s.chips || 0) + (s.totalBet || 0); });
    return st.seats.map(function (s, i) {
      var b = base[i] == null ? (s.chips || 0) : base[i];
      return { i: i, seat: s, net: (s.chips || 0) - b };
    });
  }

  function netTxt(n) {
    if (!n) return '0';
    return (n > 0 ? '+' : '-') + money(Math.abs(n));
  }

  function showResult(res) {
    var st = S.table;
    if (!st) return;
    /* v8.6.0 — 🃏 판 엎기(무효 판): 전용 결과 화면 */
    if (res && res.voidHand) { ch2ShowFlipResult(st, res); return; }
    if (res && res.winners && res.winners.some(function (w) { return w.i === mySeatIdx(); })) sfx('win');
    else if (st.seats[mySeatIdx()]) sfx('lose');
    $('resultTitle').textContent = res.reason === 'fold' ? '모두 폴드' : '쇼다운 결과';
    var body = $('resultBody');
    body.innerHTML = '';
    var nets = handNets(st);
    var myNet = nets[mySeatIdx()] ? nets[mySeatIdx()].net : 0;
    var winList = (res.winners || []).slice().sort(function (a, b) { return b.amount - a.amount; });
    var winSet = {};
    winList.forEach(function (w) { winSet[w.i] = 1; });

    // 1) 공통 보드
    if (st.community.length) {
      var bwrap = document.createElement('div');
      bwrap.className = 'res-board-wrap';
      var bcap = document.createElement('span');
      bcap.className = 'res-board-cap';
      bcap.textContent = '공통 보드';
      var bd = document.createElement('div'); bd.className = 'res-board';
      st.community.forEach(function (c) { bd.appendChild(cardEl(c)); });
      bwrap.appendChild(bcap); bwrap.appendChild(bd);
      body.appendChild(bwrap);
    }

    // 2) 승자 히어로
    var hero = document.createElement('div');
    hero.className = 'res-hero' + (winSet[mySeatIdx()] ? ' mine' : '');
    if (winList.length) {
      var top = winList[0];
      var topSeat = st.seats[top.i];
      // v8.5.0 — 모두 폴드(reason='fold')는 쇼다운이 아니다. 마지막 남은 승자의 홀카드·족보를 결과창에 까지 않는다.
      //  (내가 이겼을 때 내 홀카드는 아래 「승패 이유」의 '내 패' 칸에서만 내 화면에 보인다)
      var foldWinHand = res.reason === 'fold';
      // 쇼다운에서 어떤 카드로 이겼는지 제목만 봐도 보이게: '8 원 페어' · '하트 8 플러시' · '8 & K 풀 하우스'
      var topHand = foldWinHand ? null : seatHandOf(st, top.i);
      var handName = foldWinHand ? '상대 전원 폴드'
        : ((topHand && topHand.tie ? handTitleOf(topHand) : '')
          || (typeof top.hand === 'string' ? top.hand : '')
          || (st.community.length >= 3 && topSeat && topSeat.handName) || '');
      var topStrong = (!foldWinHand && topHand) ? H.strongHand(seatHole(st, top.i) || [], st.community, topHand) : null;
      var topNet = nets[top.i] ? nets[top.i].net : top.amount;
      var potTotal = (res.pots || []).reduce(function (a, p) { return a + (p.amount || 0); }, 0);
      var isSplit = winList.length > 1;
      hero.innerHTML = '<div class="res-crown">👑</div>' +
        (isSplit
          ? '<div class="res-winner">공동 승리! <b>' + winList.length + '명</b></div>'
          : '<div class="res-winner">' + esc(seatName(top.i)) + ' <b>승리!</b></div>') +
        '<div class="res-prize">' + (topNet > 0 ? '+' : '') + money(topNet) + ' 원</div>' +
        (isSplit ? '<div class="res-split">' + winList.map(function (w) { return esc(seatName(w.i)); }).join(' · ') + '</div>' : '') +
        (handName ? '<div class="res-handname">' + (topStrong ? '🔥 ' : '') + esc(handName) + '</div>' : '') +
        (potTotal && potTotal !== topNet ? '<div class="res-pot">이번 판 팟 ' + money(potTotal) + ' 원</div>' : '');
    } else {
      hero.innerHTML = '<div class="res-crown">🃏</div><div class="res-winner">핸드 종료</div>';
    }
    body.appendChild(hero);

    // 3) 내 결과 배너
    var banner = document.createElement('div');
    var iWon = !!winSet[mySeatIdx()];
    banner.className = 'res-banner ' + (iWon ? 'win' : myNet < 0 ? 'lose' : 'even');
    banner.innerHTML = iWon
      ? '🎉 <b>내가 이겼어요!</b> ' + netTxt(myNet) + ' 원 획득'
      : myNet < 0
        ? '😢 아쉬워요 · 내 손익 <b>' + netTxt(myNet) + '</b>'
        : '이번 판은 본전이에요 · <b>' + netTxt(myNet) + '</b>';
    body.appendChild(banner);

    // 4) 승패 이유 (내 패 vs 1등 패 · 베스트 5장 · 판정 문장)
    var reason = reasonPanel(st, res);
    if (reason) body.appendChild(reason);

    // 5) 전원 순위표(영수증)
    var rows = nets.slice().sort(function (a, b) {
      if (b.net !== a.net) return b.net - a.net;
      return (b.seat.chips || 0) - (a.seat.chips || 0);
    });
    // v8.4.5 — 순위 표기: 팟을 나눠 가진 공동 우승자는 모두 1위(👑1), 나머지는 손익이 같은 사람끼리 같은 순위
    var nextRank = winList.length ? 2 : 1, prevNet = null, prevRank = 0;
    rows.forEach(function (r) {
      if (winSet[r.i]) { r.rank = 1; return; }
      if (prevNet !== null && r.net === prevNet) { r.rank = prevRank; return; }
      r.rank = nextRank; nextRank += 1; prevNet = r.net; prevRank = r.rank;
    });
    var table = document.createElement('div');
    table.className = 'res-receipt';
    var head = document.createElement('div');
    head.className = 'res-rhead';
    head.innerHTML = '<span>순위</span><span>이름</span><span>최종 패</span><span>손익</span>';
    table.appendChild(head);
    var foldResult = res.reason === 'fold';
    rows.forEach(function (r, k) {
      var s = r.seat;
      var dealt = !!(s.cards && s.cards.length);
      /* v8.5.0 — 모두 폴드 승부는 쇼다운이 아니라 아무의 족보도 공개하지 않는다 (마지막 승자 포함) */
      var rowHand = (!foldResult && !s.folded && dealt) ? seatHandOf(st, r.i) : null;
      var handTxt = s.folded ? '폴드' : (dealt ? (rowHand && rowHand.tie ? handTitleOf(rowHand) : (st.community.length >= 3 && !foldResult ? (s.handName || '') : '')) : '—');
      if (!s.folded && !handTxt) handTxt = foldResult ? '상대 폴드' : '—';
      var row = document.createElement('div');
      row.className = 'res-row' + (r.i === mySeatIdx() ? ' me' : '') + (winSet[r.i] ? ' won' : '') + (s.folded ? ' folded' : '');
      row.innerHTML = '<span class="rno">' + (winSet[r.i] ? '👑' : '') + r.rank + '</span>' +
        '<span class="rname">' + esc(seatName(r.i)) + meBadge(r.i, seatName(r.i)) + '</span>' +
        '<span class="rhand' + ((handTxt || '').length >= 13 ? ' long' : '') + '">' + esc(handTxt || '') + '</span>' +
        '<span class="rnet ' + (r.net > 0 ? 'plus' : r.net < 0 ? 'minus' : 'zero') + '">' + netTxt(r.net) + '</span>';
      table.appendChild(row);
    });
    body.appendChild(table);

    openModal('resultModal');
    // 결과 창은 사용자가 '다음 핸드'를 누를 때까지 닫지 않는다 (자동 닫힘·자동 전환 없음)
    var sheet = $('resultModal').querySelector('.sheet');
    if (sheet) sheet.scrollTop = 0;              // 항상 승자·이유부터 보이게
    var nb = $('btnNextHand');
    var broke = !!(st.seats[mySeatIdx()] && st.seats[mySeatIdx()].chips <= 0);
    var foeOut = !!(S.boss && (ch2B() ? ch2BossAllOut(st) : (st.seats[1] && st.seats[1].chips <= 0)));
    if (nb) {
      var lastOfMatch = S.mode !== 'online' && matchLimit() > 0 && st.handNo >= matchLimit();
      nb.disabled = false;
      nb.textContent = S.boss
        ? (foeOut ? (ch2B() ? '상경 클리어 확인' : '보스 격파 확인') : (broke ? '패배 확인' : '다음 핸드'))
        : (lastOfMatch ? '최종 결과 보기' : (broke ? '관전하며 다음 핸드' : '다음 핸드'));
    }
    var hold = $('resultHold');
    if (hold) {
      hold.hidden = S.mode === 'online';
      hold.textContent = S.boss
        ? (foeOut ? '보스 스택을 모두 가져왔어요 · 결과와 보상을 확인해 보세요'
          : (broke ? '내 스택을 모두 잃었어요 · 결과를 확인해 보세요'
            : '보스전 진행 중 · 다음 핸드를 누르면 계속해요'))
        : ((matchLimit() > 0 && st.handNo >= matchLimit())
          ? '매치 마지막 판이에요 · 최종 결과를 확인해 보세요'
          : (broke ? '파산했어요 · 다음 핸드부터 관전 모드로 상대 패를 볼 수 있어요 ↕ 통장의 원을 환전하면 다시 참여해요'
            : (S.quick ? '빠른 대전 · 번 만큼만 통장에 적립돼요'
              : '천천히 봐도 돼요 · 다음 핸드는 직접 눌러 주세요')));
    }
    /* v8.5.1 — 나가기 예약: 결과 창이 뜬 뒤 1초 후 자동 퇴장 타이머 */
    renderLeaveReserve();
    scheduleLeaveReserve(st);
  }

  /* ---------------- 승패 이유 패널 ---------------- */
  function seatHole(st, i) {
    var s = st && st.seats[i];
    if (!s || !s.cards || s.cards.length < 2) return null;
    return s.cards.slice(0, 2);
  }

  // 좌석의 최종 족보 — 실제 홀카드 + 실제 공통 보드가 있으면 언제나 그 카드들로 새로 계산한다.
  // v8.4.6 — 예전에는 좌석의 s.hand 를 먼저 믿어서, 모두 폴드로 끝난 판에 지난 판의 족보·베스트 5장이
  //  그대로 보였다. 카드가 없을 때(온라인 참가자 화면의 비공개 좌석 등)만 s.hand 를 쓴다.
  function seatHandOf(st, i) {
    var s = st && st.seats[i];
    if (!s) return null;
    var hole = seatHole(st, i);
    if (hole && st.community && hole.length + st.community.length >= 5) {
      try { return H.evaluate7(hole.concat(st.community)); } catch (e) { /* 아래 fallback */ }
    }
    // 카드가 없을 때만 엔진 판정을 쓴다 — 단, 다른 판(handNo)의 족보면 버린다
    if (s.hand && (s.hand.handNo == null || s.hand.handNo === st.handNo)) return s.hand;
    return null;
  }

  // [[...]] 는 굵게
  function rich(s) {
    return esc(s).replace(/\[\[(.+?)\]\]/g, '<b>$1</b>');
  }

  // 베스트 5장 카드 줄 — 내 홀카드는 금색 테두리와 '홀' 표시
  function bestFiveRow(hand, hole) {
    var row = document.createElement('div');
    row.className = 'rr-cards';
    var used = (hand && hand.best) || [];
    var holes = {};
    (hole || []).forEach(function (c) { holes[H.cardId(c)] = 1; });
    used.forEach(function (c) {
      var isHole = !!holes[H.cardId(c)];
      var cell = document.createElement('div');
      cell.className = 'rr-cell' + (isHole ? ' hole' : ' board');
      cell.appendChild(cardEl(c, { hl: isHole }));
      var mark = document.createElement('span');
      mark.className = 'rr-mark';
      mark.textContent = isHole ? '홀' : '보드';
      cell.appendChild(mark);
      row.appendChild(cell);
    });
    return row;
  }

  function usedLine(hand, hole) {
    var n = 0, used = (hand && hand.best) || [];
    (hole || []).forEach(function (h) {
      if (used.some(function (c) { return H.cardId(c) === H.cardId(h); })) n++;
    });
    if (!n) return '보드 5장으로 완성';
    return '홀카드 ' + n + '장 + 보드 ' + (5 - n) + '장 사용';
  }

  function reasonColumn(st, i, hand, opts) {
    opts = opts || {};
    var col = document.createElement('div');
    col.className = 'rr-hand' + (opts.tone ? ' ' + opts.tone : '') + (opts.strong ? ' strong' : '');
    var head = document.createElement('div');
    head.className = 'rr-head';
    var who = document.createElement('span');
    who.className = 'rr-who';
    who.textContent = opts.who || '';
    head.appendChild(who);
    if (opts.crown) {
      var cr = document.createElement('span'); cr.className = 'rr-crown'; cr.textContent = '👑';
      head.appendChild(cr);
    }
    if (opts.me) {
      var me = document.createElement('b'); me.className = 'rr-me'; me.textContent = '나';
      head.appendChild(me);
    }
    col.appendChild(head);

    var name = document.createElement('div');
    name.className = 'rr-name' + (opts.folded ? ' folded' : '');
    name.textContent = (opts.strong ? '🔥 ' : '') + (opts.name || '');
    col.appendChild(name);

    if (hand && hand.best && hand.best.length) {
      var hole = seatHole(st, i);
      col.appendChild(bestFiveRow(hand, hole));
      var use = document.createElement('div');
      use.className = 'rr-use';
      use.textContent = opts.folded ? '폴드한 패 · 보드 5장 기준' : usedLine(hand, hole);
      col.appendChild(use);
    } else {
      var empty = document.createElement('div');
      empty.className = 'rr-empty';
      empty.textContent = opts.empty || '패 공개 안 됨';
      col.appendChild(empty);
    }
    return col;
  }

  // 결과 창 '승패 이유' 카드 — 상태(이김/짐/비김/폴드)에 맞는 문장과 내 패 vs 상대 패 비교
  // v8.4.5 — 내가 단독으로 이겼을 때 비교 상대를 '1등'으로 표기하던 오류 수정.
  //  · 내가 단독 1등 → 오른쪽은 '2등 · 이름' (👑 없음)
  //  · 내가 졌을 때 → 오른쪽은 '1등 · 이름' 👑 (여럿이 나눠 가졌으면 '공동 1등 · 이름')
  //  · 공동 우승 → '공동 1등 · 이름' 👑
  function reasonPanel(st, res) {
    var myI = mySeatIdx();
    var mySeat = st.seats[myI];
    var winners = ((res && res.winners) || []).slice().sort(function (a, b) { return (b.amount || 0) - (a.amount || 0); });
    var winSet = {};
    winners.forEach(function (w) { winSet[w.i] = 1; });
    var top = winners[0] || null;
    var status = 'none';
    var mine = null, theirs = null, otherName = '', splitNames = [];
    var theirsI = -1;
    var myFolded = !!(mySeat && mySeat.folded);
    var theyTag = '1등';        // 오른쪽 비교 카드 제목 — 내가 이겼으면 2등, 공동 우승이면 공동 1등
    var theyCrown = true;       // 👑는 실제 1등(공동 1등 포함)에게만
    var foldResult = !!(res && res.reason === 'fold');

    if (myFolded) {
      status = 'fold';
      if (st.community.length >= 5) mine = seatHandOf(st, myI);   // 내가 폴드한 내 카드만 (내 화면)
      /* v8.5.0 — 모두 폴드로 끝났으면 마지막 승자(상대)의 패·족보는 절대 까지 않는다 */
      var foldWinnerSeats = foldResult ? [] : winners.filter(function (w) { return w.i !== myI && seatHandOf(st, w.i); });
      var foldTop = foldWinnerSeats.length ? foldWinnerSeats[0] : top;
      if (foldTop) {
        theirsI = foldTop.i; theirs = foldResult ? null : seatHandOf(st, foldTop.i);
        if (winners.length > 1) {
          theyTag = '공동 1등';
          otherName = winners.map(function (w) { return seatName(w.i); }).join(' · ');
        } else otherName = seatName(foldTop.i);
      }
    } else if (!winners.length) {
      return null;
    } else if (foldResult) {
      /* v8.5.0 — 내가 모두 폴드로 이겼을 때: 내 화면에는 내 홀카드만 '내 패'로, 상대 패는 전부 비공개 */
      if (!winSet[myI]) { status = 'none'; }
      else {
        status = 'foldwin';
        mine = seatHandOf(st, myI);
        theirs = null;
      }
    } else {
      mine = seatHandOf(st, myI);
      // 쇼다운이면 공개된 패로 실제 '1등 패'를 가린다 — 사이드 팟으로 상금을 나눠 받은 사람이
      //  더 강한 패를 든 1등보다 앞에 표시되지 않도록 패 강도로 순위를 정한다.
      var contenders = [];
      st.seats.forEach(function (s, k) {
        if (!s || s.folded) return;
        var h = seatHandOf(st, k);
        if (h) contenders.push({ i: k, h: h });
      });
      var bestH = null;
      contenders.forEach(function (c) { if (!bestH || H.compare(c.h, bestH) > 0) bestH = c.h; });
      var bestList = bestH ? contenders.filter(function (c) { return H.compare(c.h, bestH) === 0; }) : [];
      var bestI = bestList.length ? bestList[0].i : -1;

      if (mine && bestH && bestI >= 0) {
        if (H.compare(mine, bestH) === 0) {
          var co = bestList.filter(function (c) { return c.i !== myI; });
          if (co.length) {
            status = 'split';
            splitNames = co.map(function (c) { return seatName(c.i); });
            otherName = splitNames.join(' · ');
            theirsI = co[0].i; theirs = co[0].h;
            theyTag = '공동 1등'; theyCrown = true;
          } else {
            // 내가 단독 1등 — 비교 상대는 남은 사람 중 가장 강한 패 = 2등
            var rival = null;
            contenders.forEach(function (c) {
              if (c.i === myI) return;
              if (!rival || H.compare(c.h, rival.h) > 0) rival = c;
            });
            if (rival) {
              status = 'win';
              theirsI = rival.i; theirs = rival.h; otherName = seatName(rival.i);
              theyTag = '2등'; theyCrown = false;
            } else status = 'foldwin';
          }
        } else {
          status = 'lose';
          theirsI = bestI; theirs = bestH;
          otherName = bestList.map(function (c) { return seatName(c.i); }).join(' · ');
          theyTag = bestList.length > 1 ? '공동 1등' : '1등';
          theyCrown = true;
        }
      } else if (winSet[myI]) {
        // 패를 계산할 수 없는 화면(카드가 아직 없음 등) — 팟 승자 정보로 대신한다
        if (winners.length > 1) {
          var other = winners.filter(function (w) { return w.i !== myI; })[0];
          if (other) {
            status = 'split';
            splitNames = winners.filter(function (w) { return w.i !== myI; }).map(function (w) { return seatName(w.i); });
            otherName = splitNames.join(' · ');
            theirsI = other.i; theirs = seatHandOf(st, other.i);
            theyTag = '공동 1등'; theyCrown = true;
          } else status = 'foldwin';
        } else {
          var r2 = null;
          st.seats.forEach(function (s, k) {
            if (k === myI || s.folded) return;
            var h = seatHandOf(st, k);
            if (h && (!r2 || H.compare(h, r2.h) > 0)) r2 = { i: k, h: h };
          });
          if (r2 && mine) {
            status = 'win';
            theirsI = r2.i; theirs = r2.h; otherName = seatName(r2.i);
            theyTag = '2등'; theyCrown = false;
          } else status = 'foldwin';
        }
      } else if (top) {
        mine = seatHandOf(st, myI);
        theirs = seatHandOf(st, top.i);
        status = (mine && theirs) ? 'lose' : 'none';
        theirsI = top.i;
        otherName = winners.length > 1
          ? winners.map(function (w) { return seatName(w.i); }).join(' · ')
          : seatName(top.i);
        theyTag = winners.length > 1 ? '공동 1등' : '1등';
        theyCrown = true;
      }
    }
    if (status === 'none') return null;

    var ex = H.explainOutcome({ status: status, mine: mine, theirs: theirs, otherName: otherName, splitNames: splitNames });
    if (!ex || !ex.sentence) return null;

    var isLose = (status === 'lose' || status === 'fold');
    var box = document.createElement('div');
    box.className = 'res-reason ' + (isLose ? 'lose' : 'win');

    var title = document.createElement('div');
    title.className = 'rr-title';
    title.innerHTML = '<span class="rr-ic">' + (isLose ? '🔍' : status === 'split' ? '🤝' : '🎯') + '</span>' +
      '<span>승패 이유</span>';
    box.appendChild(title);

    var line = document.createElement('p');
    line.className = 'rr-sentence';
    line.innerHTML = rich(ex.sentence);
    box.appendChild(line);

    // 내 패 vs 상대 패 — 베스트 5장 비교 (내가 1등이면 2등 패, 졌으면 1등 패, 공동 우승이면 공동 1등 패)
    var showCompare = !!(mine || theirs);
    if (showCompare) {
      var sub = document.createElement('div');
      sub.className = 'rr-sub';
      sub.textContent = status === 'fold'
        ? '내가 폴드한 패 vs ' + theyTag + ' 패'
        : status === 'foldwin'
          ? '내 패 · 상대는 모두 폴드'
          : '내 베스트 5장 vs ' + theyTag + ' 베스트 5장';
      box.appendChild(sub);

      var grid = document.createElement('div');
      grid.className = 'rr-grid';
      if (mine) {
        var myStrong = myFolded ? null : H.strongHand(seatHole(st, myI) || [], st.community, mine);
        grid.appendChild(reasonColumn(st, myI, mine, {
          who: myFolded ? '내 패 (폴드)' : '내 패',
          me: true, folded: myFolded, tone: 'mine', strong: !!myStrong,
          name: myFolded ? '폴드 → ' + H.handLabel(mine) : H.handLabel(mine)
        }));
      }
      if (mine && theirs) {
        var vs = document.createElement('div');
        vs.className = 'rr-vs';
        vs.textContent = 'VS';
        grid.appendChild(vs);
      }
      var winnerI = theirsI;
      if (theirs) {
        var theirStrong = H.strongHand(seatHole(st, winnerI) || [], st.community, theirs);
        grid.appendChild(reasonColumn(st, winnerI, theirs, {
          who: theyTag + (otherName ? ' · ' + otherName : ''),
          crown: theyCrown, tone: status === 'win' ? '' : 'won', strong: !!theirStrong, name: H.handLabel(theirs)
        }));
      } else if (status === 'fold') {
        grid.appendChild(reasonColumn(st, -1, null, {
          who: theyTag + (otherName ? ' · ' + otherName : ''), crown: theyCrown, tone: 'won', empty: '패 공개 안 됨'
        }));
      }
      box.appendChild(grid);
    }

    (ex.notes || []).filter(function (t) { return !!t; }).forEach(function (t) {
      var note = document.createElement('p');
      note.className = 'rr-note';
      note.innerHTML = rich(t);
      box.appendChild(note);
    });

    return box;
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
        // 올인 런아웃이면 남은 공통패를 한 장씩 2초 간격으로 깐다 (settleStep)
        var runoutNow = runoutSituation(st);
        var evs = await settleStep(st, function () { render(); });
        if (evs.length && !runoutNow) { render(); await animateEvents(evs); }
        if (st.phase === 'showdown' || st.phase === 'handover') { onHandEnd(); return; }
        if (st.toAct === null) { if (!runoutNow) await sleep(700); continue; }
        continue;
      }
      if (st.toAct === mySeatIdx()) { render(); return; } // 내 차례 → 입력 대기
      // AI 차례: 누가 무엇을 하는지 읽을 수 있게 0.8~1.4초 생각하는 템포
      var i = st.toAct;
      render();
      await sleep(800 + Math.random() * 600);
      if (token !== S.loopToken) return;
      var act = H.aiDecide(st, i);
      act = ch2AiAct(st, i, act);   // v8.6.0 — 🚉 상경 일기: 분신 협공 · 분노 침묵 · 서울 2페이즈
      var events = [];
      try { events = H.applyAction(st, i, act); }
      catch (e) {
        console.warn('AI action fallback', e);
        try { events = H.applyAction(st, i, H.legal(st, i).canCheck ? { type: 'check' } : { type: 'fold' }); } catch (e2) { return; }
      }
      var aiSeat = st.seats[i];
      sfx(aiSeat && aiSeat.allIn && act.type !== 'fold' ? 'allin'
        : act.type === 'fold' ? 'fold'
          : act.type === 'check' ? 'check'
            : (act.type === 'raise' || act.type === 'bet') ? 'raise' : 'call');
      render();
      await sleep(280);
    }
  }

  async function humanAct(action) {
    var st = S.table;
    if (!st || st.toAct !== mySeatIdx()) return;
    /* v8.6.0 — 🤫 분노 침묵 판에서는 플레이어가 폴드할 수 없다 */
    if (action && action.type === 'fold' && ch2Silenced(st)) { toast('🤫 분노 침묵 — 이번 판은 폴드할 수 없습니다'); return; }
    /* v7.3 — 폴드한 단계(프리플랍/플랍)를 기억한다 (칭호 「폴드의 미학」) */
    if (action && action.type === 'fold') S.myFoldPhase = st.phase;
    if (S.actionHandler) { S.actionHandler(action); S.raiseValue = 0; return; }
    var events = [];
    try { events = H.applyAction(st, mySeatIdx(), action); }
    catch (e) { console.warn(e); toast('지금은 그 행동을 할 수 없어요.'); return; }
    var meNow = st.seats[mySeatIdx()];
    sfx(meNow && meNow.allIn && action.type !== 'fold' ? 'allin'
      : action.type === 'fold' ? 'fold'
        : action.type === 'check' ? 'check'
          : (action.type === 'raise' || action.type === 'bet') ? 'raise' : 'call');
    S.raiseValue = 0;
    render();
    await sleep(380);
    runLoop();
  }

  async function animateEvents(events) {
    for (var k = 0; k < events.length; k++) {
      var ev = events[k];
      if (ev.t === 'street') {
        render();
        var label = { flop: '플랍 — 3장 공개', turn: '턴', river: '리버' }[ev.name] || '';
        showNote(label);
        await sleep(780);
        hideNote();
      } else if (ev.t === 'action') {
        render();
        await sleep(220);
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
  function openModal(id) {
    var m = $(id);
    if (m) { m.hidden = false; }
    if (id !== 'onlineModal' && !isWide()) closeAnalysis();
  }
  function closeModal(id) { var m = $(id); if (m) m.hidden = true; }

  function syncSegs() {
    Array.prototype.forEach.call($('countSeg').children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.n) === S.count);
    });
    var stackSeg = $('stackSeg');
    if (stackSeg) Array.prototype.forEach.call(stackSeg.children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.v) === S.stack);
    });
    Array.prototype.forEach.call($('blindSeg').children, function (b) {
      b.classList.toggle('sel', Number(b.dataset.v) === S.sb);
    });
    Array.prototype.forEach.call($('animSeg').children, function (b) {
      b.classList.toggle('sel', (b.dataset.v === '1') === !!S.anim);
    });
    Array.prototype.forEach.call($('turnSeg').children, function (b) {
      b.classList.toggle('sel', (b.dataset.v === '1') === !!S.turnLimitOn);
    });
    var tempoSeg = $('tempoSeg');
    if (tempoSeg) {
      Array.prototype.forEach.call(tempoSeg.children, function (b) {
        b.classList.toggle('sel', b.dataset.v === S.tempoKey);
      });
    }
    var matchSeg = $('matchSeg');
    if (matchSeg) {
      Array.prototype.forEach.call(matchSeg.children, function (b) {
        b.classList.toggle('sel', Number(b.dataset.v) === S.matchHands);
      });
    }
  }

  function openSettings(title) {
    $('settingsTitle').textContent = title || '게임 설정';
    setText('stackInfo', '지갑에 있는 ' + money(walletChips()) + '칩 전부를 들고 테이블에 앉아요 · AI도 같은 금액으로 시작');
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

  // 보유 칩이 없을 때 — 무료 리필은 없다. 쿠폰이나 빠른 8인 대전으로 칩을 벌게 안내한다
  function openNeedChips() {
    openModal('refillModal');
  }
  function openRefill() { openNeedChips(); }      // 예전 이름 호환

  // 칩 부족 안내 → ⚡ 빠른 8인 대전으로 바로 (0원이어도 2,000원으로 시작)
  function goQuickFromNeedChips() {
    closeModal('refillModal');
    var O = onlineState();
    if (O && O.room && window.Online) window.Online.leaveRoom(false);
    clearTableForHome();
    openHome();
    startGame({ quick: true });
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
          '<p style="color:#93a89c">실제 돈은 쓰지 않아요. 전부 가상 칩으로만 놀고, 파산하면 자동으로 채워지지 않아요. 쿠폰을 쓰거나 ⚡ 빠른 8인 대전에서 칩을 벌어오면 다시 시작할 수 있어요.</p>';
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
          '<p>각 단계마다 <b>체크·콜·레이즈·폴드</b> 중 하나를 고릅니다. 모두가 같은 금액을 맞추면 다음 단계로 넘어가요.</p>' +
          '<p style="color:#93a89c">쇼다운에서는 남은 사람의 카드가 <b>한 사람씩</b> 까지고, 그때마다 완성된 조합(<b style="color:#efcb83">투 페어 · A·Q</b>)이 좌석과 테이블 가운데에 표시돼요.</p>';
      }
    },
    {
      title: '③ 버튼 5개만 알면 돼요',
      html: function () {
        return '<div class="demo" style="align-items:flex-start"><div class="steps" style="gap:9px">' +
          '<div class="step-item"><span class="kbd" style="color:#ffc6c6">폴드</span> 이번 판을 포기하고 빠집니다. 낸 칩은 돌아오지 않아요.</div>' +
          '<div class="step-item"><span class="kbd">체크</span> 돈을 내지 않고 차례를 넘깁니다. <b>아무도 베팅하지 않았을 때만</b> 가능해요.</div>' +
          '<div class="step-item"><span class="kbd">콜</span> 앞사람이 낸 금액만큼 똑같이 냅니다.</div>' +
          '<div class="step-item"><span class="kbd" style="color:#f6d99b">레이즈</span> 금액을 올립니다. 최소 레이즈부터 올인까지, ½팟·팟 같은 프리셋으로 크게 잡고 −·+ 버튼으로 미세 조정해요.</div>' +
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
          '<ul><li>내 차례가 되면 아래 버튼이 켜져요.</li><li>레이즈는 <b>½팟 · 팟</b> 프리셋으로 크게 잡고 <b>− · +</b> 버튼으로 맞춰요.</li><li>파산하면 칩이 자동으로 들어오지 않아요. 쿠폰이나 ⚡ 빠른 8인 대전으로 칩을 마련해요.</li></ul>' +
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

  function openOnlineLobby(tab) {
    if (window.Online) window.Online.openLobby(tab);
    else toast('온라인 기능을 불러오지 못했어요.');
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

    // 홈 화면
    $('btnHome').addEventListener('click', openHome);
    $('btnHome').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openHome(); }
    });
    // 홈: AI와 연습모드 (인원·칩 설정) — 내 보유 칩을 걸고 승패가 그대로 반영된다
    $('homeSolo').addEventListener('click', function () {
      closeHome();
      if (S.table && S.table.handNo > 0 && S.mode !== 'online' && !S.quick) { render(); return; }
      openSettings('게임 설정');
      syncSegs();
    });
    // 홈: 온라인 방 만들기 (대시보드는 그대로 두고 로비 시트를 띄운다)
    $('homeOnline').addEventListener('click', function () { openOnlineLobby('create'); });
    // 홈: 코드로 방 입장
    $('homeJoin').addEventListener('click', function () { openOnlineLobby('join'); });
    // 홈: 빠른 8인 대전 (2,000원 고정 시작 · 수익만 적립) / 이어하기
    $('homeQuick').addEventListener('click', function () {
      var O = onlineState();
      if (O && O.room) {
        closeHome();
        if (O.phase === 'playing') { render(); return; }
        if (window.Online) window.Online.openLobby();
        return;
      }
      closeHome();
      if (S.table && S.table.handNo > 0 && S.mode !== 'online') { render(); return; }
      S.count = 8; syncSegs(); saveSettings(); startGame({ quick: true });
    });
    // 홈: 칩 관리 / 환전소 / 계정 연동
    $('chipsManage').addEventListener('click', function () {
      if (walletChips() < MIN_UNIT && bankChips() >= MIN_UNIT) { openExchange(); return; }
      if (walletChips() <= 0) { openNeedChips(); return; }
      if (window.Online) window.Online.openAccount();
      else toast('계정 기능을 불러오지 못했어요.');
    });
    // 💱 환전소 열기 (홈 자산 카드 · 하단 유틸 바)
    var exBtn = $('btnExchange');
    if (exBtn) exBtn.addEventListener('click', openExchange);
    var exPill = $('homeExchange');
    if (exPill) exPill.addEventListener('click', openExchange);
    var exModal = $('exchangeModal');
    if (exModal) {
      exModal.addEventListener('click', function (e) {
        var b;
        if ((b = e.target.closest('[data-ex-buy]'))) { exDoBuy(Number(b.dataset.exBuy)); return; }
        if ((b = e.target.closest('[data-ex-inc]'))) { var i1 = Number(b.dataset.exInc); exSetCount(i1, exCountVal(i1) + 1); return; }
        if ((b = e.target.closest('[data-ex-dec]'))) { var i2 = Number(b.dataset.exDec); exSetCount(i2, Math.max(0, exCountVal(i2) - 1)); return; }
        if ((b = e.target.closest('[data-ex-sell]'))) { exDoSell(Number(b.dataset.exSell), false); return; }
        if ((b = e.target.closest('[data-ex-sellall]'))) { exDoSell(Number(b.dataset.exSellall), true); return; }
        if (e.target.closest('#exSellAll')) { var r = exchangeSellAll(); toast(r.msg); return; }
        if (e.target.closest('#exBuyAll')) { var rb = exchangeBuyAll(); toast(rb.msg); return; }
      });
      exModal.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.classList || !t.classList.contains('ex-in')) return;
        var v = String(t.value || '').replace(/[^0-9]/g, '');
        if (v !== t.value) t.value = v;
      });
    }
    // 통장 입금 / 출금
    var bdBtn = $('bankDeposit');
    if (bdBtn) bdBtn.addEventListener('click', function () { doBankMove('in'); });
    var bwBtn = $('bankWithdraw');
    if (bwBtn) bwBtn.addEventListener('click', function () { doBankMove('out'); });

    /* ---- 관전자 컨트롤 바 (파산 → 관전 모드) ---- */
    var specOut = $('specWithdraw');
    if (specOut) {
      specOut.addEventListener('click', function () {
        var el = $('specAmount');
        var want = Math.floor(Number(String((el && el.value) || '').replace(/[^0-9]/g, '')) || 0);
        if (!want) { toast('꺼낼 금액을 만원(10,000원) 단위로 입력해 주세요'); if (el) el.focus(); return; }
        var ok = spectateCashOut(want);
        if (ok && el) el.value = '';
      });
    }
    // 간편 입력: +1만 / +10만 / +50만 / 전액 (비율 버튼 없음 — 원하는 금액을 직접 입력)
    Array.prototype.forEach.call(document.querySelectorAll('[data-spec-add]'), function (b) {
      b.addEventListener('click', function () {
        var el = $('specAmount');
        if (!el) return;
        var add = Math.max(0, Math.floor(Number(b.dataset.specAdd) || 0));
        var cur = Math.floor(Number(String(el.value || '').replace(/[^0-9]/g, '')) || 0);
        var v = Math.min(specUsable(), snapUnit(cur + add));
        el.value = v ? money(v) : '';
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-spec-all]'), function (b) {
      b.addEventListener('click', function () {
        var el = $('specAmount');
        if (!el) return;
        var v = specUsable();
        el.value = v ? money(v) : '';
      });
    });
    var specAmt = $('specAmount');
    if (specAmt) {
      specAmt.addEventListener('input', function () {
        var v = String(specAmt.value || '').replace(/[^0-9]/g, '');
        specAmt.value = v ? money(Number(v)) : '';
      });
      specAmt.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (specOut) specOut.click();
      });
    }
    var specQuick = $('specQuick');
    if (specQuick) specQuick.addEventListener('click', function () {
      S.rejoinChips = 0;
      closeModal('resultModal');
      goQuickFromNeedChips();
    });
    var specCoupon = $('specCoupon');
    if (specCoupon) specCoupon.addEventListener('click', function () {
      S.rejoinChips = 0;
      closeModal('resultModal');
      if (inOnlineRoom() && window.Online) window.Online.leaveRoom(true);
      clearTableForHome();
      openHome();
      openCoupons();
    });
    var specHomeBtn = $('specHome');
    if (specHomeBtn) specHomeBtn.addEventListener('click', function () {
      S.rejoinChips = 0;
      closeModal('resultModal');
      if (inOnlineRoom()) { openModal('leaveModal'); return; }
      leaveToHome();
    });
    var bAmt = $('bankAmount');
    if (bAmt) {
      bAmt.addEventListener('input', function () {
        var v = String(bAmt.value || '').replace(/[^0-9]/g, '');
        bAmt.value = v ? money(Number(v)) : '';
      });
      bAmt.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        doBankMove(walletChips() > 0 ? 'in' : 'out');
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-bank-pct]'), function (b) {
      b.addEventListener('click', function () {
        var pct = Number(b.dataset.bankPct) || 100;
        var base = walletChips() > 0 ? walletChips() : bankChips();
        var v = Math.floor((base * pct) / 100);
        setBankInput(v);
        var note = $('bankNote');
        if (note) {
          note.classList.remove('bad');
          note.textContent = base > 0
            ? ((walletChips() > 0 ? '지갑 ' : '통장 ') + money(base) + '칩의 ' + pct + '% = ' + money(v) + '원')
            : '지갑과 통장이 모두 비어 있어요';
        }
      });
    });
    $('homeSettings').addEventListener('click', function () { openSettings('게임 설정'); syncSegs(); });
    // 쿠폰함
    var cpBtn = $('homeCoupons');
    if (cpBtn) cpBtn.addEventListener('click', openCoupons);
    var cpForm = $('couponForm');
    if (cpForm) {
      cpForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var res = useCoupon($('couponCode') ? $('couponCode').value : '');
        var msg = $('couponMsg');
        if (msg) {
          msg.textContent = res.msg;
          msg.className = 'coupon-msg ' + (res.ok ? 'ok' : 'bad');
        }
        if (res.ok || res.already) {
          if ($('couponCode')) $('couponCode').value = '';
          paintCouponBox();
          toast(res.msg);
        }
        if (res.ok) {
          var balEl = $('couponBalance');
          if (balEl) balEl.classList.remove('bump');
          if (balEl) { void balEl.offsetWidth; balEl.classList.add('bump'); }
        }
      });
    }
    $('inviteCopy').addEventListener('click', function () {
      if (window.Online && window.Online.copyInvite) window.Online.copyInvite();
      else toast('복사하지 못했어요');
    });
    var iq = $('inviteQr');
    if (iq) iq.addEventListener('click', openQr);
    document.addEventListener('click', function (e) {
      if (!e.target.closest('[data-qr-copy]')) return;
      if (window.Online && window.Online.copyInvite) window.Online.copyInvite();
      else toast('복사하지 못했어요');
    });
    $('home').addEventListener('click', function (e) {
      var joinBtn = e.target.closest('[data-join]');
      if (joinBtn) {
        if (window.Online) window.Online.joinByCode(joinBtn.dataset.join);
        else toast('온라인 기능을 불러오지 못했어요.');
        return;
      }
      if (e.target.closest('[data-join-input]')) {
        var codeEl = $('homeCode');
        if (window.Online) window.Online.joinByCode(codeEl ? codeEl.value : '');
        return;
      }
      if (e.target.closest('[data-create]')) { openOnlineLobby('create'); return; }
      var nearBtn = e.target.closest('[data-nearby]');
      if (nearBtn) {
        if (!window.Online) { toast('온라인 기능을 불러오지 못했어요.'); return; }
        if (nearBtn.dataset.nearby === 'off') window.Online.hideNearby();
        else window.Online.findNearby();
        return;
      }
      var roomBtn = e.target.closest('[data-room-act]');
      if (roomBtn) {
        var act = roomBtn.dataset.roomAct;
        if (act === 'leave' && window.Online) { window.Online.leaveRoom(false); toast('방에서 나왔어요'); }
        else if (act === 'table') closeHome();
        else if (act === 'waiting' && window.Online) window.Online.openLobby();
        else if (act === 'qr') openQr();
        return;
      }
      var b = e.target.closest('[data-home]');
      if (!b) return;
      var what = b.dataset.home;
      if (what === 'guide') openGuide(0);
      else if (what === 'ranks') { renderRanks(); openModal('ranksModal'); }
      else if (what === 'account') {
        if (window.Online) window.Online.openAccount();
        else toast('계정 기능을 불러오지 못했어요.');
      }
    });
    $('home').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.id !== 'homeCode') return;
      e.preventDefault();
      if (window.Online) window.Online.joinByCode(e.target.value);
    });

    // 상단 💬 채팅 (예전 분석 버튼 자리) — 분석은 아래 '분석 자세히 ›'로
    $('btnChat').addEventListener('click', function () {
      if (onHome()) { openHome(); return; }
      if (!isWide() && S.anOpen && S.panelTab === 'chat') { closeAnalysis(); return; }
      /* v8.4.4 — 폰에서 내 차례에 채팅 시트를 열면 소프트 키보드·시트가 베팅 버튼을 가린다 → 턴이 끝난 뒤에 */
      if (!isWide() && S.table && isMyTurnNow(S.table) && !isSpectating()) {
        toast('내 차례예요 · 베팅을 고른 뒤에 채팅을 열어요');
        return;
      }
      openChatPanel();
      var btn = $('btnChat');
      if (btn) btn.setAttribute('aria-pressed', 'true');
    });
    // 패널 전환: 패 분석 ↔ 채팅
    var anTabs = $('anTabs');
    if (anTabs) anTabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-an-tab]');
      if (!b) return;
      setPanelTab(b.dataset.anTab);
    });
    var chatForm = $('chatForm');
    if (chatForm) chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('chatInput');
      var txt = input ? input.value : '';
      if (sendChat(txt) && input) input.value = '';
      renderChat(true);
    });
    $('anClose').addEventListener('click', closeAnalysis);
    $('anBackdrop').addEventListener('click', closeAnalysis);
    $('anRanksBtn').addEventListener('click', function () { renderRanks(); openModal('ranksModal'); });
    $('anSort').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sort]');
      if (!b) return;
      S.anSort = b.dataset.sort;
      Array.prototype.forEach.call($('anSort').children, function (x) { x.classList.toggle('on', x === b); });
      renderAnalysis();
    });
    $('analysis').addEventListener('click', function (e) {
      var b = e.target.closest('[data-vs]');
      if (!b) return;
      var k = b.dataset.vs === 'better' ? 'better' : 'worse';
      S.anVsOpen[k] = !S.anVsOpen[k];
      renderAnalysis();
    });
    var helperEl = $('helper');
    helperEl.addEventListener('click', function () { if (!isWide() && !onHome()) openAnalysis(); });
    helperEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAnalysis(); }
    });
    $('btnSettings').addEventListener('click', function () {
      if (S.mode === 'online') { toast('온라인 방에서는 방장이 다음 핸드를 시작해요'); return; }
      openSettings('게임 설정');
    });
    $('btnNew').addEventListener('click', function () {
      if (S.mode === 'online') { toast('온라인 방을 나가려면 방 나가기를 눌러 주세요'); return; }
      openSettings('새 게임');
    });
    // 나가기: 싱글은 바로 홈으로(이어하기 가능), 온라인은 짧은 확인 후 방 이탈
    $('btnLeave').addEventListener('click', function () {
      // v8.5.1 — 판이 도는 중에는 '나가기 예약' 토글, 끝난 뒤에는 예전처럼 바로 나가기
      if (handLiveForReserve()) { toggleLeaveReserve(); return; }
      if (S.leaveReserve) dropLeaveReserve();
      if (inOnlineRoom()) { openModal('leaveModal'); return; }
      leaveToHome();
    });
    var cancelReserveBtn = $('btnCancelReserve');
    if (cancelReserveBtn) cancelReserveBtn.addEventListener('click', function () { if (S.leaveReserve) toggleLeaveReserve(); });
    $('btnLeaveCancel').addEventListener('click', function () { closeModal('leaveModal'); });
    $('btnLeaveConfirm').addEventListener('click', function () { leaveToHome(); });
    $('btnHelper').addEventListener('click', function (e) {
      S.helperOn = !S.helperOn;
      $('helper').classList.toggle('on', S.helperOn);
      e.currentTarget.classList.toggle('on', S.helperOn);
      e.currentTarget.setAttribute('aria-pressed', String(S.helperOn));
      e.currentTarget.innerHTML = S.helperOn ? '💡 도우미' : '💡 도우미 꺼짐';
      saveSettings();
    });

    // 모달 닫기: ✕ 버튼 · 배경 탭 · Esc — 어떤 화면에서든 확실하게 닫힌다
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (b.dataset.close) closeModal(b.dataset.close);
      });
    });
    // 배경(오버레이) 탭으로 닫기 — 결과·리필 창은 '다음 핸드'로만 닫힌다
    ['settingsModal', 'guideModal', 'ranksModal', 'leaveModal', 'onlineModal', 'authModal', 'couponModal', 'qrModal', 'exchangeModal'].forEach(function (id) {
      var m = $(id);
      if (!m) return;
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(id); });
    });
    // Esc 로 닫기 (위에 열려 있는 창부터)
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      var order = ['qrModal', 'couponModal', 'exchangeModal', 'authModal', 'onlineModal', 'ranksModal', 'guideModal', 'leaveModal', 'settingsModal'];
      for (var i = 0; i < order.length; i++) {
        var m = $(order[i]);
        if (m && !m.hidden) { closeModal(order[i]); return; }
      }
    });

    // 설정 세그먼트
    $('countSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.count = Number(b.dataset.n); syncSegs();
    });
    var stackSegEl = $('stackSeg');
    if (stackSegEl) stackSegEl.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.stack = Number(b.dataset.v); syncSegs();
    });
    $('blindSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.sb = Number(b.dataset.v); S.bb = S.sb * 2; syncSegs();
    });
    $('animSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.anim = b.dataset.v === '1';
      applyAnim();
      syncSegs();
      saveSettings();
      toast(S.anim ? '애니메이션을 켰어요' : '애니메이션을 껐어요 (빠르게 진행)');
    });
    $('turnSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.turnLimitOn = b.dataset.v === '1';
      S.localTurnKey = ''; S.localDeadline = 0;
      syncSegs();
      saveSettings();
      toast(S.turnLimitOn ? '내 턴 제한 30초를 켰어요' : '턴 제한시간을 껐어요');
    });
    $('tempoSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.tempoKey = b.dataset.v;
      applyTempo();
      syncSegs();
      saveSettings();
      toast({
        slow: '느리게 — 한 수씩 차분히 진행할게요',
        normal: '보통 — 여유로운 템포로 진행할게요',
        fast: '빠르게 — 짧게짧게 넘어갈게요'
      }[S.tempoKey] || '진행 속도를 바꿨어요');
    });
    var matchSeg = $('matchSeg');
    if (matchSeg) {
      matchSeg.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        S.matchHands = Number(b.dataset.v) || 0;
        syncSegs();
        saveSettings();
        paintHome();
        toast(S.matchHands > 0 ? (S.matchHands + '판 매치로 진행해요') : '매치 판수 제한 없이 연습해요');
      });
    }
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
    Array.prototype.forEach.call(document.querySelectorAll('#raiseBox [data-dir]'), function (b) { bindStepRepeat(b); });
    var rSlider = $('raiseSlider');
    if (rSlider) {
      rSlider.addEventListener('input', function () {
        var st = S.table;
        if (!st || st.toAct !== mySeatIdx()) return;
        var la = H.legal(st, mySeatIdx());
        if (!la.canRaise) return;
        setRaiseValue(Number(rSlider.value));
      });
    }
    $('raiseBox').addEventListener('click', function (e) {
      var cb = e.target.closest('[data-chip]');
      if (cb) { if (!cb.disabled) addChipToRaise(Number(cb.dataset.chip)); return; }
      var b = e.target.closest('[data-q]'); if (!b) return;
      computeQuick(b.dataset.q);
    });

    // 결과/리필
    $('btnNextHand').addEventListener('click', function () {
      if (S.leaveReserve) dropLeaveReserve();     // v8.5.1 — 결과 창에서 「다음 핸드」를 누르면 나가기 예약은 취소
      closeModal('resultModal');
      if (S.nextHandHandler) { S.nextHandHandler(); return; }
      newHand();
    });
    // 매치 최종 결산: 다시 10판 / 홈으로
    var mAgain = $('btnMatchAgain');
    if (mAgain) {
      mAgain.addEventListener('click', function () {
        // 빠른 대전은 같은 규칙(2,000원 시작 · 수익만 적립)으로 새 매치를 연다
        var wasQuick = S.quick;
        closeModal('matchModal');
        S.matchDone = false;
        startGame({ quick: wasQuick });
      });
    }
    var matchHome = $('btnMatchHome');
    if (matchHome) {
      matchHome.addEventListener('click', function () {
        closeModal('matchModal');
        clearTableForHome();
        openHome();
      });
    }
    // 칩 부족 안내 — 리필 버튼은 없다. ⚡ 빠른 8인 대전 / 🎟 쿠폰으로만 칩을 얻는다
    var goQuick = $('btnGoQuick');
    if (goQuick) goQuick.addEventListener('click', goQuickFromNeedChips);
    var goCoupon = $('btnGoCoupon');
    if (goCoupon) {
      goCoupon.addEventListener('click', function () {
        closeModal('refillModal');
        openHome();
        openCoupons();
      });
    }
    var goHome = $('btnGoHome');
    if (goHome) {
      goHome.addEventListener('click', function () { closeModal('refillModal'); openHome(); });
    }
    var goBank = $('btnGoBank');
    if (goBank) {
      goBank.addEventListener('click', function () {
        closeModal('refillModal');
        openHome();
        if (bankChips() >= MIN_UNIT) {
          openExchange();
          toast('💱 환전소에서 통장의 원을 칩으로 바꿔 보세요');
        } else {
          toast('통장도 비어 있어요 · 🎟 쿠폰이나 ⚡ 빠른 8인 대전으로 모아 보세요');
        }
      });
    }

    function relayout() {
      positionSeats();
      var sp = $('sdSpot');
      if (sp && sp.dataset.show === '1') spotPlace(sp);
      syncActionsHeight();
    }
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', relayout);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
    syncActionsHeight();
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { syncActionsHeight(); }).observe($('actions')); } catch (e) { /* ignore */ }
    }

    // 앱을 닫거나 화면을 벗어나는 순간: 그때까지의 손익을 확정하고 자산을 저장한다
    function settleAndFlush() {
      if (S.table && S.table.handNo && !S.matchDone) syncWallet(S.table);
      flushWallet();
      // v8.2.1 — 창을 닫거나 다른 앱으로 갈 때도 내 잔고·순위표를 현재 값으로 맞춘다
      try { if (window.HM && HM.publishLbNow) HM.publishLbNow(); } catch (e) { /* ignore */ }
    }
    window.addEventListener('pagehide', settleAndFlush);
    window.addEventListener('beforeunload', settleAndFlush);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') settleAndFlush();
    });
    setInterval(function () {
      if (S.table && S.table.handNo) tickTurn();
    }, 500);
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    loadSettings();
    applyAnim();
    applyTempo();
    $('helper').classList.toggle('on', S.helperOn);
    var hb = $('btnHelper');
    hb.classList.toggle('on', S.helperOn);
    hb.setAttribute('aria-pressed', String(S.helperOn));
    hb.innerHTML = S.helperOn ? '💡 도우미' : '💡 도우미 꺼짐';
    bind();
    syncSegs();
    setPanelTab('analysis');
    // 베팅 칩 버튼 — 실제 카지노 칩 디자인(만원·10만·50만·100만원칩) 4종
    var cbtnBox = $('chipBtns');
    if (cbtnBox) {
      cbtnBox.innerHTML = CHIP_TYPES.map(function (t, i) {
        return '<button type="button" class="cbtn tone-' + t.tone + '" data-chip="' + t.v + '" aria-label="' + t.name + ' 더하기 (' + money(t.v) + '원)">' +
          chipSvg(i, 'cbtn-img') + '<span class="cbtn-tx">+' + t.short + '</span></button>';
      }).join('');
    }

    // 테스트/디버그 훅
    window.__holdem = {
      get state() { return S.table; },
      get S() { return S; },
      api: H,
      startGame: startGame,
      newHand: newHand,
      isMyTurn: isMyTurn,
      setSpeed: function (v) { S.speed = v || 1; },
      act: humanAct,
      analysis: analysisData,
      openAnalysis: openAnalysis,
      closeAnalysis: closeAnalysis,
      setAnim: function (v) { S.anim = !!v; applyAnim(); },
      setTempo: function (k) { if (TEMPO[k]) { S.tempoKey = k; applyTempo(); syncSegs(); saveSettings(); } return S.tempo; },
      get tempo() { return S.tempo; },
      get reveal() {
        // 테스트용: 순차 공개 진행 상황
        return {
          active: seq.active, key: seq.key, step: seq.step, current: seq.current,
          order: seq.order.slice(), shown: Object.keys(seq.shown).map(Number),
          gap: revealGap(), finished: !!seq.key && !seq.active
        };
      },
      getStats: function () { return S.stats; },
      bank: function () { return { wallet: walletChips(), bank: bankChips(), total: totalAssets(), counts: chipCounts() }; },
      bankMove: bankMove,
      exchangeInfo: exchangeInfo, exchangeBuy: exchangeBuy, exchangeSell: exchangeSell, exchangeSellAll: exchangeSellAll,
      exchangeBuyAll: exchangeBuyAll, exchangeBuyAllPlan: exchangeBuyAllPlan,
      openExchange: openExchange, chipCounts: chipCounts, chipSvg: chipSvg, CHIP_TYPES: CHIP_TYPES, MIN_UNIT: MIN_UNIT,
      get prevHand() { return S.prevHand; },
      get spotlight() {
        var el = document.getElementById('sdSpot');
        if (!el) return null;
        return {
          show: el.dataset.show === '1', tier: Number(el.dataset.tier || 0),
          cat: el.dataset.cat === '' ? null : Number(el.dataset.cat), seat: Number(el.dataset.seat || -1),
          name: (document.getElementById('sdName') || {}).textContent || '',
          detail: (document.getElementById('sdDetail') || {}).textContent || '',
          step: (document.getElementById('sdStep') || {}).textContent || ''
        };
      },
      setRunoutGap: function (ms) { S.runoutGap = Math.max(0, Number(ms) || 0); return runoutGap(); },
      isRunout: function () { return S.table ? runoutSituation(S.table) : false; },
      get runout() { return { hand: S.runoutHand, limit: S.boardLimit, gap: runoutGap(), visible: S.table ? communityVisible(S.table) : 0 }; },
      get panelTab() { return S.panelTab; },
      setPanelTab: setPanelTab,
      openChatPanel: openChatPanel,
      get spectate() {
        return {
          on: isSpectating(), phase: specPhase(), rejoin: S.rejoinChips || 0,
          barVisible: !!(document.getElementById('specBar') && !document.getElementById('specBar').hidden)
        };
      },
      spectateCashOut: spectateCashOut, requestRejoin: requestRejoin, applyRejoin: applyRejoin,
      sendChat: sendChat, chatMessages: chatMessages,
      get chat() { return chatMessages(); },
      /* v8.6.0 — 🚉 상경 일기 검증 훅 */
      ch2: {
        active: function () { return !!ch2B(); },
        info: function () {
          var b = ch2B();
          if (!b || !S.table) return null;
          var st = S.table;
          var mi = ch2MaskInfo(st);
          var hud = document.getElementById('ch2Hud');
          var felt = document.querySelector('.felt');
          var scene = document.getElementById('ch2Scene');
          return {
            id: b.id, city: b.city, name: b.name, phase: st.phase, handNo: st.handNo,
            gimmicks: b.gimmicks.slice(), roll: Object.assign({}, b.roll || {}), pending: Object.assign({}, b.pending || {}),
            purified: b.purified.slice(), purifyLeft: b.purifyLeft, foresightOn: b.foresightOn,
            brought: Object.assign({}, b.brought),
            silenceThisHand: b.silenceThisHand, enrage: b.enrage, enrageSeat: b.enrageSeat,
            memHide: b.memHide, darkIdx: b.darkIdx, dizzy: ch2DizzyNow(st),
            flipAvail: b.flipAvail, flipUsed: b.flipUsed, flipSurvived: b.flipSurvived,
            phase2: b.phase, phase2Reached: b.phase2Reached,
            collude: b.collude, strongSeat: b.strongSeat, weakSeat: b.weakSeat,
            maskAll: mi.all, maskOne: mi.one,
            seats: st.seats.map(function (s) { return { i: s.i, name: s.name, chips: s.chips, folded: s.folded, allIn: s.allIn, isBot: s.isBot, startStack: s.startStack || 0 }; }),
            hud: hud ? { hidden: hud.hidden, text: String(hud.textContent || '').trim(), html: hud.innerHTML } : null,
            btnOrder: b.btnOrder ? b.btnOrder.slice() : null,
            actOrder: ['btnFold', 'btnCall', 'btnRaise'].map(function (id) { var el = document.getElementById(id); return { id: id, order: el ? el.style.order : '', disabled: el ? el.disabled : null, text: el ? el.textContent : '' }; }),
            felt: felt ? { cls: felt.className, scene: scene ? { hidden: scene.hidden, board: scene.dataset.board || '', kids: scene.children.length } : null } : null,
            holeCls: Array.prototype.map.call(document.querySelectorAll('#seats .seat.me .hole .card'), function (n) { return n.className; })
          };
        },
        setPending: function (flags) { var b = ch2B(); if (!b) return null; b.pending = Object.assign({ tremble: false, amnesia: false, dark: false, bleed: false, drain: false, dizzy: false, silence: false }, flags || {}); return b.pending; },
        patchHand: function (patch) {
          var b = ch2B(); if (!b) return null;
          Object.assign(b.roll || (b.roll = {}), patch || {});
          if (patch && 'silence' in patch) b.silenceThisHand = !!patch.silence;
          if (patch && 'tremble' in patch) b.btnOrder = patch.tremble ? ch2Shuffle(['fold', 'call', 'raise']) : null;
          if (patch && 'amnesia' in patch) { if (patch.amnesia) b.memHide = false; }
          render();
          return Object.assign({}, b.roll);
        },
        setAmnesiaMs: function (ms) { var b = ch2B(); if (b) b.amnesiaMs = Number(ms) || 0; return b ? b.amnesiaMs : 0; },
        setPurifyLeft: function (n) { var b = ch2B(); if (b) b.purifyLeft = Math.max(0, Math.floor(Number(n) || 0)); render(); return b ? b.purifyLeft : 0; },
        setDarkIdx: function (n) { var b = ch2B(); if (!b) return -1; b.darkIdx = n === 1 ? 1 : 0; render(); return b.darkIdx; },
        setChips: function (mine, bossArr) {
          var b = ch2B(); if (!b || !S.table) return null;
          var st = S.table;
          if (mine != null) st.seats[mySeatIdx()].chips = Math.max(0, Math.round(Number(mine) || 0));
          var bs = ch2BossSeats(st);
          bs.forEach(function (i, k) {
            var v = Array.isArray(bossArr) ? bossArr[k] : bossArr;
            if (v != null) st.seats[i].chips = Math.max(0, Math.round(Number(v) || 0));
          });
          render();
          return { me: st.seats[mySeatIdx()].chips, bosses: bs.map(function (i) { return st.seats[i].chips; }) };
        },
        forceFinish: function (out) { var b = ch2B(); if (!b) return null; finishBoss(out || 'win'); return true; },
        rigCards: function (spec) {
          var st = S.table; if (!st) return null;
          var deck = H.createDeck();
          var find = function (id) { for (var i = 0; i < deck.length; i++) if (H.cardId(deck[i]) === id) return deck[i]; return null; };
          if (spec && spec.me) { var cs = spec.me.map(find).filter(Boolean); if (cs.length) st.seats[mySeatIdx()].cards = cs; }
          if (spec && Array.isArray(spec.bots)) {
            ch2BossSeats(st).forEach(function (i, k) { if (spec.bots[k]) { var c2 = spec.bots[k].map(find).filter(Boolean); if (c2.length) st.seats[i].cards = c2; } });
          }
          if (spec && spec.board) { var bd = spec.board.map(find).filter(Boolean); if (bd.length) st.community = bd; }
          /* 시험용으로 끼운 카드는 덱에서 빼서 보드에 같은 카드가 또 나오지 않게 */
          var used = {};
          st.seats.forEach(function (s) { (s.cards || []).forEach(function (c) { if (c) used[H.cardId(c)] = 1; }); });
          if (st.deck && st.deck.length) st.deck = st.deck.filter(function (c) { return !used[H.cardId(c)]; });
          render();
          return true;
        }
      }
    };

    window.HoldemApp = {
      S: S, H: H, money: money, toast: toast, sleep: sleep,
      render: render, buildSeats: buildSeats, positionSeats: positionSeats,
      openModal: openModal, closeModal: closeModal, showResult: showResult,
      revealWait: revealWait, stopReveal: stopShowdownReveal,
      get reveal() {
        return {
          active: seq.active, key: seq.key, step: seq.step, current: seq.current,
          order: seq.order.slice(), shown: Object.keys(seq.shown).map(Number),
          gap: revealGap(), finished: !!seq.key && !seq.active
        };
      },
      comboText: function (i) {
        var st = S.table;
        if (!st || !st.seats[i]) return '';
        return combosOf(st)[i] || '';
      },
      spotInfo: function (i) {
        var st = S.table;
        if (!st || !st.seats[i]) return null;
        return spotInfoOf(st, i);
      },
      spotTierOfHand: spotTierOfHand,
      spotName: spotNameOf,
      spotDetail: spotDetailOf,
      mySeatIdx: mySeatIdx, isMyTurn: isMyTurn, setMode: setMode,
      openAnalysis: openAnalysis, openChat: openChatPanel,
      isSpectating: isSpectating, paintSpectatorBar: paintSpectatorBar,
      spectateCashOut: spectateCashOut, requestRejoin: requestRejoin, applyRejoin: applyRejoin,
      walletChips: walletChips, walletAdd: walletAdd, walletSet: walletSet, applyPendingWallet: applyPendingWallet,
      useCoupon: useCoupon, openCoupons: openCoupons,
      settleLeave: function () {
        // 방을 나가거나 앱을 닫을 때: 그때까지의 손익을 즉시 확정한다
        syncWallet(S.table);
        flushWallet();
      },
      settleNow: function () { return syncWallet(S.table); },
      flushWallet: flushWallet,
      showMatchEnd: showMatchEnd,
      matchStandings: function () { return S.table ? matchStandings(S.table) : []; },
      matchEndReason: function () { return S.table ? matchEndReason(S.table) : ''; },
      startGame: startGame, newHand: newHand, openSettings: openSettings, openRefill: openRefill,
      openNeedChips: openNeedChips, goQuick: goQuickFromNeedChips, matchLimit: matchLimit,
      quickInfo: function () {
        return {
          quick: S.quick, base: quickBaseOf(S.table), credited: quickCreditedOf(S.table), hands: S.quickHands,
          floor: quickWalletFloor(S.table), stack: (S.table && S.table.seats[mySeatIdx()]) ? S.table.seats[mySeatIdx()].chips : null
        };
      },
      renderAnalysis: renderAnalysis, closeAnalysis: closeAnalysis,
      renderChat: renderChat, setPanelTab: setPanelTab, sendChat: sendChat,
      openHome: openHome, closeHome: closeHome, paintHome: paintHome,
      startBossGame: startBossGame, bossCheck: bossCheck, finishBoss: finishBoss,
      get boss() { return S.boss; },
      walletChips: walletChips, walletAdd: walletAdd, walletSet: walletSet,
      bankChips: bankChips, bankMove: bankMove, totalAssets: totalAssets, bankSet: bankSet, bankAdd: bankAdd, rewardWon: rewardWon,
      exchangeInfo: exchangeInfo, exchangeBuy: exchangeBuy, exchangeSell: exchangeSell, exchangeSellAll: exchangeSellAll,
      exchangeBuyAll: exchangeBuyAll, exchangeBuyAllPlan: exchangeBuyAllPlan,
      openExchange: openExchange, paintExchange: paintExchange, chipCounts: chipCounts, chipSvg: chipSvg,
      breakdownChips: breakdownChips, CHIP_TYPES: CHIP_TYPES, MIN_UNIT: MIN_UNIT,
      repairQuickWallet: repairQuickWallet,
      settleStep: settleStep, communityVisible: communityVisible, endRunout: endRunout,
      isRunout: function (st) { return runoutSituation(st || S.table); },
      openQr: openQr,
      openLeaveConfirm: function () { openModal('leaveModal'); }, leaveToHome: leaveToHome,
      toggleLeaveReserve: toggleLeaveReserve, dropLeaveReserve: function () { dropLeaveReserve(); },
      leaveReserveOn: function () { return !!S.leaveReserve; }, handLiveForReserve: handLiveForReserve,
      getStats: function () {
        var out = [];
        var st = S.table;
        if (!st) return out;
        st.seats.forEach(function (s, i) {
          var e = S.stats[i] || { wins: 0, hands: 0, delta: 0 };
          out.push({ seat: i, wins: e.wins, hands: e.hands, delta: e.delta });
        });
        return out;
      },
      setTable: function (view) {
        S.table = view;
        S.prevCount = (view.community || []).length;
        S.eqCache = { sig: '', eq: null, best: null };
        // 참가자 화면: 쇼다운 전인데 다른 사람 패가 이미 앞면이면(올인 런아웃) 사람별 공개를 건너뛴다
        try {
          var live = 0, rev = 0;
          (view.seats || []).forEach(function (s) {
            if (!s || s.folded || s.sittingOut) return;
            if (!(s.cards && s.cards.length)) return;
            live++;
            if (s.revealed) rev++;
          });
          if (live >= 2 && rev >= 2 && view.phase && view.phase !== 'showdown' && view.phase !== 'handover') {
            S.runoutRevealedHand = view.handNo;
          }
        } catch (e) { /* ignore */ }
        // 좌석 수만 보면 '대기석 → 실좌석' 승격을 놓친다 → 구성 서명으로 비교한다
        var same = S.seatEls.length === seatDomCount(view) && S.seatSig === seatLayoutSig(view);
        if (same) render();
        else { S.lastBoardSig = ''; buildSeats(); render(); }
      },
      /* 중도 입장해 다음 핸드부터 앉는 사람들 — 엔진 좌석 밖에서 테이블에 보여 준다 */
      setExtraSeats: function (list) {
        var arr = (list || []).filter(Boolean).map(function (x) {
          return { name: String(x.name || '플레이어'), chips: Math.max(0, Math.floor(Number(x.chips) || 0)) };
        });
        var sig = arr.map(function (x) { return x.name + '|' + x.chips; }).join(',');
        if (sig === (S.extraSig || '')) return;
        S.extraSig = sig;
        S.extraSeats = arr;
        S.seatSig = '';                 // 대기석이 바뀌면 좌석 DOM을 다시 만든다
        if (!S.table) return;
        S.lastBoardSig = '';
        buildSeats();
        S.posCount = -1;
        render();
      },
      setMySeat: function (i) {
        // 좌석이 실제로 바뀔 때만 선택 금액을 비우고 자리를 다시 잡는다
        if (S.mySeat !== i) {
          S.raiseValue = 0; S.turnKey = null;
          S.mySeat = i;
          positionSeats();
          S.posMySeat = S.mySeat;
          S.posCount = seatDomCount(S.table);
        }
      },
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

    openHome();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
