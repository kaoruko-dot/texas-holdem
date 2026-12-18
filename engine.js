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
    if (!h) return 0;
    if (h.cat === 8 && h.tie[0] === 14) return 1;
    return 10 - h.cat;
  }

  /* ---------- 족보 10단계 표 (분석 패널용) ---------- */
  var TIERS = [
    { n: 1, cat: 8, royal: true, name: '로열 스트레이트 플러시', short: '로티플', sample: '같은 무늬 A·K·Q·J·10' },
    { n: 2, cat: 8, name: '스트레이트 플러시', short: '스트레이트 플러시', sample: '같은 무늬 5장이 이어짐' },
    { n: 3, cat: 7, name: '포카드', short: '포카드', sample: '같은 숫자 4장' },
    { n: 4, cat: 6, name: '풀 하우스', short: '풀 하우스', sample: '트리플 + 페어' },
    { n: 5, cat: 5, name: '플러시', short: '플러시', sample: '같은 무늬 5장' },
    { n: 6, cat: 4, name: '스트레이트', short: '스트레이트', sample: '숫자 5장이 이어짐' },
    { n: 7, cat: 3, name: '트리플', short: '트리플', sample: '같은 숫자 3장' },
    { n: 8, cat: 2, name: '투 페어', short: '투 페어', sample: '같은 숫자 두 쌍' },
    { n: 9, cat: 1, name: '원 페어', short: '원 페어', sample: '같은 숫자 한 쌍' },
    { n: 10, cat: 0, name: '하이카드', short: '하이카드', sample: '아무것도 안 맞음' }
  ];

  function tierOf(h) {
    if (!h) return null;
    if (h.cat === 8 && h.tie[0] === 14) return TIERS[0];
    return TIERS[9 - h.cat] || TIERS[9];
  }

  // "원 페어 (A & A)", "플러시 (A 하이)" 처럼 숫자까지 붙인 이름
  function handLabel(h) {
    if (!h) return '';
    var t = h.tie || [], L = rankLabel;
    switch (h.cat) {
      case 8:
        return (t[0] === 14 ? '로열 스트레이트 플러시' : L(t[0]) + ' 스트레이트 플러시') +
          ' (' + (SUIT_SYMBOL[h.suit] || '♠') + ' ' + (t[0] === 5 ? '5 하이' : L(t[0]) + ' 하이') + ')';
      case 7: return '포카드 (' + L(t[0]) + '·' + L(t[0]) + '·' + L(t[0]) + '·' + L(t[0]) + ')';
      case 6: return '풀 하우스 (' + L(t[0]) + '·' + L(t[0]) + '·' + L(t[0]) + ' + ' + L(t[1]) + '·' + L(t[1]) + ')';
      case 5: return '플러시 (' + L(t[0]) + ' 하이)';
      case 4: return '스트레이트 (' + L(t[0]) + ' 하이)';
      case 3: return '트리플 (' + L(t[0]) + '·' + L(t[0]) + '·' + L(t[0]) + ')';
      case 2: return '투 페어 (' + L(t[0]) + ' & ' + L(t[1]) + ')';
      case 1: return '원 페어 (' + L(t[0]) + ' & ' + L(t[0]) + ')';
      default: return '하이카드 (' + L(t[0]) + ' 하이)';
    }
  }

  /* ---------- 결과 창: 승패 이유 설명 ---------- */
  // 결과 창에 쓰는 짧은 족보 이름 — "플러시(♠ A 하이)", "투 페어(A·9)", "원 페어(K)"
  function handTag(h) {
    if (!h) return '';
    var t = h.tie || [], L = rankLabel;
    switch (h.cat) {
      case 8:
        return t[0] === 14 ? '로열 스트레이트 플러시' : L(t[0]) + ' 스트레이트 플러시';
      case 7: return L(t[0]) + ' 포카드';
      case 6: return L(t[0]) + ' 풀 하우스';
      case 5: return '플러시(' + (SUIT_SYMBOL[h.suit] || '♠') + ' ' + L(t[0]) + ' 하이)';
      case 4: return L(t[0]) + ' 스트레이트';
      case 3: return L(t[0]) + ' 트리플';
      case 2: return '투 페어(' + L(t[0]) + '·' + L(t[1]) + ')';
      case 1: return '원 페어(' + L(t[0]) + ')';
      default: return '하이카드(' + L(t[0]) + ')';
    }
  }

  // 같은 족보 안에서 무엇으로 갈렸는지 말할 때 쓰는 '핵심' 이름 — "K 원 페어", "A 하이 플러시"
  function handCore(h) {
    if (!h) return '';
    var t = h.tie || [], L = rankLabel;
    switch (h.cat) {
      case 8: return handTag(h);
      case 7: return L(t[0]) + ' 포카드';
      case 6: return L(t[0]) + ' 풀 하우스';
      case 5: return L(t[0]) + ' 하이 플러시';
      case 4: return L(t[0]) + ' 하이 스트레이트';
      case 3: return L(t[0]) + ' 트리플';
      case 2: return L(t[0]) + '·' + L(t[1]) + ' 투 페어';
      case 1: return L(t[0]) + ' 원 페어';
      default: return L(t[0]) + ' 하이카드';
    }
  }

  // 두 패가 어디서 갈렸는지 — kind: category(족보 다름) · rank(핵심 숫자) ·
  // secondPair(투 페어의 낮은 페어) · fullPair(풀 하우스의 페어) · kicker(나머지 카드) · tie(완전 동점)
  function compareDetail(mine, theirs) {
    if (!mine || !theirs) return null;
    var c = compare(mine, theirs);
    if (c === 0) {
      return {
        kind: 'tie', sign: 0, cat: mine.cat, catName: CAT_NAMES[mine.cat],
        myTag: handTag(mine), theirTag: handTag(theirs),
        myCore: handCore(mine), theirCore: handCore(theirs)
      };
    }
    var out = {
      kind: '', sign: c > 0 ? 1 : -1, cat: mine.cat, catName: CAT_NAMES[mine.cat],
      myTag: handTag(mine), theirTag: handTag(theirs),
      myCore: handCore(mine), theirCore: handCore(theirs)
    };
    if (mine.cat !== theirs.cat) { out.kind = 'category'; return out; }
    var n = Math.max(mine.tie.length, theirs.tie.length);
    for (var i = 0; i < n; i++) {
      var a = mine.tie[i] === undefined ? 0 : mine.tie[i];
      var b = theirs.tie[i] === undefined ? 0 : theirs.tie[i];
      if (a === b) continue;
      out.kind = i === 0 ? 'rank'
        : (mine.cat === 2 && i === 1) ? 'secondPair'
          : (mine.cat === 6 && i === 1) ? 'fullPair'
            : 'kicker';
      out.myRank = a; out.theirRank = b;
      out.myCard = rankLabel(a); out.theirCard = rankLabel(b);
      return out;
    }
    out.kind = 'tie';
    return out;
  }

  // 결과 창 문장 — [[ ]] 안은 화면에서 굵게 표시한다.
  // status: 'win' | 'lose' | 'split' | 'fold' | 'foldwin'
  function explainOutcome(o) {
    o = o || {};
    var status = o.status || 'foldwin';
    var mine = o.mine || null, theirs = o.theirs || null;
    var who = o.otherName || '';
    var out = { status: status, title: '', sentence: '', notes: [], compare: null };

    if (status === 'fold') {
      out.title = '왜 졌을까요?';
      out.sentence = '내가 중간에 폴드해서 팟은 ' + (who ? "1등 '" + who + "'에게" : '남은 1등에게') + ' 갔어요.';
      if (!theirs) out.notes.push('상대 패는 공개되지 않았어요.');
      return out;
    }
    if (status === 'foldwin') {
      out.title = '왜 이겼을까요?';
      out.sentence = '상대가 모두 폴드해서 팟은 내가 가져갔어요.';
      out.notes.push('쇼다운까지 가지 않아서 상대 패는 공개되지 않았어요.');
      return out;
    }

    var d = compareDetail(mine, theirs);
    if (!d) {
      out.status = 'none';
      return out;
    }
    out.compare = d;
    var won = d.kind !== 'tie' && d.sign > 0;

    if (status === 'split' || d.kind === 'tie') {
      out.title = '왜 비겼을까요?';
      out.sentence = (o.splitNames && o.splitNames.length > 1 ? '여러 명의 패' : '나와 상대의 패') +
        '가 [[' + d.myTag + ']]로 완전히 같아서 팟을 나눠 가졌어요.';
      out.notes.push('같은 5장으로는 승자를 가릴 수 없어 팟을 똑같이 나눠요.');
      return out;
    }

    out.title = won ? '왜 이겼을까요?' : '왜 졌을까요?';
    var x = won ? '내' : '상대의';
    var y = won ? '상대의' : '내';
    var hi = won ? d.myCore : d.theirCore;
    var lo = won ? d.theirCore : d.myCore;
    var hiCard = won ? d.myCard : d.theirCard;
    var loCard = won ? d.theirCard : d.myCard;
    var end = won ? '이겼어요.' : '졌어요.';

    if (d.kind === 'category') {
      out.sentence = x + ' [[' + (won ? d.myTag : d.theirTag) + ']]가 ' + y + ' [[' +
        (won ? d.theirTag : d.myTag) + ']]보다 더 높은 족보여서 ' + end;
      out.notes.push('족보가 다르면 카드 숫자와 상관없이 더 높은 족보가 이겨요.');
    } else if (d.kind === 'rank') {
      out.sentence = "둘 다 '" + d.catName + "'지만, " + x + ' [[' + hi + ']]가 ' + y + ' [[' + lo + ']]보다 높아서 ' + end;
      out.notes.push('같은 족보에서는 첫 번째(핵심) 카드 숫자를 먼저 비교해요.');
    } else if (d.kind === 'secondPair') {
      out.sentence = "둘 다 '투 페어'로 같지만, 두 번째 페어에서 " + x + " '[[" + hiCard + "]]'가 " +
        y + " '[[" + loCard + "]]'보다 높아서 " + end;
      out.notes.push('투 페어는 높은 페어를 먼저, 같으면 낮은 페어를 비교해요.');
    } else if (d.kind === 'fullPair') {
      out.sentence = "둘 다 '풀 하우스'로 같지만, 뒤에 붙는 페어에서 " + x + " '[[" + hiCard + '·' + hiCard + "]]'가 " +
        y + " '[[" + loCard + '·' + loCard + "]]'보다 높아서 " + end;
      out.notes.push('풀 하우스는 트리플 숫자를 먼저, 같으면 페어 숫자를 비교해요.');
    } else {
      out.sentence = "둘 다 '" + d.catName + "'로 같지만, 나머지 카드(키커)에서 " + x + " '[[" + hiCard + "]]'가 " +
        y + " '[[" + loCard + "]]'보다 높아서 " + end;
      out.notes.push('핵심 카드까지 같으면, 남은 카드(키커) 숫자로 승자를 가려요.');
    }
    return out;
  }

  /* ---------- 좋은 패 강조 ---------- */
  // 프리플랍 프리미엄 홀카드 — AA·KK·QQ·JJ, AK(수딧/오프수딧), (보너스) TT·AQs
  function premiumHole(hole) {
    if (!hole || hole.length < 2) return null;
    var a = hole[0], b = hole[1];
    var hi = Math.max(a.r, b.r), lo = Math.min(a.r, b.r);
    var suited = a.s === b.s;
    var L = rankLabel;
    if (hi === lo) {
      if (hi >= 12) return { tier: 3, name: L(hi) + L(hi) + ' 포켓 페어', tag: '프리미엄 핸드' };
      if (hi === 11) return { tier: 3, name: 'JJ 포켓 페어', tag: '프리미엄 핸드' };
      if (hi === 10) return { tier: 2, name: 'TT 포켓 페어', tag: '강한 핸드' };
      return null;
    }
    if (hi === 14 && lo === 13) {
      return { tier: suited ? 3 : 2, name: 'AK' + (suited ? ' 수딧' : ' 오프수딧'), tag: suited ? '프리미엄 핸드' : '강한 핸드' };
    }
    if (hi === 14 && lo === 12 && suited) return { tier: 2, name: 'AQ 수딧', tag: '강한 핸드' };
    return null;
  }

  // 완성된 족보의 강도 — 트리플 이상만 강조한다
  function madeStrength(h) {
    if (!h) return null;
    var name = handLabel(h);
    switch (h.cat) {
      case 8: return { tier: 4, name: name, tag: h.tie[0] === 14 ? '로열 플러시' : '최강 패' };
      case 7: return { tier: 4, name: name, tag: '최강 패' };
      case 6: return { tier: 3, name: name, tag: '강력한 패' };
      case 5: return { tier: 3, name: name, tag: '강력한 패' };
      case 4: return { tier: 2, name: name, tag: '강한 패' };
      case 3: return { tier: 2, name: name, tag: '강한 패' };
      default: return null;
    }
  }

  // 지금 내 패가 강조할 만큼 좋은지 — { tier: 2|3|4, name, tag, preflop }
  function strongHand(hole, board, hand) {
    board = board || [];
    if (board.length >= 3) {
      var h = hand;
      if (!h) {
        try { h = evaluate7((hole || []).concat(board)); } catch (e) { h = null; }
      }
      return madeStrength(h);
    }
    var p = premiumHole(hole);
    if (!p) return null;
    return { tier: p.tier, name: p.name, tag: p.tag, preflop: true };
  }

  // 두 장(프리플랍)만으로 본 족보 — 보드가 3장 미만일 때
  function evaluateHole(hole) {
    if (!hole || hole.length < 2) return null;
    var rs = hole.slice(0, 2).map(function (c) { return c.r; }).sort(function (a, b) { return b - a; });
    var ordered = hole.slice(0, 2).sort(function (a, b) { return b.r - a.r; });
    if (rs[0] === rs[1]) {
      var pair = makeHand(1, [rs[0], rs[0]].concat(rs.slice(0, 0)), ordered);
      pair.pocket = true;
      return pair;
    }
    var hi = makeHand(0, rs.slice(), ordered);
    hi.preflop = true;
    return hi;
  }

  /* ---------- 아웃츠(다음 카드로 더 좋은 족보가 되는 장수) ---------- */
  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    var r = 1;
    for (var i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return r;
  }

  function outsOf(hole, board) {
    if (!hole || hole.length < 2 || !board || board.length < 3 || board.length >= 5) return null;
    var cur = evaluate7(hole.concat(board));
    var used = {};
    hole.concat(board).forEach(function (c) { used[cardId(c)] = 1; });
    var rest = createDeck().filter(function (c) { return !used[cardId(c)]; });
    var cards = [], groups = {};
    rest.forEach(function (c) {
      var h = evaluate7(hole.concat(board, [c]));
      if (h.cat > cur.cat) {
        cards.push(c);
        var key = h.cat;
        groups[key] = groups[key] || { cat: key, name: CAT_NAMES[key], n: 0, cards: [] };
        groups[key].n++;
        groups[key].cards.push(cardId(c));
      }
    });
    var left = rest.length;                       // 남은 카드 (47 또는 46)
    var toCome = 5 - board.length;                // 앞으로 깔릴 카드 수 (2 또는 1)
    var miss = left - cards.length;
    var pct = toCome === 2 ? 1 - (comb(miss, 2) / comb(left, 2)) : cards.length / left;
    var list = Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return b.cat - a.cat; });
    return {
      n: cards.length, pct: Math.max(0, Math.min(1, pct)), toCome: toCome, left: left,
      cards: cards.map(cardId), groups: list, hand: cur
    };
  }

  /* ---------- 보드 위험 / 좋은 점 ---------- */
  function boardThreats(hole, board, myHand) {
    var threats = [], goods = [];
    if (!board || board.length < 3 || !myHand) return { threats: threats, goods: goods };
    var suitCount = {};
    board.forEach(function (c) { suitCount[c.s] = (suitCount[c.s] || 0) + 1; });
    Object.keys(suitCount).forEach(function (s) {
      var n = suitCount[s];
      if (n < 3) return;
      var mine = (hole || []).filter(function (c) { return c.s === s; }).length;
      if (myHand.cat >= 5) {
        threats.push({ level: n >= 4 ? 'high' : 'mid', text: '보드 ' + SUIT_NAME[s] + ' ' + n + '장 — 상대가 더 높은 플러시면 역전' });
      } else {
        threats.push({ level: n >= 4 ? 'high' : 'mid', text: '보드 ' + SUIT_NAME[s] + ' ' + n + '장 — 상대 플러시 위험' + (mine ? ' (내 ' + SUIT_NAME[s] + ' ' + mine + '장)' : '') });
      }
    });
    var cnt = {}, pairRanks = [];
    board.forEach(function (c) { cnt[c.r] = (cnt[c.r] || 0) + 1; });
    Object.keys(cnt).forEach(function (r) { if (cnt[r] >= 2) pairRanks.push(Number(r)); });
    if (pairRanks.length) {
      var pr = Math.max.apply(null, pairRanks);
      if (myHand.cat >= 6) goods.push('보드 페어(' + rankLabel(pr) + ')를 내가 더 크게 씁니다');
      else if (myHand.cat === 3 && myHand.tie[0] === pr) goods.push('보드 페어(' + rankLabel(pr) + ') + 내 트리플');
      else threats.push({ level: cnt[pr] >= 3 ? 'high' : 'mid', text: '보드 페어(' + rankLabel(pr) + ') — 상대 트리플·풀 하우스 가능' });
    }
    // 보드에서 몇 장이 5칸 안에 몰려 있는지 → 스트레이트 위험
    var set = {};
    board.forEach(function (c) { set[c.r] = 1; });
    if (set[14]) set[1] = 1;                      // A-2-3-4-5
    var bestRun = 0, bestHigh = 0;
    for (var hi = 5; hi <= 14; hi++) {
      var run = 0;
      for (var k = 0; k < 5; k++) if (set[hi - k]) run++;
      if (run > bestRun) { bestRun = run; bestHigh = hi; }
    }
    if (bestRun >= 3) {
      if (myHand.cat === 4 || myHand.cat === 8) goods.push('스트레이트를 내가 완성했습니다');
      else threats.push({ level: bestRun >= 4 ? 'high' : 'mid', text: '보드 ' + bestRun + '연결 — 상대 스트레이트 위험' });
    }
    // 내 페어가 보드에서 몇 번째인지
    if (myHand.cat === 1) {
      var boardMax = Math.max.apply(null, board.map(function (c) { return c.r; }));
      if (myHand.tie[0] >= boardMax) goods.push('탑 페어 (' + rankLabel(myHand.tie[0]) + ') — 보드에서 가장 높은 페어');
      else threats.push({ level: 'mid', text: '내 페어(' + rankLabel(myHand.tie[0]) + ')보다 높은 카드가 보드에 있음 — 상위 페어 주의' });
      var kicker = myHand.tie.slice(1).filter(function (r) { return r !== myHand.tie[0]; })[0];
      if (kicker) goods.push('같은 페어끼리는 키커 승부 — 내 키커 ' + rankLabel(kicker));
    }
    if (myHand.cat === 0) {
      threats.push({ level: 'low', text: '아직 아무것도 못 맞춤 — 상대 페어만으로도 밀립니다' });
    }
    return { threats: threats, goods: goods };
  }

  function tierBetter(h) {
    var n = rankIndex(h);
    if (!n) return { better: [], worse: [] };
    return {
      better: TIERS.filter(function (t) { return t.n < n; }),
      worse: TIERS.filter(function (t) { return t.n > n; })
    };
  }

  // 분석 패널용 한 번에 계산
  function analyze(hole, board) {
    board = board || [];
    var stage = board.length >= 5 ? 'river' : board.length === 4 ? 'turn' : board.length === 3 ? 'flop' : 'preflop';
    var hand = board.length >= 3 ? evaluate7((hole || []).concat(board)) : evaluateHole(hole);
    var tier = tierOf(hand);
    var vs = tierBetter(hand);
    var res = {
      stage: stage, hand: hand, tier: tier, label: handLabel(hand),
      better: vs.better, worse: vs.worse,
      outs: outsOf(hole, board), threats: [], goods: []
    };
    var bt = boardThreats(hole, board, hand);
    res.threats = bt.threats; res.goods = bt.goods;
    return res;
  }

  function describe(h) {
    if (!h) return '';
    var t = h.tie;
    if (h.pocket) return rankNameKo(t[0]) + ' 포켓 페어';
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

  /* 더 이상 베팅할 수 없는 상태 — 폴드하지 않은 사람이 2명 이상인데 그중 칩이 남은 사람(!allIn)이 1명 이하이고,
   * 그 1명도 낼 베팅이 없는(라운드가 끝난) 때.
   *  v8.4.2 — 칩이 남은 사람이 2명 이상이면 둘이 서로 베팅(사이드 팟)할 수 있으므로 런아웃이 아니다.
   *  칩이 남은 사람이 1명뿐이면 그 1명은 베팅할 상대가 없으므로 베팅 라운드를 열지 않고 런아웃한다. */
  function noMoreBetting(st) {
    if (!st || !st.seats) return false;
    if (st.phase !== 'preflop' && st.phase !== 'flop' && st.phase !== 'turn' && st.phase !== 'river') return false;
    var live = liveSeats(st);
    if (live.length < 2) return false;
    if (live.filter(function (s) { return !s.allIn; }).length > 1) return false;
    return roundComplete(st);
  }

  /* 올인 런아웃: 더 이상 베팅할 수 없고 남은 스트리트가 있을 때만(리버 전까지) 남은 공통패를 깔아 쇼다운으로 간다 */
  function isRunout(st) {
    if (!st || !st.seats) return false;
    if (st.phase !== 'preflop' && st.phase !== 'flop' && st.phase !== 'turn') return false;
    return noMoreBetting(st);
  }

  /* 올인 런아웃: 남은 공통패를 깔기 전에, 폴드하지 않은 모든 좌석의 홀카드를 먼저 공개한다.
   *  (베팅이 끝났으므로 숨길 이유가 없다 — 모두의 패를 먼저 보고 리버까지 긴장감 있게 본다) */
  function revealLiveCards(st) {
    if (!st || !st.seats) return [];
    var opened = [];
    st.seats.forEach(function (s) {
      if (!s || s.folded || s.out) return;
      if (!s.cards || !s.cards.length) return;
      if (s.revealed) return;
      s.revealed = true;
      opened.push(s.i);
    });
    return opened;
  }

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
      var out = (s.chips || 0) <= 0;          // 칩이 없는 좌석 = 이번 핸드 미참가(관전)
      s.bet = 0; s.totalBet = 0; s.cards = []; s.folded = false;
      s.out = out;
      s.allIn = out; s.acted = out; s.mayRaise = !out;
      s.lastAction = null; s.revealed = false; s.winAmount = 0; s.foldAt = null;
      /* v8.4.6 — 판마다 지난 판의 족보·베스트 5장을 반드시 지운다.
       *  (예전에는 쇼다운에서만 s.hand/handName 을 덮어써서, 모두 폴드로 끝난 판에
       *   지난 판의 족보(카테고리·베스트 5장 카드)가 이번 판 결과인 것처럼 보였다) */
      s.hand = null; s.handName = null;
      // 관전 좌석은 엔진 판정에서 빠져야 한다 (폴드 처리 + out 표시로 화면에서 구분)
      if (out) { s.folded = true; s.lastAction = 'out'; }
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
    if (!s || s.out) return;                 // 관전(파산) 좌석은 블라인드도 내지 않는다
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
      s.folded = true; s.acted = true; s.lastAction = 'fold'; s.foldAt = st.phase;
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
    /* v8.4.6 — 폴드 승부는 쇼다운이 아니므로 좌석에 족보를 남기지 않는다(지난 판 족보 재사용 방지)
       v8.5.0 — 모두 폴드로 끝났으면 누구의 홀카드도 공개되지 않는다(마지막 승자 포함). 공개 플래그도 내린다 */
    st.seats.forEach(function (s) { s.hand = null; s.handName = null; s.revealed = false; });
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

  // 중도 이탈(나가기)한 좌석을 즉시 폴드 처리하고, 그 차례였으면 바로 다음으로 넘긴다
  function forceFold(st, i) {
    var events = [];
    var s = st.seats[i];
    if (!s || s.folded) return events;
    s.folded = true; s.acted = true; s.lastAction = 'fold'; s.foldAt = st.phase;
    events.push({ t: 'action', i: i, action: 'fold', left: true });
    if (st.phase === 'preflop' || st.phase === 'flop' || st.phase === 'turn' || st.phase === 'river') {
      if (liveSeats(st).length === 1) { finishByFold(st, events); return events; }
      if (st.toAct === i) st.toAct = roundComplete(st) ? null : findNextActor(st, i);
    }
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
    /* v8.4.2 — 다음 스트리트에 베팅 턴을 열려면 칩이 남은 사람(!allIn)이 최소 2명이어야 한다.
     *  칩이 남은 사람이 1명뿐이면 상대가 모두 올인이라 그 1명이 혼자 베팅할 수 없다 → 턴을 열지 않고(toAct=null)
     *  바로 다음 스트리트/쇼다운으로 넘어가 런아웃한다. (예전에는 firstActor 가 그 1명을 반환해
     *  패를 다 깐 뒤에도 그 사람에게 베팅 턴이 열렸다) */
    st.toAct = actorsLeft(st).length >= 2 ? firstActor(st) : null;
    st.needsAdvance = st.toAct === null;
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
        s.hand.handNo = st.handNo;          // v8.4.6 — 어느 판의 족보인지 표시(다른 판 족보 재사용 방지)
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

  /* ================= 근처 방 (위치) ================= */
  var EARTH_M = 6371000;
  function toRad(d) { return d * Math.PI / 180; }
  // 두 좌표 사이 거리(m). 좌표가 없거나 이상하면 Infinity
  function haversine(a, b) {
    if (!a || !b) return Infinity;
    var lat1 = Number(a.lat), lng1 = Number(a.lng), lat2 = Number(b.lat), lng2 = Number(b.lng);
    if (!isFinite(lat1) || !isFinite(lng1) || !isFinite(lat2) || !isFinite(lng2)) return Infinity;
    if (Math.abs(lat1) > 90 || Math.abs(lat2) > 90) return Infinity;
    var dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
    var h = Math.pow(Math.sin(dLat / 2), 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.pow(Math.sin(dLng / 2), 2);
    return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // 프라이버시: 소수 3자리(약 110m)까지만 남긴다
  function roundCoord(v, digits) {
    var n = Number(v);
    if (!isFinite(n)) return null;
    var f = Math.pow(10, digits == null ? 3 : digits);
    return Math.round(n * f) / f;
  }
  function distLabel(meters) {
    var m = Number(meters);
    if (!isFinite(m)) return '';
    if (m < 1000) return '약 ' + Math.max(10, Math.round(m / 10) * 10) + 'm 앞';
    return '약 ' + (Math.round(m / 100) / 10).toFixed(1) + 'km 앞';
  }
  /* 반경 안의 대기 중인 방을 가까운 순으로. rooms: holdem_rooms 문서 배열, pos: {lat,lng} */
  function nearbyRooms(rooms, pos, radiusKm, opts) {
    opts = opts || {};
    var limit = (radiusKm == null ? 5 : radiusKm) * 1000;
    var needPos = opts.requirePosition !== false;
    if (needPos && !pos) return [];
    var out = [];
    (rooms || []).forEach(function (r) {
      if (!r || !r.location) return;
      // 대기 중이거나 진행 중인 방 모두 — 진행 중인 방은 핸드가 끝나고 다음 핸드부터 참가
      if (r.status && r.status !== 'waiting' && r.status !== 'playing' && r.status !== 'ended') return;
      if (r.status === 'ended') return;
      if (opts.excludeId && (r.code === opts.excludeId || r.id === opts.excludeId)) return;
      var seats = (r.seats || []).filter(function (s) { return s && !s.left; });
      if (!seats.length) return;
      if (seats.length >= (r.maxPlayers || 8)) return;
      var d = pos ? haversine(pos, r.location) : 0;
      if (!isFinite(d) || d > limit) return;
      out.push({ room: r, dist: d, label: distLabel(d) });
    });
    out.sort(function (a, b) { return a.dist - b.dist; });
    return out;
  }

  var api = {
    haversine: haversine, roundCoord: roundCoord, distLabel: distLabel, nearbyRooms: nearbyRooms,
    createDeck: createDeck, shuffle: shuffle, cardId: cardId, suitSymbol: suitSymbol,
    rankLabel: rankLabel, rankNameKo: rankNameKo,
    evaluate5: evaluate5, evaluate7: evaluate7, compare: compare, describe: describe,
    describeShort: describeShort, rankIndex: rankIndex, equity: equity,
    TIERS: TIERS, tierOf: tierOf, handLabel: handLabel, evaluateHole: evaluateHole,
    handTag: handTag, handCore: handCore, compareDetail: compareDetail, explainOutcome: explainOutcome,
    premiumHole: premiumHole, madeStrength: madeStrength, strongHand: strongHand,
    outsOf: outsOf, boardThreats: boardThreats, analyze: analyze,
    CAT_NAMES: CAT_NAMES, SUITS: SUITS, SUIT_SYMBOL: SUIT_SYMBOL, SUIT_NAME: SUIT_NAME,
    buildPots: buildPots, potOf: potOf, refundUncalled: refundUncalled,
    createTable: createTable, createTableFromSeats: createTableFromSeats, newHand: newHand, legal: legal, applyAction: applyAction,
    settle: settle, roundComplete: roundComplete, aiDecide: aiDecide, showdown: doShowdown,
    firstActor: firstActor, forceFold: forceFold, isRunout: isRunout, noMoreBetting: noMoreBetting, revealLiveCards: revealLiveCards,
    AI_STYLES: AI_STYLES, AI_NAMES: AI_NAMES, liveSeats: liveSeats
  };
  global.Holdem = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
