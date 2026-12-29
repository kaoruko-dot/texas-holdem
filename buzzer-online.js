/* 부저 잭팟 — 온라인 실시간 방 (v8.6.0 · 홀덤 계정·원화 통장 연동)
 *
 *  · 홀덤 프로젝트(holdem-server-a9429) RTDB 의 새 경로 buzzer_rooms/{code} 만 사용한다.
 *  · 로그인: 이미 로그인된 홀덤 계정(window.Online.O.user / auth.uid)을 그대로 쓴다. 익명 로그인 없음.
 *      비로그인 상태에서는 온라인 부저 잭팟을 쓸 수 없다 (UI 가 로그인 안내).
 *  · 최대 5인 (E.MAX_PLAYERS). 방 코드 4자리 + 초대 링크 ?buzzer=CODE.
 *  · 구조:
 *      buzzer_rooms/{code}/meta            { code, hostUid, hostName, status:'lobby'|'playing', roundNo, maxPlayers }
 *      buzzer_rooms/{code}/players/{uid}   { uid, name, stack, buyIn, joinedAt, online, lastSeen, bank, settledRounds }
 *      buzzer_rooms/{code}/round           현재 라운드 (startAt, baseBet, startPot, players{uid:{name,stackBefore,entry}},
 *                                          presses, busts, penaltyTotal, drainTotal, hash, result)
 *      buzzer_rooms/{code}/secret/{no}     { secretMin, salt } — 규칙상 방장만 읽는다 (종료 시 result 로 공개·검증)
 *
 *  · 바이인: 방을 만들거나 들어갈 때 통장에서 buyIn 만큼 차감하고 그 금액이 부저 보유금(stack)이 된다.
 *      라운드의 모든 차감(베팅·시간 차감·패널티)은 stack 에서만 일어난다. 남은 통장(bank)은 건드리지 않는다.
 *      방을 나가면 남은 stack 전액을 통장으로 돌려준다. (입장 전 통장 == 라운드 중 남은 통장 + stack == 퇴장 후 통장)
 *  · 라운드 정산: 결과(result.entries[uid].delta)가 공개되면 각 참가자 클라이언트가 본인 몫 delta 를
 *      players/{uid}.stack 에 반영한다. settledRounds[roundNo] + localStorage 로 중복 정산을 막는다.
 *  · 판정: 방장 클라이언트가 누른 순서(seq)대로 E.replayRound 로 즉시 판정(탈락·패널티 → 상금 / 우승).
 */
