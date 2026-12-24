/* 부저 잭팟(Buzzer Jackpot) — 규칙 엔진 (v8.6.0 · 홀덤 미니게임 · 원화 통장 연동)
 * UI·네트워크와 분리된 순수 함수 모음. 브라우저 window.BuzzerEngine / Node 테스트 공용.
 *
 * 확정 규칙
 *  · 방에 들고 들어온 금액 = 바이인(buyIn) = 부저 보유금(stack). 통장(bank)에서 바이인만큼 빼서 stack 이 된다.
 *      보존 법칙: 입장 전 통장 == 라운드 중 남은 통장 + stack == 퇴장 후 통장
 *  · 초기 베팅금(baseBet)은 자동 계산: 참가자(생존·stack > 0) 평균 stack × BASE_BET_RATIO(10%)
 *      (1,000원 단위 내림 · 최소 1,000원 · 평균이 1,000원 미만이면 floor(평균))
 *  · 각 참가자의 실제 베팅 entry = min(stack, baseBet) (들고 온 금액이 적으면 올인 베팅)
 *  · 시작 상금 startPot = Σ entry
 *  · 생존 중인 참가자는 매초 baseBet × 5%(DRAIN_PCT) 씩 stack 에서만 실시간 차감 (남은 통장은 건드리지 않음)
 *      currentPot = startPot + drainTotal + penaltyTotal
 *      0원 하한 보호 — stack 이 0원에 닿으면 그 이상 차감하지 않는다
 *  · 비밀 최소 상금 secretMin = startPot × 1.00 ~ × 10.00 (100원 단위)
 *      라운드 중에는 SHA-256 커밋 해시만 공개, 종료 시 secretMin·salt 공개로 검증
 *  · 최소 상금 도달 전 부저 → 즉시 탈락 + 탈락 시점 실시간 stack 의 10% 가 패널티로 상금에 추가
 *  · 최소 상금 도달 후 첫 부저 → 상금 전액 우승 (스택에 추가)
 *  · 전원 조기 탈락 → 최후 생존자 자동 우승 · 시간 제한 없음
 */
