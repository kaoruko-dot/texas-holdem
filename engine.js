/*! 텍사스 홀덤 엔진 v1.0 — 순수 로직 (DOM 없음)
 *  카드: {r: 2..14, s: 's'|'h'|'d'|'c'}
 *  노드/브라우저 양쪽에서 쓸 수 있게 글로벌 Holdem 으로 노출.
 */
(function (global) {
  'use strict';

  var RANK_CHARS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
  var SUITS = ['s', 'h', 'd', 'c'];
  var SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };
  var SUIT_NAME = { s: '스페이드', h: '하트', d: '다이아', c: '클럽' };
  var CAT_NAMES = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀 하우스', '포카드', '스트레이트 플러시', '로열 스트레이트 플러시'];

  /* ---------- 카드 ---------- */
  function createDeck() {
    var d = [];
    for (var si = 0; si < SUITS.length; si++) {
      for (var r = 2; r <= 14; r++) d.push({ r: r, s: SUITS[si] });
    }
    return d;
  }
  function cardId(c) { return RANK_CHARS[c.r - 2] + c.s; }
  function suitSymbol(c) { return SUIT_SYMBOL[c.s]; }
  function rankLabel(r) {
    return r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : r === 10 ? '10' : String(r);
  }
  function rankNameKo(r) {
    return ({ 14: '에이스', 13: '킹', 12: '퀸', 11: '잭', 10: '10' })[r] || String(r);
  }
  function shuffle(deck, rng) {
    rng = rng || Math.random;
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }

  /* ---------- 족보 판정 ---------- */
  function makeHand(cat, tie, best, extra) {
    var h = { cat: cat, tie: tie, best: best };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }

  function evaluate5(cards) {
    var rs = cards.map(function (c) { return c.r; }).sort(function (a, b) { return b - a; });
    var isFlush = cards.every(function (c) { return c.s === cards[0].s; });
    var uniq = [];
    for (var i = 0; i < rs.length; i++) if (uniq.indexOf(rs[i]) === -1) uniq.push(rs[i]);

    var straightHigh = 0;
    if (uniq.length === 5) {
      if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
      else if (uniq[0] === 14 && uniq[1] === 5) straightHigh = 5; // A-2-3-4-5 휠
    }

    var counts = {};
    rs.forEach(function (r) { counts[r] = (counts[r] || 0) + 1; });
    var groups = Object.keys(counts).map(Number).sort(function (a, b) {
      return counts[b] - counts[a] || b - a;
    });

    var ordered = cards.slice().sort(function (a, b) { return b.r - a.r; });

    if (isFlush && straightHigh) {
      var suit = cards[0].s;
      return makeHand(8, [straightHigh], ordered, { suit: suit, royal: straightHigh === 14 });
    }
    if (counts[groups[0]] === 4) {
      var kicker = rs.filter(function (r) { return r !== groups[0]; })[0];
      return makeHand(7, [groups[0], kicker], ordered);
    }
    if (counts[groups[0]] === 3 && counts[groups[1]] === 2) {
      return makeHand(6, [groups[0], groups[1]], ordered);
    }
    if (isFlush) return makeHand(5, rs.slice(), ordered, { suit: cards[0].s });
    if (straightHigh) return makeHand(4, [straightHigh], ordered);
    if (counts[groups[0]] === 3) {
      var kk = rs.filter(function (r) { return r !== groups[0]; });
      return makeHand(3, [groups[0]].concat(kk), ordered);
    }
    if (counts[groups[0]] === 2 && counts[groups[1]] === 2) {
      var hi = Math.max(groups[0], groups[1]), lo = Math.min(groups[0], groups[1]);
      var k3 = rs.filter(function (r) { return r !== hi && r !== lo; })[0];
      return makeHand(2, [hi, lo, k3], ordered);
    }
    if (counts[groups[0]] === 2) {
      var kk2 = rs.filter(function (r) { return r !== groups[0]; });
      return makeHand(1, [groups[0]].concat(kk2), ordered);
    }
    return makeHand(0, rs.slice(), ordered);
  }

  var COMBO_CACHE = {};
  function combos5(n) {
    if (COMBO_CACHE[n]) return COMBO_CACHE[n];
    var out = [];
    for (var a = 0; a < n - 4; a++)
      for (var b = a + 1; b < n - 3; b++)
        for (var c = b + 1; c < n - 2; c++)
          for (var d = c + 1; d < n - 1; d++)
            for (var e = d + 1; e < n; e++) out.push([a, b, c, d, e]);
    COMBO_CACHE[n] = out;
    return out;
  }

  function compare(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    var n = Math.max(a.tie.length, b.tie.length);
    for (var i = 0; i < n; i++) {
      var x = a.tie[i] === undefined ? 0 : a.tie[i];
      var y = b.tie[i] === undefined ? 0 : b.tie[i];
      if (x !== y) return x - y;
    }
    return 0;
  }

  function evaluate7(cards) {
    if (cards.length < 5) throw new Error('evaluate7 needs 5+ cards, got ' + cards.length);
    if (cards.length === 5) {
      var only = evaluate5(cards);
      only.cards = only.best;
      return only;
    }
    var combos = combos5(cards.length);
    var best = null;
    for (var i = 0; i < combos.length; i++) {
      var five = combos[i].map(function (k) { return cards[k]; });
      var h = evaluate5(five);
      if (!best || compare(h, best) > 0) best = h;
    }
    best.cards = best.best;
    return best;
  }

  function rankIndex(h) { // 족보표 1~10위
    if (h.cat === 8 && h.tie[0] === 14) return 1;
    return 10 - h.cat;
  }

  function describe(h) {
    if (!h) return '';
    var t = h.tie;
    switch (h.cat) {
      case 8:
        if (t[0] === 14) return '로열 스트레이트 플러시';
        return rankLabel(t[0]) + ' 스트레이트 플러시';
      case 7: return rankNameKo(t[0]) + ' 포카드';
      case 6: return rankNameKo(t[0]) + ' 풀 하우스';
      case 5: return SUIT_NAME[h.suit || 's'] + ' 플러시';
      case 4: return rankLabel(t[0]) + ' 스트레이트';
      case 3: return rankNameKo(t[0]) + ' 트리플';
      case 2: return rankNameKo(t[0]) + '·' + rankLabel(t[1]) + ' 투 페어';
      case 1: return rankNameKo(t[0]) + ' 원 페어';
      default: return rankNameKo(t[0]) + ' 하이카드';
    }
  }

  function describeShort(h) {
    if (!h) return '';
    return CAT_NAMES[h.cat];
  }

  /* ---------- 승률(에퀴티) 몬테카를로 ---------- */
  function equity(hole, board, oppCount, iters, rng) {
    oppCount = Math.max(1, oppCount || 1);
    iters = iters || 120;
    rng = rng || Math.random;
    var used = {};
    hole.concat(board).forEach(function (c) { used[cardId(c)] = 1; });
    var base = createDeck().filter(function (c) { return !used[cardId(c)]; });
    var needBoard = 5 - board.length;
    var score = 0;
    for (var it = 0; it < iters; it++) {
      var d = base.slice();
      shuffle(d, rng);
      var full = board.concat(d.slice(0, needBoard));
      var mine = evaluate7(hole.concat(full));
      var better = 0, same = 0, p = needBoard;
      for (var o = 0; o < oppCount; o++) {
        var oh = [d[p], d[p + 1]];
        p += 2;
        var oe = evaluate7(oh.concat(full));
        var c = compare(oe, mine);
        if (c > 0) better++;
        else if (c === 0) same++;
      }
      if (better === 0) score += 1 / (1 + same);
    }
    return score / iters;
  }

  /* ---------- 팟 계산 ---------- */
  function potOf(st) {
    var p = 0;
    for (var i = 0; i < st.seats.length; i++) p += st.seats[i].totalBet;
    return p;
  }

  // 각 플레이어의 누적 베팅(totalBet)으로 메인팟+사이드팟 구성
  function buildPots(seats) {
    var levels = [];
    seats.forEach(function (s) { if (s.totalBet > 0 && levels.indexOf(s.totalBet) === -1) levels.push(s.totalBet); });
    levels.sort(function (a, b) { return a - b; });
    var pots = [], prev = 0;
    for (var li = 0; li < levels.length; li++) {
      var level = levels[li], amount = 0;
      seats.forEach(function (s) {
        var contribution = Math.min(s.totalBet, level) - Math.min(s.totalBet, prev);
        if (contribution > 0) amount += contribution;
      });
      if (amount > 0) {
        var eligible = [];
        seats.forEach(function (s, idx) { if (!s.folded && s.totalBet >= level) eligible.push(idx); });
        if (pots.length && pots[pots.length - 1].eligible.join(',') === eligible.join(',')) {
          pots[pots.length - 1].amount += amount;
        } else {
          pots.push({ amount: amount, eligible: eligible, level: level });
        }
      }
      prev = level;
    }
    return pots;
  }

  // 초과 베팅(아무도 못 따라온 금액)은 주인에게 돌려준다. (폴드한 사람도 포함)
  function refundUncalled(seats) {
    var refunds = [];
    var guard = 0;
    var changed = true;
    while (changed && guard++ < 12) {
      changed = false;
      seats.forEach(function (s, i) {
        if (s.totalBet <= 0) return;
        var maxOther = 0;
        seats.forEach(function (o, j) { if (j !== i && o.totalBet > maxOther) maxOther = o.totalBet; });
        if (s.totalBet > maxOther) {
          var back = s.totalBet - maxOther;
          s.totalBet -= back;
          s.chips += back;
          refunds.push({ i: i, amount: back });
          changed = true;
        }
      });
    }
    return refunds;
  }

  /* ---------- 테이블/핸드 ---------- */
  var AI_NAMES = ['레오', '미나', '하진', '도윤', '유리', '건우', '소라', '태오', '나비', '지후', '아린', '서준'];
  var AI_STYLES = [
    { key: 'aggressive', label: '공격적', aggr: 0.78, bluff: 0.22, tight: 0.02, callThresh: -0.06 },
    { key: 'tight', label: '신중', aggr: 0.32, bluff: 0.05, tight: 0.10, callThresh: 0.05 },
    { key: 'balanced', label: '균형', aggr: 0.55, bluff: 0.11, tight: 0.04, callThresh: 0.0 },
    { key: 'station', label: '콜링', aggr: 0.18, bluff: 0.04, tight: -0.10, callThresh: -0.14 },
    { key: 'bluffer', label: '블러프', aggr: 0.66, bluff: 0.30, tight: 0.06, callThresh: -0.02 },
    { key: 'math', label: '계산', aggr: 0.5, bluff: 0.08, tight: 0.05, callThresh: 0.03 }
  ];

  function createTableFromSeats(defs, opts) {
    opts = opts || {};
    var sb = opts.sb || 10, bb = opts.bb || sb * 2;
    var seats = defs.map(function (d, i) {
      return {
        i: i, name: d.name, isHuman: !d.isBot, isBot: !!d.isBot, uid: d.uid || null,
        style: d.style || AI_STYLES[i % AI_STYLES.length],
        chips: d.chips, bet: 0, totalBet: 0, cards: [], folded: false, allIn: false, acted: false,
        mayRaise: true, lastAction: null, revealed: false, winAmount: 0
      };
    });
    return {
      seats: seats, button: seats.length - 1, handNo: 0, phase: 'idle', deck: [], community: [],
      currentBet: 0, lastRaiseSize: bb, toAct: null, needsAdvance: false, results: null,
      sb: sb, bb: bb, lastEvents: [], refunds: []
    };
  }

  function createTable(opts) {
    opts = opts || {};
    var count = Math.max(2, Math.min(8, opts.playerCount || 6));
    var stack = opts.stack || 2000;
    var sb = opts.sb || 10;
    var bb = opts.bb || sb * 2;
    var seats = [];
    var stylePool = AI_STYLES.slice();
    var namePool = AI_NAMES.slice();
    for (var i = 0; i < count; i++) {
      if (i === 0) {
        seats.push({
          i: 0, name: opts.humanName || '나', isHuman: true, style: { key: 'human', label: '나', aggr: 0.5, bluff: 0.1, tight: 0, callThresh: 0 },
          chips: stack, bet: 0, totalBet: 0, cards: [], folded: false, allIn: false, acted: false,
          mayRaise: true, lastAction: null, revealed: false, winAmount: 0
        });
      } else {
        var stl = stylePool[(i - 1) % stylePool.length];
        var nm = namePool[(i - 1) % namePool.length];
        seats.push({
          i: i, name: nm, isHuman: false, style: stl,
          chips: stack, bet: 0, totalBet: 0, cards: [], folded: false, allIn: false, acted: false,
          mayRaise: true, lastAction: null, revealed: false, winAmount: 0
        });
      }
    }
    var st = {
      seats: seats, button: count - 1, handNo: 0, phase: 'idle', deck: [], community: [],
      currentBet: 0, lastRaiseSize: bb, toAct: null, needsAdvance: false, results: null,
      sb: sb, bb: bb, lastEvents: [], refunds: []
    };
    return st;
  }

  function liveSeats(st) { return st.seats.filter(function (s) { return !s.folded; }); }
  function actorsLeft(st) { return st.seats.filter(function (s) { return !s.folded && !s.allIn; }); }

  function nextIdx(st, from) {
    var n = st.seats.length;
    for (var k = 1; k <= n; k++) {
      var j = (from + k) % n;
      if (!st.seats[j].folded && !st.seats[j].allIn) return j;
    }
    return null;
  }

  function newHand(st) {
    st.handNo++;
    st.phase = 'preflop';
    st.community = [];
    st.results = null;
    st.refunds = [];
    st.lastEvents = [];
    st.deck = shuffle(createDeck());
    st.needsAdvance = false;
    st.seats.forEach(function (s) {
      s.bet = 0; s.totalBet = 0; s.cards = []; s.folded = false;
      s.allIn = s.chips <= 0; s.acted = false; s.mayRaise = true;
      s.lastAction = null; s.revealed = false; s.winAmount = 0;
    });
    // 딜러 버튼: 칩이 있는 다음 좌석으로
    var n = st.seats.length, guard = 0;
    do { st.button = (st.button + 1) % n; guard++; } while (st.seats[st.button].chips <= 0 && guard < n * 2);

    var sbIdx, bbIdx;
    if (n === 2) { sbIdx = st.button; bbIdx = (st.button + 1) % n; }
    else { sbIdx = (st.button + 1) % n; bbIdx = (st.button + 2) % n; }
    st.sbIdx = sbIdx; st.bbIdx = bbIdx;

    // 홀 카드 2장 (SB부터 시계방향 한 장씩)
    for (var round = 0; round < 2; round++) {
      for (var k = 0; k < n; k++) {
        var idx = (sbIdx + k) % n;
        if (st.seats[idx].chips > 0) st.seats[idx].cards.push(st.deck.pop());
      }
    }
    // 블라인드
    postBlind(st, sbIdx, st.sb);
    postBlind(st, bbIdx, st.bb);
    st.currentBet = st.bb;
    st.lastRaiseSize = st.bb;
    st.toAct = nextIdx(st, bbIdx);
    if (st.toAct === null) st.needsAdvance = true;
    return st;
  }

  function postBlind(st, i, amount) {
    var s = st.seats[i];
    var pay = Math.min(amount, s.chips);
    s.chips -= pay; s.bet += pay; s.totalBet += pay;
    if (s.chips === 0) { s.allIn = true; }
    s.lastAction = 'blind';
  }

  function legal(st, i) {
    var s = st.seats[i];
    var toCall = Math.max(0, st.currentBet - s.bet);
    var maxTo = s.bet + s.chips;
    var minTo = Math.min(maxTo, st.currentBet + Math.max(st.lastRaiseSize, st.bb));
    return {
      toCall: Math.min(toCall, s.chips),
      canCheck: toCall === 0,
      canRaise: !!s.mayRaise && maxTo > st.currentBet,
      minTo: minTo,
      maxTo: maxTo,
      allInCall: toCall >= s.chips && toCall > 0
    };
  }

  function payChips(s, amount) {
    var pay = Math.min(amount, s.chips);
    s.chips -= pay; s.bet += pay; s.totalBet += pay;
    if (s.chips <= 0) { s.chips = 0; s.allIn = true; }
    return pay;
  }

  function applyAction(st, i, action) {
    var s = st.seats[i];
    var events = [];
    if (!s || st.toAct !== i) throw new Error('not your turn: seat ' + i);
    var la = legal(st, i);

    if (action.type === 'fold') {
      s.folded = true; s.acted = true; s.lastAction = 'fold';
      events.push({ t: 'action', i: i, action: 'fold' });
    } else if (action.type === 'check') {
      if (!la.canCheck) throw new Error('cannot check, to call ' + la.toCall);
      s.acted = true; s.lastAction = 'check';
      events.push({ t: 'action', i: i, action: 'check' });
    } else if (action.type === 'call') {
      if (la.toCall <= 0) { // 콜할 금액이 없으면 체크로 처리
        s.acted = true; s.lastAction = 'check';
        events.push({ t: 'action', i: i, action: 'check' });
      } else {
        payChips(s, la.toCall);
        s.acted = true;
        s.lastAction = s.allIn ? 'allin' : 'call';
        events.push({ t: 'action', i: i, action: s.allIn ? 'allin' : 'call', amount: la.toCall });
      }
    } else if (action.type === 'raise' || action.type === 'allin') {
      var to = action.type === 'allin' ? la.maxTo : Math.round(action.to);
      to = Math.max(la.minTo, Math.min(la.maxTo, to));
      if (to <= st.currentBet) { // 레이즈가 성립하지 않으면 콜로 처리
        payChips(s, la.toCall);
        s.acted = true;
        s.lastAction = s.allIn ? 'allin' : 'call';
        events.push({ t: 'action', i: i, action: s.lastAction, amount: la.toCall });
      } else {
        var oldCurrent = st.currentBet;
        var raiseSize = to - oldCurrent;
        var fullRaise = raiseSize >= st.lastRaiseSize;
        var paid = payChips(s, to - s.bet);
        st.currentBet = to;
        if (fullRaise) st.lastRaiseSize = raiseSize;
        s.acted = true;
        s.lastAction = s.allIn ? 'allin' : (oldCurrent === 0 ? 'bet' : 'raise');
        st.seats.forEach(function (o, j) {
          if (j === i || o.folded || o.allIn) return;
          o.acted = false;
          if (!fullRaise && o.lastAction !== null) o.mayRaise = false;
          else if (fullRaise) o.mayRaise = true;
        });
        events.push({ t: 'action', i: i, action: s.lastAction, amount: paid, to: to, raiseSize: raiseSize, fullRaise: fullRaise, allIn: s.allIn });
      }
    } else {
      throw new Error('unknown action ' + action.type);
    }

    // 한 명만 남으면 핸드 종료
    if (liveSeats(st).length === 1) {
      finishByFold(st, events);
      return events;
    }
    // 다음 액션 좌석
    if (!roundComplete(st)) {
      st.toAct = findNextActor(st, i);
    } else {
      st.toAct = null;
    }
    return events;
  }

  function findNextActor(st, from) {
    var n = st.seats.length;
    for (var k = 1; k <= n; k++) {
      var j = (from + k) % n;
      var s = st.seats[j];
      if (!s.folded && !s.allIn && (!s.acted || s.bet < st.currentBet)) return j;
    }
    return null;
  }

  function roundComplete(st) {
    var live = liveSeats(st);
    if (live.length <= 1) return true;
    var actors = actorsLeft(st);
    if (actors.length === 0) return true;
    if (actors.length === 1 && actors[0].bet >= st.currentBet && actors[0].acted) return true;
    if (actors.length === 1 && actors[0].bet >= st.currentBet) return true; // 상대가 모두 올인 → 더 베팅할 수 없음
    return actors.every(function (s) { return s.acted && s.bet === st.currentBet; });
  }

  function finishByFold(st, events) {
    var refunds = refundUncalled(st.seats);
    st.refunds = refunds;
    var winner = liveSeats(st)[0];
    var amount = 0;
    st.seats.forEach(function (s) { amount += s.totalBet; });
    winner.chips += amount;
    winner.winAmount = amount;
    st.pots = [{ amount: amount, eligible: [winner.i], level: amount }];
    st.results = {
      reason: 'fold',
      pots: [{ amount: amount, winners: [{ i: winner.i, amount: amount, hand: null }], eligible: [winner.i] }],
      winners: [{ i: winner.i, amount: amount }]
    };
    st.phase = 'handover';
    st.toAct = null;
    events.push({ t: 'handEnd', reason: 'fold', results: st.results });
    return events;
  }

  function firstActor(st) {
    var n = st.seats.length;
    for (var k = 1; k <= n; k++) {
      var j = (st.button + k) % n;
      var s = st.seats[j];
      if (!s.folded && !s.allIn) return j;
    }
    return null;
  }

  function dealNextStreet(st, events) {
    st.seats.forEach(function (s) { s.bet = 0; s.acted = false; s.mayRaise = true; s.lastAction = null; });
    st.currentBet = 0;
    st.lastRaiseSize = st.bb;
    st.deck.pop(); // 번 카드
    if (st.phase === 'preflop') {
      st.community = [st.deck.pop(), st.deck.pop(), st.deck.pop()];
      st.phase = 'flop';
      events.push({ t: 'street', name: 'flop', cards: st.community.slice() });
    } else if (st.phase === 'flop') {
      st.community.push(st.deck.pop());
      st.phase = 'turn';
      events.push({ t: 'street', name: 'turn', cards: st.community.slice() });
    } else if (st.phase === 'turn') {
      st.community.push(st.deck.pop());
      st.phase = 'river';
      events.push({ t: 'street', name: 'river', cards: st.community.slice() });
    }
    st.toAct = firstActor(st);
    if (st.toAct === null) st.needsAdvance = true;
    else st.needsAdvance = false;
    return events;
  }

  // 한 단계씩 진행: 베팅 라운드가 끝났으면 다음 스트리트 또는 쇼다운
  function settle(st) {
    var events = [];
    if (st.phase === 'showdown' || st.phase === 'handover' || st.phase === 'idle') return events;
    if (!roundComplete(st)) { st.needsAdvance = false; return events; }
    if (st.phase === 'river') { doShowdown(st, events); return events; }
    var actors = actorsLeft(st);
    if (actors.length === 0 || actors.length === 1) {
      // 모두 올인(또는 한 명만 남음) → 남은 보드 자동 오픈
      st.needsAdvance = true;
    }
    dealNextStreet(st, events);
    return events;
  }

  function seatOrderFromButton(st) {
    var order = [], n = st.seats.length;
    for (var k = 1; k <= n; k++) order.push((st.button + k) % n);
    return order;
  }

  function doShowdown(st, events) {
    var refunds = refundUncalled(st.seats);
    st.refunds = refunds;
    var pots = buildPots(st.seats);
    st.seats.forEach(function (s) {
      if (!s.folded) {
        s.revealed = true;
        s.hand = evaluate7(s.cards.concat(st.community));
        s.handName = describe(s.hand);
      }
    });
    var results = { reason: 'showdown', pots: [], winners: [] };
    var wins = {};
    var order = seatOrderFromButton(st);
    pots.forEach(function (pot, pi) {
      var eligible = pot.eligible.filter(function (i) { return !st.seats[i].folded; });
      if (!eligible.length) {
        // 안전장치: 자격자가 없으면 살아있는 모든 좌석 중 최강에게
        eligible = st.seats.filter(function (s) { return !s.folded; }).map(function (s) { return s.i; });
      }
      if (!eligible.length) return;
      var best = null;
      eligible.forEach(function (i) {
        var h = st.seats[i].hand;
        if (!best || compare(h, best) > 0) best = h;
      });
      var winners = eligible.filter(function (i) { return compare(st.seats[i].hand, best) === 0; });
      // 홀수 칩은 버튼 다음 순서부터 1칩씩
      winners.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
      var share = Math.floor(pot.amount / winners.length);
      var extra = pot.amount - share * winners.length;
      var winList = winners.map(function (i, k) {
        var amt = share + (k < extra ? 1 : 0);
        st.seats[i].chips += amt;
        st.seats[i].winAmount += amt;
        wins[i] = (wins[i] || 0) + amt;
        return { i: i, amount: amt, hand: describe(st.seats[i].hand) };
      });
      results.pots.push({ amount: pot.amount, level: pot.level, winners: winList, eligible: eligible });
    });
    Object.keys(wins).forEach(function (i) { results.winners.push({ i: Number(i), amount: wins[i] }); });
    results.mainPot = pots.length ? pots[0].amount : 0;
    st.results = results;
    st.pots = pots;
    st.phase = 'showdown';
    st.toAct = null;
    st.needsAdvance = false;
    events.push({ t: 'showdown', results: results, board: st.community.slice(), seats: st.seats.map(function (s) { return { i: s.i, cards: s.cards.slice(), folded: s.folded, handName: s.handName }; }) });
    events.push({ t: 'handEnd', reason: 'showdown', results: results });
    return events;
  }

  /* ---------- AI ---------- */
  function aiDecide(st, i, rng) {
    rng = rng || Math.random;
    var s = st.seats[i];
    var la = legal(st, i);
    var style = s.style;
    var liveOpp = st.seats.filter(function (o) { return o.i !== i && !o.folded; }).length;
    var eq = equity(s.cards, st.community, Math.min(4, Math.max(1, liveOpp)), 90, rng);
    var pot = potOf(st);
    var toCall = la.toCall;
    var potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
    var r = rng();
    var noise = (rng() - 0.5) * 0.08;

    function raiseTo(frac) {
      var target = st.currentBet + Math.max(st.lastRaiseSize, Math.round((pot + toCall) * frac));
      target = Math.round(target / st.bb) * st.bb;
      return Math.max(la.minTo, Math.min(la.maxTo, target));
    }

    // 매우 강한 패
    if (eq > 0.82 - noise) {
      if (la.canRaise && (la.canCheck ? r < 0.85 : r < 0.55 + style.aggr * 0.35)) {
        var big = rng() < 0.28;
        return { type: 'raise', to: big ? la.maxTo : raiseTo(0.75) };
      }
      return la.canCheck ? { type: 'check' } : { type: 'call' };
    }
    if (eq > 0.62 - noise) {
      if (la.canRaise && r < 0.30 + style.aggr * 0.5) return { type: 'raise', to: raiseTo(0.55) };
      return la.canCheck ? { type: 'check' } : (toCall <= s.chips * 0.35 ? { type: 'call' } : (eq > 0.5 ? { type: 'call' } : { type: 'fold' }));
    }
    if (eq > 0.42 - noise) {
      if (toCall === 0) {
        if (la.canRaise && r < 0.10 + style.bluff) return { type: 'raise', to: raiseTo(0.5) };
        return { type: 'check' };
      }
      if (eq > potOdds + 0.09 - style.callThresh) return { type: 'call' };
      if (la.canRaise && r < style.bluff * 0.5) return { type: 'raise', to: raiseTo(0.5) };
      return { type: 'fold' };
    }
    // 약한 패
    if (toCall === 0) {
      if (la.canRaise && r < style.bluff * 0.8) return { type: 'raise', to: raiseTo(0.45) };
      return { type: 'check' };
    }
    if (eq > potOdds - style.callThresh && toCall < s.chips * 0.12) return { type: 'call' };
    if (r < style.bluff * 0.35 && la.canRaise) return { type: 'raise', to: raiseTo(0.5) };
    return { type: 'fold' };
  }

  var api = {
    createDeck: createDeck, shuffle: shuffle, cardId: cardId, suitSymbol: suitSymbol,
    rankLabel: rankLabel, rankNameKo: rankNameKo,
    evaluate5: evaluate5, evaluate7: evaluate7, compare: compare, describe: describe,
    describeShort: describeShort, rankIndex: rankIndex, equity: equity,
    CAT_NAMES: CAT_NAMES, SUITS: SUITS, SUIT_SYMBOL: SUIT_SYMBOL,
    buildPots: buildPots, potOf: potOf, refundUncalled: refundUncalled,
    createTable: createTable, createTableFromSeats: createTableFromSeats, newHand: newHand, legal: legal, applyAction: applyAction,
    settle: settle, roundComplete: roundComplete, aiDecide: aiDecide, showdown: doShowdown,
    firstActor: firstActor,
    AI_STYLES: AI_STYLES, AI_NAMES: AI_NAMES, liveSeats: liveSeats
  };
  global.Holdem = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
