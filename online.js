/* 온라인 방 + Firebase 계정 — 방장 권한 방식(host-authoritative) 실시간 대전
 *  · holdem_users/{uid}            : 닉네임, 칩 잔액, 전적
 *  · holdem_rooms/{roomId}         : 방 정보 + 공개 게임 상태(좌석/보드/팟/턴/로그)
 *  · holdem_rooms/{roomId}/hands/{uid} : 각자 비공개 홀카드 (본인만 읽기)
 */
(function () {
  'use strict';
  var H = window.Holdem;
  var App = null;                       // app.js 의 DOMContentLoaded 초기화 뒤에 연결된다
  var $ = function (id) { return document.getElementById(id); };
  function money(n) { return (App || window.HoldemApp).money(n); }
  function sleep(ms) { return (App || window.HoldemApp).sleep(ms); }

  /* ---- 기존 앱(용돈 플래너·공부 플래너)과 같은 Firebase 프로젝트 ---- */
  var CONFIG = {
    apiKey: 'AIzaSyDBDWeDGqlFmGuOkOkpeRsq7orHPSMKeaE',
    authDomain: 'allowance-planner.firebaseapp.com',
    projectId: 'allowance-planner',
    storageBucket: 'allowance-planner.firebasestorage.app',
    messagingSenderId: '366450620967',
    appId: '1:366450620967:web:176aa3f39e0227af626c02'
  };
  var ID_DOMAIN = 'allowance.app';
  var MOCK = /[?&]mock=1/.test(location.search);
  var TURN_LIMIT_MS = 30000;        // 내 턴 제한 (연결 중)
  var AWAY_LIMIT_MS = 60000;        // 연결이 끊긴 사람의 복귀 대기 1분
  var AWAY_STALE_MS = 22000;        // 하트비트가 이 시간보다 오래되면 '자리 비움'으로 본다

  var RULES_TEXT = "match /holdem_users/{uid} {\n" +
    "  allow read, write: if request.auth != null && request.auth.uid == uid;\n" +
    "}\n" +
    "match /holdem_rooms/{roomId} {\n" +
    "  allow read: if request.auth != null;\n" +
    "  allow create: if request.auth != null;\n" +
    "  allow update, delete: if request.auth != null;\n" +
    "  match /hands/{uid} {\n" +
    "    allow read: if request.auth != null && request.auth.uid == uid;\n" +
    "    allow write: if request.auth != null;\n" +
    "  }\n" +
    "}";

  var O = {
    sdk: 'idle', fbFailed: false, auth: null, db: null, user: null, profile: null, profileUnsub: null,
    backend: null, uid: null,
    roomId: null, room: null, isHost: false, myRoomSeat: -1, mySeat: -1, order: null,
    unsubRoom: null, unsubHand: null, myCards: null, myCardsHand: -1,
    phase: 'none',            // none | lobby | waiting | playing
    error: '', rulesNeeded: false, busy: false,
    engine: null, loopToken: 0, waitingSeat: null, lastPending: '', turnTimer: null, turnDeadline: null,
    presenceTimer: null,
    authMode: 'login', authErr: '', authBusy: false,
    sentHand: -1,
    autoNext: null,
    lobby: null,              // 대시보드: 대기 중인 공개 방 목록
    lobbyState: 'idle',       // idle | loading | ready | error
    lobbyUnsub: null,
    resultTimer: null
  };

  /* ================= Firebase 로딩 / 인증 ================= */
  var FB = { loading: null, failed: false };
  function loadFirebase() {
    if (window.firebase && window.firebase.auth && window.firebase.firestore) return Promise.resolve(true);
    if (FB.loading) return FB.loading;
    FB.loading = new Promise(function (resolve) {
      var urls = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'];
      var i = 0;
      (function next() {
        if (i >= urls.length) { resolve(true); return; }
        var s = document.createElement('script');
        s.src = 'https://www.gstatic.com/firebasejs/10.14.1/' + urls[i++];
        s.async = false;
        s.onload = next;
        s.onerror = function () { resolve(false); };
        document.head.appendChild(s);
      })();
    });
    return FB.loading;
  }

  function initFirebase() {
    if (MOCK) { initMock(); return; }
    if (O.sdk === 'loading') return;
    O.sdk = 'loading';
    loadFirebase().then(function (ok) {
      if (!ok) { O.sdk = 'failed'; FB.failed = true; paintAccount(); paintOnline(); return; }
      try {
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(CONFIG);
        O.auth = firebase.auth();
        O.db = firebase.firestore();
        try { O.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) { /* ignore */ }
        O.sdk = 'ready';
        O.auth.onAuthStateChanged(function (u) { onUser(u); });
      } catch (e) {
        O.sdk = 'failed'; FB.failed = true;
        paintAccount(); paintOnline();
      }
    });
  }

  function initMock() {
    O.sdk = 'ready';
    O.auth = { currentUser: null };
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('holdem_mock_user') || 'null'); } catch (e) { /* ignore */ }
    O.backend = new HttpBackend('/__mock');
    setTimeout(function () { onUser(saved || { uid: 'mock-' + Math.random().toString(36).slice(2, 8), email: 'practice@allowance.app', mock: true }); }, 30);
  }

  function nickFromEmail(email) {
    var e = String(email || '').toLowerCase();
    return e.indexOf('@') > 0 ? e.split('@')[0] : e;
  }

  function onUser(u) {
    O.user = u || null;
    if (O.profileUnsub) { try { O.profileUnsub(); } catch (e) { /* ignore */ } O.profileUnsub = null; }
    if (!u) {
      O.profile = null; O.uid = null;
      stopLobbyWatch();
      O.lobby = null; O.lobbyState = 'idle';
      paintAccount(); paintOnline();
      return;
    }
    O.uid = u.uid;
    if (!O.backend) O.backend = new FirestoreBackend();
    var nickname = nickFromEmail(u.email);
    O.profile = { nickname: nickname, chips: 10000, handsPlayed: 0, handsWon: 0, refills: 0 };
    if (MOCK || O.db) startLobbyWatch();
    if (O.pendingJoin) {
      var wanted = O.pendingJoin;
      O.pendingJoin = null;
      setTimeout(function () { if (O.user) joinByCode(wanted); }, 700);
    }
    var ref = O.db ? O.db.collection('holdem_users').doc(u.uid) : null;
    if (!ref) { paintAccount(); paintOnline(); return; }
    ref.get().then(function (snap) {
      if (snap && snap.exists) {
        O.profile = Object.assign(O.profile, snap.data() || {});
        if (!O.profile.nickname) O.profile.nickname = nickname;
      } else {
        return ref.set(O.profile, { merge: true }).catch(function (err) { handleErr(err, '계정 정보 저장'); });
      }
      paintAccount(); paintOnline();
    }).catch(function (err) {
      handleErr(err, '계정 정보');
      paintAccount(); paintOnline();
    });
    try {
      O.profileUnsub = ref.onSnapshot(function (snap) {
        if (!snap || !snap.exists) return;
        O.profile = Object.assign({ nickname: nickname, chips: 10000 }, snap.data() || {});
        paintAccount();
      }, function () { /* 권한 없음 → 로컬 값 유지 */ });
    } catch (e) { /* ignore */ }
    if (O.phase === 'none') paintOnline();
  }

  function authEmail(raw) {
    var v = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!v) return '';
    return v.indexOf('@') >= 0 ? v : v + '@' + ID_DOMAIN;
  }
  function authErrText(err) {
    var code = String((err && err.code) || '');
    if (code === 'auth/email-already-in-use') return '이미 쓰고 있는 아이디예요. 로그인으로 바꿔 주세요.';
    if (code === 'auth/invalid-email') return '아이디에 쓸 수 없는 글자가 있어요. 영문·숫자로 해주세요.';
    if (code === 'auth/weak-password') return '비밀번호는 6자 이상으로 해주세요.';
    if (code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') return '아이디 또는 비밀번호가 맞지 않아요.';
    if (code === 'auth/too-many-requests') return '시도가 너무 많았어요. 잠깐 뒤에 다시 해주세요.';
    if (code === 'auth/network-request-failed') return '인터넷 연결을 확인해 주세요.';
    if (code === 'auth/operation-not-allowed') return '지금은 아이디 로그인을 쓸 수 없어요.';
    return '잠깐 문제가 생겼어요. 다시 해주세요.';
  }
  function permDenied(err) {
    return /permission-denied|insufficient/i.test(String((err && (err.code || err.message)) || err || ''));
  }
  function handleErr(err, what) {
    var code = String((err && (err.code || err.message)) || err || '');
    if (permDenied(err)) {
      O.rulesNeeded = true;
      O.error = 'Firestore 권한이 없어요. 콘솔에서 규칙을 게시하면 ' + (what || '온라인 기능') + '이(가) 동작해요.';
    } else if (/unavailable|network|failed/i.test(code)) {
      O.error = '서버에 연결하지 못했어요. 인터넷을 확인해 주세요.';
    } else if (/NOT_FOUND/.test(code)) {
      O.error = '그 방을 찾을 수 없어요. 코드를 확인해 주세요.';
    } else if (/FULL/.test(code)) {
      O.error = '방이 가득 찼어요.';
    } else if (/MID_GAME/.test(code)) {
      O.error = '지금 게임이 진행 중인 방이에요. 핸드가 끝나고 다시 들어와 주세요.';
    } else if (/NOT_LOGGED_IN/.test(code)) {
      O.error = '로그인이 필요해요.';
    } else {
      O.error = (what ? what + '에 실패했어요. ' : '문제가 생겼어요. ') + '잠시 뒤에 다시 해주세요.';
    }
    paintOnline(); paintAccount();
  }

  /* ================= 백엔드 (Firestore / 테스트용 HTTP 모의) ================= */
  function FirestoreBackend() { }
  FirestoreBackend.prototype.ref = function (path) { return O.db.doc(path); };
  FirestoreBackend.prototype.get = function (path) {
    return this.ref(path).get().then(function (s) { return s.exists ? s.data() : null; });
  };
  FirestoreBackend.prototype.set = function (path, data) { return this.ref(path).set(data); };
  FirestoreBackend.prototype.merge = function (path, data) { return this.ref(path).set(data, { merge: true }); };
  FirestoreBackend.prototype.update = function (path, data) { return this.ref(path).update(data); };
  FirestoreBackend.prototype.watch = function (path, cb, err) {
    return this.ref(path).onSnapshot(function (s) { cb(s.exists ? s.data() : null); }, err);
  };
  FirestoreBackend.prototype.join = function (path, seat) {
    var db = O.db;
    return db.runTransaction(function (tx) {
      var ref = db.doc(path);
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) throw new Error('NOT_FOUND');
        var data = snap.data() || {};
        var seats = data.seats || [];
        if (seats.some(function (s) { return s.uid === seat.uid; })) return data;
        if (data.status === 'playing') throw new Error('MID_GAME');
        if (seats.length >= (data.maxPlayers || 8)) throw new Error('FULL');
        var used = seats.map(function (s) { return s.seat; });
        var free = 0;
        while (used.indexOf(free) >= 0) free++;
        var next = seats.concat([Object.assign({}, seat, { seat: free })]);
        tx.update(ref, { seats: next, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        data.seats = next;
        return data;
      });
    });
  };
  FirestoreBackend.prototype.leave = function (path, uid) {
    var db = O.db;
    return db.runTransaction(function (tx) {
      var ref = db.doc(path);
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) return null;
        var data = snap.data() || {};
        var seats = (data.seats || []).filter(function (s) { return s.uid !== uid; });
        var patch = { seats: seats, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
        var humans = seats.filter(function (s) { return !s.isBot; });
        if (data.hostUid === uid && humans.length) { patch.hostUid = humans[0].uid; patch.hostName = humans[0].name; }
        if (!humans.length) { patch.status = 'ended'; }
        tx.update(ref, patch);
        data.seats = seats;
        return data;
      });
    });
  };
  /* 대기 중인 방 목록 (대시보드 로비) — 규칙상 로그인 사용자면 훑어볼 수 있는 공개 정보만 읽는다 */
  FirestoreBackend.prototype.list = function (coll, field, value, cb, err) {
    if (!O.db) { if (err) err(new Error('no-db')); return function () { }; }
    var unsub = O.db.collection(coll).where(field, '==', value).limit(30).onSnapshot(function (snap) {
      var out = [];
      snap.forEach(function (d) {
        var o = d.data() || {};
        o.id = d.id;
        if (!o.code) o.code = d.id;
        out.push(o);
      });
      cb(out);
    }, function (e) { if (err) err(e); });
    return function () { try { unsub(); } catch (e) { /* ignore */ } };
  };

  function HttpBackend(base) { this.base = base; this.timers = {}; this.versions = {}; }
  HttpBackend.prototype._fetch = function (url, opts) {
    return fetch(this.base + url, Object.assign({ headers: { 'Content-Type': 'application/json', 'X-Uid': O.uid || '' } }, opts || {}))
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  };
  HttpBackend.prototype.get = function (path) { return this._fetch('/get?path=' + encodeURIComponent(path)).then(function (j) { return j.data; }); };
  HttpBackend.prototype.set = function (path, data) { return this._fetch('/set', { method: 'POST', body: JSON.stringify({ path: path, data: data }) }); };
  HttpBackend.prototype.merge = function (path, data) { return this._fetch('/merge', { method: 'POST', body: JSON.stringify({ path: path, data: data }) }); };
  HttpBackend.prototype.update = function (path, data) { return this._fetch('/update', { method: 'POST', body: JSON.stringify({ path: path, data: data }) }); };
  HttpBackend.prototype.watch = function (path, cb, err) {
    var self = this, key = path + '|' + Math.random();
    var v = -1, stop = false;
    function loop() {
      if (stop) return;
      self._fetch('/doc?path=' + encodeURIComponent(path) + '&v=' + v + '&uid=' + encodeURIComponent(O.uid || ''))
        .then(function (j) {
          if (j.v !== v) { v = j.v; cb(j.data); }
          if (!stop) setTimeout(loop, 120);
        }).catch(function (e) { if (err) err(e); if (!stop) setTimeout(loop, 800); });
    }
    loop();
    self.timers[key] = true;
    return function () { stop = true; };
  };
  HttpBackend.prototype.join = function (path, seat) {
    return this._fetch('/join', { method: 'POST', body: JSON.stringify({ path: path, seat: seat }) }).then(function (j) { return j.data; });
  };
  HttpBackend.prototype.leave = function (path, uid) {
    return this._fetch('/leave', { method: 'POST', body: JSON.stringify({ path: path, uid: uid }) }).then(function (j) { return j.data; });
  };
  HttpBackend.prototype.list = function (coll, field, value, cb, err) {
    var self = this, stop = false, sig = '', reported = false;
    function loop() {
      if (stop) return;
      self._fetch('/list?coll=' + encodeURIComponent(coll) + '&field=' + encodeURIComponent(field) + '&value=' + encodeURIComponent(value))
        .then(function (j) {
          var data = j.data || [];
          sig = JSON.stringify(data.map(function (d) { return (d.code || d.id) + ':' + (d.seats || []).length + ':' + d.status; }));
          cb(data);
        }).catch(function (e) {
          if (!reported && err) { reported = true; err(e); }
        }).then(function () { if (!stop) setTimeout(loop, 2500); });
    }
    loop();
    return function () { stop = true; };
  };

  /* ================= 유틸 ================= */
  function genCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < 6; i++) out += abc[Math.floor(Math.random() * abc.length)];
    return out;
  }
  function parseCard(id) {
    var r = '23456789TJQKA'.indexOf(String(id)[0]) + 2;
    return { r: r, s: String(id)[1] };
  }
  function nick() {
    var n = (O.profile && O.profile.nickname) || (O.user ? nickFromEmail(O.user.email) : '나');
    return String(n || '').replace(/[<>]/g, '');
  }
  function roomPath() { return 'holdem_rooms/' + O.roomId; }
  function roomCode() { return O.room && O.room.code ? O.room.code : O.roomId; }
  function toast(m) { App.toast(m); }
  function copyText(txt, okMsg) {
    var done = function () { toast(okMsg || '복사했어요'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else fallbackCopy(txt, done);
  }
  function fallbackCopy(txt, done) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사하지 못했어요'); }
    document.body.removeChild(ta);
  }
  function inviteLink() {
    return location.origin + location.pathname + '?room=' + roomCode();
  }
  function copyInvite() {
    var url = location.origin + location.pathname + (O.room ? '?room=' + roomCode() : '');
    copyText(url, '초대 주소를 복사했어요');
  }

  /* ================= 대시보드 로비: 대기 중인 방 목록 ================= */
  function startLobbyWatch() {
    stopLobbyWatch();
    if (!O.user || !O.backend) return;
    O.lobbyState = 'loading';
    var reported = false;
    try {
      O.lobbyUnsub = O.backend.list('holdem_rooms', 'status', 'waiting', function (rooms) {
        O.lobby = rooms || [];
        O.lobbyState = 'ready';
        if (App && App.paintHome) App.paintHome();
      }, function (e) {
        if (permDenied(e)) O.rulesNeeded = true;
        if (!reported) { reported = true; O.lobbyState = 'error'; if (App && App.paintHome) App.paintHome(); }
      });
    } catch (e) {
      O.lobbyState = 'error';
    }
    if (App && App.paintHome) App.paintHome();
  }
  function stopLobbyWatch() {
    if (O.lobbyUnsub) { try { O.lobbyUnsub(); } catch (e) { /* ignore */ } O.lobbyUnsub = null; }
  }

  /* 홈 대시보드에서 로비 시트 열기 (create | join | undefined) */
  function openLobby(tab) {
    initFirebase();
    App.setModeUI('online');
    if (O.phase === 'playing' && O.room) {
      App.closeModal('onlineModal');
      updateRoomBar();
      return;
    }
    O.phase = O.room ? O.phase : 'lobby';
    paintOnline();
    App.openModal('onlineModal');
    setTimeout(function () {
      var el = tab === 'join' ? $('joinCode') : tab === 'create' ? $('roomName') : null;
      if (el) { try { el.focus(); el.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } }
    }, 80);
  }

  function joinByCode(code) {
    var c = String(code == null ? '' : code).trim().toUpperCase();
    if (!c) { toast('방 코드를 넣어 주세요'); return; }
    if (c.length !== 6) { toast('방 코드는 6자리예요'); return; }
    initFirebase();
    if (!O.user) {
      O.pendingJoin = c;
      openAccount();
      toast('로그인하면 ' + c + ' 방으로 들어갈게요');
      return;
    }
    joinRoom(c);
  }

  function refill() {
    if (!O.user || !O.profile) { openAccount(); return; }
    if ((O.profile.chips || 0) > 0) { openAccount(); return; }
    saveProfile({ chips: 1000, refills: (O.profile.refills || 0) + 1 });
    toast('무료 칩 1,000을 받았어요');
    if (App && App.paintHome) App.paintHome();
  }

  /* ================= 방 만들기 / 입장 / 나가기 ================= */
  function requireLogin() {
    if (!O.user) { O.error = '온라인은 로그인이 필요해요.'; paintOnline(); return false; }
    if (!O.db && !MOCK) { O.error = FB.failed ? '로그인 기능을 불러오지 못했어요. 인터넷을 확인해 주세요.' : '잠시만 기다려 주세요…'; paintOnline(); initFirebase(); return false; }
    return true;
  }

  function createRoom() {
    if (!requireLogin()) return;
    var nameEl = $('roomName');
    var name = (nameEl && nameEl.value.trim()) || (nick() + '의 방');
    var maxPlayers = O.newRoomCount || 8;
    var sb = O.newRoomSb || 10;
    var stack = 2000;
    if ((O.profile.chips || 0) <= 0) { O.error = '가진 칩이 없어요. 계정에서 무료 칩을 먼저 받아 주세요.'; paintOnline(); return; }
    var myChips = Math.min(O.profile.chips || stack, stack);
    var code = genCode();
    O.roomId = code;
    var doc = {
      code: code, name: name, hostUid: O.uid, hostName: nick(),
      maxPlayers: maxPlayers, sb: sb, bb: sb * 2, stack: stack,
      status: 'waiting', seats: [{ seat: 0, uid: O.uid, name: nick(), chips: myChips, isBot: false }],
      game: null, createdAt: Date.now(), updatedAt: Date.now()
    };
    O.busy = true; O.error = ''; paintOnline();
    (async function () {
      for (var attempt = 0; attempt < 4; attempt++) {
        try {
          var exists = await O.backend.get(roomPath());
          if (exists) {
            code = genCode();
            O.roomId = code;
            doc.code = code;
            continue;
          }
        } catch (e) { /* 조회 실패 시 그대로 시도 */ }
        await O.backend.set(roomPath(), doc);
        return code;
      }
      throw new Error('CODE_COLLISION');
    })().then(function () {
      O.busy = false; O.isHost = true; O.myRoomSeat = 0; O.phase = 'waiting';
      subscribeRoom();
      try { history.replaceState(null, '', location.pathname + '?room=' + code); } catch (e) { /* ignore */ }
      paintOnline();
    }).catch(function (err) { O.busy = false; O.roomId = null; handleErr(err, '방 만들기'); });
  }

  function joinRoom(codeArg) {
    if (!requireLogin()) return;
    var el = $('joinCode');
    var code = String(codeArg || (el && el.value) || '').trim().toUpperCase();
    if (code.length !== 6) { O.error = '방 코드는 6자리예요.'; paintOnline(); return; }
    if ((O.profile && O.profile.chips || 0) <= 0) { O.error = '가진 칩이 없어요. 계정에서 무료 칩을 먼저 받아 주세요.'; paintOnline(); return; }
    O.busy = true; O.error = ''; paintOnline();
    O.roomId = code;
    O.backend.join(roomPath(), { uid: O.uid, name: nick(), chips: Math.min(O.profile.chips || 2000, 2000), isBot: false })
      .then(function (room) {
        O.busy = false; O.room = room; O.phase = room && room.status === 'playing' ? 'playing' : 'waiting';
        O.isHost = !!(room && room.hostUid === O.uid);
        var mine = (room.seats || []).filter(function (s) { return s.uid === O.uid; })[0];
        O.myRoomSeat = mine ? mine.seat : -1;
        subscribeRoom();
        try { history.replaceState(null, '', location.pathname + '?room=' + code); } catch (e) { /* ignore */ }
        paintOnline();
        App.openModal('onlineModal');
      }).catch(function (err) { O.busy = false; O.roomId = null; handleErr(err, '방 입장'); });
  }

  function subscribeRoom() {
    if (O.unsubRoom) { try { O.unsubRoom(); } catch (e) { /* ignore */ } }
    O.unsubRoom = O.backend.watch(roomPath(), onRoom, function (err) { handleErr(err, '방 상태'); });
    startPresence();
    if (O.user) {
      if (O.unsubHand) { try { O.unsubHand(); } catch (e) { /* ignore */ } }
      O.unsubHand = O.backend.watch(roomPath() + '/hands/' + O.uid, function (h) {
        if (!h) return;
        O.myCards = h.cards || [];
        O.myCardsHand = h.handNo;
        if (O.phase === 'playing' && !O.isHost) renderGuest();
      }, function (err) {
        if (permDenied(err)) { O.rulesNeeded = true; paintOnline(); }
      });
    }
  }

  function leaveRoom(silent) {
    var id = O.roomId;
    var uid = O.uid;
    // 진행 중인 판은 나가기 전에 이번 판 손익을 내 보유 칩에 정산
    if (App && App.settleLeave) App.settleLeave();
    if (O.autoNext) { clearTimeout(O.autoNext); O.autoNext = null; }
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    O.turnDeadline = null;
    stopPresence();
    O.loopToken++;
    if (O.unsubRoom) { try { O.unsubRoom(); } catch (e) { /* ignore */ } O.unsubRoom = null; }
    if (O.unsubHand) { try { O.unsubHand(); } catch (e) { /* ignore */ } O.unsubHand = null; }
    O.room = null; O.roomId = null; O.phase = 'none'; O.isHost = false; O.myRoomSeat = -1; O.mySeat = -1;
    O.engine = null; O.myCards = null; O.error = '';
    $('roomBar').hidden = true;
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    if (id && uid && O.backend && !silent) {
      O.backend.leave('holdem_rooms/' + id, uid).catch(function () { /* ignore */ });
    }
    App.setActionHandler(null);
    App.setNextHandHandler(null);
    App.setOnlineRefill(null);
    if (!silent) {
      App.setModeUI('single');
      if (!App.S.table || App.S.table.phase === 'idle') App.openSettings('게임 설정');
    }
    paintOnline();
  }

  function onRoom(room) {
    if (!room) {
      if (O.roomId) { toast('방이 닫혔어요'); leaveRoom(true); }
      return;
    }
    O.room = room;
    O.isHost = room.hostUid === O.uid;
    if (room.status === 'playing' && window.HoldemApp) window.HoldemApp.closeHome();
    var mine = (room.seats || []).filter(function (s) { return s.uid === O.uid; })[0];
    if (mine) O.myRoomSeat = mine.seat;
    if (room.status === 'ended') { toast('방장이 방을 닫았어요'); leaveRoom(true); return; }

    if (room.status === 'waiting') {
      O.phase = 'waiting';
      $('roomBar').hidden = true;
      paintOnline();
      return;
    }
    // playing
    O.phase = 'playing';
    updateRoomBar();
    var om = $('onlineModal');
    if (om && !om.hidden) App.closeModal('onlineModal');
    if (O.isHost) {
      // 나간 참가자(left) 자리는 즉시 폴드 → 그 사람 차례면 바로 다음 차례로 넘어간다
      if (O.engine && room.seats) {
        var alive = room.seats.map(function (x) { return x.uid; });
        var gone = [];
        O.engine.seats.forEach(function (x) {
          if (x.uid && alive.indexOf(x.uid) < 0 && !x.left) { x.left = true; gone.push(x.i); }
        });
        if (gone.length) { handleLeftSeats(gone); return; }
      }
      var pa = room.game && room.game.pendingAction;
      if (pa) handlePending(pa);
      paintOnline();
      return;
    }
    renderGuest();
    paintOnline();
  }

  /* ================= 방장: 게임 진행 ================= */
  function myRoomSeatObj() {
    return (O.room.seats || []).filter(function (s) { return s.uid === O.uid; })[0] || null;
  }

  function startGame() {
    if (!O.isHost || !O.room) return;
    var seats = (O.room.seats || []).slice().sort(function (a, b) { return a.seat - b.seat; });
    if (seats.length < 2) { O.error = '2명 이상이어야 시작할 수 있어요. AI를 추가해 보세요.'; paintOnline(); return; }
    O.order = seats.map(function (s) { return s.seat; });
    var defs = seats.map(function (s) {
      return { name: s.name, isBot: !!s.isBot, uid: s.uid || null, chips: s.chips || O.room.stack };
    });
    O.engine = H.createTableFromSeats(defs, { sb: O.room.sb, bb: O.room.bb });
    O.engine.button = defs.length - 1;
    O.mySeat = O.order.indexOf(O.myRoomSeat);
    App.setMySeat(O.mySeat);
    App.setTable(O.engine);
    App.setActionHandler(hostLocalAction);
    App.setNextHandHandler(startNextHand);
    App.setOnlineRefill(function () {
      if (!O.profile) return;
      var next = (App.walletAdd ? App.walletAdd(1000) : 0);
      saveProfile({ refills: (O.profile.refills || 0) + 1 });
      O.engine.seats[O.mySeat].chips = Math.min(next > 0 ? next : 1000, O.room.stack);
      renderHost(); writePublic();
      toast('무료 칩 1,000을 받았어요. 다음 핸드부터 적용돼요.');
    });
    $('roomBar').hidden = false;
    updateRoomBar();
    App.setModeUI('online');
    App.closeModal('onlineModal');
    App.closeHome();
    hostNewHand();
  }

  function hostNewHand() {
    var st = O.engine;
    if (!st) return;
    if (O.autoNext) { clearTimeout(O.autoNext); O.autoNext = null; }
    // 칩이 0인 좌석은 리바이
    st.seats.forEach(function (s, i) {
      if (s.chips <= 0) { s.chips = O.room.stack; s.rebought = true; }
    });
    H.newHand(st);
    O.sentHand = -1;
    renderHost();
    writeHands();
    writePublic();
    hostLoop();
  }

  function startNextHand() {
    if (!O.isHost) { toast('방장이 다음 핸드를 시작해요'); return; }
    App.hideResult();
    hostNewHand();
  }

  function renderHost() { App.render(); }

  function writeHands() {
    var st = O.engine;
    st.seats.forEach(function (s, i) {
      if (!s.uid) return;
      O.backend.set(roomPath() + '/hands/' + s.uid, {
        cards: s.cards.map(function (c) { return H.cardId(c); }),
        handNo: st.handNo, seat: i, updatedAt: Date.now()
      }).catch(function (err) { handleErr(err, '카드 배분'); });
    });
  }

  function publicState() {
    var st = O.engine;
    if (!st) return null;
    return {
      handNo: st.handNo,
      phase: st.phase,
      button: st.button,
      community: st.community.map(function (c) { return H.cardId(c); }),
      pot: H.potOf(st),
      currentBet: st.currentBet,
      lastRaiseSize: st.lastRaiseSize,
      turnSeat: st.toAct,
      turnId: st.handNo + '|' + st.phase + '|' + st.currentBet + '|' + st.toAct,
      turnLimit: st.turnLimit || Math.round(TURN_LIMIT_MS / 1000),
      turnDeadline: st.toAct !== null ? O.turnDeadline : null,
      stats: (window.HoldemApp && window.HoldemApp.getStats) ? window.HoldemApp.getStats() : [],
      seats: st.seats.map(function (s, i) {
        return {
          seat: i, name: s.name, chips: s.chips, bet: s.bet, totalBet: s.totalBet,
          folded: s.folded, allIn: s.allIn, lastAction: s.lastAction, mayRaise: s.mayRaise,
          revealed: s.revealed, winAmount: s.winAmount, left: !!s.left,
          handName: s.handName || null,
          cards: s.revealed ? s.cards.map(function (c) { return H.cardId(c); }) : null
        };
      }),
      result: st.results || null,
      pendingAction: null,
      updatedAt: Date.now()
    };
  }

  function writePublic() {
    if (!O.roomId || !O.engine) return Promise.resolve();
    var g = publicState();
    var patch = { status: 'playing', order: O.order, updatedAt: Date.now() };
    Object.keys(g).forEach(function (k) {
      if (k === 'pendingAction') return;          // 참가자가 쓰는 필드는 건드리지 않는다
      patch['game.' + k] = g[k];
    });
    return O.backend.update(roomPath(), patch).catch(function (err) { handleErr(err, '게임 상태 저장'); });
  }

  function applySeatAction(seatIndex, action) {
    var st = O.engine;
    if (!st || st.toAct !== seatIndex) return false;
    try {
      H.applyAction(st, seatIndex, action);
      return true;
    } catch (e) {
      var la = H.legal(st, seatIndex);
      try { H.applyAction(st, seatIndex, la.canCheck ? { type: 'check' } : { type: 'fold' }); } catch (e2) { return false; }
      return true;
    }
  }

  function hostLocalAction(action) {
    if (!O.isHost || !O.engine) return;
    if (O.engine.toAct !== O.mySeat) return;
    if (!applySeatAction(O.mySeat, action)) return;
    clearTurnDeadline();
    renderHost();
    writePublic();
    hostLoop();
  }

  function handlePending(pa) {
    if (!O.isHost || !O.engine) return;
    var key = pa.handNo + '|' + pa.seat + '|' + pa.at;
    if (key === O.lastPending) return;
    var turnId = O.engine.handNo + '|' + O.engine.phase + '|' + O.engine.currentBet + '|' + O.engine.toAct;
    var seatObj = O.engine.seats[pa.seat];
    var valid = O.engine.handNo === pa.handNo && O.engine.toAct === pa.seat && seatObj &&
      seatObj.uid === pa.uid && (!pa.turnId || pa.turnId === turnId);
    if (!valid) {
      // 지난 턴의 늦은 액션 → 버린다
      O.lastPending = key;
      O.backend.update(roomPath(), { 'game.pendingAction': null }).catch(function () { /* ignore */ });
      return;
    }
    O.lastPending = key;
    O.waitingSeat = null;
    clearTurnDeadline();
    O.backend.update(roomPath(), { 'game.pendingAction': null }).catch(function () { /* ignore */ });
    if (applySeatAction(pa.seat, { type: pa.type, to: pa.to })) {
      renderHost();
      writePublic();
      hostLoop();
    }
  }

  // 그 사람이 지금 연결 중인지(하트비트가 살아 있는지)에 따라 제한시간 결정
  function turnLimitFor(seat) {
    var st = O.engine;
    var s = st && st.seats[seat];
    if (!s || !s.uid) return TURN_LIMIT_MS;
    var presence = (O.room && O.room.presence) || {};
    var seen = Number(presence[s.uid] || 0);
    if (!seen) return TURN_LIMIT_MS;
    return (Date.now() - seen > AWAY_STALE_MS) ? AWAY_LIMIT_MS : TURN_LIMIT_MS;
  }

  function armTurnTimeout() {
    if (O.turnTimer) clearTimeout(O.turnTimer);
    if (!O.engine || O.engine.toAct === null) return;
    var seat = O.engine.toAct;
    var limit = turnLimitFor(seat);
    var armedAt = Date.now();
    O.engine.turnLimit = Math.round(limit / 1000);
    O.turnDeadline = armedAt + limit;
    O.engine.turnDeadline = O.turnDeadline;
    writePublic();
    O.turnTimer = setTimeout(function () {
      if (!O.engine || O.engine.toAct !== seat) return;
      // 시트를 보고 있는 중(모달·홈)이면 조금 더 기다린다
      if (document.querySelector('.modal:not([hidden])') || (window.HoldemApp && !document.getElementById('home').hidden)) { armTurnTimeout(); return; }
      // 30초를 기다리는 사이 하트비트가 끊겼다면 '복귀 대기 60초'로 연장
      if (limit < AWAY_LIMIT_MS && turnLimitFor(seat) >= AWAY_LIMIT_MS && (Date.now() - armedAt) < AWAY_LIMIT_MS - 1500) {
        armTurnTimeout();
        return;
      }
      var away = limit >= AWAY_LIMIT_MS;
      var la = H.legal(O.engine, seat);
      var nm = O.engine.seats[seat].name;
      applySeatAction(seat, la.canCheck ? { type: 'check' } : { type: 'fold' });
      O.turnDeadline = null;
      toast(nm + '님이 ' + (away ? '복귀하지 않아' : '30초 안에 응답하지 않아') + ' 자동 ' + (la.canCheck ? '체크' : '폴드') + '했어요');
      renderHost(); writePublic(); hostLoop();
    }, limit);
  }

  /* 하트비트: 내가 아직 접속 중임을 방에 알린다 (끊기면 60초 여유) */
  function pingPresence() {
    if (!O.roomId || !O.uid || !O.backend) return;
    var patch = {};
    patch['presence.' + O.uid] = Date.now();
    O.backend.update(roomPath(), patch).catch(function () { /* ignore */ });
  }
  function startPresence() {
    stopPresence();
    if (!O.roomId || !O.uid) return;
    pingPresence();
    O.presenceTimer = setInterval(pingPresence, 8000);
  }
  function stopPresence() {
    if (O.presenceTimer) { clearInterval(O.presenceTimer); O.presenceTimer = null; }
  }

  function clearTurnDeadline() {
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    O.turnDeadline = null;
    if (O.engine) O.engine.turnDeadline = null;
  }

  // 명시적으로 나간(나가기) 참가자: 즉시 폴드 + 차례 넘김
  function handleLeftSeats(idxs) {
    var st = O.engine;
    if (!st) return;
    clearTurnDeadline();
    O.waitingSeat = null;
    idxs.forEach(function (i) {
      var s = st.seats[i];
      if (!s) return;
      H.forceFold(st, i);
      s.isBot = true;
      s.uid = null;
      s.left = true;
      if (s.name.indexOf('(나감)') < 0) s.name = s.name + '(나감)';
    });
    renderHost();
    writePublic();
    if (st.phase === 'showdown' || st.phase === 'handover') { hostHandEnd(); return; }
    hostLoop();
  }

  async function hostLoop() {
    var token = ++O.loopToken;
    var st = O.engine;
    while (true) {
      if (token !== O.loopToken || !st) return;
      if (st.phase === 'showdown' || st.phase === 'handover') { await hostHandEnd(); return; }
      if (st.toAct === null) {
        var evs = H.settle(st);
        renderHost();
        if (evs.length) { await writePublic(); await sleep(800); }
        if (token !== O.loopToken) return;
        if (st.phase === 'showdown' || st.phase === 'handover') { await hostHandEnd(); return; }
        continue;
      }
      await writePublic();
      if (token !== O.loopToken) return;
      if (st.toAct === null || !st.seats[st.toAct]) continue;
      var seat = st.seats[st.toAct];
      if (seat.isBot) {
        await sleep(800 + Math.random() * 600);
        if (token !== O.loopToken) return;
        if (st.toAct === null || !st.seats[st.toAct]) continue;
        applySeatAction(st.toAct, H.aiDecide(st, st.toAct));
        renderHost();
        await sleep(280);
        continue;
      }
      if (st.toAct === O.mySeat) { renderHost(); armTurnTimeout(); return; }
      O.waitingSeat = st.toAct;
      armTurnTimeout();
      return;
    }
  }

  async function hostHandEnd() {
    var st = O.engine;
    if (!st) return;
    clearTurnDeadline();
    renderHost();
    await writePublic();
    await sleep(1050);                    // 카드 공개 · 팟 이동을 테이블에서 먼저 보여준다
    if (!O.engine || O.engine !== st) return;
    App.showResult(st.results || { reason: 'fold', pots: [], winners: [] });
    var btn = $('btnNextHand');
    if (btn) { btn.disabled = false; btn.textContent = '다음 핸드'; }
    // 내 전적 저장
    var my = st.seats[O.mySeat];
    if (my) {
      var won = false;
      if (st.results && st.results.winners) {
        st.results.winners.forEach(function (w) { if (w.i === O.mySeat) won = true; });
      }
      saveProfile({
        handsPlayed: (O.profile.handsPlayed || 0) + 1,
        handsWon: (O.profile.handsWon || 0) + (won ? 1 : 0),
        lastPlayedAt: Date.now()
      });
    }
  }

  /* ================= 참가자: 화면 동기화 ================= */
  function buildView() {
    var room = O.room, g = room && room.game;
    if (!g) return null;
    var order = room.order || (room.seats || []).slice().sort(function (a, b) { return a.seat - b.seat; }).map(function (x) { return x.seat; });
    var myRoom = myRoomSeatObj();
    var mySeat = myRoom ? order.indexOf(myRoom.seat) : -1;
    if (mySeat < 0 && O.mySeat >= 0 && O.mySeat < (g.seats || []).length) mySeat = O.mySeat;
    var seats = (g.seats || []).map(function (s, k) {
      var cards = [];
      if (k === mySeat) cards = (O.myCards || []).map(parseCard);
      else if (s.cards) cards = s.cards.map(parseCard);
      return {
        i: k, name: s.name, chips: s.chips, bet: s.bet, totalBet: s.totalBet,
        folded: s.folded, allIn: s.allIn, lastAction: s.lastAction, mayRaise: s.mayRaise !== false,
        revealed: s.revealed, winAmount: s.winAmount || 0, handName: s.handName || null,
        isHuman: true, cards: cards, hand: null, left: !!s.left
      };
    });
    O.mySeat = mySeat;
    return {
      handNo: g.handNo, phase: g.phase, button: g.button,
      community: (g.community || []).map(parseCard),
      currentBet: g.currentBet || 0, lastRaiseSize: g.lastRaiseSize || room.bb, bb: room.bb, sb: room.sb,
      toAct: g.turnSeat === undefined ? null : g.turnSeat,
      turnDeadline: g.turnDeadline || null, turnLimit: g.turnLimit || 30,
      stats: g.stats || null,
      results: g.result, seats: seats
    };
  }

  function renderGuest() {
    var view = buildView();
    if (!view) return;
    App.setModeUI('online');
    App.setMySeat(O.mySeat);
    App.setActionHandler(guestAction);
    App.setNextHandHandler(function () { toast('방장이 다음 핸드를 시작해요'); });
    if (view.toAct !== O.mySeat) O.sentHand = -1;
    App.setTable(view);
    updateRoomBar();
    // 결과 표시 (쇼다운 공개를 본 뒤 띄운다)
    var res = view.results;
    if (res && view.handNo !== O.lastResultHand && (view.phase === 'showdown' || view.phase === 'handover')) {
      O.lastResultHand = view.handNo;
      if (O.resultTimer) { clearTimeout(O.resultTimer); O.resultTimer = null; }
      O.resultTimer = setTimeout(function () {
        O.resultTimer = null;
        if (!O.room || !O.room.game || O.room.game.handNo !== view.handNo) return;
        App.showResult(res);
        var btn = $('btnNextHand');
        if (btn) { btn.disabled = true; btn.textContent = '방장이 다음 핸드를 시작해요'; }
      }, 1050);
    }
    if (view.phase === 'preflop' && view.handNo !== O.lastResultHand) App.hideResult();
    if (O.lastResultHand !== view.handNo) {
      if (O.resultTimer) { clearTimeout(O.resultTimer); O.resultTimer = null; }
      App.hideResult();
    }
  }

  function guestAction(action) {
    if (!O.room || O.isHost) return;
    var g = O.room.game;
    if (!g || g.turnSeat !== O.mySeat) return;
    if (O.sentHand === g.handNo && Date.now() - (O.sentAt || 0) < 2500) return; // 중복 전송 방지(2.5초)
    O.sentHand = g.handNo;
    O.sentAt = Date.now();
    var payload = { seat: O.mySeat, uid: O.uid, type: action.type, to: action.to || 0, handNo: g.handNo, turnId: g.turnId || null, at: Date.now() };
    O.backend.update(roomPath(), { 'game.pendingAction': payload }).catch(function (err) {
      O.sentHand = -1;
      handleErr(err, '행동 전송');
    });
    toast('보냈어요 · 차례를 넘기는 중…');
  }

  /* ================= 계정 UI ================= */
  function paintAccount() {
    var label = $('acctLabel'), pill = $('btnAccount');
    if (App && App.paintHome) App.paintHome();
    if (!label) return;
    if (O.user) {
      label.textContent = nick();
      pill.classList.add('on');
      $('acctDot').style.background = '#7ad3a1';
    } else {
      label.textContent = '로그인';
      pill.classList.remove('on');
      $('acctDot').style.background = '#6b7a71';
    }
    if ($('authModal') && !$('authModal').hidden) renderAuthBody();
  }

  function openAccount() {
    initFirebase();
    paintAccount();
    renderAuthBody();
    App.openModal('authModal');
  }

  function renderAuthBody() {
    var body = $('authBody');
    if (!body) return;
    var p = O.profile;
    var rulesBlock = O.rulesNeeded ? '<div class="warn">계정 정보를 저장하려면 Firestore 규칙이 필요해요. 아래 규칙을 Firebase 콘솔 → Firestore → 규칙에 추가해 주세요.</div><div class="rules-box">' + esc(RULES_TEXT) + '</div><button class="btn ghost block" data-act="copy-rules">규칙 복사</button>' : '';
    if (O.user) {
      body.innerHTML =
        '<div class="hero"><div class="av">' + esc(firstChar(p && p.nickname)) + '</div>' +
        '<div class="meta"><b>@' + esc(p ? p.nickname : nick()) + '</b><span>' + (MOCK ? '연습 모드' : 'allowance.app 계정') + '</span></div></div>' +
        '<div class="stat-row"><div class="stat"><b>' + money(p ? p.chips : 0) + '</b><span>보유 칩</span></div>' +
        '<div class="stat"><b>' + (p && p.handsPlayed || 0) + '</b><span>플레이</span></div>' +
        '<div class="stat"><b>' + (p && p.handsWon || 0) + '</b><span>우승</span></div></div>' +
        ((p && p.chips <= 0) ? '<button class="btn primary block" data-act="refill">무료 칩 1,000 받기' + ((p.refills || 0) ? ' (리필 ' + p.refills + '회)' : '') + '</button>' : '') +
        '<div class="field-mini">닉네임 <span style="color:#8ea396">방·테이블에서 이 이름으로 보여요</span></div>' +
        '<div class="row"><input class="input" id="nickInput" maxlength="12" value="' + esc(p ? p.nickname : nick()) + '">' +
        '<button class="btn ghost" data-act="save-nick">저장</button></div>' +
        '<button class="btn primary block" data-act="enter-online">온라인 방 열기</button>' +
        rulesBlock +
        '<button class="btn ghost block" data-act="signout">로그아웃</button>' +
        '<div class="note">닉네임은 2~12자로 바꿀 수 있고, 이미 들어간 방에는 다음 입장부터 적용돼요. 칩은 온라인 방에서 쓰이고, 실제 돈은 오가지 않아요.</div>';
      return;
    }
    var head = O.sdk === 'failed'
      ? '<div class="warn">로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. 싱글 플레이는 그대로 즐길 수 있어요.</div>'
      : '';
    body.innerHTML = head +
      '<div class="seg" id="authTabs" style="margin-bottom:4px">' +
      '<button type="button" data-act="tab" data-v="login" class="' + (O.authMode === 'login' ? 'sel' : '') + '">로그인</button>' +
      '<button type="button" data-act="tab" data-v="signup" class="' + (O.authMode === 'signup' ? 'sel' : '') + '">새 계정</button></div>' +
      (O.authErr ? '<div class="warn">' + esc(O.authErr) + '</div>' : '') +
      '<div class="field-mini">아이디</div>' +
      '<input class="input" id="authId" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="예: sion87">' +
      '<div class="field-mini">비밀번호 (6자 이상)</div>' +
      '<input class="input" id="authPw" type="password" autocomplete="' + (O.authMode === 'signup' ? 'new-password' : 'current-password') + '" placeholder="••••••">' +
      '<button class="btn primary block" data-act="submit"' + (O.authBusy ? ' disabled' : '') + '>' + (O.authBusy ? '잠시만…' : (O.authMode === 'signup' ? '계정 만들기' : '로그인')) + '</button>' +
      '<div class="note">아이디는 <b>@' + ID_DOMAIN + '</b> 주소로 만들어져요. 용돈 플래너·공부 플래너와 같은 계정이에요. 로그인 없이도 싱글 플레이·튜토리얼·족보는 그대로 쓸 수 있어요.</div>' +
      rulesBlock;
  }

  function doAuth() {
    if (!O.auth || O.sdk !== 'ready' || MOCK) { toast('지금은 로그인을 쓸 수 없어요'); return; }
    var idEl = $('authId'), pwEl = $('authPw');
    var rawId = idEl ? idEl.value.trim() : '';
    var pw = pwEl ? pwEl.value : '';
    if (!rawId) { O.authErr = '아이디를 넣어 주세요.'; renderAuthBody(); return; }
    if (!pw || pw.length < 6) { O.authErr = '비밀번호는 6자 이상으로 넣어 주세요.'; renderAuthBody(); return; }
    O.authBusy = true; O.authErr = ''; renderAuthBody();
    var email = authEmail(rawId);
    var p = O.authMode === 'signup'
      ? O.auth.createUserWithEmailAndPassword(email, pw)
      : O.auth.signInWithEmailAndPassword(email, pw);
    p.then(function () {
      O.authBusy = false;
      toast(O.authMode === 'signup' ? '계정을 만들었어요!' : '로그인했어요');
      renderAuthBody();
    }).catch(function (err) {
      O.authBusy = false;
      O.authErr = authErrText(err);
      renderAuthBody();
    });
  }

  function saveProfile(patch) {
    O.profile = Object.assign({}, O.profile || {}, patch);
    paintAccount();
    if (!O.uid || !O.db) return Promise.resolve();
    return O.db.collection('holdem_users').doc(O.uid)
      .set(Object.assign({ nickname: nick() }, O.profile, { updatedAt: Date.now() }), { merge: true })
      .catch(function (err) { if (permDenied(err)) { O.rulesNeeded = true; paintAccount(); } });
  }

  /* ================= 온라인 UI ================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  // 닉네임 첫 글자 (한글·이모지 안전)
  function firstChar(name) {
    var t = String(name == null ? '' : name).trim();
    if (!t) return '?';
    var ch = Array.from(t)[0] || '?';
    return ch.toUpperCase();
  }

  function enter() {
    initFirebase();
    App.setModeUI('online');
    if (O.phase === 'playing' && O.room) {
      App.closeModal('onlineModal');
      updateRoomBar();
      return;
    }
    O.phase = O.room ? O.phase : 'lobby';
    paintOnline();
    App.openModal('onlineModal');
  }

  function exitToSingle() {
    if (O.room) leaveRoom(false);
    App.closeModal('onlineModal');
    $('roomBar').hidden = true;
    if (!App.S.table || App.S.table.phase === 'idle') App.openSettings('게임 설정');
  }

  function renderBody(html) {
    var body = $('onlineBody');
    if (!body) return;
    if (body.dataset.sig === html) return;      // 내용이 같으면 DOM·입력값을 건드리지 않는다
    var keep = {};
    Array.prototype.forEach.call(body.querySelectorAll('input'), function (el) {
      if (el.id) keep[el.id] = el.value;
    });
    var focusId = document.activeElement && document.activeElement.id;
    var selStart = null, selEnd = null;
    try {
      var ae = document.activeElement;
      if (ae && ae.selectionStart !== undefined) { selStart = ae.selectionStart; selEnd = ae.selectionEnd; }
    } catch (e) { /* ignore */ }
    body.innerHTML = html;
    body.dataset.sig = html;
    Object.keys(keep).forEach(function (id) {
      var el = $(id);
      if (el && keep[id] && !el.value) el.value = keep[id];
    });
    if (focusId && $(focusId)) {
      var el2 = $(focusId);
      try {
        el2.focus();
        if (selStart !== null && el2.setSelectionRange) el2.setSelectionRange(selStart, selEnd);
      } catch (e) { /* ignore */ }
    }
  }

  function paintOnline() {
    if (App && App.paintHome) App.paintHome();
    var body = $('onlineBody');
    if (!body) return;
    var title = $('onlineTitle');
    if (!O.user) {
      if (title) title.textContent = '온라인 방';
      renderBody('<div class="warn">온라인 방은 계정이 필요해요. 로그인하면 친구와 같은 방에서 칠 수 있어요. 싱글 플레이와 튜토리얼은 로그인 없이도 그대로 즐길 수 있어요.</div>' +
        '<button class="btn primary block" data-act="open-account">로그인 / 계정 만들기</button>' +
        '<div class="note">아이디는 @' + ID_DOMAIN + ' 계정으로 만들어지고, 용돈 플래너·공부 플래너와 같은 계정을 써요.</div>' +
        rulesBlockHtml());
      return;
    }
    if (O.phase === 'waiting' && O.room) { if (title) title.textContent = '대기실'; renderBody(waitingHtml()); return; }
    if (O.phase === 'playing' && O.room) { if (title) title.textContent = '게임 진행 중'; renderBody(playingHtml()); return; }
    if (title) title.textContent = '온라인 방';
    renderBody(lobbyHtml());
  }

  function rulesBlockHtml() {
    if (!O.rulesNeeded) return '';
    return '<div class="warn">Firestore 규칙이 아직 게시되지 않아 온라인 저장이 막혀 있어요. Firebase 콘솔 → Firestore Database → 규칙에 아래를 추가해 주세요.</div>' +
      '<div class="rules-box">' + esc(RULES_TEXT) + '</div>' +
      '<button class="btn ghost block" data-act="copy-rules">규칙 복사</button>';
  }

  function lobbyHtml() {
    var p = O.profile || {};
    var count = O.newRoomCount || 8;
    var sb = O.newRoomSb || 10;
    var counts = [2, 3, 4, 5, 6, 7, 8].map(function (n) {
      return '<button type="button" data-act="count" data-v="' + n + '" class="' + (n === count ? 'sel' : '') + '">' + n + '</button>';
    }).join('');
    var blinds = [10, 25, 50].map(function (v) {
      return '<button type="button" data-act="blind" data-v="' + v + '" class="' + (v === sb ? 'sel' : '') + '">' + v + ' / ' + (v * 2) + '</button>';
    }).join('');
    return '<div class="hero"><div class="av">' + esc(firstChar(p.nickname)) + '</div>' +
      '<div class="meta"><b>@' + esc(p.nickname || nick()) + '</b><span>보유 칩 ' + money(p.chips || 0) + (O.rulesNeeded ? ' · 저장 안 됨' : ' · 동기화됨') + '</span></div></div>' +
      (O.error ? '<div class="warn">' + esc(O.error) + '</div>' : '') +
      '<div class="seg-card"><h3>방 만들기 <span>최대 8명 · 방장이 진행</span></h3>' +
      '<input class="input" id="roomName" placeholder="방 이름 (예: 시온의 방)" maxlength="20">' +
      '<div class="field-mini">최대 인원</div><div class="seg">' + counts + '</div>' +
      '<div class="field-mini">블라인드 (SB / BB)</div><div class="seg">' + blinds + '</div>' +
      '<div style="height:8px"></div>' +
      '<button class="btn primary block" data-act="create"' + (O.busy ? ' disabled' : '') + '>' + (O.busy ? '만드는 중…' : '방 만들기') + '</button></div>' +
      '<div class="seg-card"><h3>코드로 입장</h3>' +
      '<div class="row"><input class="input code-input" id="joinCode" maxlength="6" placeholder="ABC123" inputmode="text" autocapitalize="characters">' +
      '<button class="btn primary" data-act="join"' + (O.busy ? ' disabled' : '') + '>입장</button></div></div>' +
      rulesBlockHtml() +
      '<div class="note">방 코드나 링크를 친구에게 보내면 같이 칠 수 있어요. 내 홀카드는 나만 볼 수 있어요.</div>';
  }

  function waitingHtml() {
    var room = O.room;
    var seats = room.seats || [];
    var slots = '';
    for (var k = 0; k < (room.maxPlayers || 8); k++) {
      var s = seats.filter(function (x) { return x.seat === k; })[0];
      if (s) {
        slots += '<div class="oseat filled' + (s.uid === room.hostUid ? ' host' : '') + '">' +
          '<span class="who">' + esc(s.name) + '</span>' +
          '<span class="sub">' + money(s.chips) + '</span>' +
          (s.isBot ? '<span class="tag">AI</span>' : (s.uid === room.hostUid ? '<span class="tag">방장</span>' : '')) +
          '</div>';
      } else {
        slots += '<div class="oseat"><span class="sub">빈 자리</span></div>';
      }
    }
    var iAmHost = room.hostUid === O.uid;
    var bots = seats.filter(function (s) { return s.isBot; }).length;
    return '<div class="room-code-big">' + esc(room.code || O.roomId) + '</div>' +
      '<div class="row"><button class="mini-btn" data-act="copy-code">코드 복사</button>' +
      '<button class="mini-btn" data-act="copy-link">링크 복사</button>' +
      '<span class="note" style="margin-left:auto">' + seats.length + '/' + (room.maxPlayers || 8) + '명</span></div>' +
      '<div class="seats-grid">' + slots + '</div>' +
      (O.error ? '<div class="warn">' + esc(O.error) + '</div>' : '') +
      (iAmHost
        ? '<div class="row"><button class="btn ghost" data-act="add-bot">AI 추가</button>' +
          '<button class="btn ghost" data-act="remove-bot">AI 빼기</button></div>' +
          '<button class="btn primary block" data-act="start">게임 시작 (' + seats.length + '명 · AI ' + bots + ')</button>'
        : '<div class="note">방장이 시작하면 게임이 열려요. 창을 닫지 말고 기다려 주세요.</div>') +
      '<button class="btn ghost block" data-act="leave">방 나가기</button>' +
      '<div class="note">링크: ' + esc(inviteLink()) + '</div>' +
      rulesBlockHtml();
  }

  function playingHtml() {
    var room = O.room;
    var seats = room.seats || [];
    var list = seats.map(function (s) {
      return '<div class="res-live"><b>' + esc(s.name) + '</b><span>' + money(s.chips) + (s.isBot ? ' · AI' : '') + '</span></div>';
    }).join('');
    return '<div class="room-code-big" style="font-size:18px">' + esc(room.code) + ' · ' + esc(room.name || '') + '</div>' +
      '<div class="note">게임이 진행 중이에요. 테이블로 돌아가려면 이 창을 닫아 주세요.</div>' + list +
      '<button class="btn ghost block" data-act="copy-link">링크 복사</button>' +
      '<button class="btn ghost block" data-act="leave">방 나가기</button>';
  }

  function updateRoomBar() {
    var bar = $('roomBar');
    if (!bar || !O.room) { if (bar) bar.hidden = true; return; }
    bar.hidden = false;
    $('roomCode').textContent = roomCode();
    var g = O.room.game;
    var mine = '';
    if (g && g.turnSeat !== undefined && g.turnSeat !== null) {
      var seat = (g.seats || [])[g.turnSeat];
      mine = seat ? (g.turnSeat === O.mySeat ? '내 차례' : seat.name + ' 차례') : '';
    }
    var st = $('roomStatus');
    st.textContent = (O.isHost ? '방장' : '참가자') + (mine ? ' · ' + mine : '') + (O.rulesNeeded ? ' · 저장 안 됨' : '');
    st.classList.toggle('err', !!O.rulesNeeded);
  }

  function addBot() {
    if (!O.isHost || !O.room) return;
    var seats = (O.room.seats || []).slice();
    if (seats.length >= (O.room.maxPlayers || 8)) { O.error = '자리가 없어요.'; paintOnline(); return; }
    var used = seats.map(function (s) { return s.seat; });
    var free = 0;
    while (used.indexOf(free) >= 0) free++;
    var usedNames = seats.map(function (s) { return s.name; });
    var pool = H.AI_NAMES.filter(function (n) { return usedNames.indexOf(n) < 0; });
    var name = pool.length ? pool[0] : '봇' + (seats.length + 1);
    seats.push({ seat: free, uid: null, name: name, chips: O.room.stack || 2000, isBot: true });
    seats.sort(function (a, b) { return a.seat - b.seat; });
    O.backend.update(roomPath(), { seats: seats, updatedAt: Date.now() }).catch(function (err) { handleErr(err, 'AI 추가'); });
  }

  function removeBot() {
    if (!O.isHost || !O.room) return;
    var seats = (O.room.seats || []).filter(function (s) { return !s.isBot; });
    O.backend.update(roomPath(), { seats: seats, updatedAt: Date.now() }).catch(function (err) { handleErr(err, 'AI 빼기'); });
  }

  /* ================= 이벤트 ================= */
  function bindOnline() {
    $('onlineBody').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'open-account') { openAccount(); return; }
      if (act === 'count') { O.newRoomCount = Number(b.dataset.v); paintOnline(); return; }
      if (act === 'blind') { O.newRoomSb = Number(b.dataset.v); paintOnline(); return; }
      if (act === 'create') { createRoom(); return; }
      if (act === 'join') { joinRoom(); return; }
      if (act === 'copy-code') { copyText(roomCode(), '방 코드를 복사했어요'); return; }
      if (act === 'copy-link') { copyText(inviteLink(), '초대 링크를 복사했어요'); return; }
      if (act === 'add-bot') { addBot(); return; }
      if (act === 'remove-bot') { removeBot(); return; }
      if (act === 'start') { startGame(); return; }
      if (act === 'leave') { leaveRoom(false); App.closeModal('onlineModal'); return; }
      if (act === 'copy-rules') { copyText(RULES_TEXT, '규칙을 복사했어요'); return; }
    });
    $('onlineBody').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (e.target.id === 'joinCode') joinRoom();
      if (e.target.id === 'roomName') createRoom();
    });

    $('authBody').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'tab') { O.authMode = b.dataset.v; O.authErr = ''; renderAuthBody(); return; }
      if (act === 'submit') { doAuth(); return; }
      if (act === 'signout') {
        if (O.auth) O.auth.signOut();
        else if (MOCK) { sessionStorage.removeItem('holdem_mock_user'); location.reload(); }
        leaveRoom(true);
        App.closeModal('authModal');
        return;
      }
      if (act === 'refill') {
        saveProfile({ chips: ((O.profile && O.profile.chips) || 0) + 1000, refills: ((O.profile && O.profile.refills) || 0) + 1 });
        toast('무료 칩 1,000을 받았어요');
        renderAuthBody();
        if (App && App.paintHome) App.paintHome();
        return;
      }
      if (act === 'save-nick') {
        var nEl = $('nickInput');
        var nv = nEl ? String(nEl.value || '').replace(/[<>&"']/g, '').trim() : '';
        if (nv.length < 2 || nv.length > 12) { toast('닉네임은 2~12자로 해주세요'); return; }
        saveProfile({ nickname: nv });
        toast('닉네임을 "' + nv + '" 로 바꿨어요');
        renderAuthBody();
        return;
      }
      if (act === 'enter-online') { App.closeModal('authModal'); enter(); return; }
      if (act === 'copy-rules') { copyText(RULES_TEXT, '규칙을 복사했어요'); return; }
    });
    $('authBody').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.target.id === 'authId' || e.target.id === 'authPw')) doAuth();
    });

    $('btnCopyRoom').addEventListener('click', function () { copyText(inviteLink(), '초대 링크를 복사했어요'); });
    $('btnLeaveRoom').addEventListener('click', function () {
      if (App && App.openLeaveConfirm) { App.openLeaveConfirm(); return; }
      leaveRoom(false);
      toast('방에서 나왔어요');
    });
  }

  /* ================= 시작 ================= */
  function init() {
    App = window.HoldemApp;
    if (!App) { console.error('HoldemApp 이 없습니다'); return; }
    bindOnline();
    initFirebase();
    var q = /[?&]room=([A-Za-z0-9]{6})/.exec(location.search);
    if (q) O.pendingJoin = q[1].toUpperCase();
    setTimeout(function () {
      if (O.pendingJoin && O.user) { O.phase = 'lobby'; joinRoom(O.pendingJoin); O.pendingJoin = null; }
      else if (O.pendingJoin) {
        var el = $('joinCode');
        if (el) el.value = O.pendingJoin;
      }
    }, 600);
    window.Online = {
      O: O, enter: enter, exitToSingle: exitToSingle, openAccount: openAccount,
      createRoom: createRoom, joinRoom: joinRoom, leaveRoom: leaveRoom,
      startGame: startGame, paint: paintOnline, rules: RULES_TEXT,
      openLobby: openLobby, joinByCode: joinByCode, refill: refill, copyInvite: copyInvite,
      isMock: MOCK,
      debug: { turnLimitFor: turnLimitFor, armTurnTimeout: armTurnTimeout, TURN: TURN_LIMIT_MS, AWAY: AWAY_LIMIT_MS,
        setLimits: function (n, a, stale) {
          if (n) TURN_LIMIT_MS = n;
          if (a) AWAY_LIMIT_MS = a;
          if (stale) AWAY_STALE_MS = stale;
        } }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