(function (root) {
  'use strict';
  var E = {};

  E.RATE_PCT = 5;                 // 초당 초기 베팅금의 5% 차감 (각 생존자)
  E.DRAIN_PCT = 0.05;
  E.BASE_BET_RATIO = 0.10;        // 초기 베팅금 = 참가자 평균 stack 의 10%
  E.MIN_BASE_BET = 1000;
  E.MAX_PLAYERS = 5;
  E.PENALTY_RATE = 0.10;
  E.MIN_BUYIN = 1000;
  E.SECRET_MULT_MIN = 1.0;
  E.SECRET_MULT_MAX = 10.0;       // 100% ~ 1,000%
  E.START_DELAY_MS = 1200;        // 라운드 시작 예고(같은 startAt 을 보고 출발)
  E.SYNC_INTERVAL_MS = 3000;      // 접속·보유금 하트비트
  E.HOST_STALE_MS = 15000;        // 방장 하트비트가 끊기면 위임 후보
  E.FRESH_MS = 20000;             // 이 시간 안에 신호가 있는 참가자만 참가
  E.CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  E.won = function (n) {
    return Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원';
  };
  E.num = function (n) {
    return Math.round(Number(n) || 0).toLocaleString('ko-KR');
  };
  E.floor = function (n) {
    n = Number(n);
    return isFinite(n) ? Math.floor(n) : 0;
  };

  /* ================= 초기 베팅금 자동 계산 ================= */
  E.avgStack = function (stacks) {
    var list = (stacks || []).map(function (v) { return Math.max(0, E.floor(v)); }).filter(function (v) { return v > 0; });
    if (!list.length) return 0;
    var sum = 0;
    for (var i = 0; i < list.length; i++) sum += list[i];
    return sum / list.length;
  };

  /* baseBet = max(1000, floor(avg × 10% / 1000) × 1000) · 평균 < 1,000 이면 floor(평균) */
  E.autoBaseBet = function (stacks) {
    var avg = E.avgStack(stacks);
    if (avg <= 0) return 0;
    if (avg < E.MIN_BASE_BET) return Math.floor(avg);
    var v = Math.floor((avg * E.BASE_BET_RATIO) / 1000) * 1000;
    return Math.max(E.MIN_BASE_BET, v);
  };

  /* 초당 생존자 1명이 잃는 금액 = baseBet × 5% */
  E.drainPerPlayerPerSec = function (baseBet) {
    return (Number(baseBet) || 0) * E.DRAIN_PCT;
  };

  /* aliveMs 동안 한 참가자가 잃는 금액(상한 전) = floor(baseBet × 5% × aliveMs/1000) */
  E.rawDrain = function (baseBet, aliveMs) {
    var ms = Math.max(0, Number(aliveMs) || 0);
    var bb = Math.max(0, Number(baseBet) || 0);
    return Math.floor(bb * E.RATE_PCT * ms / 100000);
  };

  /* 조기 탈락 패널티 = 탈락 시점 실시간 stack 의 10% */
  E.penaltyFor = function (stackAtPress) {
    return Math.floor(Math.max(0, Number(stackAtPress) || 0) * E.PENALTY_RATE);
  };

  /* 라운드 시작 계획
   *  list: [{ uid, stack }] (참가 희망·온라인 순서)
   *  → { uids, count, avgStack, baseBet, drainPerPlayerPerSec, drainPerSec, entry:{uid:bet}, startPot }
   *  stack > 0 인 사람만 참가. entry = min(stack, baseBet). startPot = Σ entry. */
  E.planRound = function (list) {
    var arr = [];
    for (var i = 0; i < (list || []).length; i++) {
      var it = list[i] || {};
      var st = Math.max(0, E.floor(it.stack));
      if (st > 0 && it.uid) arr.push({ uid: String(it.uid), stack: st });
    }
    arr = arr.slice(0, E.MAX_PLAYERS);
    var stacks = arr.map(function (x) { return x.stack; });
    var avg = E.avgStack(stacks);
    var baseBet = E.autoBaseBet(stacks);
    var entry = {}, startPot = 0, uids = [];
    for (var j = 0; j < arr.length; j++) {
      var bet = Math.min(arr[j].stack, baseBet);
      entry[arr[j].uid] = bet;
      startPot += bet;
      uids.push(arr[j].uid);
    }
    var rate = E.drainPerPlayerPerSec(baseBet);
    return {
      uids: uids, count: arr.length, avgStack: avg, baseBet: baseBet,
      drainPerPlayerPerSec: rate, drainPerSec: arr.length * rate,
      entry: entry, startPot: startPot
    };
  };

  /* 비밀 최소 상금: startPot × 1.00 ~ startPot × 10.00 무작위 (100원 단위) */
  E.pickSecret = function (startPot, rng) {
    rng = rng || Math.random;
    var sp = Math.max(0, Number(startPot) || 0);
    if (!sp) return 0;
    var lo = sp * E.SECRET_MULT_MIN, hi = sp * E.SECRET_MULT_MAX;
    var v = lo + rng() * (hi - lo);
    v = Math.round(v / 100) * 100;
    var loR = Math.ceil(lo / 100) * 100, hiR = Math.floor(hi / 100) * 100;
    if (hiR < loR) { loR = lo; hiR = hi; }
    if (v < loR) v = loR;
    if (v > hiR) v = hiR;
    return v;
  };

  /* ================= 커밋 해시(roundHash) ================= */
  E.commitMessage = function (code, roundNo, secretMin, salt) {
    return 'buzzer-jackpot|' + code + '|' + roundNo + '|' + secretMin + '|' + salt;
  };

  E.randomHex = function (bytes) {
    var n = bytes || 8, out = '';
    try {
      if (root.crypto && root.crypto.getRandomValues) {
        var a = new Uint8Array(n);
        root.crypto.getRandomValues(a);
        for (var i = 0; i < a.length; i++) out += ('0' + a[i].toString(16)).slice(-2);
        return out;
      }
    } catch (e) { /* ignore */ }
    for (var j = 0; j < n * 2; j++) out += Math.floor(Math.random() * 16).toString(16);
    return out;
  };

  /* crypto.subtle 을 못 쓰는 환경만을 위한 간이 해시(64자 hex 모양) */
  E.fallbackHash = function (str) {
    var h1 = 0x811c9dc5, h2 = 0x1000193, s = String(str);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = (h2 + Math.imul(c + i + 1, 2654435761)) >>> 0;
    }
    var a = ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
    return a + a + a + a;
  };

  E.sha256Hex = function (str) {
    try {
      if (root.crypto && root.crypto.subtle && root.TextEncoder) {
        return root.crypto.subtle.digest('SHA-256', new root.TextEncoder().encode(String(str)))
          .then(function (buf) {
            var b = new Uint8Array(buf), out = '';
            for (var i = 0; i < b.length; i++) out += ('0' + b[i].toString(16)).slice(-2);
            return out;
          })
          .catch(function () { return E.fallbackHash(str); });
      }
    } catch (e) { /* ignore */ }
    return Promise.resolve(E.fallbackHash(str));
  };

  E.verifyReveal = function (code, roundNo, secretMin, salt, hash) {
    return E.sha256Hex(E.commitMessage(code, roundNo, secretMin, salt)).then(function (h) {
      return { ok: h === hash, hash: h };
    });
  };

  /* ================= 라운드 스냅샷(순수) =================
   * round = {
   *   baseBet, startPot,
   *   players: { uid: { name, stackBefore, entry } },
   *   busts:   { uid: { elapsedMs, penalty } }   (조기 탈락 기록 — 없으면 {})
   * }
   * elapsedMs = 라운드 startAt 이후 지난 시간
   * → { elapsedMs, pot, drainTotal, penaltyTotal, aliveCount, drainPerPlayerPerSec,
   *     drainRatePerSec, potRatePerSec, mult, players: { uid: {...} } } */
  E.snapshot = function (round, elapsedMs) {
    round = round || {};
    var baseBet = Math.max(0, E.floor(round.baseBet));
    var startPot = Math.max(0, E.floor(round.startPot));
    var eMs = Math.max(0, E.floor(elapsedMs));
    var busts = round.busts || {};
    var players = round.players || {};
    var out = {}, drainTotal = 0, penaltyTotal = 0, aliveCount = 0;
    for (var uid in players) {
      if (!Object.prototype.hasOwnProperty.call(players, uid)) continue;
      var p = players[uid] || {};
      var stackBefore = Math.max(0, E.floor(p.stackBefore));
      var entry = p.entry != null ? Math.min(stackBefore, Math.max(0, E.floor(p.entry))) : Math.min(stackBefore, baseBet);
      var afterBet = stackBefore - entry;
      var bust = busts[uid] || null;
      var aliveMs = bust ? Math.max(0, Math.min(eMs, E.floor(bust.elapsedMs))) : eMs;
      var raw = E.rawDrain(baseBet, aliveMs);
      var pen = bust ? Math.max(0, E.floor(bust.penalty)) : 0;
      var cap = Math.max(0, afterBet - pen);          // 0원 하한 보호
      var drained = Math.min(raw, cap);
      var stack = Math.max(0, afterBet - drained - pen);
      if (!bust) aliveCount++;
      drainTotal += drained;
      penaltyTotal += pen;
      out[uid] = {
        uid: uid, name: p.name || '플레이어',
        stackBefore: stackBefore, entry: entry, afterBet: afterBet,
        drained: drained, penalty: pen, stack: stack,
        aliveMs: aliveMs, alive: !bust, busted: !!bust, bustedAtMs: bust ? aliveMs : null
      };
    }
    var per = E.drainPerPlayerPerSec(baseBet);
    var rate = aliveCount * per;
    var pot = startPot + drainTotal + penaltyTotal;
    return {
      elapsedMs: eMs, baseBet: baseBet, startPot: startPot,
      pot: pot, drainTotal: drainTotal, penaltyTotal: penaltyTotal,
      aliveCount: aliveCount,
      drainPerPlayerPerSec: per, drainRatePerSec: rate, potRatePerSec: rate,
      mult: startPot ? pot / startPot : 1,
      players: out
    };
  };

  /* ================= 라운드 판정 재현(순수) =================
   * opt = {
   *   startPot, baseBet, secretMin,
   *   players: { uid: { name, stackBefore, entry } },
   *   presses: [{ uid, elapsedMs, seq }]  // 서버 트랜잭션 순서(seq)
   * }
   * → { ended, secretMin, nominalThresholdMs, winnerUid, winnerName, winElapsedMs, winPot, autoWin,
   *     penaltyTotal, drainTotal, busts, entries, deltas, before, after }
   *   entries: [{ uid, name, outcome:'winner'|'auto-winner'|'bust'|'lost', elapsedMs, entry, drained,
   *               penalty, stackBefore, stackAfter, awarded, delta }]
   *   deltas: { uid: delta }, before: Σ stackBefore, after: Σ stackAfter (= before, 1원 오차 0) */
  E.replayRound = function (opt) {
    opt = opt || {};
    var round = {
      startPot: Math.max(0, E.floor(opt.startPot)),
      baseBet: Math.max(0, E.floor(opt.baseBet)),
      players: opt.players || {},
      busts: {}
    };
    var secretMin = Math.max(0, E.floor(opt.secretMin));
    var uids = Object.keys(round.players);
    var presses = (opt.presses || []).slice().sort(function (a, b) {
      return (Number(a.seq) || 0) - (Number(b.seq) || 0);
    });

    var pressed = {}, prevMs = 0;
    var winnerUid = null, winnerName = null, winElapsedMs = null, winPot = null, autoWin = false, ended = false;

    for (var i = 0; i < presses.length; i++) {
      var pr = presses[i] || {};
      var uid = pr.uid;
      if (!uid || !round.players[uid] || pressed[uid] || round.busts[uid]) continue;
      pressed[uid] = true;
      /* 시계 오차로 순서가 뒤집혀도 경과 시간은 거꾸로 가지 않게 한다 */
      var eMs = Math.max(prevMs, Math.max(0, E.floor(pr.elapsedMs)));
      prevMs = eMs;
      var snap = E.snapshot(round, eMs);

      if (snap.pot >= secretMin) {
        /* 비밀 최소 상금 도달 후 첫 부저 → 우승 */
        winnerUid = uid;
        winnerName = (round.players[uid] && round.players[uid].name) || '플레이어';
        winElapsedMs = eMs; winPot = snap.pot; autoWin = false; ended = true;
        break;
      }

      /* 도달 전 부저 → 조기 탈락 + 실시간 stack 의 10% 패널티 */
      var sp = snap.players[uid];
      var pen = E.penaltyFor(sp.stack);
      round.busts[uid] = {
        uid: uid, name: (round.players[uid] && round.players[uid].name) || '플레이어',
        elapsedMs: eMs, penalty: pen
      };

      var aliveLeft = 0, lastUid = null;
      for (var k = 0; k < uids.length; k++) {
        if (!round.busts[uids[k]]) { aliveLeft++; lastUid = uids[k]; }
      }
      if (aliveLeft <= 1 && lastUid) {
        /* 모두 조기 탈락 → 최후 생존자 자동 우승 */
        var snap2 = E.snapshot(round, eMs);
        winnerUid = lastUid;
        winnerName = (round.players[lastUid] && round.players[lastUid].name) || '플레이어';
        winElapsedMs = eMs; winPot = snap2.pot; autoWin = true; ended = true;
        break;
      }
    }

    var finalSnap = E.snapshot(round, ended ? winElapsedMs : prevMs);
    var entries = [], deltas = {}, before = 0, after = 0;
    for (var n = 0; n < uids.length; n++) {
      var u = uids[n];
      var p = finalSnap.players[u];
      var outcome = (u === winnerUid) ? (autoWin ? 'auto-winner' : 'winner') : (round.busts[u] ? 'bust' : 'lost');
      var awarded = (u === winnerUid) ? winPot : 0;
      var stackAfter = p.stack + awarded;
      var delta = stackAfter - p.stackBefore;
      before += p.stackBefore;
      after += stackAfter;
      deltas[u] = delta;
      entries.push({
        uid: u, name: p.name, outcome: outcome,
        elapsedMs: p.aliveMs, entry: p.entry, drained: p.drained, penalty: p.penalty,
        stackBefore: p.stackBefore, stackAfter: stackAfter, awarded: awarded, delta: delta
      });
    }

    var count = uids.length;
    var rate0 = count * E.drainPerPlayerPerSec(round.baseBet);
    var nominalThresholdMs = (secretMin <= round.startPot || !rate0) ? 0
      : Math.ceil((secretMin - round.startPot) / rate0 * 1000);

    return {
      ended: ended, secretMin: secretMin,
      nominalThresholdMs: nominalThresholdMs,
      winnerUid: winnerUid, winnerName: winnerName,
      winElapsedMs: winElapsedMs, winPot: winPot, autoWin: autoWin,
      penaltyTotal: finalSnap.penaltyTotal, drainTotal: finalSnap.drainTotal,
      busts: round.busts,
      entries: entries, deltas: deltas,
      before: before, after: after,
      snapshot: finalSnap
    };
  };

  /* 결과 리빌 게이지 눈금: 1,000% 상한·우승 상금·비밀 최소 중 가장 큰 값(우승 상금이 1,000%를 넘어도 잘리지 않는다) */
  E.gaugeScale = function (startPot, winPot, secretMin) {
    var m = Math.max((Number(startPot) || 0) * E.SECRET_MULT_MAX, Number(winPot) || 0, Number(secretMin) || 0);
    return m > 0 ? m : 1;
  };

  /* ---- 바이인(buyIn) 검증: 최소 1,000원 ~ 통장 잔액(bank) ---- */
  E.checkBuyIn = function (buyIn, bank) {
    var v = E.floor(buyIn), bk = Math.max(0, E.floor(bank));
    if (!isFinite(Number(buyIn)) || v <= 0) return { ok: false, amount: 0, msg: '들고 들어갈 금액을 입력해 주세요.' };
    if (v < E.MIN_BUYIN) return { ok: false, amount: v, msg: '최소 ' + E.won(E.MIN_BUYIN) + '부터 들고 들어갈 수 있어요.' };
    if (v > bk) return { ok: false, amount: v, msg: '통장 잔액(' + E.won(bk) + ')보다 많이 들고 들어갈 수 없어요.' };
    return { ok: true, amount: v, msg: '' };
  };

  /* ---- 라운드 정산 중복 방지(순수): settled = { [roundId]: true } ---- */
  E.applyRoundDelta = function (stack, settled, roundId, delta) {
    settled = settled || {};
    var cur = Math.max(0, E.floor(stack));
    if (!roundId || settled[roundId]) return { applied: false, stack: cur, settled: settled };
    var next = {};
    for (var k in settled) if (Object.prototype.hasOwnProperty.call(settled, k)) next[k] = settled[k];
    next[roundId] = true;
    var d = Math.round(Number(delta) || 0);
    return { applied: true, stack: Math.max(0, cur + d), settled: next, delta: d };
  };

  E.makeCode = function (rng) {
    rng = rng || Math.random;
    var out = '';
    for (var i = 0; i < 4; i++) out += E.CODE_CHARS.charAt(Math.floor(rng() * E.CODE_CHARS.length));
    return out;
  };

  E.normalizeCode = function (code) {
    return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  };

  E.shortHash = function (hex) {
    var s = String(hex || '');
    return s.length > 12 ? s.slice(0, 8) + '…' + s.slice(-4) : s;
  };

  root.BuzzerEngine = E;
})(typeof window !== 'undefined' ? window : globalThis);