(function (root) {
  'use strict';
  var E = root.BuzzerEngine;
  var PATH = 'buzzer_rooms';
  var SDK_TIMEOUT_MS = 9000;
  var SESSION_ACTIVE = 'holdem_buzzer_active';
  var SESSION_PENDING = 'holdem_buzzer_pending';
  var SETTLED_PREFIX = 'holdem_buzzer_settled_';

  var O = {
    db: null, uid: null, offset: 0, offsetBound: false, testDb: null,
    code: null, refs: null, subs: [],
    meta: null, players: null, round: null,
    isHost: false, secretByRound: {}, secretFetching: {},
    onRoom: null, onError: null, onToast: null, onSettled: null, onSession: null,
    hostBusy: false, hostQueued: false, starting: false, hostClaiming: false,
    presenceTimer: null, visHandler: null, judgeTimer: null,
    leaving: false, closed: false, _settleTried: ''
  };
  O.CONSOLE = { rules: 'https://console.firebase.google.com/project/holdem-server-a9429/database/holdem-server-a9429-default-rtdb/rules' };

  function HO() { return (root.Online && root.Online.O) || null; }
  function App() { return root.HoldemApp || null; }
  function db() { return O.db; }
  function serverNow() { return Date.now() + (O.offset || 0); }
  O.serverNow = serverNow;
  function roomPath(code, rest) { return PATH + '/' + code + (rest ? '/' + rest : ''); }
  function floor(n) { return E.floor(n); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  O.isLoggedIn = function () { var h = HO(); return !!(h && h.user && h.uid); };

  function myName() {
    var h = HO();
    var p = h && h.profile;
    if (p && p.nickname) return String(p.nickname).replace(/[<>]/g, '').slice(0, 12);
    if (h && h.user && h.user.email) return String(h.user.email).split('@')[0].slice(0, 12);
    return '플레이어';
  }
  O.myName = myName;

  function bankNow() { var A = App(); return A && A.bankChips ? Math.max(0, floor(A.bankChips())) : 0; }
  O.bankNow = bankNow;

  function paint() {
    try { var A = App(); if (A && A.paintHome) A.paintHome(); } catch (e) { /* ignore */ }
  }
  function flushBank() {
    try { if (root.Online && root.Online.flushBank) root.Online.flushBank(); } catch (e) { /* ignore */ }
  }
  function deductBank(amount) {
    var A = App(), next = Math.max(0, bankNow() - floor(amount));
    if (A && A.bankSet) A.bankSet(next);
    flushBank(); paint();
    return Promise.resolve(next);
  }
  function addBank(amount) {
    var A = App(), amt = Math.max(0, floor(amount));
    if (!amt) return bankNow();
    if (A && A.bankAdd) A.bankAdd(amt);
    else if (A && A.bankSet) A.bankSet(bankNow() + amt);
    flushBank(); paint();
    return bankNow();
  }
  O.deductBank = deductBank;
  O.addBank = addBank;

  O.errorKind = function (err) {
    var s = String((err && (err.code || '')) + ' ' + (err && (err.message || err)) || '');
    if (/PERMISSION_DENIED|permission.denied|permission_denied/i.test(s) || (err && err.code === 'PERMISSION_DENIED')) return 'permission-denied';
    if (/network|offline|disconnect|timeout|unavailable|failed to fetch/i.test(s)) return 'network';
    return 'unknown';
  };
  function reportError(err, where) {
    var kind = O.errorKind(err);
    if (O.onError) O.onError(kind, err, where || '');
    return kind;
  }
  function normalizeErr(err) {
    if (err && err.kind) throw err;
    var s = String((err && (err.message || err)) || '');
    var e = new Error(/PERMISSION|permission/i.test(s) ? '온라인 부저 서버 규칙(buzzer_rooms)이 아직 게시되지 않았어요.' : (s || '문제가 생겼어요.'));
    e.kind = /PERMISSION|permission/i.test(s) ? 'permission-denied' : O.errorKind(err);
    e.raw = err;
    throw e;
  }

  /* ================= 로그인·RTDB 준비 ================= */
  O.ensureReady = function () {
    return new Promise(function (resolve, reject) {
      if (O.testDb) {
        O.db = O.testDb;
        var h0 = HO();
        if (h0 && h0.user && h0.uid) { O.uid = h0.uid; bindInfo(); resolve(true); return; }
      }
      var tries = 0;
      (function tick() {
        var h = HO();
        var user = h && h.user && h.uid;
        var d = O.testDb || (h && h.rtdb);
        if (user && d) {
          O.db = d; O.uid = h.uid;
          bindInfo();
          resolve(true);
          return;
        }
        tries++;
        if (tries > 100) {
          var logged = !!(h && h.user && h.uid);
          var e = new Error(logged
            ? '온라인 서버에 연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
            : '온라인 부저 잭팟은 홀덤 로그인 후 이용할 수 있어요.');
          e.kind = logged ? 'network' : 'login';
          reject(e);
          return;
        }
        setTimeout(tick, 90);
      })();
    });
  };
  function bindInfo() {
    if (O.offsetBound) return;
    O.offsetBound = true;
    try {
      O.db.ref('.info/serverTimeOffset').on('value', function (s) { O.offset = Number(s.val()) || 0; });
      O.db.ref('.info/connected').on('value', function (s) {
        var c = s && s.val ? !!s.val() : !!s;
        if (!c && O.code && !O.leaving && O.onToast) O.onToast('연결이 끊겼어요. 다시 연결되는 대로 이어집니다…');
      });
    } catch (e) { /* ignore */ }
  }

  /* ================= 세션 기록 (탭이 갑자기 닫혔을 때 다음 실행에서 보유금 회수) ================= */
  function rememberActive(code) { lsSet(SESSION_ACTIVE, { code: code, uid: O.uid, at: Date.now() }); }
  function clearActive() { lsDel(SESSION_ACTIVE); lsDel(SESSION_PENDING); }
  O.markPending = function () {
    var a = lsGet(SESSION_ACTIVE);
    if (a && a.code && a.uid === O.uid) lsSet(SESSION_PENDING, { code: a.code, uid: a.uid, at: Date.now() });
  };
  /* 앱을 다시 열었을 때, 갑자기 닫힌 방에 남은 내 stack 을 통장으로 되돌린다 */
  O.recoverPending = function () {
    var rec = lsGet(SESSION_PENDING);
    var active = lsGet(SESSION_ACTIVE);
    var staleActive = (active && active.code && active.uid && (Date.now() - Number(active.at || 0) > 45000) && !rec) ? active : null;
    var use = rec || staleActive;
    if (!use || !use.code || !use.uid) return Promise.resolve({ recovered: false });
    if (!O.isLoggedIn()) return Promise.resolve({ recovered: false });
    return O.ensureReady().then(function () {
      if (O.uid !== use.uid) { clearActive(); return { recovered: false }; }
      if (O.code) return { recovered: false };              // 이미 방에 있음
      return recoverFromRoom(use.code, use.uid).then(function (res) {
        clearActive();
        if (res.recovered && O.onToast) O.onToast('이전 방에 남긴 보유금 ' + E.won(res.stack) + '을(를) 통장으로 되돌렸어요.');
        return res;
      }, function () { return { recovered: false }; });
    }).catch(function () { return { recovered: false }; });
  };
  function recoverFromRoom(code, uid) {
    var pref = db().ref(roomPath(code, 'players/' + uid));
    return pref.once('value').then(function (snap) {
      var me = snap.val();
      if (!me) return { recovered: false };
      /* 다른 탭에서 아직 방에 접속 중이면 건드리지 않는다 */
      if (!lsGet(SESSION_PENDING) && me.online !== false && (serverNow() - Number(me.lastSeen || 0) < 12000)) {
        return { recovered: false, stillOnline: true };
      }
      return db().ref(roomPath(code, 'round')).once('value').then(function (rs) {
        var round = rs.val();
        var delta = round ? exitDelta(me, round, uid) : 0;
        var finalStack = Math.max(0, floor(me.stack) + floor(delta));
        /* player 노드 제거 → 남은 stack 을 통장으로 반환 → 혼자였으면 방 정리 */
        return pref.remove().catch(function () { }).then(function () {
          if (finalStack > 0) addBank(finalStack);
          return cleanupRoomIfAlone(code, uid).then(function () {
            try { if (O.onSession) O.onSession({ recovered: true, stack: finalStack, code: code }); } catch (e) { /* ignore */ }
            return { recovered: true, stack: finalStack };
          });
        });
      });
    });
  }
  /* 갑자기 닫힌 방에서 내 보유금 변화분(delta): 끝난 라운드는 결과 delta, 진행 중 라운드 참가자면 조기 탈락으로 계산 */
  function exitDelta(me, round, uid) {
    var no = String(round.no);
    if (me.settledRounds && me.settledRounds[no] != null) return 0;
    if (round.phase === 'ended' && round.result) {
      var en = findEntry(round.result, uid);
      return en ? floor(en.delta) : 0;
    }
    if (round.phase === 'playing' && round.players && round.players[uid]) {
      var busts = {};
      for (var k in (round.busts || {})) busts[k] = round.busts[k];
      var eMs = Math.max(0, serverNow() - Number(round.startAt));
      var pr = round.presses && round.presses[uid];
      if (busts[uid]) eMs = floor(busts[uid].elapsedMs);
      else if (pr) eMs = floor(pr.elapsedMs);
      else busts[uid] = { uid: uid, name: '', elapsedMs: eMs, penalty: -1 };
      if (busts[uid].penalty < 0) {
        var s0 = E.snapshot({ baseBet: round.baseBet, startPot: round.startPot, players: round.players, busts: round.busts || {} }, eMs);
        busts[uid].penalty = E.penaltyFor((s0.players[uid] || {}).stack || 0);
      }
      var snap = E.snapshot({ baseBet: round.baseBet, startPot: round.startPot, players: round.players, busts: busts }, eMs);
      var sp = snap.players[uid];
      if (!sp) return 0;
      return sp.stack - sp.stackBefore;
    }
    return 0;
  }

  /* ================= 방 생성 / 입장 / 나가기 ================= */
  O.createRoom = function (buyIn) {
    O.leaving = false; O.closed = false; O._settleTried = '';
    return O.ensureReady().then(function () {
      var bank = bankNow();
      var chk = E.checkBuyIn(buyIn, bank);
      if (!chk.ok) { var e = new Error(chk.msg); e.kind = 'input'; throw e; }
      var amount = chk.amount;
      return makeUniqueCode().then(function (code) {
        O.uid = (HO() && HO().uid) || O.uid;
        return db().ref(roomPath(code, 'players/' + O.uid)).set({
          uid: O.uid, name: myName(), stack: amount, buyIn: amount,
          joinedAt: serverNow(), online: true, lastSeen: serverNow(), bank: Math.max(0, bank - amount)
        }).then(function () {
          return deductBank(amount);
        }).then(function () {
          rememberActive(code);
          return enterRoom(code).then(function () { return code; });
        }).catch(function (err) {
          /* 플레이어 노드를 못 올렸으면 방 흔적 정리 */
          try { db().ref(roomPath(code, 'meta')).remove(); db().ref(roomPath(code, 'players')).remove(); } catch (e2) { /* ignore */ }
          throw err;
        });
      });
    }).catch(normalizeErr);
  };

  function makeUniqueCode() {
    var tries = 0;
    function attempt() {
      tries++;
      var code = E.makeCode();
      return db().ref(roomPath(code, 'meta')).transaction(function (cur) {
        if (cur) return;
        return {
          code: code, hostUid: O.uid, hostName: myName(), createdAt: serverNow(), updatedAt: serverNow(),
          status: 'lobby', roundNo: 0, maxPlayers: E.MAX_PLAYERS
        };
      }).then(function (res) {
        if (res && res.committed) return code;
        if (tries >= 6) { var e = new Error('방 코드를 만들지 못했어요. 다시 시도해 주세요.'); e.kind = 'unknown'; throw e; }
        return attempt();
      });
    }
    return attempt();
  }

  O.joinRoom = function (code, buyIn) {
    code = E.normalizeCode(code);
    if (code.length < 4) {
      var e0 = new Error('방 코드 4자리를 입력해 주세요.'); e0.kind = 'input';
      return Promise.reject(e0);
    }
    O.leaving = false; O.closed = false; O._settleTried = '';
    return O.ensureReady().then(function () {
      return db().ref(roomPath(code, 'meta')).once('value').then(function (snap) {
        var meta = snap.val();
        if (!meta) { var e1 = new Error('그 코드의 방을 찾을 수 없어요.'); e1.kind = 'no-room'; throw e1; }
        var bank = bankNow();
        var chk = E.checkBuyIn(buyIn, bank);
        var deduct = 0, rejoined = false;
        return db().ref(roomPath(code, 'players')).transaction(function (cur) {
          cur = cur || {};
          deduct = 0; rejoined = false;
          if (cur[O.uid]) {
            cur[O.uid].name = myName(); cur[O.uid].online = true; cur[O.uid].lastSeen = serverNow();
            cur[O.uid].bank = bank;
            rejoined = true;
            return cur;
          }
          if (!chk.ok) return;                       // 입력 오류 → 중단
          var cap = Math.min(E.MAX_PLAYERS, Number(meta.maxPlayers) || E.MAX_PLAYERS);
          if (Object.keys(cur).length >= cap) return;   // 정원 초과 → 중단
          cur[O.uid] = {
            uid: O.uid, name: myName(), stack: chk.amount, buyIn: chk.amount,
            joinedAt: serverNow(), online: true, lastSeen: serverNow(), bank: Math.max(0, bank - chk.amount)
          };
          deduct = chk.amount;
          return cur;
        }).then(function (res) {
          if (!res || !res.committed) {
            if (!rejoined && !chk.ok) { var e2 = new Error(chk.msg); e2.kind = 'input'; throw e2; }
            var e3 = new Error('방이 꽉 찼어요 (최대 ' + E.MAX_PLAYERS + '명).'); e3.kind = 'full'; throw e3;
          }
          if (deduct > 0) return deductBank(deduct);
        }).then(function () {
          rememberActive(code);
          return enterRoom(code).then(function () { return { code: code, rejoined: rejoined }; });
        });
      });
    }).catch(normalizeErr);
  };

  function enterRoom(code) {
    O.code = code;
    O.meta = null; O.players = null; O.round = null;
    O.secretByRound = {}; O.secretFetching = {}; O.isHost = false;
    var base = db().ref(roomPath(code));
    O.refs = {
      base: base, meta: base.child('meta'), players: base.child('players'),
      round: base.child('round'), secret: base.child('secret')
    };
    var onSubErr = function (err) { if (!O.leaving) reportError(err, 'subscribe'); };
    function listen(ref, cb) {
      var handler = function (s) { if (!O.leaving) cb(s); };
      ref.on('value', handler, onSubErr);
      O.subs.push({ ref: ref, type: 'value', handler: handler });
    }
    listen(O.refs.meta, function (s) {
      O.meta = s.val();
      if (!O.meta) { handleRoomGone(); return; }
      afterChange();
    });
    listen(O.refs.players, function (s) { O.players = s.val() || {}; afterChange(); });
    listen(O.refs.round, function (s) { O.round = s.val() || null; afterChange(); });
    startPresence();
    startJudgeLoop();
    return Promise.resolve(code);
  }

  function handleRoomGone() {
    if (O.leaving) return;
    if (O.onToast) O.onToast('방이 닫혔어요.');
    stopRoom();
    if (O.onRoom) O.onRoom(null);
  }

  function stopRoom() {
    for (var i = 0; i < O.subs.length; i++) {
      try { O.subs[i].ref.off(O.subs[i].type, O.subs[i].handler); } catch (e) { /* ignore */ }
    }
    O.subs = [];
    stopPresence();
    stopJudgeLoop();
  }

  function removeRoomNodes(code) {
    var base = db().ref(roomPath(code));
    return Promise.all([
      base.child('meta').remove().catch(function () { }),
      base.child('players').remove().catch(function () { }),
      base.child('round').remove().catch(function () { }),
      base.child('secret').remove().catch(function () { })
    ]);
  }
  /* v8.6.1 — 방장이 나가도 다른 참가자가 남아 있으면 방을 지우지 않고 방장을 넘긴다.
   *  · 접속 중(online !== false, 하트비트 살아 있음) 사람을 먼저, 없으면 가장 먼저 들어온 사람.
   *  · 남은 사람이 0명일 때만 방 노드를 정리한다. */
  function afterPlayerRemoved(code, uid) {
    return db().ref(roomPath(code, 'players')).once('value').then(function (snap) {
      var all = snap.val() || {};
      var others = Object.keys(all).filter(function (u) { return u !== uid && all[u]; });
      if (!others.length) return removeRoomNodes(code);
      return db().ref(roomPath(code, 'meta')).once('value').then(function (ms) {
        var meta = ms.val();
        if (!meta || meta.hostUid !== uid) return null;
        var now = serverNow();
        var fresh = others.filter(function (u) {
          var p = all[u];
          return p && p.online !== false && (!p.lastSeen || (now - Number(p.lastSeen) <= E.HOST_STALE_MS));
        });
        var pool = (fresh.length ? fresh : others).slice().sort(function (a, b) {
          return (Number(all[a].joinedAt) || 0) - (Number(all[b].joinedAt) || 0);
        });
        var pick = pool[0];
        if (!pick) return null;
        return db().ref(roomPath(code, 'meta')).transaction(function (cur) {
          if (!cur || cur.hostUid !== uid) return;
          cur.hostUid = pick;
          cur.hostName = (all[pick] && all[pick].name) || myName();
          cur.updatedAt = serverNow();
          return cur;
        });
      });
    }).catch(function () { });
  }
  function cleanupRoomIfAlone(code, uid) { return afterPlayerRemoved(code, uid); }

  /* 방 나가기: (진행 중이면 자동 부저→탈락 정산) → 남은 stack 을 통장으로 반환 → 내 자리 정리 */
  O.leaveRoom = function () {
    if (!O.code || !O.db || !O.uid) { stopRoom(); O.code = null; clearActive(); return Promise.resolve({ stack: 0 }); }
    var code = O.code, uid = O.uid;
    var round = O.round;
    var pre = Promise.resolve();
    if (round && round.phase === 'playing' && round.players && round.players[uid]) {
      if (round.busts && round.busts[uid]) {
        pre = settleBustNow(round, uid);
      } else if (round.presses && round.presses[uid]) {
        pre = settleBustNow(round, uid);
      } else {
        pre = O.press().then(function () {
          return O.refs.round.once('value');
        }).then(function (s) {
          return settleBustNow(s.val() || round, uid);
        });
      }
    } else if (round && round.phase === 'ended' && round.result) {
      pre = applySettlement(round.result, round.no);
    }
    O.leaving = true;
    return pre.catch(function () { }).then(function () {
      stopRoom();
      var pref = db().ref(roomPath(code, 'players/' + uid));
      try { pref.onDisconnect().cancel(); } catch (e) { /* ignore */ }
      return pref.once('value').then(function (snap) {
        var my = snap.val();
        var stack = my ? Math.max(0, floor(my.stack)) : 0;
        return pref.remove().catch(function () { }).then(function () {
          if (stack > 0) addBank(stack);
          return afterPlayerRemoved(code, uid).then(function () {
            O.code = null; O.meta = null; O.players = null; O.round = null; O.isHost = false; O.leaving = false; O.refs = null;
            clearActive();
            return { stack: stack, code: code };
          });
        });
      });
    }).catch(function (err) {
      O.leaving = false;
      reportError(err, 'leave');
      return { stack: 0, error: true };
    });
  };

  /* 진행 중인 라운드에서 조기 탈락한 내 몫(=-entry-drained-penalty)을 지금 stack 에 반영 */
  function settleBustNow(round, uid) {
    if (!round || !round.players || !round.players[uid]) return Promise.resolve({ applied: false });
    var pr = round.presses && round.presses[uid];
    var b = round.busts && round.busts[uid];
    var eMs = b ? floor(b.elapsedMs) : (pr ? floor(pr.elapsedMs) : 0);
    var busts = {};
    for (var k in (round.busts || {})) busts[k] = round.busts[k];
    if (!busts[uid]) {
      var s0 = E.snapshot({ baseBet: round.baseBet, startPot: round.startPot, players: round.players, busts: round.busts || {} }, eMs);
      var sp0 = s0.players[uid] || { stack: 0 };
      busts[uid] = { uid: uid, name: (round.players[uid].name || ''), elapsedMs: eMs, penalty: E.penaltyFor(sp0.stack) };
    }
    var snap = E.snapshot({ baseBet: round.baseBet, startPot: round.startPot, players: round.players, busts: busts }, eMs);
    var sp = snap.players[uid];
    var delta = sp.stack - sp.stackBefore;
    return applyDeltaTx(round.no, delta);
  }

  /* ================= 접속 하트비트 · 방장 위임 ================= */
  function startPresence() {
    stopPresence();
    var beat = function () {
      if (O.leaving || !O.code || !O.uid) return;
      var upd = { online: true, lastSeen: serverNow(), bank: bankNow() };
      if (O.meta && O.meta.status === 'lobby') upd.name = myName();
      try { db().ref(roomPath(O.code, 'players/' + O.uid)).update(upd).catch(function (err) { reportError(err, 'presence'); }); } catch (e) { /* ignore */ }
    };
    beat();
    try {
      db().ref(roomPath(O.code, 'players/' + O.uid)).onDisconnect().update({ online: false, lastSeen: root.firebase && root.firebase.database ? root.firebase.database.ServerValue.TIMESTAMP : Date.now() });
    } catch (e) { /* ignore */ }
    O.presenceTimer = setInterval(beat, E.SYNC_INTERVAL_MS);
    O.visHandler = function () { if (document.visibilityState === 'visible') beat(); };
    document.addEventListener('visibilitychange', O.visHandler);
  }
  function stopPresence() {
    if (O.presenceTimer) { clearInterval(O.presenceTimer); O.presenceTimer = null; }
    if (O.visHandler) { document.removeEventListener('visibilitychange', O.visHandler); O.visHandler = null; }
  }
  function startJudgeLoop() {
    stopJudgeLoop();
    O.judgeTimer = setInterval(function () { try { hostTick(); checkHostMigration(); } catch (e) { /* ignore */ } }, 900);
  }
  function stopJudgeLoop() {
    if (O.judgeTimer) { clearInterval(O.judgeTimer); O.judgeTimer = null; }
  }

  function checkHostMigration() {
    if (!O.meta || !O.players || !O.uid || O.leaving) return;
    var hostUid = O.meta.hostUid;
    var me = O.players[O.uid];
    if (!me) return;
    if (hostUid === O.uid) return;
    var t = serverNow();
    var hp = O.players[hostUid];
    var hostGone = !hp || hp.online === false || (hp.lastSeen && (t - Number(hp.lastSeen) > E.HOST_STALE_MS));
    if (!hostGone) return;
    var online = Object.keys(O.players).filter(function (u) {
      var p = O.players[u];
      return p && p.online !== false && (!p.lastSeen || (t - Number(p.lastSeen) <= E.HOST_STALE_MS));
    });
    if (online.indexOf(O.uid) < 0) return;
    online.sort(function (a, b) { return (Number(O.players[a].joinedAt) || 0) - (Number(O.players[b].joinedAt) || 0); });
    if (online[0] !== O.uid) return;
    if (O.hostClaiming) return;
    O.hostClaiming = true;
    O.refs.meta.transaction(function (cur) {
      if (!cur) return cur;
      if (cur.hostUid !== hostUid) return;
      cur.hostUid = O.uid; cur.hostName = myName(); cur.updatedAt = serverNow();
      return cur;
    }).then(function (res) {
      O.hostClaiming = false;
      if (res && res.committed) {
        O.isHost = true;
        if (O.onToast) O.onToast('방장이 나가서 내가 새 방장을 이어받았어요.');
        hostTick();
      }
    }).catch(function () { O.hostClaiming = false; });
  }

  /* ================= 상태 반영 ================= */
  function afterChange() {
    if (O.leaving) return;
    O.isHost = !!(O.meta && O.meta.hostUid === O.uid);
    maybeAutoSettle();
    emitRoom();
    checkHostMigration();
    hostTick();
  }

  function emitRoom() {
    if (!O.onRoom || !O.meta) return;
    O.onRoom({
      mode: 'online', code: O.code, meta: O.meta, players: O.players || {}, round: O.round || null,
      myUid: O.uid, hostUid: O.meta.hostUid, isHost: O.isHost, now: serverNow()
    });
  }

  /* ================= 대기실: 추가 충전 (라운드 중 불가) ================= */
  O.addStack = function (amount) {
    if (!O.code || !O.meta || !O.refs) return Promise.resolve({ ok: false, msg: '방에 들어가 있지 않아요.' });
    if (O.meta.status !== 'lobby' || (O.round && O.round.phase === 'playing')) return Promise.resolve({ ok: false, msg: '라운드 중에는 충전할 수 없어요. 대기실에서만 충전돼요.' });
    var amt = floor(amount);
    if (amt <= 0) return Promise.resolve({ ok: false, msg: '충전할 금액을 입력해 주세요.' });
    var bank = bankNow();
    if (amt > bank) return Promise.resolve({ ok: false, msg: '통장 잔액(' + E.won(bank) + ')보다 많이 충전할 수 없어요.' });
    return O.refs.players.child(O.uid).transaction(function (p) {
      if (!p) return;
      p.stack = Math.max(0, floor(p.stack)) + amt;
      p.buyIn = Math.max(0, floor(p.buyIn)) + amt;
      return p;
    }).then(function (res) {
      if (!res || !res.committed) return { ok: false, msg: '충전하지 못했어요.' };
      return deductBank(amt).then(function () {
        return { ok: true, stack: floor((res.snapshot && res.snapshot.val() || {}).stack) };
      });
    }).catch(function (err) { reportError(err, 'addStack'); return { ok: false, msg: '충전하지 못했어요.' }; });
  };

  /* ================= 방장: 라운드 시작 / 대기실로 ================= */
  function participantsNow() {
    var now = serverNow(), list = [];
    var ps = O.players || {};
    var uids = Object.keys(ps).sort(function (a, b) {
      return (Number(ps[a].joinedAt) || 0) - (Number(ps[b].joinedAt) || 0);
    });
    for (var i = 0; i < uids.length; i++) {
      var p = ps[uids[i]];
      if (!p) continue;
      var fresh = p.online !== false && (!p.lastSeen || (now - Number(p.lastSeen) <= E.FRESH_MS));
      if (!fresh) continue;
      if (floor(p.stack) <= 0) continue;
      list.push({ uid: uids[i], name: p.name || '플레이어', stack: floor(p.stack) });
      if (list.length >= E.MAX_PLAYERS) break;
    }
    return list;
  }
  O.participantsNow = participantsNow;

  function pendingSettlement(round) {
    if (!round || round.phase !== 'ended' || !round.result) return [];
    var pend = [], ps = O.players || {};
    var list = round.result.entries || [];
    for (var i = 0; i < list.length; i++) {
      var u = list[i].uid;
      var p = ps[u];
      if (!p) continue;
      if (!(p.settledRounds && p.settledRounds[String(round.no)] != null)) pend.push(u);
    }
    return pend;
  }
  O.pendingSettlement = pendingSettlement;

  O.startRound = function () {
    if (!O.isHost || O.starting || !O.meta || !O.refs) return Promise.resolve({ ok: false, reason: 'not-host' });
    if (O.round && O.round.phase === 'playing') return Promise.resolve({ ok: false, reason: 'playing' });
    var parts = participantsNow();
    if (parts.length < 2) {
      return Promise.resolve({ ok: false, reason: 'players', message: '보유금이 있는 참가자가 2명 이상 있어야 시작할 수 있어요.' });
    }
    var plan = E.planRound(parts);
    if (plan.count < 2 || plan.startPot <= 0 || plan.baseBet <= 0) {
      return Promise.resolve({ ok: false, reason: 'players', message: '참가자 보유금이 부족해 시작할 수 없어요.' });
    }
    O.starting = true;
    var no = Math.max(Number(O.meta.roundNo) || 0, O.round ? Number(O.round.no) || 0 : 0) + 1;
    var secretMin = E.pickSecret(plan.startPot);
    var salt = E.randomHex(8);
    var code = O.code;
    return E.sha256Hex(E.commitMessage(code, no, secretMin, salt)).then(function (hash) {
      var rp = {};
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        rp[p.uid] = { name: p.name || '플레이어', stackBefore: floor(p.stack), entry: plan.entry[p.uid] };
      }
      O.secretByRound[no] = { secretMin: secretMin, salt: salt };
      return O.refs.secret.child(String(no)).set({ secretMin: secretMin, salt: salt }).catch(function () { })
        .then(function () {
          return O.refs.round.transaction(function (cur) {
            if (cur && cur.phase === 'playing') return;
            return {
              no: no, phase: 'playing', startAt: serverNow() + E.START_DELAY_MS,
              baseBet: plan.baseBet, startPot: plan.startPot, count: plan.count, ratePct: E.RATE_PCT,
              hash: hash, penaltyTotal: 0, drainTotal: 0, seq: 0,
              players: rp, presses: null, busts: null, result: null
            };
          });
        })
        .then(function () { return O.refs.meta.update({ status: 'playing', roundNo: no, updatedAt: serverNow() }); })
        .then(function () { O.starting = false; hostTick(); return { ok: true, no: no }; });
    }).catch(function (err) {
      O.starting = false;
      var kind = reportError(err, 'start');
      return { ok: false, reason: 'error', kind: kind };
    });
  };
  O.nextRound = function () { return O.startRound(); };

  O.returnToLobby = function () {
    if (!O.isHost || !O.code || !O.refs) return Promise.resolve();
    return O.refs.meta.update({ status: 'lobby', updatedAt: serverNow() }).catch(function () { })
      .then(function () { return O.refs.round.remove().catch(function () { }); });
  };

  /* ================= 부저 누름 (RTDB transaction, seq 순서) ================= */
  O.press = function () {
    if (!O.code || !O.uid || !O.round || O.round.phase !== 'playing' || !O.refs) return Promise.resolve({ ok: false, reason: 'not-playing' });
    var no = O.round.no, uid = O.uid;
    var me = O.players && O.players[uid];
    var name = (me && me.name) || myName();
    if (serverNow() < Number(O.round.startAt) - 80) return Promise.resolve({ ok: false, reason: 'too-early' });
    if (!O.round.players || !O.round.players[uid]) return Promise.resolve({ ok: false, reason: 'spectator' });
    return O.refs.round.transaction(function (cur) {
      if (!cur || cur.no !== no || cur.phase !== 'playing') return;
      if (!cur.players || !cur.players[uid]) return;
      if (cur.presses && cur.presses[uid]) return;
      if (cur.busts && cur.busts[uid]) return;
      var elapsed = Math.max(0, serverNow() - Number(cur.startAt));
      var seq = (Number(cur.seq) || 0) + 1;
      cur.seq = seq;
      cur.presses = cur.presses || {};
      cur.presses[uid] = { uid: uid, name: name, elapsedMs: elapsed, seq: seq, at: serverNow() };
      return cur;
    }).then(function (res) {
      return { ok: !!(res && res.committed) };
    }).catch(function (err) {
      var kind = reportError(err, 'press');
      return { ok: false, reason: 'error', kind: kind };
    });
  };

  /* ================= 방장 판정 ================= */
  function pressesArray(round) {
    var out = [];
    for (var k in (round.presses || {})) {
      var p = round.presses[k];
      if (p) out.push({ uid: p.uid || k, name: p.name, elapsedMs: p.elapsedMs, seq: p.seq });
    }
    return out;
  }
  function roundReplay(round, secretMin) {
    return E.replayRound({
      startPot: round.startPot, baseBet: round.baseBet, secretMin: secretMin,
      players: round.players, presses: pressesArray(round)
    });
  }
  function fetchSecret(no, cb) {
    if (O.secretByRound[no]) { if (cb) cb(O.secretByRound[no]); return; }
    if (O.secretFetching[no] || !O.refs) return;
    O.secretFetching[no] = true;
    O.refs.secret.child(String(no)).once('value').then(function (snap) {
      O.secretFetching[no] = false;
      var v = snap.val();
      if (v && v.secretMin != null) {
        O.secretByRound[no] = { secretMin: Number(v.secretMin), salt: v.salt };
        if (cb) cb(O.secretByRound[no]);
      }
    }).catch(function () { O.secretFetching[no] = false; });
  }

  function hostTick() {
    if (!O.isHost || O.leaving || !O.round || !O.meta || !O.refs) return;
    if (O.meta.hostUid !== O.uid) return;
    if (O.round.phase !== 'playing') return;
    if (O.hostBusy) { O.hostQueued = true; return; }
    var r = O.round;
    if (!r.players || Object.keys(r.players).length < 2) return;
    if (!O.secretByRound[r.no]) { fetchSecret(r.no, function () { hostTick(); }); return; }
    var sec = O.secretByRound[r.no];
    var rep = roundReplay(r, sec.secretMin);
    var curBustN = Object.keys(r.busts || {}).length;
    var repBustN = Object.keys(rep.busts || {}).length;
    var dirty = (Number(r.penaltyTotal) || 0) !== rep.penaltyTotal || curBustN !== repBustN;
    if (!rep.ended && !dirty) return;

    O.hostBusy = true;
    var usedSeq = Number(r.seq) || 0, usedNo = r.no;
    O.refs.round.transaction(function (cur) {
      if (!cur || cur.no !== usedNo || cur.phase !== 'playing') return;
      if ((Number(cur.seq) || 0) !== usedSeq) return;     // 그사이 새 누름 → 다시 판정
      if (rep.ended) {
        cur.phase = 'ended';
        cur.busts = null;
        cur.penaltyTotal = rep.penaltyTotal;
        cur.drainTotal = rep.drainTotal;
        cur.result = {
          roundNo: usedNo, baseBet: r.baseBet, startPot: r.startPot, count: r.count, ratePct: r.ratePct,
          secretMin: sec.secretMin, salt: sec.salt, hash: r.hash, nominalThresholdMs: rep.nominalThresholdMs,
          winnerUid: rep.winnerUid, winnerName: rep.winnerName, autoWin: rep.autoWin,
          winElapsedMs: rep.winElapsedMs, winPot: rep.winPot,
          penaltyTotal: rep.penaltyTotal, drainTotal: rep.drainTotal,
          entries: rep.entries, endedAt: serverNow()
        };
        return cur;
      }
      if ((Number(cur.penaltyTotal) || 0) === rep.penaltyTotal && Object.keys(cur.busts || {}).length === repBustN) return;
      cur.busts = Object.keys(rep.busts || {}).length ? rep.busts : null;
      cur.penaltyTotal = rep.penaltyTotal;
      return cur;
    }).then(function () {
      O.hostBusy = false;
      if (O.hostQueued) { O.hostQueued = false; hostTick(); }
    }).catch(function (err) {
      O.hostBusy = false;
      reportError(err, 'judge');
    });
  }

  /* ================= 정산: 본인 몫 delta 를 players/{uid}.stack 에 반영 (중복 방지) ================= */
  function findEntry(result, uid) {
    var list = (result && result.entries) || [];
    for (var i = 0; i < list.length; i++) if (list[i].uid === uid) return list[i];
    return null;
  }
  function settledLocalKey(uid) { return SETTLED_PREFIX + (uid || O.uid || ''); }
  function readLocalSettled() {
    try { var a = JSON.parse(localStorage.getItem(settledLocalKey()) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function hasLocalSettled(code, no) { return readLocalSettled().indexOf(String(code) + '#' + String(no)) >= 0; }
  function markLocalSettled(code, no) {
    var key = String(code) + '#' + String(no);
    var a = readLocalSettled().filter(function (x) { return x !== key; });
    a.push(key);
    if (a.length > 80) a = a.slice(-80);
    try { localStorage.setItem(settledLocalKey(), JSON.stringify(a)); } catch (e) { /* ignore */ }
  }
  O.hasLocalSettled = hasLocalSettled;

  function applyDeltaTx(no, delta) {
    if (!O.db || !O.code || !O.uid) return Promise.resolve({ applied: false });
    var key = String(no), d = Math.round(Number(delta) || 0);
    return db().ref(roomPath(O.code, 'players/' + O.uid)).transaction(function (p) {
      if (!p) return;
      p.settledRounds = p.settledRounds || {};
      if (p.settledRounds[key] != null) return;       // 이미 정산된 라운드 → 중단
      p.stack = Math.max(0, floor(p.stack) + d);
      p.settledRounds[key] = d;
      return p;
    }).then(function (res) {
      var applied = !!(res && res.committed);
      if (applied) {
        markLocalSettled(O.code, no);
        var st = res.snapshot && res.snapshot.val ? floor((res.snapshot.val() || {}).stack) : null;
        try { if (O.onSettled) O.onSettled({ roundNo: Number(no), delta: d, stack: st }); } catch (e) { /* ignore */ }
      }
      return { applied: applied, delta: d };
    }).catch(function (err) { reportError(err, 'settle'); return { applied: false, delta: d }; });
  }

  function applySettlement(result, no) {
    if (!O.uid || !result || !O.code) return Promise.resolve({ applied: false });
    var en = findEntry(result, O.uid);
    if (!en) return Promise.resolve({ applied: false, spectator: true });
    if (hasLocalSettled(O.code, no)) return Promise.resolve({ applied: false, already: true, delta: en.delta });
    return applyDeltaTx(no, en.delta);
  }
  O.applySettlement = applySettlement;

  function maybeAutoSettle() {
    var r = O.round;
    if (!r || r.phase !== 'ended' || !r.result || !O.code) return;
    var lk = O.code + '#' + String(r.no);
    if (hasLocalSettled(O.code, r.no)) return;
    if (O._settleTried === lk) return;
    var en = findEntry(r.result, O.uid);
    if (!en) return;
    if (O.players && O.players[O.uid] && O.players[O.uid].settledRounds && O.players[O.uid].settledRounds[String(r.no)] != null) {
      markLocalSettled(O.code, r.no);
      return;
    }
    O._settleTried = lk;
    applySettlement(r.result, r.no);
  }

  /* ================= 유틸 ================= */
  O.snapshotNow = function () { return serverNow(); };
  O.isReady = function () { return !!(O.code && O.meta !== null); };
  O.getCode = function () { return O.code; };
  O.getUid = function () { return O.uid; };
  O._setTestDb = function (d) { O.testDb = d || null; O.db = d || O.db; };
  O._state = O;

  O.init = function () {
    /* 앱 시작 시: 갑자기 닫힌 방에 남은 보유금이 있으면 되돌린다 (로그인 복원 뒤) */
    setTimeout(function () { O.recoverPending(); }, 1500);
    root.addEventListener('pagehide', O.markPending);
  };

  root.BuzzerOnline = O;
})(typeof window !== 'undefined' ? window : globalThis);
