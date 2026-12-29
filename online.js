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

  /* ---- 홀덤 전용 Firebase 프로젝트 (용돈 통장과 분리된 holdem-server-a9429) ---- */
  var CONFIG = {
    apiKey: 'AIzaSyA_Or-fhxGkkLVs41sL8zjDrG8A0m99mT0',
    authDomain: 'holdem-server-a9429.firebaseapp.com',
    projectId: 'holdem-server-a9429',
    storageBucket: 'holdem-server-a9429.firebasestorage.app',
    messagingSenderId: '777551312544',
    appId: '1:777551312544:web:b115cddb8e3e211d1b3bc5',
    // v8.2.0 — 방·좌석·게임 상태·내 패·접속 상태·초대는 Realtime Database 로 (읽기/쓰기 횟수 한도 없음)
    databaseURL: 'https://holdem-server-a9429-default-rtdb.asia-southeast1.firebasedatabase.app'
  };
  var ID_DOMAIN = 'allowance.app';
  var MOCK = /[?&]mock=1/.test(location.search);
  var TURN_LIMIT_MS = 30000;        // 내 턴 제한
  /* v8.6.1 — 연결이 끊긴 사람의 '재접속 대기' 유예시간은 없다.
   *  하트비트가 AWAY_STALE_MS 를 넘기거나 onDisconnect(0) 신호가 오면 즉시 나감 처리한다. */
  var AWAY_STALE_MS = 22000;        // 하트비트가 이 시간보다 오래되면 '연결 끊김'으로 보고 즉시 나감 처리
  var HOST_STALE_MS = 15000;        // 방장 하트비트가 이만큼 끊기면 다음 사람이 이어받는다
  var HOST_TICK_MS = 2500;          // 워치독 점검 주기
  var STALL_MS = 20000;             // 턴이 이만큼 그대로면 교착으로 보고 자동 복구
  var ACTION_TRIES = 4;             // 액션 전송 최대 시도
  var ACTION_BACKOFF = [300, 700, 1500, 3000];
  var ACTION_CONFIRM_MS = 4000;     // 반영 확인 대기
  var NEARBY_RADIUS_KM = 5;         // 근처 방 반경
  var LOBBY_TTL_MS = 90 * 1000;     // 로비에서 방 신호가 이만큼 없으면 유령 방으로 숨긴다
  var IDLE_END_MS = 3 * 60 * 60 * 1000;   // v7.4 — 3시간 넘게 아무 신호도 없는 방은 버려진 방으로 보고 닫는다
  var IDLE_END_GAP_MS = 10 * 60 * 1000;   // 한 번 정리한 뒤 다시 살피기까지의 간격
  var EMPTY_END_MS = 10 * 60 * 1000;      // v8.2.0 — 접속자가 한 명도 없는 채 10분 지난 방
  var IDLE_END_MAX = 3;                   // 한 번에 닫는 방 수
  var TX_RETRY_BACKOFF = [120, 250, 500, 900, 1500];   // 입장·방 생성 충돌 재시도 간격 (최대 5회)
  var PRESENCE_MIN_GAP_MS = 2500;   // 같은 presence 를 이 간격 안에 또 쓰지 않는다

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
    spectateCards: null,      // 파산 관전 중: 방장이 내 문서에만 담아 준 다른 좌석 홀카드
    phase: 'none',            // none | lobby | waiting | playing
    error: '', rulesNeeded: false, busy: false,
    engine: null, loopToken: 0, waitingSeat: null, lastPending: '', turnTimer: null, turnDeadline: null,
    presenceTimer: null, watchdogTimer: null,
    net: 'ok',                // ok | retry   (실시간 연결 상태)
    resyncTries: 0, resubTimer: null, resyncCount: 0,
    authResolved: false,      // 로그인 상태 복원이 끝났는지
    writeChain: null,         // 방 문서 쓰기를 한 줄로 직렬화하는 체인
    lastRoomWriteAt: 0, lastPresenceAt: 0, presenceInFlight: false,
    turnTimerInfo: null,      // 현재 턴 타이머의 { seat, limit, armedAt }
    lobbyAt: 0,               // 마지막으로 로비 목록을 받은 시각
    stallKey: '', stallAt: 0, resultPendingAt: 0, hostClaim: 0,
    actionSeq: 0, appliedSeq: 0, sentTurn: '', pendingPayload: null, confirmTimer: null,
    handEndedHand: -1, wasHostReminder: null,
    nearbyMode: false, nearbyState: 'idle', myPos: null, geoError: '',
    newRoomNearby: true,
    authMode: 'login', authErr: '', authBusy: false,
    sentHand: -1,
    autoNext: null,
    lobby: null,              // 대시보드: 대기 중인 공개 방 목록
    autoEndAt: 0,             // 마지막으로 버려진 방을 살핀 시각
    autoEnding: false,        // 정리 중(중복 방지)
    autoEnded: 0,             // 이번 세션에서 닫은 방 수
    lobbyState: 'idle',       // idle | loading | ready | error
    lobbyUnsub: null,
    resultTimer: null,
    pendingChips: null,       // 서버에 아직 쓰지 않은 내 칩 (flushChips 대기)
    chipsDirty: false,        // 내 칩이 로컬에서 바뀜 — 스냅샷이 덮어쓰지 않는다
    chipsTimer: null,
    chipsReady: false,        // 서버의 내 칩을 실제로 읽어 왔는지 (읽기 전 2,000 임시값을 서버에 쓰지 않는다)
    chipsSavedAt: 0,          // 마지막으로 내 칩을 서버에 쓴 시각 (늦게 온 스냅샷이 되돌리지 않게)
    pendingBank: null,        // 통장 잔고 (flushBank 대기)
    bankDirty: false,
    bankTimer: null,
    chatPending: [],          // 내가 보낸 채팅(서버 반영 전 낙관적 표시)
    chatSig: '',              // 마지막으로 화면에 그린 채팅 목록 서명
    waitNotified: false,      // '다음 핸드부터 참가' 안내를 이미 띄웠는지
    recordedHand: 0,          // 이미 전적에 넣은 핸드 번호 (중복 집계 방지)
    joinedMidHand: false,     // 진행 중인 판에 들어와 다음 핸드를 기다리는 중
    roomFreshAt: 0,           // 마지막으로 방 문서를 받은 시각 (다음 핸드 시작 판단)
    pubDirty: false,          // 쓰는 중에 상태가 또 바뀜 → 끝나면 최신 상태를 한 번 더
    pubBusy: null,            // 진행 중인 상태 쓰기 promise
    pubSig: '',               // 마지막으로 올린 상태 서명 (같은 내용 재전송 방지)
    reapBusy: false, reapAt: 0,   // v8.6.1 — 연결 끊김 참가자 정리 중복 방지
    evictedCode: '', evictedNoticeShown: ''   // v8.6.1 — 연결 끊김으로 나감 처리된 뒤 안내
  };

  /* ================= Firebase 로딩 / 인증 ================= */
  var FB = { loading: null, failed: false };
  function loadFirebase() {
    if (window.firebase && window.firebase.auth && window.firebase.firestore) return Promise.resolve(true);
    if (FB.loading) return FB.loading;
    FB.loading = new Promise(function (resolve) {
      var urls = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js', 'firebase-database-compat.js'];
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
        // v8.2.0 — 실시간 방 저장소(RTDB). SDK 를 못 불러오면 방은 Firestore 로 되돌아간다.
        try { O.rtdb = (firebase.database && CONFIG.databaseURL) ? firebase.database() : null; }
        catch (e) { O.rtdb = null; }
        // 로그인 여부와 무관하게 서버 읽기(순위표 등)에 쓸 backend 를 준비한다
        if (!O.backend) O.backend = new HybridBackend();
        try { O.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) { /* ignore */ }
        O.sdk = 'ready';
        O.auth.onAuthStateChanged(function (u) { onUser(u); });
        // 비로그인 방문자도 순위표(공개 컬렉션)를 바로 읽을 수 있게 구독을 건다
        setTimeout(function () { if (window.HM && HM.lbSubscribe) HM.lbSubscribe(true); }, 60);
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
    /* v8.1.1 — 모의 모드에서도 탭마다 같은 사용자를 유지한다.
     *  (예전에는 initFirebase() 를 다시 부를 때마다 새 uid 가 생겨, 입장 뒤 uid 가 바뀌며 좌석이 사라졌다) */
    if (!saved) {
      saved = { uid: 'mock-' + Math.random().toString(36).slice(2, 8), email: 'practice@allowance.app', mock: true };
      try { sessionStorage.setItem('holdem_mock_user', JSON.stringify(saved)); } catch (e) { /* ignore */ }
    }
    O.backend = new HttpBackend('/__mock');
    if (O.user && O.user.uid === saved.uid) { O.authResolved = true; return; }
    setTimeout(function () { onUser(saved); }, 30);
  }

  /* v8 — 원화 통장 + 4종 칩: 방 블라인드는 만원(10,000원) 단위 */
  var START_CHIP_VALUE = 300000;
  var MIN_UNIT = 10000;
  function normSb(v) { v = Number(v) || 0; return (v >= MIN_UNIT && v % MIN_UNIT === 0) ? v : 10000; }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }

  function nickFromEmail(email) {
    var e = String(email || '').toLowerCase();
    return e.indexOf('@') > 0 ? e.split('@')[0] : e;
  }

  function onUser(u) {
    O.authResolved = true;
    O.user = u || null;
    if (O.profileUnsub) { try { O.profileUnsub(); } catch (e) { /* ignore */ } O.profileUnsub = null; }
    if (!u) {
      O.profile = null; O.uid = null;
      O.pendingChips = null; O.chipsDirty = false;
      O.chipsReady = false; O.chipsSavedAt = 0;
      if (O.chipsTimer) { clearTimeout(O.chipsTimer); O.chipsTimer = null; }
      try { localStorage.removeItem('holdem_chips_backup'); } catch (e) { /* ignore */ }
      stopLobbyWatch();
      O.lobby = null; O.lobbyState = 'idle';
      // v8.2.0 — RTDB 접속 상태·초대 구독도 정리하고 내 상태를 오프라인으로
      try { stopGlobalPresence(); } catch (e) { /* ignore */ }
      if (RT.presenceSub) { try { RT.presenceSub(); } catch (e) { /* ignore */ } RT.presenceSub = null; }
      if (RT.inviteSub) { try { RT.inviteSub(); } catch (e) { /* ignore */ } RT.inviteSub = null; }
      RT.presence = {}; RT.invites = {};
      // 로그아웃해도 순위표 구독은 유지한다(공개 읽기)
      setTimeout(function () { if (window.HM && HM.lbSubscribe) HM.lbSubscribe(true); }, 0);
      paintAccount(); paintOnline();
      return;
    }
    O.uid = u.uid;
    if (!O.backend) O.backend = new HybridBackend();
    var nickname = nickFromEmail(u.email);
    // 프로필을 읽기 전에도 '마지막으로 알고 있던 내 칩'으로 시작한다.
    //  여기서 2,000(신규 기본값)으로 두면, 읽기가 늦거나 실패한 사이에 적립·저장이 일어나
    //  2,000 위에서 계산된 값이 서버에 덮어써져 지갑이 2,000으로 초기화된 것처럼 보인다.
    var bk0 = readChipsBackup(), bb0 = readBankBackup();
    O.chipsReady = false;
    O.profile = {
      nickname: nickname,
      chips: bk0 ? bk0.chips : START_CHIP_VALUE,
      bank: bb0 ? bb0.bank : 0,
      wonV: 2,
      handsPlayed: 0, handsWon: 0, refills: 0
    };
    if (MOCK || O.db) startLobbyWatch();
    // v8.2.0 — 로그인하면 RTDB /presence 에 접속 상태를 올리고 초대함을 구독한다
    try { startGlobalPresence(); } catch (e) { /* ignore */ }
    // 로그인하면 (규칙에 따라 막혔던) 순위표 구독을 다시 건다
    setTimeout(function () { if (window.HM && HM.lbSubscribe) HM.lbSubscribe(true); }, 120);
    if (O.pendingJoin) {
      var wanted = O.pendingJoin;
      O.pendingJoin = null;
      setTimeout(function () { if (O.user) joinByCode(wanted); }, 700);
    }
    if (!O.backend) { paintAccount(); paintOnline(); return; }
    var profPath = 'holdem_users/' + u.uid;
    O.backend.get(profPath).then(function (saved) {
      if (saved) {
        var legacy = !(saved.wonV === 2) && typeof saved.bank !== 'number';
        if (legacy) {
          // v8 이전(칩 단위) 계정: 1칩 = 2원으로 통장(원)에 넣는다 (실서버 마이그레이션과 같은 규칙)
          var oldChips = Math.max(0, Math.floor(Number(saved.chips) || 0));
          var oldBank = Math.max(0, Math.floor(Number(saved.bankChips) || 0));
          saved.bank = (oldChips + oldBank) * 2;
          saved.chips = 0;
          saved.wonV = 2;
        }
        O.profile = Object.assign(O.profile, saved);
        if (!O.profile.nickname) O.profile.nickname = nickname;
        if (typeof O.profile.bank !== 'number' || !isFinite(O.profile.bank)) O.profile.bank = 0;
        if (typeof O.profile.chips !== 'number' || !isFinite(O.profile.chips)) O.profile.chips = 0;
        O.profile.chips = O.profile.chips - (O.profile.chips % MIN_UNIT);
        O.profile.bank = Math.max(0, Math.floor(O.profile.bank));
        O.profile.wonV = 2;
        // 서버보다 로컬 백업이 더 최근이면(=저장이 늦었거나 실패) 백업 값을 살리고 다시 저장
        var bk = readChipsBackup();
        if (!legacy && bk && bk.chips !== Math.floor(O.profile.chips || 0) && bk.at > (Number(saved.updatedAt) || 0)) {
          O.profile.chips = bk.chips;
          queueChips(bk.chips);
        }
        var bb = readBankBackup();
        if (!legacy && bb && bb.bank !== Math.floor(O.profile.bank || 0) && bb.at > (Number(saved.bankUpdatedAt) || Number(saved.updatedAt) || 0)) {
          O.profile.bank = bb.bank;
          queueBank(bb.bank);
        }
      } else {
        return Promise.resolve(O.backend.merge(profPath, O.profile)).catch(function (err) { handleErr(err, '계정 정보 저장'); });
      }
    }).catch(function (err) {
      handleErr(err, '계정 정보');
    }).then(function () {
      O.chipsReady = true;            // 이제부터 내 칩·통장 값을 서버에 써도 된다
      flushChips();                   // 읽기 전에 보류된 내 칩이 있으면 지금 보낸다
      if (App && App.applyPendingWallet) App.applyPendingWallet();   // 읽기 전 적립분을 실제 잔고 위에 다시 얹는다
      paintAccount(); paintOnline();
    });
    try {
      if (O.profileUnsub) { try { O.profileUnsub(); } catch (e) { /* ignore */ } }
      O.profileUnsub = O.backend.watch(profPath, function (data) {
        if (!data) return;
        var next = Object.assign({}, data);
        // v8 이전(칩 단위) 스냅샷이 먼저 오면 원화로 바꿔 읽는다
        if (!(next.wonV === 2) && typeof next.bank !== 'number') {
          var oc = Math.max(0, Math.floor(Number(next.chips) || 0));
          var ob = Math.max(0, Math.floor(Number(next.bankChips) || 0));
          next.bank = (oc + ob) * 2; next.chips = 0; next.wonV = 2;
        }
        // 아직 서버에 닿지 않은 내 칩·통장 잔고가 있으면 스냅샷의 예전 값으로 되돌리지 않는다
        if (O.chipsDirty || O.pendingChips != null) delete next.chips;
        if (O.bankDirty || O.pendingBank != null) delete next.bank;
        // 내가 더 최신 값을 이미 써 놓았으면, 늦게 도착한 옛 스냅샷의 칩으로 되돌리지 않는다
        if (next.chips != null && O.chipsSavedAt && Number(data.updatedAt || 0) < O.chipsSavedAt) delete next.chips;
        var prev = O.profile || {};
        O.profile = Object.assign({
          nickname: nickname,
          chips: (typeof prev.chips === 'number') ? prev.chips : START_CHIP_VALUE,
          bank: (typeof prev.bank === 'number') ? prev.bank : 0,
          wonV: 2
        }, next);
        O.profile.wonV = 2;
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
    return /permission-denied|insufficient|PERMISSION_DENIED/i.test(String((err && (err.code || err.message)) || err || ''));
  }
  function handleErr(err, what) {
    var code = String((err && (err.code || err.message)) || err || '');
    if (permDenied(err)) {
      O.rulesNeeded = true;
      O.error = 'Firestore 권한이 없어요. 콘솔에서 규칙을 게시하면 ' + (what || '온라인 기능') + '이(가) 동작해요.';
    } else if (/unavailable|network|failed/i.test(code)) {
      O.error = '서버에 연결하지 못했어요. 인터넷을 확인해 주세요.';
    } else if (/ENDED/.test(code)) {
      O.error = '이미 끝난 방이에요. 새 방을 만들어 친구를 초대해 주세요.';
    } else if (/NOT_FOUND/.test(code)) {
      O.error = '그 방을 찾을 수 없어요. 코드를 확인해 주세요.';
    } else if (/FULL/.test(code)) {
      O.error = '방이 가득 찼어요.';
    } else if (/MID_GAME/.test(code)) {
      O.error = '지금 게임이 진행 중인 방이에요. 핸드가 끝나고 다시 들어와 주세요.';
    } else if (/TIMEOUT/.test(code)) {
      O.error = '서버 응답이 늦어요. 잠시 뒤 다시 시도해 주세요.' + (what ? ' (' + what + ')' : '');
    } else if (/NOT_LOGGED_IN/.test(code)) {
      O.error = '로그인이 필요해요.';
    } else {
      O.error = (what ? what + '에 실패했어요. ' : '문제가 생겼어요. ') + '잠시 뒤에 다시 해주세요.';
    }
    paintOnline(); paintAccount();
    /* v8.1.1 — 대기실 모달이 닫혀 있는(게임 중) 화면에서는 토스트로도 알린다.
     *  예전에는 O.error 만 세팅해 '베팅을 눌러도 아무 반응이 없는' 것처럼 보였다. */
    try {
      var om = $('onlineModal');
      if (O.error && (!om || om.hidden)) toast(O.error);
    } catch (e) { /* ignore */ }
  }
  /* v8.1.1 — 게임 중 실패를 화면에 반드시 보여 준다 */
  function failNote(msg) {
    if (!msg) return;
    O.error = msg;
    try { toast(msg); } catch (e) { /* ignore */ }
    paintOnline();
  }

  /* ================= 백엔드 (Firestore / 테스트용 HTTP 모의) ================= */
  function txErrCode(err) {
    return String((err && (err.code || err.message)) || err || '');
  }
  function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, ms)); }); }
  /* 트랜잭션 경합·일시 장애로 다시 해 보면 풀리는 오류인지 */
  function isTransientTxError(err) {
    var code = txErrCode(err);
    if (/NOT_FOUND|FULL|MID_GAME|NOT_LOGGED_IN|HOST_LOST|permission-denied|insufficient/i.test(code)) return false;
    return /aborted|failed-precondition|unavailable|CONFLICT|deadline-exceeded|resource-exhausted|quota|429|network|failed to fetch|timeout|HTTP 5|internal/i.test(code);
  }
  /* 일시 오류면 지수 백오프로 최대 5회 다시 시도한다 (기본 120·250·500·900·1500ms) */
  function retryTransient(fn, backoff) {
    var waits = backoff || TX_RETRY_BACKOFF;
    var tries = 0;
    function attempt() {
      return Promise.resolve().then(fn).catch(function (err) {
        if (tries < waits.length && isTransientTxError(err)) {
          var wait = waits[Math.min(tries, waits.length - 1)];
          tries++;
          return delay(wait).then(attempt);
        }
        throw err;
      });
    }
    return attempt();
  }
  /* 방 문서 쓰기 직렬화: 방장 상태 쓰기·presence·트랜잭션이 같은 문서에서 겹치지 않게 한 줄로 보낸다 */
  /* v8.1.1 — 응답이 오지 않는 요청(할당량 초과·연결 끊김)에 상한을 둔다.
   *  예전에는 트랜잭션이 영영 끝나지 않아 O.busy 가 잠긴 채 '입장 중…'에서 멈췄다. */
  function withTimeout(promise, ms, code) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () {
        if (done) return;
        done = true;
        var e = new Error(code || 'TIMEOUT');
        e.code = code || 'TIMEOUT';
        reject(e);
      }, Math.max(1000, Number(ms) || 12000));
      promise.then(function (v) { if (done) return; done = true; clearTimeout(t); resolve(v); },
                   function (e) { if (done) return; done = true; clearTimeout(t); reject(e); });
    });
  }

  function enqueueWrite(fn) {
    var prev = O.writeChain || Promise.resolve();
    var run = prev.then(function () { return fn(); }, function () { return fn(); });
    O.writeChain = run.then(function () { }, function () { });
    return run;
  }

  /* v8.6.1 — 방장이 나갈 때 다음 방장: 접속(하트비트)이 살아 있는 사람을 먼저 고른다 */
  function pickNextHost(humans, presence, now) {
    var pres = presence || {};
    var t = now || Date.now();
    var fresh = humans.filter(function (s) {
      var v = Number(pres[s.uid] || 0);
      return v > 0 && (t - v) <= HOST_STALE_MS;
    });
    return fresh[0] || humans[0];
  }

  function FirestoreBackend() { }
  FirestoreBackend.prototype.ref = function (path) { return O.db.doc(path); };
  FirestoreBackend.prototype.get = function (path) {
    return this.ref(path).get().then(function (s) { return s.exists ? s.data() : null; });
  };
  FirestoreBackend.prototype.set = function (path, data) { return this.ref(path).set(data); };
  FirestoreBackend.prototype.merge = function (path, data) { return this.ref(path).set(data, { merge: true }); };
  FirestoreBackend.prototype.update = function (path, data) {
    return withTimeout(this.ref(path).update(data), 12000, 'WRITE_TIMEOUT');
  };
  FirestoreBackend.prototype.watch = function (path, cb, err) {
    return this.ref(path).onSnapshot(function (s) { cb(s.exists ? s.data() : null); }, err);
  };
  /* 트랜잭션: 문서를 읽어 patch 를 계산하고 한 번에 쓴다.
   *  fn(data) → patch(객체) | null(변경 없음). 동시에 다른 사람이 썼다면 SDK 가 다시 돌린다. */
  FirestoreBackend.prototype.tx = function (path, fn) {
    var db = O.db;
    return withTimeout(retryTransient(function () {
      return db.runTransaction(function (tx) {
        var ref = db.doc(path);
        return tx.get(ref).then(function (snap) {
          var data = snap.exists ? (snap.data() || {}) : null;
          var patch = fn(data);
          if (!patch) return { skipped: true };
          var rev = Number((data && data._rev) || 0) + 1;
          var out = Object.assign({}, patch, { _rev: rev });
          if (snap.exists) tx.update(ref, out);
          else tx.set(ref, out);
          return { rev: rev };
        });
      });
    }), 12000, 'TX_TIMEOUT');
  };
  FirestoreBackend.prototype.join = function (path, seat) {
    var db = O.db;
    /* 방장이 게임 상태·하트비트를 쓰는 순간과 겹치면 Firestore 가 트랜잭션을 aborted 등으로 되돌린다.
     *  한 번 실패했다고 입장이 실패하지 않도록 지수 백오프로 최대 5회 다시 시도한다.
     *  v8.1.1 — 응답 없는 요청에 12초 상한(JOIN_TIMEOUT)을 걸어 버튼이 잠긴 채 멈추지 않게 한다. */
    return withTimeout(retryTransient(function () {
      return db.runTransaction(function (tx) {
        var ref = db.doc(path);
        return tx.get(ref).then(function (snap) {
          if (!snap.exists) { var e = new Error('NOT_FOUND'); e.code = 'NOT_FOUND'; throw e; }
          var data = snap.data() || {};
          var seats = (data.seats || []).slice();
          if (seats.some(function (s) { return s.uid === seat.uid; })) return data;
          if (seats.length >= (data.maxPlayers || 8)) { var e2 = new Error('FULL'); e2.code = 'FULL'; throw e2; }
          var used = seats.map(function (s) { return s.seat; });
          var free = 0;
          while (used.indexOf(free) >= 0) free++;
          // 진행 중인 방: 이번 핸드가 끝나고 다음 핸드부터 합류한다
          var playing = data.status === 'playing';
          var row = Object.assign({}, seat, { seat: free });
          if (playing) row.waitingNextHand = true;
          var next = seats.concat([row]);
          tx.update(ref, { seats: next, updatedAt: Date.now() });
          data.seats = next;
          return data;
        });
      });
    }), 12000, 'JOIN_TIMEOUT');
  };
  FirestoreBackend.prototype.leave = function (path, uid) {
    var db = O.db;
    return db.runTransaction(function (tx) {
      var ref = db.doc(path);
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) return null;
        var data = snap.data() || {};
        var seats = (data.seats || []).filter(function (s) { return s.uid !== uid; });
        var patch = { seats: seats, updatedAt: Date.now() };
        var humans = seats.filter(function (s) { return s && !s.isBot && s.uid; });
        /* v8.6.1 — 남은 사람이 있으면 방을 끝내지 않고 방장을 넘긴다 (접속 중인 사람 우선) */
        if (data.hostUid === uid && humans.length) {
          var pick = pickNextHost(humans, data.presence, Date.now());
          patch.hostUid = pick.uid; patch.hostName = pick.name;
        }
        if (!humans.length) { patch.status = 'ended'; }
        tx.update(ref, patch);
        data.seats = seats;
        return data;
      });
    });
  };
  /* 대기 중인 방 목록 (대시보드 로비) — 규칙상 로그인 사용자면 훑어볼 수 있는 공개 정보만 읽는다 */
  FirestoreBackend.prototype.list = function (coll, field, value, cb, err, opts) {
    if (!O.db) { if (err) err(new Error('no-db')); return function () { }; }
    var vals = String(value == null ? '' : value).split(',').filter(function (v) { return !!v; });
    var max = Math.max(1, Math.min(1000, Math.floor((opts && opts.max) || 30)));
    var q = O.db.collection(coll);
    q = (vals.length > 1) ? q.where(field, 'in', vals) : q.where(field, '==', vals[0] || value);
    var unsub = q.limit(max).onSnapshot(function (snap) {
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

  /* v8.2.0 — 경로로 저장소를 나눈다.
   *   holdem_rooms/*  → RTDB(방·좌석·게임 상태·내 패)
   *   그 밖(holdem_users · holdem_leaderboard) → Firestore(돈·기록, 기존 데이터 그대로)
   *   RTDB SDK 를 못 불러왔으면 방도 예전처럼 Firestore 로 동작한다. */
  var Fs = new FirestoreBackend();
  function HybridBackend() { this.rt = new RtdbBackend(); }
  HybridBackend.prototype.isRoom = function (path) { return rtOn() && !!rtRoomParts(path); };
  HybridBackend.prototype.get = function (p) { return this.isRoom(p) ? this.rt.get(p) : Fs.get(p); };
  HybridBackend.prototype.set = function (p, d) { return this.isRoom(p) ? this.rt.set(p, d) : Fs.set(p, d); };
  HybridBackend.prototype.merge = function (p, d) { return this.isRoom(p) ? this.rt.merge(p, d) : Fs.merge(p, d); };
  HybridBackend.prototype.update = function (p, d) { return this.isRoom(p) ? this.rt.update(p, d) : Fs.update(p, d); };
  HybridBackend.prototype.watch = function (p, cb, err) { return this.isRoom(p) ? this.rt.watch(p, cb, err) : Fs.watch(p, cb, err); };
  HybridBackend.prototype.tx = function (p, fn) { return this.isRoom(p) ? this.rt.tx(p, fn) : Fs.tx(p, fn); };
  HybridBackend.prototype.join = function (p, seat) { return this.isRoom(p) ? this.rt.join(p, seat) : Fs.join(p, seat); };
  HybridBackend.prototype.leave = function (p, uid) { return this.isRoom(p) ? this.rt.leave(p, uid) : Fs.leave(p, uid); };
  HybridBackend.prototype.list = function (coll, field, value, cb, err, opts) {
    if (coll === 'holdem_rooms' && rtOn()) return this.rt.list(coll, field, value, cb, err, opts);
    return Fs.list(coll, field, value, cb, err, opts);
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
    var v = -1, stop = false, lastErr = 0;
    function loop() {
      if (stop) return;
      self._fetch('/doc?path=' + encodeURIComponent(path) + '&v=' + v + '&uid=' + encodeURIComponent(O.uid || ''))
        .then(function (j) {
          if (stop) return;              // 구독을 끊은 뒤 도착한 응답은 버린다 (방을 나간 뒤 옛 스냅샷이 화면을 덮지 않게)
          netOk();
          if (j.v !== v) { v = j.v; cb(j.data); }
          if (!stop) setTimeout(loop, 120);
        }).catch(function (e) {
          if (stop) return;
          netRetry();
          var now = Date.now();
          if (err && now - lastErr > 5000) { lastErr = now; err(e); }
          if (!stop) setTimeout(loop, 800);
        });
    }
    loop();
    self.timers[key] = true;
    return function () { stop = true; };
  };
  /* 낙관적 동시성 제어: 읽은 문서 버전(v)이 그대로일 때만 쓴다. 충돌하면 다시 읽어 재시도 */
  HttpBackend.prototype.tx = function (path, fn) {
    var self = this, tries = 0;
    function attempt() {
      return self._fetch('/get?path=' + encodeURIComponent(path)).then(function (j) {
        var patch = fn(j.data == null ? null : j.data);
        if (!patch) return { skipped: true };
        return self._fetch('/cas', {
          method: 'POST',
          body: JSON.stringify({ path: path, v: (j.v == null ? -1 : j.v), data: patch })
        }).then(function (r) { return { rev: r.v }; });
      }).catch(function (e) {
        var msg = String((e && e.message) || e);
        if (msg.indexOf('CONFLICT') >= 0 && tries < 8) {
          tries++;
          return sleep(25 * tries).then(attempt);
        }
        throw e;
      });
    }
    return attempt();
  };
  HttpBackend.prototype.join = function (path, seat) {
    var self = this;
    return retryTransient(function () {
      return self._fetch('/join', { method: 'POST', body: JSON.stringify({ path: path, seat: seat }) })
        .then(function (j) { return j.data; });
    });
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

  /* ================= Firebase Realtime Database (RTDB) — 실시간 방 저장소 (v8.2.0) =================
   *  돈·기록(holdem_users · holdem_leaderboard)은 지금처럼 Firestore 에 두고,
   *  초당 읽기/쓰기가 많은 실시간 경로만 RTDB 로 옮겼다(읽기·쓰기 횟수 한도 없음).
   *
   *   /room_list/{code}          로비 목록용 가벼운 사본(방이 살아 있으면 계속 갱신)
   *   /rooms/{code}/meta         방 정보 + 좌석 + 채팅 + presence + pendingAction
   *                              → 트랜잭션 한 노드에서 처리(입장·나가기·좌석·채팅·액션 정리)
   *   /rooms/{code}/state        공개 게임 상태(보드·팟·턴·결과) — 방장이 턴마다 쓴다
   *   /rooms/{code}/hands/{uid}  내 홀카드 — 본인만 읽기(RTDB 규칙으로 막음), 쇼다운은 state 로 공개
   *   /presence/{uid}            접속 상태 — 창을 닫으면 onDisconnect 가 즉시 오프라인으로 바꾼다
   *   /invites/{uid}             친구 방 초대 — 받는 사람이 onValue 로 즉시 받는다
   * ============================================================================ */
  var RT = {
    cache: {},          // code → { meta, state }
    listAt: {},         // code → 마지막 room_list 반영 시각
    listTimer: {},      // code → room_list 반영 예약
    handCache: {},      // path → 마지막으로 받은 내 패
    presence: {},       // uid → { online, at, nick, ... }
    presenceSub: null,
    invites: {},        // sid → 초대장
    inviteSub: null,
    presTimer: null,
    presBg: false,
    invTimer: null
  };
  function rtOn() { return !!(O.rtdb && !MOCK); }
  function rtRoot() { return O.rtdb ? O.rtdb.ref() : null; }
  function rtRoomRef(code) { return O.rtdb.ref('rooms/' + code); }

  /* RTDB 는 undefined·NaN·키의 '.'/'/' 를 저장하지 못한다 → 저장 가능한 값으로 정리 */
  function rtClean(v, depth) {
    if (v === null || v === undefined) return null;
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? v : null;
    if (t === 'string' || t === 'boolean') return v;
    if (t === 'function' || t === 'symbol') return null;
    if (v instanceof Date) return v.getTime();
    if (t === 'object') {
      if ((depth || 0) > 6) return null;
      if (Array.isArray(v)) {
        return v.map(function (x) { return rtClean(x, (depth || 0) + 1); });
      }
      var out = {};
      Object.keys(v).forEach(function (k) {
        if (!k || k.indexOf('.') >= 0 || k.indexOf('/') >= 0) return;
        if (k === '__proto__' || k === 'constructor') return;
        var x = v[k];
        if (x === undefined) return;
        out[k] = rtClean(x, (depth || 0) + 1);
      });
      return out;
    }
    return null;
  }
  /* RTDB 는 빈 배열·null 구멍이 있으면 객체로 돌려준다 → 항상 배열로 */
  function asArr(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v.filter(function (x) { return x !== null && x !== undefined; });
    if (typeof v === 'object') {
      var keys = Object.keys(v).sort(function (a, b) { return Number(a) - Number(b); });
      var out = [];
      keys.forEach(function (k) { if (v[k] !== null && v[k] !== undefined) out.push(v[k]); });
      return out;
    }
    return [];
  }
  function asObj(v) { return (v && typeof v === 'object') ? v : {}; }

  /* 'holdem_rooms/CODE' · 'holdem_rooms/CODE/hands/uid' 해석 */
  function rtRoomParts(path) {
    var m = /^holdem_rooms\/([A-Za-z0-9_-]{1,40})(?:\/(.+))?$/.exec(String(path == null ? '' : path));
    if (!m) return null;
    var rest = m[2] || '';
    if (!rest) return { code: m[1], kind: 'room' };
    if (rest.indexOf('hands/') === 0) return { code: m[1], kind: 'hand', uid: rest.slice(6) };
    return { code: m[1], kind: 'other', rest: rest };
  }
  function rtCacheOf(code) {
    if (!RT.cache[code]) RT.cache[code] = { meta: null, state: null };
    return RT.cache[code];
  }

  /* 저장된 두 노드(meta·state)를 기존 방 문서 모양으로 합친다 */
  function roomDocOf(code) {
    var c = RT.cache[code];
    if (!c || !c.meta) return null;
    var m = c.meta;
    var doc = {};
    Object.keys(m).forEach(function (k) {
      if (k === 'pendingAction' || k === '_rev') return;
      doc[k] = m[k];
    });
    doc.id = code;
    if (!doc.code) doc.code = code;
    doc.seats = asArr(m.seats);
    doc.chat = asArr(m.chat);
    doc.presence = asObj(m.presence);
    if (c.state) {
      var g = {};
      Object.keys(c.state).forEach(function (k) { if (k !== '_rev') g[k] = c.state[k]; });
      g.community = asArr(g.community);
      g.seats = asArr(g.seats);
      g.pendingAction = m.pendingAction || null;
      g.lastActionSeq = Number(g.lastActionSeq || 0);
      doc.game = g;
    } else {
      doc.game = m.pendingAction ? { pendingAction: m.pendingAction } : null;
    }
    return doc;
  }

  /* 갱신 키 → RTDB 경로 (game.* → state, pendingAction → meta, 나머지 → meta) */
  function rtFieldPath(key) {
    var k = String(key || '');
    if (!k) return '';
    if (k.indexOf('game.') === 0) {
      var rest = k.slice(5);
      if (rest === 'pendingAction') return 'meta/pendingAction';
      return 'state/' + rest.replace(/\./g, '/');
    }
    return 'meta/' + k.replace(/\./g, '/');
  }
  /* 트랜잭션 콜백이 돌려준 patch 를 meta 노드 전체 값으로 접어 넣는다 */
  function rtApplyTxPatch(cur, patch) {
    var next = {};
    Object.keys(cur || {}).forEach(function (k) { next[k] = cur[k]; });
    Object.keys(patch || {}).forEach(function (key) {
      var parts = String(key).split('.');
      if (parts[0] === 'game') {
        // game 노드(state)는 트랜잭션 밖에서 쓴다 — 여기서는 액션만 meta 로
        if (parts[1] === 'pendingAction') setDeep(next, ['pendingAction'], rtClean(patch[key]));
        return;
      }
      setDeep(next, parts, rtClean(patch[key]));
    });
    return next;
  }
  function setDeep(obj, parts, val) {
    var t = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      var p = parts[i];
      if (!t[p] || typeof t[p] !== 'object') t[p] = {};
      t = t[p];
    }
    if (val === null) delete t[parts[parts.length - 1]];
    else t[parts[parts.length - 1]] = val;
  }

  /* ---------- 로비 목록 사본 유지 ---------- */
  function liteSeats(seats) {
    return asArr(seats).map(function (s) {
      return {
        seat: s.seat, uid: s.uid || null, name: s.name || '', isBot: !!s.isBot,
        chips: Number(s.chips || 0), left: !!s.left, waitingNextHand: !!s.waitingNextHand
      };
    });
  }
  function mirrorRoomList(code) {
    if (!rtOn() || !code) return;
    RT.listAt[code] = Date.now();
    var mref = rtRoomRef(code).child('meta');
    return mref.once('value').then(function (snap) {
      var m = snap.val();
      var lref = O.rtdb.ref('room_list/' + code);
      /* v8.2.0 — 방이 지워진 뒤 남은 접속 신호(presence)만으로 meta 가 다시 생기는 경우가 있다.
       *  방 코드·생성 시각이 없는 껍데기 meta 는 로비에 올리지 않고 정리한다. */
      if (!m || m.status === 'ended' || !m.code || !m.createdAt) { lref.remove().catch(function () { /* ignore */ }); return; }
      var lite = {
        code: code, name: m.name || '', hostUid: m.hostUid || '', hostName: m.hostName || '',
        maxPlayers: m.maxPlayers || 8, sb: m.sb || 0, bb: m.bb || 0, stack: m.stack || 0,
        status: m.status || 'waiting', createdAt: Number(m.createdAt || 0),
        updatedAt: Number(m.updatedAt || Date.now()),
        seats: liteSeats(m.seats), presence: m.presence || null,
        nearby: !!m.nearby, location: m.location || null
      };
      lref.set(rtClean(lite)).catch(function () { /* ignore */ });
    }).catch(function () { /* ignore */ });
  }
  /* 방에 쓴 직후 로비 사본을 맞춘다 (1.5초에 한 번만) */
  function afterRoomWrite(code) {
    if (!rtOn() || !code) return;
    var now = Date.now();
    if (now - (RT.listAt[code] || 0) < 1500) {
      if (!RT.listTimer[code]) {
        RT.listTimer[code] = setTimeout(function () {
          RT.listTimer[code] = null;
          mirrorRoomList(code);
        }, 1600);
      }
      return;
    }
    mirrorRoomList(code);
  }

  /* 잠깐 리스너를 붙여 그 경로의 현재 값을 한 번 받아 온다(트랜잭션 준비). 끝나면 떼는 함수를 돌려준다. */
  function rtSyncPath(ref) {
    return new Promise(function (resolve) {
      var done = false, off = null;
      function finish() {
        if (done) return;
        done = true;
        resolve(off);
      }
      var handler = function () { finish(); };
      try { ref.on('value', handler, function () { finish(); }); }
      catch (e) { finish(); return; }
      off = function () { try { ref.off('value', handler); } catch (e) { /* ignore */ } };
      setTimeout(finish, 1500);
    });
  }

  /* ---------- RTDB 백엔드 (방 전용) ---------- */
  function RtdbBackend() { }
  RtdbBackend.prototype.room = function (path) { return rtRoomParts(path); };

  RtdbBackend.prototype.get = function (path) {
    var info = rtRoomParts(path);
    var fs = Fs;
    if (!info) return fs.get(path);
    var code = info.code, c = rtCacheOf(code);
    if (info.kind === 'hand') {
      return rtRoomRef(code).child('hands/' + info.uid).once('value')
        .then(function (s) { return s.val() || null; });
    }
    if (info.kind === 'other') return Promise.resolve(null);
    return Promise.all([
      rtRoomRef(code).child('meta').once('value'),
      rtRoomRef(code).child('state').once('value')
    ]).then(function (r) {
      c.meta = r[0].val() || null;
      c.state = r[1].val() || null;
      return roomDocOf(code);
    });
  };

  RtdbBackend.prototype.set = function (path, data) {
    var info = rtRoomParts(path);
    if (!info) return Fs.set(path, data);
    var code = info.code, c = rtCacheOf(code);
    if (info.kind === 'hand') {
      var hv = rtClean(data || {});
      return rtRoomRef(code).child('hands/' + info.uid).set(hv)
        .then(function () { RT.handCache[code + '/' + info.uid] = hv; });
    }
    /* 방 만들기: meta·state 를 한 번의 멀티패스 쓰기로 */
    var meta = {}, state = null;
    Object.keys(data || {}).forEach(function (k) {
      if (k === 'game') { state = data.game || null; return; }
      meta[k] = data[k];
    });
    var m = rtClean(meta);
    var st = state ? rtClean(state) : null;
    var upd = {};
    upd[code + '/meta'] = m;
    if (st) upd[code + '/state'] = st;
    c.meta = m; c.state = st;
    return O.rtdb.ref('rooms').update(upd).then(function () {
      afterRoomWrite(code);
    });
  };

  RtdbBackend.prototype.merge = RtdbBackend.prototype.update = function (path, patch) {
    var info = rtRoomParts(path);
    if (!info) return Fs.merge(path, patch);
    var code = info.code;
    if (info.kind === 'hand') return this.set(path, Object.assign({}, RT.handCache[code + '/' + info.uid] || {}, patch));
    var upd = {};
    Object.keys(patch || {}).forEach(function (k) {
      var p = rtFieldPath(k);
      if (p) upd[p] = rtClean(patch[k]);
    });
    if (!Object.keys(upd).length) return Promise.resolve();
    return rtRoomRef(code).update(upd).then(function () {
      afterRoomWrite(code);
    });
  };

  /* 방 구독: meta + state 두 노드를 합쳐서 기존 방 문서 하나처럼 콜백한다 */
  RtdbBackend.prototype.watch = function (path, cb, err) {
    var info = rtRoomParts(path);
    if (!info) return Fs.watch(path, cb, err);
    var code = info.code;
    if (info.kind === 'hand') {
      var href = rtRoomRef(code).child('hands/' + info.uid);
      var hfn = function (snap) { cb(snap.val() || null); };
      var herr = function (e) { if (err) err(e); };
      try { href.on('value', hfn, herr); } catch (e) { if (err) err(e); return function () { }; }
      return function () { try { href.off('value', hfn); } catch (e) { /* ignore */ } };
    }
    if (info.kind === 'other') return function () { };
    var c = rtCacheOf(code);
    var startedAt = Date.now(), seen = false, closed = false, timer = null, late = null;
    function fire() {
      if (closed) return;
      var doc = roomDocOf(code);
      if (!doc) {
        // 아직 서버 응답 전(로컬 캐시 비어 있음)일 수 있으니 2.5초까지는 '없음'으로 단정하지 않는다
        if (!seen && (Date.now() - startedAt) < 2500) {
          if (!late) late = setTimeout(function () { late = null; fire(); }, 2600);
          return;
        }
        cb(null);
        return;
      }
      seen = true;
      cb(doc);
    }
    function emit() {
      if (closed) return;
      if (timer) return;                       // 여러 노드가 동시에 올 때 한 번만 그린다
      timer = setTimeout(function () { timer = null; if (!closed) fire(); }, 12);
    }
    var metaRef = rtRoomRef(code).child('meta');
    var stateRef = rtRoomRef(code).child('state');
    var mfn = function (snap) { c.meta = snap.val() || null; emit(); };
    var sfn = function (snap) { c.state = snap.val() || null; emit(); };
    var efn = function (e) { if (err) err(e); };
    try {
      metaRef.on('value', mfn, efn);
      stateRef.on('value', sfn, efn);
    } catch (e) { if (err) err(e); return function () { }; }
    return function () {
      closed = true;
      if (timer) clearTimeout(timer);
      if (late) clearTimeout(late);
      try { metaRef.off('value', mfn); } catch (e) { /* ignore */ }
      try { stateRef.off('value', sfn); } catch (e) { /* ignore */ }
    };
  };

  /* 트랜잭션: meta 노드 하나에서 읽고-계산-쓰기 (좌석·채팅·방장·액션 정리 전부 여기서) */
  RtdbBackend.prototype.tx = function (path, fn) {
    var info = rtRoomParts(path);
    if (!info || info.kind !== 'room') return Fs.tx(path, fn);
    var self = this, code = info.code;
    var metaRef = rtRoomRef(code).child('meta');
    var lastErr = null, lastDoc = null;
    return withTimeout(retryTransient(function () {
      /* v8.2.0 — RTDB 트랜잭션은 그 경로가 한 번이라도 동기화(리스너 수신)되어 있어야
       *  현재 값을 받아 계산한다. 리스너 없이 부르면 null 로 시작해 곧바로 취소되기 때문에,
       *  잠깐 리스너를 붙여 첫 값을 받은 뒤 트랜잭션을 건다(끝나면 뗀다). */
      return rtSyncPath(metaRef).then(function (off) {
        return metaRef.transaction(function (cur) {
          if (cur == null) return;
          var doc = {};
          Object.keys(cur).forEach(function (k) { if (k !== 'pendingAction' && k !== '_rev') doc[k] = cur[k]; });
          doc.id = code; doc.code = cur.code || code;
          doc.seats = asArr(cur.seats); doc.chat = asArr(cur.chat); doc.presence = asObj(cur.presence);
          doc.game = { pendingAction: cur.pendingAction || null };
          lastDoc = doc;
          var patch;
          try { patch = fn(doc); } catch (e) { lastErr = e; throw e; }
          if (!patch) return;                        // 변경 없음 → 중단
          if (typeof patch.then === 'function') { lastErr = new Error('ASYNC_TX'); throw lastErr; }
          var next = rtApplyTxPatch(cur, patch);
          next._rev = Number(cur._rev || 0) + 1;
          return next;
        }, undefined, false).then(function (r) { if (off) { try { off(); } catch (e) { /* ignore */ } } return r; },
                                  function (e) { if (off) { try { off(); } catch (e) { /* ignore */ } } throw e; });
      });
    }), 12000, 'TX_TIMEOUT').then(function (res) {
      if (!res || !res.committed) {
        if (lastErr) throw lastErr;
        return { skipped: true };
      }
      var v = res.snapshot ? res.snapshot.val() : null;
      if (v) { rtCacheOf(code).meta = v; }
      afterRoomWrite(code);
      return { rev: v ? Number(v._rev || 0) : 0 };
    }, function (err) {
      throw (lastErr || err);
    });
  };

  RtdbBackend.prototype.join = function (path, seat) {
    var self = this, info = rtRoomParts(path);
    if (!info) return Fs.join(path, seat);
    var code = info.code, got = null;
    return withTimeout(retryTransient(function () {
      return self.tx(path, function (data) {
        if (!data) { var e0 = new Error('NOT_FOUND'); e0.code = 'NOT_FOUND'; throw e0; }
        var seats = asArr(data.seats).slice();
        if (seats.some(function (s) { return s && s.uid === seat.uid; })) { got = data; return null; }
        if (seats.length >= (Number(data.maxPlayers) || 8)) { var e2 = new Error('FULL'); e2.code = 'FULL'; throw e2; }
        var used = seats.map(function (s) { return s.seat; });
        var free = 0;
        while (used.indexOf(free) >= 0) free++;
        var playing = data.status === 'playing';
        var row = Object.assign({}, seat, { seat: free });
        if (playing) row.waitingNextHand = true;
        var next = seats.concat([row]);
        var out = Object.assign({}, data, { seats: next });
        got = out;
        return { seats: rtClean(next), updatedAt: Date.now() };
      });
    }), 12000, 'JOIN_TIMEOUT').then(function (res) {
      if (res && res.committed === false && !got) return null;
      return got || self.get(path);
    });
  };

  RtdbBackend.prototype.leave = function (path, uid) {
    var self = this, info = rtRoomParts(path);
    if (!info) return Fs.leave(path, uid);
    return retryTransient(function () {
      return self.tx(path, function (data) {
        if (!data) return null;
        var seats = asArr(data.seats).filter(function (s) { return s && s.uid !== uid; });
        var patch = { seats: rtClean(seats), updatedAt: Date.now() };
        var humans = seats.filter(function (s) { return s && !s.isBot && s.uid; });
        /* v8.6.1 — 남은 사람이 있으면 방을 끝내지 않고 방장을 넘긴다 (접속 중인 사람 우선) */
        if (data.hostUid === uid && humans.length) {
          var pick = pickNextHost(humans, data.presence, Date.now());
          patch.hostUid = pick.uid; patch.hostName = pick.name;
        }
        if (!humans.length) patch.status = 'ended';
        return patch;
      });
    }).then(function (res) {
      return res;
    }, function () { return null; });
  };

  /* 대기 중인 방 목록 — RTDB /room_list 를 그대로 구독한다 */
  RtdbBackend.prototype.list = function (coll, field, value, cb, err, opts) {
    if (coll !== 'holdem_rooms' || !rtOn()) return Fs.list(coll, field, value, cb, err, opts);
    var vals = String(value == null ? '' : value).split(',').filter(function (v) { return !!v; });
    var ref = O.rtdb.ref('room_list');
    var fn = function (snap) {
      var val = snap.val() || {};
      var out = [];
      Object.keys(val).forEach(function (k) {
        var r = val[k];
        if (!r || typeof r !== 'object') return;
        if (vals.length && vals.indexOf(String(r.status)) < 0) return;
        var o = {};
        Object.keys(r).forEach(function (f) { o[f] = r[f]; });
        o.id = k;
        if (!o.code) o.code = k;
        o.seats = asArr(r.seats);
        o.presence = asObj(r.presence);
        out.push(o);
      });
      cb(out);
    };
    var ecb = function (e) { if (err) err(e); };
    try { ref.on('value', fn, ecb); } catch (e) { if (err) err(e); return function () { }; }
    return function () { try { ref.off('value', fn); } catch (e) { /* ignore */ } };
  };

  /* ---------- 방 완전 삭제(버려진 방 정리) ---------- */
  function removeRoomEverywhere(code) {
    if (!rtOn() || !code) return Promise.resolve();
    var r = rtRoomRef(code);
    delete RT.cache[code];
    /* hands 는 $uid 마다만 지울 수 있다(상위 hands 에는 쓰기 규칙이 없다) → 좌석의 uid 별로 지운다 */
    return r.child('meta').once('value').then(function (snap) {
      var m = snap.val() || {};
      var uids = asArr(m.seats).map(function (x) { return x && x.uid; }).filter(function (u) { return !!u; });
      var jobs = [
        r.child('meta').remove().catch(function () { }),
        r.child('state').remove().catch(function () { }),
        r.child('chat').remove().catch(function () { }),
        O.rtdb.ref('room_list/' + code).remove().catch(function () { })
      ];
      uids.forEach(function (u) { jobs.push(r.child('hands/' + u).remove().catch(function () { })); });
      jobs.push(r.child('hands').remove().catch(function () { }));   // 규칙상 못 지우면 조용히 넘어간다
      return Promise.all(jobs);
    }).catch(function () { });
  }

  /* ---------- 접속 상태 (presence) ---------- */
  function presencePayload() {
    var d = (window.HM && window.HM.decor) ? (function () { try { return window.HM.decor(); } catch (e) { return null; } })() : null;
    return {
      online: true, at: Date.now(), nick: nick(), uid: O.uid,
      av: d ? d.av : null, fr: d ? d.fr : null, ti: d ? d.ti : null
    };
  }
  function stopGlobalPresence() {
    if (RT.presTimer) { clearInterval(RT.presTimer); RT.presTimer = null; }
    if (!O.rtdb || !O.uid) return;
    try {
      var ref = O.rtdb.ref('presence/' + O.uid);
      ref.onDisconnect().cancel();
      ref.update({ online: false, at: Date.now() });
    } catch (e) { /* ignore */ }
  }
  function startGlobalPresence() {
    if (!rtOn() || !O.uid) return;
    var ref = O.rtdb.ref('presence/' + O.uid);
    function ping(force) {
      if (!rtOn() || !O.uid) return;
      var data = presencePayload();
      if (RT.presBg) data.bg = true;
      ref.update(data).catch(function () { /* 규칙/연결 문제는 조용히 */ });
    }
    RT.pingPresence = ping;
    try {
      // 창을 닫거나 연결이 끊기면 서버가 곧바로 오프라인으로 바꾼다
      ref.onDisconnect().update({ online: false, at: firebase.database.ServerValue.TIMESTAMP });
    } catch (e) { /* ignore */ }
    ping(true);
    if (RT.presTimer) clearInterval(RT.presTimer);
    RT.presTimer = setInterval(function () { ping(); }, 30000);
    if (!RT.visHooked) {
      RT.visHooked = true;
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden' || document.hidden) { RT.presBg = true; return; }
        RT.presBg = false;
        if (RT.pingPresence) RT.pingPresence(true);
      });
    }
    watchGlobalPresence();
    watchMyInvites();
  }
  function watchGlobalPresence() {
    if (!rtOn() || RT.presenceSub) return;
    var ref = O.rtdb.ref('presence');
    var fn = function (snap) {
      RT.presence = snap.val() || {};
      if (window.HM && HM.onLb) { try { HM.onLb(); } catch (e) { /* ignore */ } }
      if (window.HM && HM.onInvite) { try { HM.onInvite(); } catch (e) { /* ignore */ } }
    };
    var ecb = function () { /* 로그인 전이면 권한 오류 — 로그인 뒤 다시 붙인다 */ };
    try { ref.on('value', fn, ecb); } catch (e) { return; }
    RT.presenceSub = function () { try { ref.off('value', fn); } catch (e) { /* ignore */ } RT.presenceSub = null; };
  }
  function rtPresenceOf(uid) {
    var u = String(uid || '');
    if (!u) return null;
    var p = RT.presence[u];
    return (p && typeof p === 'object') ? p : null;
  }
  function rtPresenceByNick(name) {
    var nk = String(name || '').trim().toLowerCase();
    if (!nk) return null;
    var keys = Object.keys(RT.presence || {});
    for (var i = 0; i < keys.length; i++) {
      var p = RT.presence[keys[i]];
      if (p && String(p.nick || '').trim().toLowerCase() === nk) return { uid: keys[i], p: p };
    }
    return null;
  }

  /* ---------- 친구 방 초대 (invites) ---------- */
  function watchMyInvites() {
    if (!rtOn() || !O.uid) return;
    if (RT.inviteSub) { try { RT.inviteSub(); } catch (e) { /* ignore */ } RT.inviteSub = null; }
    var ref = O.rtdb.ref('invites/' + O.uid);
    var fn = function (snap) {
      RT.invites = snap.val() || {};
      if (window.HM && HM.onInvite) { try { HM.onInvite(); } catch (e) { /* ignore */ } }
      if (window.HM && HM.onLb) { try { HM.onLb(); } catch (e) { /* ignore */ } }
    };
    try { ref.on('value', fn, function () { /* ignore */ }); } catch (e) { return; }
    RT.inviteSub = function () { try { ref.off('value', fn); } catch (e) { /* ignore */ } RT.inviteSub = null; };
    // 만료된 초대장은 조용히 치운다(30초에 한 번)
    if (RT.invTimer) clearInterval(RT.invTimer);
    RT.invTimer = setInterval(function () {
      if (!rtOn() || !O.uid) return;
      var now = Date.now();
      Object.keys(RT.invites || {}).forEach(function (sid) {
        var inv = RT.invites[sid];
        if (inv && Number(inv.exp || 0) > 0 && Number(inv.exp) <= now) {
          try { O.rtdb.ref('invites/' + O.uid + '/' + sid).remove(); } catch (e) { /* ignore */ }
        }
      });
    }, 30000);
  }
  function rtInviteSend(targetUid, inv) {
    if (!rtOn() || !targetUid || !inv) return Promise.reject(new Error('NO_RTDB'));
    var sid = String(inv.sid || ('i' + Date.now().toString(36)));
    var body = rtClean(Object.assign({}, inv, { sid: sid }));
    return O.rtdb.ref('invites/' + targetUid + '/' + sid).set(body);
  }
  function rtInviteList() {
    var now = Date.now(), out = [];
    Object.keys(RT.invites || {}).forEach(function (sid) {
      var inv = RT.invites[sid];
      if (!inv || typeof inv !== 'object') return;
      if (!(Number(inv.exp || 0) > now)) return;
      out.push(inv);
    });
    return out;
  }
  function rtInviteClear(sid) {
    if (!rtOn() || !O.uid || !sid) return;
    try { O.rtdb.ref('invites/' + O.uid + '/' + sid).remove(); } catch (e) { /* ignore */ }
  }
  function rtUserByNick(name) {
    var hit = rtPresenceByNick(name);
    return hit ? hit.uid : '';
  }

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

  /* v8.1.1 — 지갑 칩이 만원 미만일 때 보여 주는 카드.
   *  v8.0.0 원화 개편으로 기존 계정은 돈이 전부 통장에 있어 지갑이 0원이다.
   *  예전에는 입장 자체가 조용히 막혀 '빈 테이블 + 0원'으로 남았다. */
  function chipShortCard() {
    var chips = Math.max(0, Math.floor((O.profile && O.profile.chips) || 0));
    if (chips >= MIN_UNIT) return '';
    var bank = Math.max(0, Math.floor((O.profile && O.profile.bank) || 0));
    if (bank >= MIN_UNIT) {
      return '<div class="warn">💱 지갑 칩이 ' + won(chips) + '이에요. 통장에 ' + won(bank) + '이 있어요 — 칩으로 바꾸면 바로 테이블에 앉을 수 있어요.' +
        '<button class="btn primary block" type="button" data-act="exchange-all" style="margin-top:8px">통장 ' + won(bank) + ' → 칩으로 바꾸기</button></div>';
    }
    return '<div class="warn">지갑도 통장도 비었어요. 🎟 쿠폰 입력이나 ⚡ 빠른 8인 대전으로 칩을 모은 뒤 다시 들어와 주세요.</div>' +
      '<button class="btn ghost block" type="button" data-act="go-home">홈으로 (쿠폰·빠른 대전)</button>';
  }

  /* 대기실에서 통장 → 칩 환전: 한 번에 바꾸고 내 좌석 칩을 방 문서에 반영한다 */
  function exchangeAllHere() {
    var A = App || window.HoldemApp;
    var r = null;
    try { r = A && A.exchangeBuyAll ? A.exchangeBuyAll() : null; } catch (e) { r = null; }
    if (!r || !r.ok) { toast((r && r.msg) || '환전하지 못했어요'); return false; }
    toast(r.msg);
    O.needChips = false;
    publishMyChips();
    paintAccount(); paintOnline();
    return true;
  }

  /* 내 좌석 칩(=지갑 잔고)을 방 문서에 반영 — 대기실에서 환전한 사람을 방장이 다음 핸드에 앉힌다 */
  function publishMyChips() {
    if (!O.roomId || !O.uid || !O.room) return Promise.resolve(null);
    var chips = Math.max(0, Math.floor((O.profile && O.profile.chips) || 0));
    return commitRoom(function (data) {
      if (!data || !Array.isArray(data.seats)) return null;
      var changed = false;
      var list = data.seats.map(function (s) {
        if (!s || s.uid !== O.uid) return s;
        if (Number(s.chips || 0) === chips && !s.needChips) return s;
        changed = true;
        var out = Object.assign({}, s);
        out.chips = chips;
        delete out.needChips;
        return out;
      });
      return changed ? { seats: list, updatedAt: Date.now() } : null;
    }, '좌석 칩 갱신');
  }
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
  function inviteQrSvg() {
    var url = location.origin + location.pathname + (O.room ? '?room=' + roomCode() : '');
    try {
      if (window.HoldemQR) return window.HoldemQR.svg(url, { quiet: 3 });
    } catch (e) { /* 너무 길면 QR 없이 */ }
    return '';
  }

  /* ================= 연결 상태 · 재동기화 ================= */
  function netOk() {
    if (O.net === 'ok') return;
    O.net = 'ok'; O.resyncTries = 0;
    paintOnline(); paintAccount();
    if (O.roomId) updateRoomBar();
  }
  function netRetry() {
    if (O.net === 'retry') return;
    O.net = 'retry';
    paintOnline(); paintAccount();
    if (O.roomId) updateRoomBar();
  }
  function scheduleResync() {
    if (O.resubTimer || !O.roomId) return;
    var wait = Math.min(8000, 500 * Math.pow(2, O.resyncTries || 0));
    O.resyncTries = (O.resyncTries || 0) + 1;
    O.resubTimer = setTimeout(function () { O.resubTimer = null; resync(); }, wait);
  }
  /* 연결이 돌아오면 최신 방 상태·내 패를 다시 받아 화면을 맞춘다 */
  function resync(resume) {
    if (!O.roomId || !O.backend || !O.user) return Promise.resolve();
    O.resyncCount = (O.resyncCount || 0) + 1;
    var path = roomPath();
    var jobs = [];
    jobs.push(O.backend.get(path).then(function (room) {
      if (!room) { if (O.roomId) { toast('방이 닫혔어요'); leaveRoom(true); } return; }
      onRoom(room);
    }));
    if (O.uid) {
      jobs.push(O.backend.get(path + '/hands/' + O.uid).then(function (h) {
        if (!h) return;
        O.myCards = h.cards || [];
        O.myCardsHand = h.handNo;
      }).catch(function () { /* 규칙상 못 읽으면 그대로 */ }));
    }
    return Promise.all(jobs).then(function () {
      netOk();
      pingPresence();
      if (!O.unsubRoom) subscribeRoom();
      if (O.phase === 'playing' && !O.isHost) renderGuest();
      if (O.isHost && O.engine) {
        if (resume) resumeHostClock();
        else if (O.engine.toAct !== null && !O.turnTimer) hostLoop();
      }
    }).catch(function () { netRetry(); scheduleResync(); });
  }

  /* 로비 목록에서 신호가 LOBBY_TTL_MS(90초) 넘게 없는 유령 방을 뺀다.
   *  방금 만든 방은 createdAt/updatedAt 이 지금이라 그대로 보인다. */
  function stampAny(v) {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'object') {
      if (typeof v.seconds === 'number') return v.seconds * 1000;
      if (typeof v.toMillis === 'function') { try { return v.toMillis(); } catch (e) { /* ignore */ } }
    }
    return 0;
  }
  function freshLobbyRooms(rooms, now) {
    now = now || Date.now();
    return (rooms || []).filter(function (r) {
      if (!r) return false;
      if (r.status && r.status !== 'waiting' && r.status !== 'playing') return false;
      var last = Math.max(stampAny(r.updatedAt), stampAny(r.createdAt));
      var pres = r.presence || {};
      Object.keys(pres).forEach(function (k) { last = Math.max(last, stampAny(pres[k])); });
      return last > 0 && (now - last) < LOBBY_TTL_MS;
    });
  }

  /* ================= v7.4 — 버려진 방 자동 정리 =================
   * 섯다 v2.19.0 은 실시간 서버(Firebase RTDB)의 onDisconnect 로 방장이 사라진 방을
   * 서버가 스스로 지운다. 홀덤은 Firestore 라 그런 자동 삭제가 없어서, 브라우저를 그냥
   * 닫고 나간 방이 'waiting'/'playing' 인 채로 계속 쌓인다(로비는 90초 뒤 숨기지만 문서는 남는다).
   *   → 로비를 보는 로그인 사용자가, 3시간 넘게 아무 신호(updatedAt·createdAt·presence)도
   *     없는 방을 'ended' 로 닫는다. 살아 있는 방은 presence 하트비트(8초)가 계속 남으므로
   *     건드리지 않고, 내가 들어가 있는 방도 건드리지 않는다.
   *   · 쓰기 전에 방 문서를 다시 읽어 그 사이 누가 들어왔는지 한 번 더 확인한다.
   *   · 한 번에 3개까지, 10분에 한 번만 살핀다(로비 스냅샷이 presence 마다 오기 때문).
   * ========================================================= */
  function roomLastSignal(r) {
    var last = Math.max(stampAny(r && r.updatedAt), stampAny(r && r.createdAt));
    var pres = (r && r.presence) || {};
    Object.keys(pres).forEach(function (k) { last = Math.max(last, stampAny(pres[k])); });
    return last;
  }
  function idleRoomsOf(rooms, now) {
    now = now || Date.now();
    return (rooms || []).filter(function (r) {
      if (!r || !r.id) return false;
      if (r.status !== 'waiting' && r.status !== 'playing') return false;
      if (O.roomId && (r.id === O.roomId || r.code === O.roomId)) return false;
      var last = roomLastSignal(r);
      if (!(last > 0)) return false;
      if ((now - last) >= IDLE_END_MS) return true;
      /* v8.2.0 — RTDB 로 옮기면서 onDisconnect 가 접속 상태를 즉시 지운다.
       *  신호는 최근이지만 접속 중인 사람이 한 명도 없는 채 10분이 지난 방도 버려진 방으로 본다. */
      var pres = (r && r.presence) || {};
      var live = Object.keys(pres).some(function (k) { return (now - Number(pres[k] || 0)) < 90000; });
      return !live && (now - last) >= EMPTY_END_MS;
    }).slice(0, IDLE_END_MAX);
  }
  function autoEndIdleRooms(rooms) {
    if (!O.user || !O.backend || !O.backend.merge) return 0;
    if (O.autoEnding) return 0;
    var now = Date.now();
    if (O.autoEndAt && (now - O.autoEndAt) < IDLE_END_GAP_MS) return 0;
    var idle = idleRoomsOf(rooms, now);
    O.autoEndAt = now;
    if (!idle.length) return 0;
    O.autoEnding = true;
    var jobs = idle.map(function (r) {
      var path = 'holdem_rooms/' + r.id;
      return Promise.resolve(O.backend.get(path)).then(function (fresh) {
        if (!fresh) return null;
        if (fresh.status !== 'waiting' && fresh.status !== 'playing') return null;
        var last = roomLastSignal(fresh);
        var pres = fresh.presence || {};
        var live = Object.keys(pres).some(function (k) { return (Date.now() - Number(pres[k] || 0)) < 90000; });
        var old = (last > 0 && (Date.now() - last) >= IDLE_END_MS);
        if (!old && !(!live && (last > 0 && (Date.now() - last) >= EMPTY_END_MS))) return null;   // 그 사이 누가 들어왔다
        /* v8.2.0 — RTDB 방은 표시만 남기지 않고 노드째 지운다(유령 방이 쌓이지 않게) */
        if (rtOn()) {
          return removeRoomEverywhere(r.id).then(function () { O.autoEnded = (O.autoEnded || 0) + 1; return r.id; });
        }
        return Promise.resolve(O.backend.merge(path, { status: 'ended', closedBy: 'auto', closedAt: Date.now() }))
          .then(function () { O.autoEnded = (O.autoEnded || 0) + 1; return r.id; });
      }).catch(function () { return null; });
    });
    Promise.all(jobs).then(function () { O.autoEnding = false; }, function () { O.autoEnding = false; });
    return idle.length;
  }
  function refreshLobbyOnResume() {
    if (!O.user || !O.backend) return;
    var stale = !O.lobbyUnsub || O.lobbyState === 'error' || !O.lobbyAt || (Date.now() - O.lobbyAt) > 8000;
    if (stale) startLobbyWatch();
  }
  /* 폰 화면을 다시 켜거나 다른 앱에서 돌아왔을 때 즉시 최신 상태로 복구한다 */
  function handleResume(reason) {
    if (reason === 'visibilitychange' && document.visibilityState && document.visibilityState !== 'visible' && document.hidden) return;
    O.resyncTries = 0;
    if (O.roomId) {
      // 리스너가 끊겼으면 먼저 다시 붙이고, 최신 방 상태·내 패를 받는다
      if (!O.unsubRoom) subscribeRoom();
      else {
        if (!O.presenceTimer) startPresence();
        if (!O.watchdogTimer) startWatchdog();
      }
      resync(true);
    } else {
      refreshLobbyOnResume();
    }
  }

  /* ================= 위치 ================= */
  function geoApi() {
    return (navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function') ? navigator.geolocation : null;
  }
  function requestPosition(timeoutMs) {
    return new Promise(function (resolve) {
      var geo = geoApi();
      if (!geo) { O.geoError = 'unsupported'; resolve(null); return; }
      var done = false;
      var limit = timeoutMs || 5000;
      var timer = setTimeout(function () {
        if (done) return;
        done = true; O.geoError = 'timeout'; resolve(null);
      }, limit + 500);
      try {
        geo.getCurrentPosition(function (pos) {
          if (done) return;
          done = true; clearTimeout(timer); O.geoError = '';
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy });
        }, function (err) {
          if (done) return;
          done = true; clearTimeout(timer);
          O.geoError = (err && err.code === 1) ? 'denied' : 'error';
          resolve(null);
        }, { enableHighAccuracy: false, timeout: limit, maximumAge: 60000 });
      } catch (e) {
        clearTimeout(timer); O.geoError = 'error'; resolve(null);
      }
    });
  }
  function findNearby() {
    if (!O.user) { toast('로그인하면 근처 방을 찾을 수 있어요'); openAccount(); return; }
    O.nearbyMode = true;
    if (!geoApi()) { O.nearbyState = 'unsupported'; paintOnline(); if (App.paintHome) App.paintHome(); return; }
    O.nearbyState = 'loading';
    paintOnline(); if (App.paintHome) App.paintHome();
    requestPosition(6000).then(function (pos) {
      if (!O.nearbyMode) return;
      if (!pos) { O.nearbyState = (O.geoError === 'denied') ? 'denied' : 'error'; }
      else { O.myPos = pos; O.nearbyState = 'ready'; }
      paintOnline(); if (App.paintHome) App.paintHome();
    });
  }
  function hideNearby() {
    O.nearbyMode = false;
    O.nearbyState = 'idle';
    paintOnline(); if (App.paintHome) App.paintHome();
  }
  function nearbyList() {
    if (!O.nearbyMode || O.nearbyState !== 'ready' || !O.myPos) return [];
    return H.nearbyRooms(freshLobbyRooms(O.lobby || []), O.myPos, NEARBY_RADIUS_KM, { excludeId: O.roomId });
  }
  function nearbyRowsHtml() {
    if (O.nearbyState === 'loading') return '<div class="lc-note">내 위치를 확인하는 중…</div>';
    if (O.nearbyState === 'denied') return '<div class="lc-note">위치 권한이 꺼져 있어요. 주소창에서 위치를 허용하면 근처 방이 자동으로 떠요. 그동안 코드·QR로 입장할 수 있어요.</div>';
    if (O.nearbyState === 'unsupported') return '<div class="lc-note">이 브라우저에서는 위치를 쓸 수 없어요. 코드나 QR로 입장해 주세요.</div>';
    if (O.nearbyState === 'error') return '<div class="lc-note">위치를 확인하지 못했어요. 잠시 뒤 다시 찾거나 코드·QR로 입장해 주세요.</div>';
    var items = nearbyList();
    if (!items.length) return '<div class="lc-note">반경 ' + NEARBY_RADIUS_KM + 'km 안에 열린 방이 없어요. 방을 만들 때 <b>📍 근처 방 공개</b>를 켜 두면 여기에 떠요.</div>';
    return items.map(function (it) {
      var room = it.room;
      var seats = (room.seats || []).filter(function (s) { return s && !s.left; });
      var code = room.code || room.id || '';
      var host = room.hostName || (seats[0] && seats[0].name) || '방장';
      var playing = room.status === 'playing';
      return '<div class="lrow near' + (playing ? ' playing' : '') + '">' +
        '<span class="lav">' + esc(String(host).slice(0, 1).toUpperCase()) + '</span>' +
        '<span class="lmeta"><b>' + esc(room.name || (host + '의 방')) + (playing ? '<i class="lplay">게임 중</i>' : '') + '</b>' +
        '<span><i class="ndist">' + esc(it.label) + '</i> · ' + seats.length + '/' + (room.maxPlayers || 8) + '명</span></span>' +
        '<button class="ljoin' + (playing ? ' mid' : '') + '" type="button" data-join="' + esc(code) + '">' + (playing ? '중도 입장' : '입장') + '</button></div>';
    }).join('');
  }
  /* 빠른 경로: 문서의 특정 필드만 원자적으로 덮어쓴다(읽기 없음).
   *  Firestore 의 update 는 주어진 경로만 바꾸므로 다른 사람이 쓴 필드(하트비트·pendingAction)를 건드리지 않는다.
   *  일시 장애·경합은 지수 백오프로 다시 시도. */
  function commitFields(patch, what, attempt) {
    if (!O.roomId || !O.backend) return Promise.resolve(null);
    var tries = attempt || 0;
    var rid = O.roomId, path = roomPath();
    // writeChain 으로 직렬화: presence·트랜잭션·상태 쓰기가 같은 방 문서에서 동시에 겹치지 않는다
    return enqueueWrite(function () {
      if (O.roomId !== rid || !O.backend) return { skipped: true };
      return O.backend.update(path, patch).then(function () {
        netOk();
        O.lastRoomWriteAt = Date.now();
        return true;
      });
    }).then(function (res) {
      if (res && res.skipped) return null;
      return res === true;
    }, function (err) {
      var code = String((err && (err.code || err.message)) || err);
      /* v8.1.1 — Firestore 할당량 초과(resource-exhausted/429/quota)도 일시 오류로 보고 백오프 재시도 */
      var transient = /CONFLICT|unavailable|network|failed to fetch|timeout|deadline|HTTP 5|internal|aborted|failed-precondition|resource-exhausted|quota|429/i.test(code);
      if (transient && tries < ACTION_BACKOFF.length) {
        netRetry();
        return sleep(ACTION_BACKOFF[Math.min(tries, ACTION_BACKOFF.length - 1)])
          .then(function () { return commitFields(patch, what, tries + 1); });
      }
      netRetry();
      if (!transient) handleErr(err, what || '저장');
      return null;
    });
  }

  /* 방 문서를 트랜잭션으로 고친다: 실패·충돌·방장 상실을 한 곳에서 처리 */
  function commitRoom(fn, what) {
    if (!O.roomId || !O.backend) return Promise.resolve(null);
    var rid = O.roomId, path = roomPath();
    return enqueueWrite(function () {
      if (O.roomId !== rid || !O.backend) return { skipped: true };
      return O.backend.tx(path, fn).then(function (res) {
        netOk();
        O.lastRoomWriteAt = Date.now();
        return res;
      });
    }).then(function (res) {
      return res;
    }, function (err) {
      var code = String((err && (err.code || err.message)) || err);
      if (code.indexOf('HOST_LOST') >= 0) {
        dropHostEngine();
        toast('방장 권한이 다른 사람에게 넘어갔어요');
        return null;
      }
      netRetry();
      if (/CONFLICT|aborted|failed-precondition/i.test(code)) { scheduleResync(); return null; }
      if (/unavailable|network|failed to fetch|timeout|deadline|HTTP 5|internal/i.test(code)) { scheduleResync(); return null; }
      handleErr(err, what || '저장');
      return null;
    });
  }

  /* ================= 대시보드 로비: 대기 중인 방 목록 ================= */
  function startLobbyWatch() {
    stopLobbyWatch();
    if (!O.user || !O.backend) return;
    O.lobbyState = 'loading';
    var reported = false;
    try {
      O.lobbyUnsub = O.backend.list('holdem_rooms', 'status', 'waiting,playing', function (rooms) {
        O.lobby = rooms || [];
        O.lobbyState = 'ready';
        O.lobbyAt = Date.now();
        autoEndIdleRooms(O.lobby);            // v7.4 — 오래 버려진 방은 이때 정리된다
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
      // SDK·로그인 복원이 아직이면 "잠시만 기다려 주세요"로 튕기지 않고 준비되면 이어서 입장한다
      if (!((MOCK || O.db) && O.authResolved) && O.sdk !== 'failed' && !FB.failed) {
        ensureOnlineReady(8000).then(function (ok) {
          if (O.user) { joinByCode(c); return; }
          if (!ok) { initFirebase(); }
          O.pendingJoin = c;
          openAccount();
          toast('로그인하면 ' + c + ' 방으로 들어갈게요');
        });
        return;
      }
      O.pendingJoin = c;
      openAccount();
      toast('로그인하면 ' + c + ' 방으로 들어갈게요');
      return;
    }
    joinRoom(c);
  }

  // 무료 리필은 없어졌다 — 칩은 쿠폰이나 ⚡ 빠른 8인 대전으로만 벌어온다
  function refill() {
    if (App && App.openNeedChips) { App.openNeedChips(); return; }
    if (App && App.openCoupons) App.openCoupons();
  }

  /* 꾸미기(아바타·테두리·칭호·배경) — 방 좌석에 함께 실어 서로에게 보이게 한다 */
  function myDecor() {
    if (!window.HM || typeof window.HM.decor !== 'function') return null;
    try { return window.HM.decor(); } catch (e) { return null; }
  }
  function attachDecor(st, defs) {
    if (!st || !st.seats) return st;
    st.seats.forEach(function (s, i) {
      var d = defs && defs[i] ? defs[i].decor : null;
      if (d) s.decor = d;
    });
    return st;
  }
  /* 꾸미기를 방 좌석에 다시 실어 보낸다.
     · 꾸미기를 바꾸면 내 자리 아바타·테두리·칭호(+관리자 배지)가 상대 화면에도 바로 바뀐다
     · 방 문서 쓰기는 commitRoom(writeChain)으로 직렬화 — 게임 상태 쓰기와 겹치지 않는다
     · 마지막으로 보낸 값과 같으면 쓰지 않는다 */
  function publishDecor() {
    var d = myDecor();
    if (!d) return Promise.resolve(null);
    /* 내 엔진 좌석에도 바로 반영 (방장·참가자 모두) */
    try {
      var st = O.engine;
      if (st && Array.isArray(st.seats)) {
        var at = (typeof O.mySeat === 'number' && O.mySeat >= 0)
          ? O.mySeat : st.seats.map(function (s) { return s.uid; }).indexOf(O.uid);
        if (at >= 0 && st.seats[at]) st.seats[at].decor = d;
      }
    } catch (e) { /* ignore */ }
    var sig = JSON.stringify(d);
    if (O.decorSig === sig) return Promise.resolve(null);
    if (!O.roomId || !O.backend || !O.user) return Promise.resolve(null);
    var rid = O.roomId;
    return commitRoom(function (data) {
      if (!data || !Array.isArray(data.seats)) return null;
      var changed = false;
      var list = data.seats.map(function (s) {
        if (!s || s.isBot || !s.uid || s.uid !== O.uid) return s;
        var out = Object.assign({}, s);
        var prev = JSON.stringify(out.decor || null);
        if (prev === sig) return s;
        out.decor = d; changed = true;
        return out;
      });
      return changed ? { seats: list, updatedAt: Date.now() } : null;
    }, '꾸미기 저장').then(function (res) {
      if (O.roomId === rid) O.decorSig = sig;
      return res;
    }, function () { return null; });
  }

  /* 방 스냅샷이 올 때마다 엔진 좌석의 꾸미기를 방 문서 값으로 맞춘다 (상대가 스킨을 바꾼 즉시 반영) */
  function syncSeatDecor(room) {
    var st = O.engine;
    if (!st || !room || !Array.isArray(room.seats) || !Array.isArray(st.seats)) return;
    var by = {};
    room.seats.forEach(function (s) { if (s && s.uid) by[s.uid] = s; });
    var changed = false;
    st.seats.forEach(function (s) {
      if (!s || !s.uid) return;
      var rs = by[s.uid];
      if (!rs) return;
      var next = rs.decor || null;
      if (JSON.stringify(s.decor || null) !== JSON.stringify(next)) { s.decor = next; changed = true; }
    });
    /* 꾸미기가 실제로 바뀌었을 때만 다시 그린다 (좌석 꾸미기 즉시 반영) */
    if (changed && window.HoldemApp && typeof window.HoldemApp.render === 'function') {
      try { window.HoldemApp.render(); } catch (e) { /* ignore */ }
    }
  }

  function roomSeatOf(room, seat) {
    if (!room || !room.seats) return null;
    var byUid = null, byName = null;
    room.seats.forEach(function (s) {
      if (!s) return;
      if (seat && s.uid && s.uid === seat.uid) byUid = s;
      else if (!byName && seat && s.name && s.name === seat.name) byName = s;
    });
    return byUid || byName;
  }
  function rememberRoomFaces(room) {
    if (!window.HM || typeof window.HM.rememberOpponents !== 'function') return;
    if (!room || !room.seats) return;
    var names = room.seats.filter(function (s) { return s && !s.isBot && s.uid !== O.uid; })
      .map(function (s) { return s.name; });
    if (names.length) { try { window.HM.rememberOpponents(names); } catch (e) { /* ignore */ } }
  }

  /* ================= 방 만들기 / 입장 / 나가기 ================= */
  /* SDK·로그인 복원이 끝날 때까지 기다린다 ("잠시만 기다려 주세요…"로 튕기지 않고 이어서 실행) */
  function ensureOnlineReady(timeoutMs) {
    if ((MOCK || O.db) && O.authResolved) return Promise.resolve(true);
    if (O.sdk === 'failed' || FB.failed) return Promise.resolve(false);
    initFirebase();
    return new Promise(function (resolve) {
      var start = Date.now();
      var limit = timeoutMs || 8000;
      (function check() {
        if ((MOCK || O.db) && O.authResolved) { resolve(true); return; }
        if (O.sdk === 'failed' || FB.failed) { resolve(false); return; }
        if (Date.now() - start >= limit) { resolve(false); return; }
        setTimeout(check, 60);
      })();
    });
  }
  function requireLogin() {
    if (!O.user) { O.error = '온라인은 로그인이 필요해요.'; paintOnline(); return false; }
    if (!O.db && !MOCK) { O.error = FB.failed ? '로그인 기능을 불러오지 못했어요. 인터넷을 확인해 주세요.' : '잠시만 기다려 주세요…'; paintOnline(); initFirebase(); return false; }
    return true;
  }

  /* ⛔ 관리자 지령으로 정지된 계정은 방을 만들거나 들어갈 수 없다 */
  function amISuspended() {
    try { return (window.HM && window.HM.suspended) ? window.HM.suspended() : { on: false }; }
    catch (e) { return { on: false }; }
  }
  function createRoom() {
    var sp = amISuspended();
    if (sp.on) { toast('⛔ 관리자가 계정을 정지했습니다' + (sp.reason ? ' — ' + sp.reason : '')); return; }
    if (O.busy) return;
    if (!((MOCK || O.db) && O.authResolved) && O.sdk !== 'failed' && !FB.failed) {
      O.busy = true; O.error = ''; paintOnline();
      ensureOnlineReady(8000).then(function (ok) {
        O.busy = false;
        if (!ok) { requireLogin(); return; }
        paintOnline();
        createRoom();
      });
      return;
    }
    if (!requireLogin()) return;
    var nameEl = $('roomName');
    var name = (nameEl && nameEl.value.trim()) || (nick() + '의 방');
    var maxPlayers = O.newRoomCount || 8;
    var sb = normSb(O.newRoomSb || 10000);
    // 방도 고정 바이인이 아니라 내 지갑 칩 전체로 입장한다 (통장은 안 걸린다)
    var myChips = Math.max(0, Math.floor((O.profile && O.profile.chips) || 0));
    if (myChips < MIN_UNIT) { O.error = '지갑에 플레이할 칩이 없어요. 💱 환전소에서 통장의 원을 칩으로 바꾼 뒤 다시 시도해 주세요.'; paintOnline(); return; }
    var stack = myChips;
    var wantNearby = O.newRoomNearby !== false;
    O.busy = true; O.error = ''; paintOnline();
    (async function () {
      try {
        // 근처 방 공개: 대략적 위치(소수 3자리 ≈ 110m)만 저장한다
        var loc = null;
        if (wantNearby) {
          loc = await requestPosition(4000);
          if (!loc && O.geoError === 'denied') toast('위치 권한이 꺼져 있어 근처 방 목록에는 안 떠요');
          else if (!loc && O.geoError === 'unsupported') toast('이 브라우저는 위치를 못 써서 근처 방 목록에는 안 떠요');
        }
        var code = genCode();
        O.roomId = code;
        var doc = {
          code: code, name: name, hostUid: O.uid, hostName: nick(),
          maxPlayers: maxPlayers, sb: sb, bb: sb * 2, stack: stack,
          status: 'waiting', seats: [{ seat: 0, uid: O.uid, name: nick(), chips: myChips, isBot: false, decor: myDecor() }],
          game: null, nearby: !!wantNearby, createdAt: Date.now(), updatedAt: Date.now()
        };
        if (loc) doc.location = { lat: H.roundCoord(loc.lat, 3), lng: H.roundCoord(loc.lng, 3), at: Date.now() };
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
          var rid = O.roomId, path = roomPath();
          // 방 생성 쓰기도 일시 충돌이면 지수 백오프로 다시 시도한다
          await retryTransient(function () {
            if (O.roomId !== rid) throw new Error('ROOM_CHANGED');
            return O.backend.set(path, Object.assign({}, doc, { createdAt: Date.now(), updatedAt: Date.now() }));
          });
          return code;
        }
        throw new Error('CODE_COLLISION');
      } finally {
        // 성공·실패·예외 어느 경우에도 버튼이 잠긴 채 남지 않는다
        O.busy = false;
        paintOnline();
      }
    })().then(function () {
      O.isHost = true; O.myRoomSeat = 0; O.phase = 'waiting';
      O.evictedCode = ''; O.evictedNoticeShown = '';
      subscribeRoom();
      try { history.replaceState(null, '', location.pathname + '?room=' + O.roomId); } catch (e) { /* ignore */ }
      paintOnline();
    }).catch(function (err) { O.roomId = null; O.isHost = false; handleErr(err, '방 만들기'); paintOnline(); });
  }

  function joinRoom(codeArg) {
    var spj = amISuspended();
    if (spj.on) { toast('⛔ 관리자가 계정을 정지했습니다' + (spj.reason ? ' — ' + spj.reason : '')); return; }
    if (O.busy) return;
    if (!((MOCK || O.db) && O.authResolved) && O.sdk !== 'failed' && !FB.failed) {
      O.busy = true; O.error = ''; paintOnline();
      ensureOnlineReady(8000).then(function (ok) {
        O.busy = false;
        if (!ok) { requireLogin(); return; }
        paintOnline();
        joinRoom(codeArg);
      });
      return;
    }
    if (!requireLogin()) return;
    var el = $('joinCode');
    var code = String(codeArg || (el && el.value) || '').trim().toUpperCase();
    if (code.length !== 6) { O.error = '방 코드는 6자리예요.'; paintOnline(); return; }
    if (!O.chipsReady && O.backend && !MOCK) {
      /* v8.1.1 — 계정 잔고를 아직 못 읽었으면 그 기본값(30만원)을 좌석 칩으로 쓰지 않는다 */
      O.busy = true; paintOnline();
      var waited = 0;
      (function waitReady() {
        if (O.chipsReady || waited >= 6000) { O.busy = false; joinRoom(codeArg); return; }
        waited += 200; setTimeout(waitReady, 200);
      })();
      return;
    }
    var myChips = Math.max(0, Math.floor((O.profile && O.profile.chips) || 0));
    /* v8.1.1 — 지갑이 비어도 대기실에는 들어간다.
     *  v8.0.0 원화 개편으로 기존 계정은 돈이 전부 통장에 있고 지갑은 0원이다.
     *  예전에는 여기서 조용히 return 해서, 초대 수락(acceptInvite)이 먼저 닫아 버린 홈 뒤의
     *  빈 싱글 테이블에 아무 안내 없이 남았다. 이제는 방에 앉아 대기실에서 바로 환전한다. */
    O.needChips = myChips < MIN_UNIT;
    O.busy = true; O.error = ''; paintOnline();
    O.roomId = code; O.joinTarget = code; O.phase = O.room ? O.phase : 'lobby';
    (async function () {
      try {
        /* v7.4 — 이미 끝난 방(방장이 닫았거나 오래 접속이 없어 정리된 방)에는 앉지 않는다.
           예전에는 끝난 방에도 좌석을 만들고, 감시가 첫 상태를 받은 뒤에야 쫓겨났다. */
        var before = await O.backend.get(roomPath());
        if (!before) { var e404 = new Error('NOT_FOUND'); e404.code = 'NOT_FOUND'; throw e404; }
        if (before.status === 'ended') { var eEnd = new Error('ENDED'); eEnd.code = 'ENDED'; throw eEnd; }
        var room = await O.backend.join(roomPath(), { uid: O.uid, name: nick(), chips: myChips, isBot: false, decor: myDecor() });
        O.room = room; O.phase = room && room.status === 'playing' ? 'playing' : 'waiting';
        O.isHost = !!(room && room.hostUid === O.uid);
        O.evictedCode = ''; O.evictedNoticeShown = '';
        O.nearbyMode = false; O.nearbyState = 'idle';
        var mine = ((room && room.seats) || []).filter(function (s) { return s.uid === O.uid; })[0];
        O.myRoomSeat = mine ? mine.seat : -1;
        var playing = !!(room && room.status === 'playing');
        O.joinedMidHand = playing;
        subscribeRoom();
        try { history.replaceState(null, '', location.pathname + '?room=' + code); } catch (e) { /* ignore */ }
        if (playing && O.room && O.room.game) {
          // 진행 중인 판: 이번 핸드가 끝나면 다음 핸드부터 합류 (관전석으로 보여 준다)
          App.closeModal('onlineModal');
          App.closeHome();
          if (!O.isHost) renderGuest();
        } else if (playing) {
          /* v8.1.1 — 진행 중 표시만 있고 게임 상태가 아직 없으면 테이블로 넘어가지 않고 대기실을 연다 */
          O.phase = 'playing';
          if (App.setModeUI) App.setModeUI('online');
          paintOnline();
          App.openModal('onlineModal');
        } else {
          App.openModal('onlineModal');
        }
      } catch (err) {
        O.roomId = null; O.room = null; O.isHost = false;
        O.phase = 'lobby';
        handleErr(err, '방 입장');
        /* v8.1.1 — 입장이 실패하면 반드시 온라인 대기실(로비) 화면을 연다.
         *  초대 수락 뒤처럼 홈이 닫힌 상태에서 실패하면 빈 싱글 테이블이 그대로 남기 때문. */
        try { App.openModal('onlineModal'); } catch (e) { /* ignore */ }
      } finally {
        // 실패·예외 때도 O.busy 가 잠긴 채 남지 않는다
        O.busy = false; O.joinTarget = '';
        paintOnline();
      }
    })();
  }

  /* v8.1.1 — 초대 수락·링크 입장 전에 온라인 대기실을 먼저 띄운다.
   *  joinRoom() 이 실제로 성공하기 전에는 게임 테이블로 넘어가지 않고,
   *  실패해도 이유가 보이는 대기실(로비) 화면에 남는다. */
  function prepareJoin(code) {
    var c = String(code == null ? '' : code).trim().toUpperCase();
    if (c.length !== 6) return joinByCode(c);
    initFirebase();
    O.phase = O.room ? O.phase : 'lobby';
    O.joinTarget = c;
    if (App && App.setModeUI) App.setModeUI('online');
    paintOnline();
    try { App.openModal('onlineModal'); } catch (e) { /* ignore */ }
    setTimeout(function () { joinByCode(c); }, 60);
  }

  function subscribeRoom() {
    if (O.unsubRoom) { try { O.unsubRoom(); } catch (e) { /* ignore */ } O.unsubRoom = null; }
    O.unsubRoom = O.backend.watch(roomPath(), function (room) {
      netOk();
      onRoom(room);
    }, function (err) {
      if (permDenied(err)) { O.rulesNeeded = true; paintOnline(); return; }
      netRetry();
      // 감시가 끊겼으면 새로 붙이고 최신 상태를 다시 받는다
      if (O.unsubRoom) { try { O.unsubRoom(); } catch (e) { /* ignore */ } O.unsubRoom = null; }
      scheduleResync();
    });
    startPresence();
    startWatchdog();
    if (O.user) {
      if (O.unsubHand) { try { O.unsubHand(); } catch (e) { /* ignore */ } }
      O.unsubHand = O.backend.watch(roomPath() + '/hands/' + O.uid, function (h) {
        if (!h) return;
        netOk();
        O.myCards = h.cards || [];
        O.myCardsHand = h.handNo;
        // 파산 관전 중: 방장이 내 문서에만 담아 준 다른 좌석 홀카드
        O.spectateCards = (h.spectate && (!h.spectate.handNo || h.spectate.handNo === h.handNo))
          ? (h.spectate.cards || null) : null;
        if (O.phase === 'playing' && !O.isHost) renderGuest();
      }, function (err) {
        if (permDenied(err)) { O.rulesNeeded = true; paintOnline(); }
      });
    }
  }

  function leaveRoom(silent) {
    var id = O.roomId;
    var uid = O.uid;
    O.reapBusy = false; O.reapAt = 0;
    // 진행 중인 판은 나가기 전에 이번 판 손익을 내 보유 칩에 정산
    if (App && App.settleLeave) App.settleLeave();
    // v8.2.1 — 나가기 직전 잔고(특히 파산 0원)를 서버·순위표에 바로 남긴다
    try { flushChips(); flushBank(); } catch (e) { /* ignore */ }
    try { if (window.HM && HM.publishLbNow) HM.publishLbNow(); } catch (e) { /* ignore */ }
    if (App && App.stopReveal) App.stopReveal();     // 순차 쇼다운 공개 타이머 정리
    if (O.autoNext) { clearTimeout(O.autoNext); O.autoNext = null; }
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    O.turnTimerInfo = null;
    if (O.confirmTimer) { clearTimeout(O.confirmTimer); O.confirmTimer = null; }
    if (O.resubTimer) { clearTimeout(O.resubTimer); O.resubTimer = null; }
    O.turnDeadline = null;
    O.pendingPayload = null; O.sentTurn = '';
    stopPresence();
    stopWatchdog();
    O.loopToken++;
    if (O.unsubRoom) { try { O.unsubRoom(); } catch (e) { /* ignore */ } O.unsubRoom = null; }
    if (O.unsubHand) { try { O.unsubHand(); } catch (e) { /* ignore */ } O.unsubHand = null; }
    O.room = null; O.roomId = null; O.phase = 'none'; O.isHost = false; O.myRoomSeat = -1; O.mySeat = -1;
    O.engine = null; O.myCards = null; O.error = ''; O.spectateCards = null;
    $('roomBar').hidden = true;
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    if (id && uid && O.backend && !silent) {
      O.backend.leave('holdem_rooms/' + id, uid).catch(function () { /* ignore */ });
    }
    App.setActionHandler(null);
    App.setNextHandHandler(null);
    App.setOnlineRefill(null);
    if (O.user && O.authResolved) startLobbyWatch();   // v8.1.1 — 방에서 나오면 로비 구독을 되살린다
    if (App.setExtraSeats) App.setExtraSeats([]);   // 방에서 기다리던 좌석은 지운다
    if (!silent) {
      App.setModeUI('single');
      if (!App.S.table || App.S.table.phase === 'idle') App.openSettings('게임 설정');
    }
    paintOnline();
  }

  /* v8.6.1 — 연결이 끊겨 방에서 나감 처리된 사람에게 안내하고 다시 입장/홈으로 갈 수 있게 한다 */
  function onEvictedFromRoom(code) {
    var c = String(code || '');
    if (O.evictedNoticeShown === c && O.phase === 'evicted') return;
    O.evictedNoticeShown = c;
    toast('연결이 끊겨 방에서 나감 처리됐어요');
    leaveRoom(true);
    O.phase = 'evicted';
    O.evictedCode = c;
    O.error = '';
    try { App.setModeUI('online'); } catch (e) { /* ignore */ }
    paintOnline();
    try { App.openModal('onlineModal'); } catch (e) { /* ignore */ }
  }

  /* 파산한 참가자: 통장에서 꺼낸 칩으로 '다음 핸드부터 다시 앉기' 요청
   *  방 문서 seats[].rejoinChips 에 내 요청만 적고, 방장이 다음 핸드 시작 때 엔진 좌석에 앉힌 뒤 지운다. */
  function requestRejoin(amount) {
    amount = Math.max(0, Math.floor(Number(amount) || 0));
    if (!O.roomId || !O.uid || !O.room) return Promise.resolve(false);
    if (O.isHost) return Promise.resolve('host');      // 방장은 자기 엔진 좌석에 바로 앉힌다
    if (!(amount > 0)) return Promise.resolve(false);
    return commitRoom(function (data) {
      if (!data || !Array.isArray(data.seats)) return null;
      var hit = false;
      var seats = data.seats.map(function (s) {
        if (!s || s.uid !== O.uid) return s;
        hit = true;
        var out = Object.assign({}, s);
        out.rejoinChips = amount;
        return out;
      });
      return hit ? { seats: seats, updatedAt: Date.now() } : null;
    }, '다시 참여 요청');
  }

  function onRoom(room) {
    if (!O.roomId) return;             // 이미 나간 방의 늦은 스냅샷은 버린다 (퇴장 후 옛 테이블·지갑 정산이 되살아나지 않게)
    O.lastSnapshotAt = Date.now();
    if (!room) {
      if (O.roomId) { toast('방이 닫혔어요'); leaveRoom(true); }
      return;
    }
    rememberRoomFaces(room);
    O.roomFreshAt = Date.now();
    try { syncSeatDecor(room); } catch (e) { /* ignore */ }
    var wasHost = O.isHost;
    var prevHostUid = O.room ? O.room.hostUid : null;
    O.room = room;
    onRoomChat(room);
    O.isHost = room.hostUid === O.uid;
    if (room.status === 'playing' && window.HoldemApp) window.HoldemApp.closeHome();
    var mine = (room.seats || []).filter(function (s) { return s.uid === O.uid; })[0];
    if (mine) O.myRoomSeat = mine.seat;
    if (room.status === 'ended') {
      toast(room.closedBy === 'auto' ? '오래 접속이 없던 방이라 정리했어요' : '방장이 방을 닫았어요');
      leaveRoom(true); return;
    }
    /* v8.6.1 — 방은 살아 있는데 내 좌석이 사라졌다 = 연결 끊김 등으로 나감 처리됨.
     *  (참가자 목록 정리·방장 교체로 내 자리가 빠진 경우) 깔끔하게 안내하고 다시 입장/홈으로 갈 수 있게 한다. */
    if (!mine && (O.phase === 'waiting' || O.phase === 'playing')) {
      onEvictedFromRoom(room.code || O.roomId);
      return;
    }

    // 방장이 바뀌었다
    if (wasHost && !O.isHost) {
      dropHostEngine();          // 내가 방장이었다면 로컬 진행을 멈추고 참가자 화면으로
      if (O.wasHostReminder !== room.hostUid) {
        O.wasHostReminder = room.hostUid;
        toast('방장이 ' + (room.hostName || '다른 사람') + '님으로 바뀌었어요');
      }
    }
    if (!wasHost && O.isHost) { adoptHostRole(room); evictDisconnected(true); }

    if (room.status === 'waiting') {
      O.phase = 'waiting';
      $('roomBar').hidden = true;
      if (O.engine && O.isHost) { /* 대기 중에는 테이블을 쓰지 않는다 */ }
      if (O.isHost) evictDisconnected();
      paintOnline();
      return;
    }
    // playing
    O.phase = 'playing';
    stopLobbyWatch();          // v8.1.1 — 게임 중에는 방 목록 구독을 끈다(읽기 절감)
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
        // 진행 중에 새로 들어온 사람은 '참가 대기' 좌석으로 바로 보여 준다
        showPendingSeats();
        if (gone.length) { handleLeftSeats(gone); evictDisconnected(); return; }
      }
      evictDisconnected();
      var pa = room.game && room.game.pendingAction;
      if (pa) handlePending();
      paintOnline();
      return;
    }
    renderGuest();
    paintOnline();
  }

  /* 방장 권한을 잃었을 때: 로컬 엔진을 버리고 참가자로 돌아간다 */
  function dropHostEngine() {
    if (!O.engine) return;
    O.loopToken++;
    clearTurnDeadline();
    if (App && App.stopReveal) App.stopReveal();     // 방장 권한을 넘길 때 공개 타이머도 정리
    O.engine = null;
    O.mySeat = -1;
    O.sentHand = -1;
    O.stallKey = '';
    App.setNextHandHandler(null);
  }

  /* 방장 권한을 넘겨받았을 때: 방 상태로 테이블을 다시 만들고 진행을 이어간다 */
  function adoptHostRole(room) {
    var now0 = Date.now();
    var prevH = room.prevHostUid || null;
    /* v8.6.1 — 방장이 끊겨 이어받은 직후: 끊긴 이전 방장 좌석은 새 테이블에서 뺀다
     *  (HOST_STALE_MS 기준. 일반 참가자는 하트비트가 AWAY_STALE_MS 만료됐을 때만 뺀다) */
    var seats = (room.seats || []).filter(function (s) {
      if (!s || s.left) return false;
      if (s.uid && s.uid !== O.uid && !s.isBot) {
        var th = (s.uid === prevH) ? HOST_STALE_MS : AWAY_STALE_MS;
        if (presenceOfflineIn(room, s.uid, now0, th)) return false;
      }
      return true;
    }).slice().sort(function (a, b) { return a.seat - b.seat; });
    if (!seats.length) return;
    var g = room.game || {};
    var prev = g.seats || [];
    var order = room.order && room.order.length ? room.order : null;
    var playing = room.status === 'playing';
    /* v8.5.1 — 방장이 결과 화면에서 나가거나 예약 퇴장으로 방장을 넘길 때,
     *  이미 끝난 판(쇼다운·핸드 종료)은 팟이 좌석 칩에 정산돼 있으므로 totalBet 을 다시 더하지 않는다.
     *  (예전에는 끝난 판의 totalBet 까지 더해 새 방장의 칩이 부풀었다) */
    var handLive = playing && g.phase !== 'showdown' && g.phase !== 'handover';
    function idxOf(seatNo) {
      if (!order) return -1;
      var at = order.indexOf(seatNo);
      return at;
    }
    var defs = seats.map(function (s) {
      var at = idxOf(s.seat);
      var src = at >= 0 ? prev[at] : null;
      /* v8.6.1 — 칩 기준은 공개 상태의 좌석 값(현재 판이면 칩+이번 판 베팅을 돌려준 스택).
       *  방 문서 좌석 칩은 판 시작 시점 값이라 거기에 totalBet 을 또 더하면 칩이 부풀었다.
       *  공개 상태에 없는 좌석(중도 입장 대기 등)은 방 문서 좌석 칩을 그대로 쓴다. */
      var chips;
      if (src && typeof src.chips === 'number') {
        chips = Number(src.chips || 0) + (handLive ? Number(src.totalBet || 0) : 0);
      } else {
        chips = Number(s.chips || 0);
      }
      return { name: s.name || '플레이어', isBot: !!s.isBot, uid: s.uid || null, chips: Math.max(0, chips), decor: s.decor || null };
    });
    var rsb = normSb(room.sb);
    var st = H.createTableFromSeats(defs, { sb: rsb, bb: (Number(room.bb) >= MIN_UNIT * 2 ? Number(room.bb) : rsb * 2) });
    /* v8.5.1 — 판 번호는 이어 간다. 0 으로 되돌리면 다음 판이 다시 1번이 되어
     *  남아 있는 다른 참가자의 결과 창·전적 집계(lastResultHand 비교)가 그 판을 지난 판으로 착각한다 */
    st.handNo = Math.max(0, Number(g.handNo) || 0);
    st.button = defs.length - 1;
    attachDecor(st, defs);
    var myAt = -1;
    seats.forEach(function (s, i) { if (s.uid === O.uid) myAt = i; });
    O.engine = st;
    O.order = seats.map(function (s) { return s.seat; });
    O.mySeat = myAt >= 0 ? myAt : st.seats.map(function (x) { return x.uid; }).indexOf(O.uid);
    O.sentHand = -1;
    O.appliedSeq = 0;
    O.lastPending = '';
    O.pubSig = ''; O.pubDirty = false;
    App.setMySeat(O.mySeat);
    App.setTable(st);
    App.setActionHandler(hostLocalAction);
    App.setNextHandHandler(startNextHand);
    App.setModeUI('online');
    $('roomBar').hidden = false;
    if (!playing) {
      O.phase = 'waiting';
      O.engine = null;
      toast('방장 권한을 이어받았어요. 게임을 시작할 수 있어요');
      paintOnline();
      return;
    }
    App.closeHome();
    App.closeModal('onlineModal');
    var hadHand = (g.handNo || 0) > 0;
    toast(!hadHand ? '방장 권한을 이어받아 게임을 이어가요'
      : (handLive ? '방장이 끊겨 이어받았어요. 이번 판은 무효(베팅 반환)하고 새로 시작해요'
        : '방장이 나가서 이어받았어요. 다음 판을 시작해요'));
    O.phase = 'playing';
    /* v8.5.1 — 결과 화면에서 방장을 넘겨받으면 지난 결과 창을 닫고 새 판을 보여 준다
     *  (창이 새 판·턴 시계를 가린 채 남아 있던 문제) */
    if (App.hideResult) App.hideResult();
    hostNewHand();
  }

  /* ================= 방장: 게임 진행 ================= */
  function myRoomSeatObj() {
    return (O.room.seats || []).filter(function (s) { return s.uid === O.uid; })[0] || null;
  }

  function startGame() {
    if (!O.isHost || !O.room) return;
    var all = (O.room.seats || []).slice().sort(function (a, b) { return a.seat - b.seat; });
    /* v8.1.1 — 지갑 칩이 없는 사람(대기실에서 아직 환전 전)은 앉히지 않는다.
     *  예전에는 s.chips || O.room.stack 이라 0원 좌석에 방 스택만큼 칩이 생겼다. */
    var poor = all.filter(function (s) { return s && !s.isBot && Math.max(0, Math.floor(Number(s.chips) || 0)) < MIN_UNIT; });
    var seats = all.filter(function (s) { return s && (s.isBot || Math.max(0, Math.floor(Number(s.chips) || 0)) >= MIN_UNIT); });
    if (poor.length) toast(poor.map(function (x) { return x.name; }).join('·') + '님은 지갑 칩이 없어 다음 핸드부터 참가해요 (통장 → 칩 환전)');
    if (seats.length < 2) { O.error = '2명 이상이어야 시작할 수 있어요. 지갑 칩이 없는 참가자는 환전하면 함께 칠 수 있어요.'; paintOnline(); return; }
    O.order = seats.map(function (s) { return s.seat; });
    O.appliedSeq = 0; O.lastPending = ''; O.handEndedHand = -1; O.pubSig = '';
    var defs = seats.map(function (s) {
      var ch = Math.max(0, Math.floor(Number(s.chips) || 0));
      if (!(ch > 0) && s.isBot) ch = O.room.stack;
      return { name: s.name, isBot: !!s.isBot, uid: s.uid || null, chips: ch, decor: s.decor || null };
    });
    var osb = normSb(O.room.sb);
    O.engine = H.createTableFromSeats(defs, { sb: osb, bb: (Number(O.room.bb) >= MIN_UNIT * 2 ? Number(O.room.bb) : osb * 2) });
    O.engine.button = defs.length - 1;
    attachDecor(O.engine, defs);
    var atMe = O.engine.seats.map(function (s) { return s.uid; }).indexOf(O.uid);
    O.mySeat = atMe >= 0 ? atMe : O.order.indexOf(O.myRoomSeat);
    App.setMySeat(O.mySeat);
    App.setTable(O.engine);
    App.setActionHandler(hostLocalAction);
    App.setNextHandHandler(startNextHand);
    App.setOnlineRefill(null);          // 무료 리필 없음 — 칩이 0이면 그 방에서는 파산 종료
    $('roomBar').hidden = false;
    updateRoomBar();
    App.setModeUI('online');
    App.closeModal('onlineModal');
    App.closeHome();
    hostNewHand();
  }

  /* ================= 방장: 중도 입장한 사람을 다음 핸드부터 합류 ================= */
  //  진행 중인 방에 들어온 사람은 room.seats 에 waitingNextHand 로 앉아 있다가
  //  다음 핸드가 시작될 때 엔진 좌석에 합류해 카드를 받는다.
  function syncRoomSeatsIntoEngine() {
    var st = O.engine, room = O.room;
    if (!st || !room) return [];
    var roomSeats = (room.seats || []).filter(function (s) { return s && !s.left; });
    var byUid = {};
    var rejoined = [];
    var reapNow = Date.now(), reapPrev = room.prevHostUid || null;
    st.seats.forEach(function (s) { if (s.uid) byUid[s.uid] = s; });
    var added = [];
    roomSeats.forEach(function (rs) {
      if (!rs.uid) return;                       // AI 좌석은 방장이 직접 추가한다
      /* v8.6.1 — 이미 연결이 끊긴(하트비트 만료·onDisconnect) 좌석은 다음 핸드에도 앉히지 않는다 */
      if (rs.uid !== O.uid && !rs.isBot && presenceOfflineIn(room, rs.uid, reapNow, rs.uid === reapPrev ? HOST_STALE_MS : AWAY_STALE_MS)) return;
      var exist = byUid[rs.uid];
      if (exist) {
        exist.name = rs.name || exist.name;
        // 파산해서 관전 중인 사람이 통장에서 칩을 꺼내 다시 앉겠다고 했으면 이번 핸드부터 합류
        var rj = Math.max(0, Math.floor(Number(rs.rejoinChips || 0)));
        if (rj > 0 && (exist.chips || 0) <= 0) {
          exist.chips = rj;
          exist.out = false; exist.allIn = false; exist.folded = false; exist.acted = false;
          exist.cards = []; exist.lastAction = null; exist.foldAt = null; exist.mayRaise = true;
          rs.rejoinChips = 0;                 // 소비 — publishSeatChips 가 방 문서에서도 지운다
          rejoined.push(rs.name || exist.name);
        }
        return;
      }
      /* v8.1.1 — 사람 좌석은 방 문서의 칩만 쓴다. 지갑이 0원이면 앉히지 않고 '참가 대기'로 둔다 */
      var chips = Math.max(0, Math.floor(Number(rs.chips) || 0));
      if (!rs.isBot && chips < MIN_UNIT) { return; }
      var slot = st.seats.filter(function (s) { return s.left && !s.uid; })[0] || null;
      if (slot) {
        // 나간 사람 자리를 다시 쓴다 (테이블이 계속 늘어나지 않게)
        var at = st.seats.indexOf(slot);
        slot.left = false; slot.uid = rs.uid; slot.name = rs.name || slot.name;
        slot.isHuman = true; slot.isBot = false; slot.chips = chips;
        slot.cards = []; slot.folded = false; slot.allIn = false; slot.acted = false;
        slot.bet = 0; slot.totalBet = 0; slot.lastAction = null; slot.revealed = false;
        slot.winAmount = 0; slot.foldAt = null; slot.mayRaise = true;
        if (O.order[at] !== rs.seat) O.order[at] = rs.seat;
        added.push(rs.name || '새 플레이어');
        return;
      }
      var seat = {
        i: st.seats.length, name: rs.name || '플레이어', isHuman: !rs.isBot, isBot: !!rs.isBot, uid: rs.uid,
        style: H.AI_STYLES[st.seats.length % H.AI_STYLES.length],
        chips: chips, bet: 0, totalBet: 0, cards: [], folded: false, allIn: false, acted: false,
        mayRaise: true, lastAction: null, revealed: false, winAmount: 0, foldAt: null
      };
      st.seats.push(seat);
      O.order.push(rs.seat);
      added.push(rs.name || '새 플레이어');
    });
    syncRoomSeatsIntoEngine.rejoined = rejoined;
    return added;
  }
  syncRoomSeatsIntoEngine.rejoined = [];

  /* 방 문서에만 있고 엔진 좌석에는 아직 없는 사람 = 진행 중에 들어와 다음 핸드를 기다리는 사람 */
  function pendingRoomSeats() {
    var st = O.engine, room = O.room;
    if (!st || !room || !Array.isArray(room.seats)) return [];
    var have = {};
    st.seats.forEach(function (s) { if (s.uid) have[s.uid] = true; });
    var now = Date.now(), prevH = room.prevHostUid || null;
    return room.seats.filter(function (s) {
      if (!s || !s.uid || s.isBot || s.left || have[s.uid]) return false;
      /* v8.6.1 — 연결이 끊긴 좌석은 '참가 대기'로도 보여 주지 않는다 */
      if (s.uid !== O.uid && presenceOfflineIn(room, s.uid, now, s.uid === prevH ? HOST_STALE_MS : AWAY_STALE_MS)) return false;
      return true;
    }).map(function (s) { return { name: s.name, chips: s.chips }; });
  }
  /* 기다리는 사람을 테이블에 '참가 대기' 좌석으로 보여 준다 (방장 화면) */
  function showPendingSeats() {
    if (!App || typeof App.setExtraSeats !== 'function') return;
    App.setExtraSeats(pendingRoomSeats());
  }

  // 방 문서의 좌석 칩을 엔진과 맞춘다 (로비 표시·재입장 시 정확한 잔고)
  //  방장이 들고 있는 방 스냅샷은 조금 전 것일 수 있다 → 통째로 덮어쓰면 그 사이 새로 들어온
  //  사람의 좌석이 지워져 '다음 핸드에 새 인원이 안 보이는' 일이 생긴다.
  //  그래서 트랜잭션으로 방금 읽은 문서를 기준으로 칩만 고친다.
  function publishSeatChips() {
    var st = O.engine;
    if (!st || !O.roomId) return Promise.resolve(null);
    var chipsBy = {};
    st.seats.forEach(function (s) {
      if (s && s.uid) chipsBy[s.uid] = Math.max(0, Math.floor(s.chips || 0));
    });
    return commitRoom(function (data) {
      if (!data || !Array.isArray(data.seats)) return null;
      if (data.hostUid && data.hostUid !== O.uid) return null;     // 방장 권한을 잃었으면 쓰지 않는다
      var changed = false;
      var list = data.seats.map(function (s) {
        var out = Object.assign({}, s);
        if (out.uid && chipsBy[out.uid] != null && out.chips !== chipsBy[out.uid]) {
          out.chips = chipsBy[out.uid]; changed = true;
        }
        // 다음 핸드가 이미 시작되었으면 '대기' 표시는 지운다
        if (out.uid && eInEngine(st, out.uid) && 'waitingNextHand' in out) { delete out.waitingNextHand; changed = true; }
        // 아직 처리되지 않은 '다음 핸드부터 다시 앉기' 요청은 지우지 않는다
        if (!(Number(out.rejoinChips) > 0) && ('rejoinChips' in out)) { delete out.rejoinChips; changed = true; }
        return out;
      });
      if (!changed) return null;
      return { seats: list, updatedAt: Date.now() };
    }, '좌석 칩 저장');
  }

  function eInEngine(st, uid) {
    if (!st || !st.seats) return false;
    for (var i = 0; i < st.seats.length; i++) { if (st.seats[i] && st.seats[i].uid === uid) return true; }
    return false;
  }

  /* 아무도 다시 앉지 않은 '나감' 자리는 다음 핸드에서 테이블에서 지운다.
   *  (나간 사람 자리가 계속 '이름(나감)' 으로 남아 실제 인원보다 좌석이 많아 보이고,
   *   새로 들어온 사람이 그 자리를 쓰지 못하는 혼선을 막는다) */
  function pruneLeftSeats(st) {
    if (!st || !Array.isArray(st.seats)) return 0;
    var oldSeats = st.seats.slice();
    var map = {}, keep = [];
    oldSeats.forEach(function (s, i) {
      if (s && s.left && !s.uid) { map[i] = -1; return; }
      map[i] = keep.length;
      keep.push(s);
    });
    if (keep.length === oldSeats.length) return 0;
    var removed = oldSeats.length - keep.length;
    st.seats = keep;
    st.seats.forEach(function (s, i) { s.i = i; });
    if (Array.isArray(O.order)) {
      var ord = [];
      oldSeats.forEach(function (s, i) {
        if (map[i] >= 0 && O.order[i] !== undefined) ord.push(O.order[i]);
      });
      O.order = ord;
    }
    if (typeof st.button === 'number') {
      var bt = map[st.button];
      st.button = (bt != null && bt >= 0) ? bt : Math.max(0, st.seats.length - 1);
    }
    if (typeof O.mySeat === 'number' && O.mySeat >= 0) {
      var my = map[O.mySeat];
      O.mySeat = (my != null && my >= 0) ? my : 0;
      if (App && App.setMySeat) App.setMySeat(O.mySeat);
    }
    // 좌석별 누적 통계도 같이 옮긴다
    try {
      var stats = (App && App.S && App.S.stats) || {};
      var next = {};
      Object.keys(stats).forEach(function (k) {
        var to2 = map[Number(k)];
        if (to2 != null && to2 >= 0) next[to2] = stats[k];
      });
      App.S.stats = next;
    } catch (e) { /* ignore */ }
    st.toAct = null;
    return removed;
  }

  function hostNewHand() {
    var st = O.engine;
    if (!st) return;
    if (O.autoNext) { clearTimeout(O.autoNext); O.autoNext = null; }
    O.handEndedHand = -1;
    O.resultPendingAt = 0;
    O.stallKey = '';
    O.lastPending = '';
    // 중도 입장한 사람은 다음 핸드부터 합류 / 파산 후 통장에서 꺼낸 사람은 이번 핸드부터 다시 앉는다
    var joined = [];
    syncRoomSeatsIntoEngine.rejoined = [];
    try { joined = syncRoomSeatsIntoEngine(); } catch (e) { joined = []; }
    var rejoined = syncRoomSeatsIntoEngine.rejoined || [];
    try { pruneLeftSeats(st); } catch (e) { /* ignore */ }   // 아무도 다시 앉지 않은 '나감' 자리 정리
    if (joined.length) {
      O.joinedMidHand = false;
      App.setMySeat(O.mySeat);
      toast(joined.join('·') + '님이 이번 핸드부터 참가해요');
    }
    if (rejoined.length) {
      App.setMySeat(O.mySeat);
      if (rejoined.indexOf(nick()) >= 0 || (myRoomSeatObj() && rejoined.indexOf(myRoomSeatObj().name) >= 0)) {
        toast('통장에서 환전한 칩으로 이번 핸드부터 다시 참여해요');
      } else {
        toast(rejoined.join('·') + '님이 통장에서 환전해 다시 참여해요');
      }
    }
    // 방장이 직접 파산했을 때 — 통장에서 꺼낸 칩을 엔진 좌석에 앉힌다
    try { if (window.HoldemApp && window.HoldemApp.applyRejoin) window.HoldemApp.applyRejoin(st); } catch (e) { /* ignore */ }
    // 칩이 0인 AI 좌석만 리바이 — 사람은 파산한 채로 두고 자동 리필하지 않는다
    st.seats.forEach(function (s, i) {
      if ((s.chips || 0) <= 0 && s.isBot) { s.chips = O.room.stack; s.rebought = true; }
    });
    H.newHand(st);
    O.sentHand = -1;
    showPendingSeats();          // 다음 핸드에 못 들어온 사람이 남아 있으면 계속 '참가 대기'로
    renderHost();
    writeHands();
    writePublic();
    hostLoop();
  }

  /* 방 문서를 한 번 새로 읽어 온다 (방장 스냅샷이 조금 전 것일 때 중도 입장자를 놓치지 않게) */
  function refreshRoomSnapshot() {
    if (!O.roomId || !O.backend) return Promise.resolve(null);
    return O.backend.get(roomPath()).then(function (room) {
      if (room) { O.room = room; O.roomFreshAt = Date.now(); }
      return room;
    }).catch(function () { return null; });
  }

  function startNextHand() {
    if (!O.isHost) { toast('방장이 다음 핸드를 시작해요'); return; }
    App.hideResult();
    // 최근에 받은 방 상태가 있으면 곧바로 시작한다 (버튼 반응을 늦추지 않는다).
    // 오래된 상태라면 그 사이 중도 입장한 사람을 놓칠 수 있으니 한 번 새로 읽고 시작한다.
    if (O.roomFreshAt && (Date.now() - O.roomFreshAt) < 3000) { hostNewHand(); return; }
    refreshRoomSnapshot().then(function () {
      if (!O.isHost) { toast('방장이 다음 핸드를 시작해요'); return; }
      hostNewHand();
    });
  }

  function renderHost() { App.render(); }

  function writeHands() {
    var st = O.engine;
    // 관전(파산) 좌석에게만 보여 줄 다른 좌석 홀카드 — 본인 문서에만 담긴다(hands/{uid} 는 본인만 읽기)
    var everyone = {};
    st.seats.forEach(function (s, i) {
      if (s.cards && s.cards.length) everyone[i] = s.cards.map(function (c) { return H.cardId(c); });
    });
    st.seats.forEach(function (s, i) {
      if (!s.uid) return;
      var watching = !!(s.out || ((s.chips || 0) <= 0 && !(s.cards && s.cards.length)));
      var payload = {
        cards: s.cards.map(function (c) { return H.cardId(c); }),
        handNo: st.handNo, seat: i, updatedAt: Date.now()
      };
      if (watching) payload.spectate = { handNo: st.handNo, cards: everyone };
      O.backend.set(roomPath() + '/hands/' + s.uid, payload).catch(function (err) { handleErr(err, '카드 배분'); });
    });
  }

  function publicState() {
    var st = O.engine;
    if (!st) return null;
    // 올인 런아웃 중에는 방장이 깐 만큼만 공개한다 (참가자도 한 장씩 보게 됨)
    var vis = st.community.length;
    try {
      if (window.HoldemApp && window.HoldemApp.communityVisible) vis = window.HoldemApp.communityVisible(st);
    } catch (e) { vis = st.community.length; }
    var board = st.community.slice(0, Math.max(0, Math.min(st.community.length, vis)));
    var runout = board.length < st.community.length;
    var phase = st.phase;
    if (runout && (phase === 'flop' || phase === 'turn' || phase === 'river')) {
      // 아직 안 깐 카드가 있으면 단계 표시도 깐 카드에 맞춘다
      phase = board.length >= 4 ? 'turn' : board.length >= 3 ? 'flop' : 'preflop';
    }
    return {
      handNo: st.handNo,
      phase: phase,
      button: st.button,
      community: board.map(function (c) { return H.cardId(c); }),
      runout: runout,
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
          seat: i, uid: s.uid || null, name: s.name, chips: s.chips, bet: s.bet, totalBet: s.totalBet,
          folded: s.folded, allIn: s.allIn, lastAction: s.lastAction, mayRaise: s.mayRaise,
          revealed: s.revealed, winAmount: s.winAmount, left: !!s.left, out: !!s.out,
          foldAt: s.foldAt || null,
          /* v8.5.0 — 족보·카드는 공개(쇼다운)된 좌석만. 모두 폴드 승부에서는 아무것도 내보내지 않는다 */
          handName: (s.revealed && s.handName) ? s.handName : null,
          cards: s.revealed ? s.cards.map(function (c) { return H.cardId(c); }) : null
        };
      }),
      result: foldSafeResult(st.results),
      pendingAction: null,
      updatedAt: Date.now()
    };
  }

  /* v8.5.0 — 모두 폴드(reason='fold') 결과는 공개 상태에 족보 문자열·카드가 절대 섞이지 않게 한 번 더 걸러 낸다.
     (마지막 승자의 패·족보가 publicState 로 다른 사람에게 새는 길을 막는다) */
  function foldSafeResult(res) {
    if (!res) return null;
    if (res.reason !== 'fold') return res;
    return {
      reason: 'fold', mainPot: res.mainPot || 0,
      winners: (res.winners || []).map(function (w) { return { i: w.i, amount: w.amount }; }),
      pots: (res.pots || []).map(function (p) {
        return {
          amount: p.amount, level: p.level, eligible: p.eligible,
          winners: (p.winners || []).map(function (w) { return { i: w.i, amount: w.amount, hand: null }; })
        };
      })
    };
  }

  /* 방 문서에 게임 상태를 올린다.
   * · 쓰는 중에 또 요청되면 큐를 쌓지 않고 '마지막 상태 한 번'만 더 쓴다
   *   (예전에는 매 렌더마다 체인을 쌓아, 느린 연결에서 밀리면 점점 뒤로 밀렸다)
   * · 바로 전에 올린 내용과 같으면 쓰지 않는다 (같은 상태를 여러 번 쓰지 않게) */
  function writePublic() {
    if (!O.roomId || !O.engine) return Promise.resolve();
    // 다른 사람이 방장이 되었으면 진행을 멈춘다(위임 직후의 늦은 쓰기 방지)
    if (O.room && O.room.hostUid && O.room.hostUid !== O.uid) { dropHostEngine(); return Promise.resolve(); }
    O.pubDirty = true;
    if (O.pubBusy) return O.pubBusy;
    var run = function () {
      if (!O.pubDirty || !O.engine) { O.pubBusy = null; return Promise.resolve(); }
      O.pubDirty = false;
      return sendPublicOnce().then(function () {
        if (O.pubDirty) return run();          // 그사이 또 바뀌었으면 최신 상태를 한 번만 더
        O.pubBusy = null;
        return true;
      }, function () { O.pubBusy = null; });
    };
    O.pubBusy = Promise.resolve().then(run);
    return O.pubBusy;
  }

  function sendPublicOnce() {
    var g = publicState();
    if (!g) return Promise.resolve();
    var patch = { status: 'playing', order: O.order, updatedAt: Date.now() };
    Object.keys(g).forEach(function (k) {
      if (k === 'pendingAction') return;          // 참가자가 쓰는 필드는 건드리지 않는다
      patch['game.' + k] = g[k];
    });
    patch['game.lastActionSeq'] = O.appliedSeq || 0;
    // 같은 내용을 다시 쓰지 않는다 (updatedAt 제외하고 서명 비교)
    var sig = '';
    try {
      sig = JSON.stringify(patch, function (k, v) { return k === 'updatedAt' ? 0 : v; });
    } catch (e) { sig = ''; }
    if (sig && sig === O.pubSig) return Promise.resolve(true);
    O.pubSig = sig;
    return commitFields(patch, '게임 상태 저장').then(function (ok) {
      if (!ok) O.pubSig = '';                     // 실패했으면 다음에 다시 보낸다
      return ok;
    });
  }

  function applySeatAction(seatIndex, action) {
    var st = O.engine;
    if (!st || st.toAct !== seatIndex) return false;
    /* v8.1.1 — 참가자 화면이 조금 낡아 체크/콜이 어긋난 경우 방장이 법에 맞게 고쳐 적용한다.
     *  (예전에는 그대로 예외가 나서 폴드로 떨어지거나 턴이 멈췄다) */
    var la0 = null;
    try { la0 = H.legal(st, seatIndex); } catch (e) { la0 = null; }
    var a = action || {};
    if (la0) {
      if (a.type === 'check' && la0.toCall > 0) a = { type: 'call' };
      else if (a.type === 'call' && la0.toCall <= 0) a = { type: 'check' };
      else if ((a.type === 'raise' || a.type === 'bet') && !la0.canRaise) a = la0.toCall > 0 ? { type: 'call' } : { type: 'check' };
    }
    try {
      H.applyAction(st, seatIndex, a);
      return true;
    } catch (e) {
      var la = H.legal(st, seatIndex);
      try { H.applyAction(st, seatIndex, la.canCheck ? { type: 'check' } : { type: 'call' }); } catch (e2) {
        try { H.forceFold(st, seatIndex); return true; } catch (e3) { return false; }
      }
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

  function handlePending() {
    if (!O.isHost || !O.engine) return;
    var room = O.room;
    var pa = room && room.game && room.game.pendingAction;
    if (!pa) return;
    var stamp = String(pa.seq != null ? pa.seq : pa.at || '');
    if (stamp && stamp === String(O.lastPending)) return;      // 이미 처리한 액션
    var lastApplied = Number((room.game && room.game.lastActionSeq) || 0);
    if (Number(pa.seq || 0) <= lastApplied) {                 // 이미 반영된 액션 → 중복 적용 금지
      O.lastPending = stamp;
      clearPendingIfSame(pa);
      return;
    }
    var st = O.engine;
    var turnId = st.handNo + '|' + st.phase + '|' + st.currentBet + '|' + st.toAct;
    var seatObj = st.seats[pa.seat];
    var valid = st.handNo === pa.handNo && st.toAct === pa.seat && seatObj &&
      seatObj.uid === pa.uid && (!pa.turnId || pa.turnId === turnId);
    O.lastPending = stamp;
    if (!valid) {
      // 지난 턴의 늦은 액션 → 버린다 (내가 지금까지 적용한 시퀀스는 건드리지 않는다)
      clearPendingIfSame(pa);
      return;
    }
    O.waitingSeat = null;
    clearTurnDeadline();
    O.appliedSeq = Math.max(O.appliedSeq || 0, Number(pa.seq || 0));
    if (applySeatAction(pa.seat, { type: pa.type, to: pa.to })) {
      renderHost();
      writePublic();
      hostLoop();
    }
  }
  /* 처리한 액션만 트랜잭션으로 지운다 (새 액션이 도착했다면 남겨 둔다) */
  function clearPendingIfSame(pa) {
    commitRoom(function (data) {
      var cur = data && data.game && data.game.pendingAction;
      if (!cur) return null;
      if (String(cur.seq) !== String(pa.seq) || String(cur.at) !== String(pa.at)) return null;
      return { 'game.pendingAction': null };
    }, '행동 정리');
  }

  /* v8.6.1 — 턴 제한은 항상 TURN_LIMIT_MS(30초).
   *  연결이 끊긴 사람은 '복귀 대기 60초' 같은 유예 없이 방장이 즉시 나감 처리한다. */
  function turnLimitFor(seat) {
    return TURN_LIMIT_MS;
  }

  /* v8.6.1 — 방 presence 값으로 연결 끊김을 판정한다.
   *  · 0 → RTDB onDisconnect 가 남긴 즉시 오프라인 신호(창을 닫거나 연결이 끊김)
   *  · 값이 threshold(기본 AWAY_STALE_MS=22초)보다 오래됨 → 하트비트 만료
   *  · 값이 아예 없음 → 아직 첫 하트비트 전이므로 판단 보류 */
  function presenceOfflineIn(room, uid, now, threshold) {
    if (!room || !uid) return false;
    var pres = room.presence || {};
    if (!Object.prototype.hasOwnProperty.call(pres, uid)) return false;
    var v = pres[uid];
    if (v === 0 || v === '0' || v === false) return true;
    var seen = Number(v || 0);
    if (!(seen > 0)) return false;
    var limit = (threshold == null) ? AWAY_STALE_MS : threshold;
    return ((now || Date.now()) - seen) > limit;
  }

  /* 연결이 끊긴 참가자를 방장이 방 문서에서 즉시 내보낸다(정상 나가기와 같은 결과).
   *  · 좌석만 지우면 기존 onRoom → handleLeftSeats 가 즉시 폴드·차례 넘김을 처리한다.
   *  · 남은 사람이 방장뿐이면 방은 그대로 유지하고 좌석만 정리한다(방 종료 아님). */
  function evictDisconnected(force) {
    if (!O.isHost || !O.roomId || !O.room || O.reapBusy) return Promise.resolve(false);
    if (O.room.status !== 'waiting' && O.room.status !== 'playing') return Promise.resolve(false);
    var now0 = Date.now();
    if (!force && O.reapAt && (now0 - O.reapAt) < 1500) return Promise.resolve(false);
    O.reapAt = now0;
    var rid = O.roomId;
    O.reapBusy = true;
    var run = commitRoom(function (data) {
      if (!data || !Array.isArray(data.seats)) return null;
      if (data.hostUid !== O.uid) return null;          // 방장만 정리한다
      var now = Date.now();
      var prevHost = data.prevHostUid || null;
      var gone = 0;
      var seats = data.seats.filter(function (s) {
        if (!s || s.isBot || !s.uid || s.uid === O.uid) return true;
        /* 방장 위임 직후 이전 방장은 HOST_STALE_MS, 일반 참가자는 AWAY_STALE_MS 기준 */
        var th = (s.uid === prevHost) ? HOST_STALE_MS : AWAY_STALE_MS;
        if (presenceOfflineIn(data, s.uid, now, th)) { gone++; return false; }
        return true;
      });
      if (!gone) return null;
      var patch = { seats: rtClean(seats), updatedAt: now };
      if (prevHost) patch.prevHostUid = null;   // 위임 직후 한 번만 이전 방장을 빠르게 정리한다
      /* 안전장치: 남은 사람이 없을 때만 예전처럼 방을 끝낸다(방장이 있으므로 보통은 해당 없음) */
      var humans = seats.filter(function (s) { return s && s.uid && !s.isBot; });
      if (!humans.length) patch.status = 'ended';
      return patch;
    }, '연결 끊김 정리');
    return run.then(function (res) {
      O.reapBusy = false;
      return !!(res && res.skipped !== true);
    }, function () { O.reapBusy = false; return false; });
  }

  /* 턴 제한 타이머를 건다. waitMs 를 주면 데드라인을 유지한 채 남은 시간만큼만 다시 건다 */
  function scheduleTurnClock(seat, limit, armedAt, waitMs) {
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    O.turnTimerInfo = { seat: seat, limit: limit, armedAt: armedAt };
    O.turnTimer = setTimeout(function () {
      O.turnTimer = null;
      fireTurnClock(seat, limit, armedAt);
    }, Math.max(0, waitMs));
  }

  function armTurnTimeout(silent) {
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    if (!O.engine || O.engine.toAct === null) { O.turnTimerInfo = null; return; }
    var seat = O.engine.toAct;
    var limit = turnLimitFor(seat);
    var armedAt = Date.now();
    O.engine.turnLimit = Math.round(limit / 1000);
    O.turnDeadline = armedAt + limit;
    O.engine.turnDeadline = O.turnDeadline;
    if (!silent) writePublic();
    scheduleTurnClock(seat, limit, armedAt, limit);
  }

  /* 타이머가 울렸을 때(또는 백그라운드에서 돌아와 데드라인이 이미 지났을 때) 처리 */
  function fireTurnClock(seat, limit, armedAt) {
    if (!O.engine || O.engine.toAct !== seat) return;
    // 시트를 보고 있는 중(모달·홈)이면 조금 더 기다린다
    if (document.querySelector('.modal:not([hidden])') || (window.HoldemApp && !document.getElementById('home').hidden)) { armTurnTimeout(); return; }
    /* v8.6.1 — 연결이 끊긴 사람은 60초를 더 기다리지 않고 이미 방장이 나감 처리한다.
     *  혹시 아직 정리 전이라면 여기서 바로 정리한다. */
    var sNow = O.engine.seats[seat];
    if (O.isHost && sNow && sNow.uid && presenceOfflineIn(O.room, sNow.uid, Date.now())) {
      evictDisconnected(true);
      return;
    }
    var la = H.legal(O.engine, seat);
    var nm = sNow ? sNow.name : '플레이어';
    applySeatAction(seat, la.canCheck ? { type: 'check' } : { type: 'fold' });
    O.turnDeadline = null;
    O.turnTimerInfo = null;
    toast(nm + '님이 30초 안에 응답하지 않아 자동 ' + (la.canCheck ? '체크' : '폴드') + '했어요');
    renderHost(); writePublic(); hostLoop();
  }

  /* 화면 복귀 시 방장 진행 재개: 멈춰 있던 hostLoop·턴 타이머를 데드라인 기준으로 이어간다 */
  function resumeHostClock() {
    var st = O.engine;
    if (!st || !O.isHost) return;
    var now = Date.now();
    if (st.phase === 'showdown' || st.phase === 'handover') {
      if (O.handEndedHand !== st.handNo) hostHandEnd();
      return;
    }
    if (st.toAct === null) {
      // 올인 런아웃 등: hostLoop 를 다시 이어간다
      O.stallKey = ''; O.stallAt = 0;
      hostLoop();
      return;
    }
    if (O.turnDeadline && O.turnTimerInfo) {
      var info = O.turnTimerInfo;
      if (info.seat !== st.toAct) {
        // 좌석이 바뀌었으면 오래된 타이머는 버리고 다시 건다
        clearTurnDeadline();
        hostLoop();
        return;
      }
      if (now >= O.turnDeadline) {
        // 백그라운드에서 타이머가 멈춰 있었다 → 지금 즉시 처리
        if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
        O.turnTimerInfo = null;
        fireTurnClock(info.seat, info.limit, info.armedAt);
        return;
      }
      if (!O.turnTimer) {
        // 데드라인은 아직 남음 → 남은 시간으로 다시 건다 (시간을 새로 주지 않는다)
        scheduleTurnClock(info.seat, info.limit, info.armedAt, O.turnDeadline - now);
      }
      if (st.toAct === O.mySeat) renderHost();
      return;
    }
    // 데드라인이 없으면 hostLoop 가 상태를 보고 다시 건다
    if (st.toAct === O.mySeat) armTurnTimeout(true);
    else hostLoop();
  }

  /* 하트비트: 내가 아직 접속 중임을 방에 알린다 (끊기면 즉시 나감 처리, 유예 없음)
   *  · 같은 하트비트를 아주 짧은 간격으로 중복 전송하지 않는다 (resync 직후 등)
   *  · 방 문서 쓰기는 writeChain 으로 직렬화되어 게임 상태 쓰기와 동시에 겹치지 않는다
   *  · RTDB 는 rooms/{code}/meta/presence/{uid} 에 onDisconnect 로 0 을 남겨 더 빠르게 끊김을 알린다 */
  function pingPresence(force) {
    if (!O.roomId || !O.uid || !O.backend) return Promise.resolve();
    var now = Date.now();
    if (!force) {
      if (O.presenceInFlight) return Promise.resolve();
      if (O.lastPresenceAt && (now - O.lastPresenceAt) < PRESENCE_MIN_GAP_MS) return Promise.resolve();
    }
    var rid = O.roomId, path = roomPath();
    O.lastPresenceAt = now;
    O.presenceInFlight = true;
    var patch = {};
    patch['presence.' + O.uid] = now;
    if (O.isHost) patch.hostBeat = now;
    return enqueueWrite(function () {
      if (O.roomId !== rid || !O.backend) return null;
      return O.backend.update(path, patch).then(function () {
        netOk();
        O.lastRoomWriteAt = Date.now();
        return true;
      });
    }).then(function (ok) {
      O.presenceInFlight = false;
      if (ok === true) return true;
      netRetry();
      scheduleResync();
      return false;
    }, function () {
      O.presenceInFlight = false;
      O.lastPresenceAt = 0;      // 실패했으면 다음 resync 때 다시 보낸다
      netRetry();
      scheduleResync();
      return false;
    });
  }
  function armRoomDisconnect() {
    if (!rtOn() || !O.roomId || !O.uid) return;
    try {
      O.rtdb.ref('rooms/' + O.roomId + '/meta/presence/' + O.uid).onDisconnect().set(0);
    } catch (e) { /* ignore */ }
  }
  function disarmRoomDisconnect() {
    if (!rtOn() || !O.roomId || !O.uid) return;
    try { O.rtdb.ref('rooms/' + O.roomId + '/meta/presence/' + O.uid).onDisconnect().cancel(); }
    catch (e) { /* ignore */ }
  }
  function startPresence() {
    stopPresence();
    if (!O.roomId || !O.uid) return;
    O.lastPresenceAt = 0;
    pingPresence();
    armRoomDisconnect();
    O.presenceTimer = setInterval(function () { pingPresence(); }, 8000);
  }
  function stopPresence() {
    if (O.presenceTimer) { clearInterval(O.presenceTimer); O.presenceTimer = null; }
    disarmRoomDisconnect();
    O.presenceInFlight = false; O.lastPresenceAt = 0;
  }

  /* ================= 워치독: 방장 위임 · 교착 복구 ================= */
  function startWatchdog() {
    stopWatchdog();
    O.watchdogTimer = setInterval(watchdogTick, HOST_TICK_MS);
  }
  function stopWatchdog() {
    if (O.watchdogTimer) { clearInterval(O.watchdogTimer); O.watchdogTimer = null; }
    O.hostClaim = 0; O.stallKey = ''; O.stallAt = 0; O.resultPendingAt = 0;
  }
  function watchdogTick() {
    if (!O.roomId || !O.room) return;
    if (O.net === 'retry') return;
    if (O.isHost) hostWatchdog();
    else { maybeTakeover(); guestStaleWatch(); }
  }

  /* v8.1.1 — 참가자 화면이 12초 넘게 갱신되지 않으면 상태를 다시 받아 온다.
   *  스냅샷이 밀리면 내 차례인데 화면이 예전 상태로 남아 버튼이 먹히지 않는 일이 생긴다. */
  function guestStaleWatch() {
    if (O.isHost || !O.room || O.phase !== 'playing') return;
    var now = Date.now();
    if (!O.lastSnapshotAt) return;
    if (now - O.lastSnapshotAt < 12000) return;
    if (O.staleResyncAt && now - O.staleResyncAt < 12000) return;
    O.staleResyncAt = now;
    O.lastSnapshotAt = now;
    resync();
  }

  /* 턴 진행이 멈춘 교착 상태를 감지해 자동 복구 */
  function hostWatchdog() {
    /* v8.6.1 — 연결이 끊긴 참가자는 대기 없이 즉시 나감 처리 (대기실·판 중 모두) */
    if (O.isHost && O.room && (O.room.status === 'waiting' || O.room.status === 'playing')) {
      try { evictDisconnected(); } catch (e) { /* ignore */ }
    }
    var st = O.engine;
    if (!st || !O.isHost) return;
    var now = Date.now();
    if (st.phase === 'showdown' || st.phase === 'handover') {
      if (O.handEndedHand === st.handNo) return;
      if (!O.resultPendingAt) { O.resultPendingAt = now; return; }
      if (now - O.resultPendingAt > 6000) {
        O.resultPendingAt = 0;
        hostHandEnd();
      }
      return;
    }
    O.resultPendingAt = 0;
    var key = st.handNo + '|' + st.phase + '|' + st.toAct + '|' + st.currentBet;
    if (key !== O.stallKey) { O.stallKey = key; O.stallAt = now; return; }
    var idle = now - O.stallAt;
    if (st.toAct === null) {
      if (idle > 4000) { O.stallAt = now; hostLoop(); }
      return;
    }
    if (st.toAct === O.mySeat) {
      if (!O.turnTimer) armTurnTimeout();
      return;
    }
    if (!O.turnTimer) {
      if (idle > 3000) { O.stallAt = now; hostLoop(); }
      return;
    }
    // 제한시간이 한참 지났는데 타이머가 안 울렸다(백그라운드 탭 등) → 다시 건다
    if (O.turnDeadline && now - O.turnDeadline > 6000) { O.stallAt = now; armTurnTimeout(); }
  }

  /* 다음 방장 후보: 방장 좌석 다음 순서의 접속 중인 사람부터 */
  function hostCandidates(data) {
    var seats = (data.seats || []).slice().sort(function (a, b) { return a.seat - b.seat; });
    var hostIdx = -1;
    seats.forEach(function (s, i) { if (s.uid && s.uid === data.hostUid) hostIdx = i; });
    var pres = data.presence || {};
    var now = Date.now();
    var fresh = [], any = [];
    for (var k = 1; k <= seats.length; k++) {
      var s = seats[(hostIdx + k + seats.length) % seats.length];
      if (!s || !s.uid || s.isBot || s.uid === data.hostUid) continue;
      any.push(s.uid);
      var seen = Number(pres[s.uid] || 0);
      if (seen && now - seen < HOST_STALE_MS) fresh.push(s.uid);
    }
    return fresh.length ? fresh : any;
  }

  /* 방장 하트비트가 끊기면 후보 중 첫 사람이 원자적으로 방장을 이어받는다 */
  function maybeTakeover() {
    var room = O.room;
    if (!room || !O.uid) return;
    if (!room.hostUid || room.hostUid === O.uid) return;
    if (room.status !== 'waiting' && room.status !== 'playing') return;
    var pres = room.presence || {};
    var seen = Number(pres[room.hostUid] || 0);
    if (seen && Date.now() - seen < HOST_STALE_MS) return;
    if (!seen) {
      var born = Number(room.createdAt || 0);
      if (born && Date.now() - born < HOST_STALE_MS) return;
    }
    var cands = hostCandidates(room);
    if (!cands.length || cands[0] !== O.uid) return;
    if (O.hostClaim && Date.now() - O.hostClaim < 4000) return;
    O.hostClaim = Date.now();
    O.backend.tx(roomPath(), function (data) {
      if (!data) return null;
      if (data.hostUid === O.uid) return null;
      if (data.status !== 'waiting' && data.status !== 'playing') return null;
      var p = data.presence || {};
      var beat = Number(p[data.hostUid] || 0);
      if (beat && Date.now() - beat < HOST_STALE_MS) return null;
      var list = hostCandidates(data);
      if (!list.length || list[0] !== O.uid) return null;
      return {
        hostUid: O.uid, hostName: nick(), hostChangedAt: Date.now(), prevHostUid: data.hostUid,
        'game.pendingAction': null
      };
    }).then(function (res) {
      if (!res || res.skipped) return;
      netOk();
      // 스냅샷이 도착하면 onRoom → adoptHostRole 이 이어받는다
    }).catch(function () { /* 다음 주기에 다시 시도 */ });
  }

  function clearTurnDeadline() {
    if (O.turnTimer) { clearTimeout(O.turnTimer); O.turnTimer = null; }
    O.turnTimerInfo = null;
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

  /* v8.1.1 — 진행 루프가 서버 쓰기·연출 대기에서 영원히 멈추지 않게 상한을 둔다 */
  function safeWritePublic() {
    return withTimeout(writePublic(), 8000, 'PUB_TIMEOUT').catch(function () { return false; });
  }

  async function hostLoop() {
    // v8.2.1 — 올인 카드 공개(런아웃) 중에는 새 루프를 시작하지 않는다.
    //  화면 복귀·워치독이 hostLoop 를 다시 부르면 두 루프가 겹쳐 카드가 한 장씩 안 깔리고
    //  뒤로 갔다 앞으로 가는 문제가 있었다. 연출이 끝나면 원래 루프가 이어진다.
    if (O.runoutBusy) return;
    var token = ++O.loopToken;
    var st = O.engine;
    while (true) {
      if (token !== O.loopToken || !st) return;
      if (st.phase === 'showdown' || st.phase === 'handover') { await hostHandEnd(); return; }
      if (st.toAct === null) {
        // 올인 런아웃: 공통패를 한 장씩 2초 간격으로 (방장 화면 + 방 문서 동시에)
        var runoutNow = !!(H.isRunout && H.isRunout(st));
        var evs;
        O.runoutBusy = true;                 // v8.2.1 — 연출 중 재진입 금지
        try { evs = await App.settleStep(st, function () { renderHost(); writePublic(); }); }
        finally { O.runoutBusy = false; }
        if (token !== O.loopToken) return;
        if (evs.length && !runoutNow) { renderHost(); await writePublic(); await sleep(800); }
        if (token !== O.loopToken) return;
        if (st.phase === 'showdown' || st.phase === 'handover') { await hostHandEnd(); return; }
        continue;
      }
      await safeWritePublic();                 // v8.1.1 — 쓰기가 멈춰도 판이 멈추지 않게 상한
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
      if (st.toAct === O.mySeat) { armTurnTimeout(true); renderHost(); await safeWritePublic(); return; }
      O.waitingSeat = st.toAct;
      armTurnTimeout(true);          // 데드라인만 정하고,
      await safeWritePublic();       // 턴·데드라인을 한 번의 쓰기로 알린다
      return;
    }
  }

  // app.js 의 순차 쇼다운 공개가 끝날 때까지 기다린다 (공개가 없던 판이면 바로 false)
  async function waitShowdownReveal() {
    var had = false;
    try { had = !!(App && App.reveal && App.reveal.active); } catch (e) { had = false; }
    if (!had) return false;
    try { await App.revealWait(); } catch (e) { /* ignore */ }
    return true;
  }

  async function hostHandEnd() {
    var st = O.engine;
    if (!st) return;
    if (O.handEndedHand === st.handNo) return;      // 같은 판 결과를 두 번 띄우지 않는다
    O.handEndedHand = st.handNo;
    O.resultPendingAt = 0;
    clearTurnDeadline();
    renderHost();
    await safeWritePublic();
    /* 한 사람씩 카드를 까고 조합을 보여줄 때까지 — 연출이 멈춰도 결과 창은 반드시 뜬다 */
    var hadSeq = await withTimeout(waitShowdownReveal(), 8000, 'REVEAL_TIMEOUT').catch(function () { return false; });
    await sleep(hadSeq ? 380 : 1050);          // 팟 이동을 테이블에서 먼저 보여준다
    if (!O.engine || O.engine !== st) return;
    App.showResult(st.results || { reason: 'fold', pots: [], winners: [] });
    var btn = $('btnNextHand');
    if (btn) { btn.disabled = false; btn.textContent = '다음 핸드'; }
    // 내 전적·칩을 바로 반영 (방장도 참가자와 같은 경로로 집계한다)
    recordMyHand({ handNo: st.handNo, results: st.results, seats: st.seats, mySeat: O.mySeat, phase: st.phase });
    flushChips();
    publishSeatChips();
    refreshRoomSnapshot();          // 다음 핸드 버튼을 누르기 전에 최신 좌석을 받아 둔다
  }

  /* 내 전적(플레이·우승) 집계 — 방장·참가자 모두 자기 화면에서 한 번만 센다 */
  function recordMyHand(view) {
    if (!view || !view.results) return false;
    var seatIdx = typeof view.mySeat === 'number' ? view.mySeat : O.mySeat;
    var me = view.seats ? view.seats[seatIdx] : null;
    if (!me) return false;
    var cards = me.cards || [];
    if (!cards.length) return false;                 // 이번 판에 참가하지 않았으면 세지 않는다
    if (O.recordedHand === view.handNo) return false; // 같은 판 중복 집계 방지
    O.recordedHand = view.handNo;
    var won = false;
    (view.results.winners || []).forEach(function (w) { if (w.i === seatIdx) won = true; });
    var patch = {
      handsPlayed: (Number(O.profile && O.profile.handsPlayed) || 0) + 1,
      handsWon: (Number(O.profile && O.profile.handsWon) || 0) + (won ? 1 : 0),
      lastPlayedAt: Date.now()
    };
    O.profile = Object.assign({}, O.profile || {}, patch);
    paintAccount();
    saveProfile(patch);
    return true;
  }

  /* ================= 참가자: 화면 동기화 ================= */
  function buildView() {
    var room = O.room, g = room && room.game;
    if (!g) return null;
    var order = room.order || (room.seats || []).slice().sort(function (a, b) { return a.seat - b.seat; }).map(function (x) { return x.seat; });
    var myRoom = myRoomSeatObj();
    // 좌석 번호는 재입장으로 재사용될 수 있다 → uid 로 내 자리를 찾는다 (옛 방은 좌석 순서로 대신)
    var anyUid = (g.seats || []).some(function (x) { return !!(x && x.uid); });
    var mySeat = -1;
    if (anyUid) {
      (g.seats || []).forEach(function (x, k) { if (x && x.uid && x.uid === O.uid) mySeat = k; });
    } else if (myRoom && order) {
      mySeat = order.indexOf(myRoom.seat);
    }
    var waiting = false;
    if (mySeat < 0 && !anyUid && O.mySeat >= 0 && O.mySeat < (g.seats || []).length) {
      mySeat = O.mySeat;
    }
    if (mySeat < 0 && myRoom) waiting = true;      // 내 자리는 아래 '참가 대기' 좌석으로 붙인다
    /* v8.5.0 — 모두 폴드로 끝난 판에서는 내 카드만 내 화면에 (다른 좌석 카드·족보는 절대 받지 않는다) */
    var foldEnd = !!(g.result && g.result.reason === 'fold');
    var seats = (g.seats || []).map(function (s, k) {
      var cards = [];
      if (k === mySeat) {
        /* v8.4.6 — 내 홀카드 문서가 지금 판(handNo)의 것일 때만 보여 준다.
         *  (다음 판 게임 상태가 먼저 오고 내 카드 문서가 한 박자 늦을 때, 지난 판 카드를 이번 판으로 착각하는 걸 막는다) */
        var mineCards = (O.myCards && (O.myCardsHand == null || O.myCardsHand < 0 || Number(O.myCardsHand) === Number(g.handNo))) ? O.myCards : [];
        cards = mineCards.map(parseCard);
      }
      else if (s.revealed && s.cards && !foldEnd) cards = s.cards.map(parseCard);
      else if (O.spectateCards && O.spectateCards[k]) cards = O.spectateCards[k].map(parseCard);
      /* v7.4.2 — 상대 좌석 카드 뒷면 (섯다 v2.19.1 「상대 좌석 카드 뒷면 복원」을 홀덤 방식으로)
         방장 화면은 엔진 좌석에 실제 카드가 있어 공개 전에도 뒷면 2장이 보이는데,
         참가자 화면은 공개 문서에 카드가 null 로 오기 때문에 그 자리가 비어 보였다.
         이번 판에 아직 살아 있는 좌석(폴드·나감·관전·참가 대기 아님)에만 2장 뒷면을 그린다.
         카드 값은 여기에도, 공개 문서에도 담지 않는다(뒷면 표시용 개수일 뿐). */
      var backs = 0;
      if (!cards.length && g.handNo && !s.folded && !s.out && !s.left && !s.sittingOut) backs = 2;
      var rs = roomSeatOf(room, s);
      return {
        i: k, name: s.name, chips: s.chips, bet: s.bet, totalBet: s.totalBet,
        folded: s.folded, allIn: s.allIn, lastAction: s.lastAction, mayRaise: s.mayRaise !== false,
        revealed: !foldEnd && !!s.revealed, winAmount: s.winAmount || 0, handName: foldEnd ? null : (s.handName || null),
        isHuman: true, cards: cards, backs: backs, hand: null, left: !!s.left, out: !!s.out, foldAt: s.foldAt || null,
        decor: rs ? (rs.decor || null) : null
      };
    });
    // 나 말고도 진행 중에 들어와 다음 핸드를 기다리는 사람 — 모두에게 '참가 대기'로 보인다
    var inGame = {};
    (g.seats || []).forEach(function (x) { if (x && x.uid) inGame[x.uid] = true; });
    var nowV = Date.now(), prevHV = room.prevHostUid || null;
    (room.seats || []).forEach(function (rs) {
      if (!rs || !rs.uid || rs.isBot || rs.left || inGame[rs.uid]) return;
      /* v8.6.1 — 연결이 끊긴 좌석은 참가 대기로도 보여 주지 않는다 */
      if (rs.uid !== O.uid && presenceOfflineIn(room, rs.uid, nowV, rs.uid === prevHV ? HOST_STALE_MS : AWAY_STALE_MS)) return;
      var k = seats.length;
      seats.push({
        i: k, name: rs.name || '플레이어', chips: Number(rs.chips || 0),
        bet: 0, totalBet: 0, folded: false, allIn: false, lastAction: null, mayRaise: false,
        revealed: false, winAmount: 0, handName: null, isHuman: true, cards: [], hand: null,
        left: false, sittingOut: true, foldAt: null, decor: rs.decor || null
      });
      inGame[rs.uid] = true;
      if (rs.uid === O.uid) { mySeat = k; waiting = true; }
    });
    if (waiting && mySeat < 0) {
      // 방 문서에 내 좌석이 아직 안 실린 순간 — 맨 끝 '참가 대기' 좌석으로 붙인다
      mySeat = seats.length;
      seats.push({
        i: mySeat, name: (myRoom && myRoom.name) || nick(), chips: Number((myRoom && myRoom.chips) || 0),
        bet: 0, totalBet: 0, folded: false, allIn: false, lastAction: null, mayRaise: false,
        revealed: false, winAmount: 0, handName: null, isHuman: true, cards: [], hand: null,
        left: false, sittingOut: true, foldAt: null
      });
    }
    O.mySeat = mySeat;
    var board = (g.community || []).map(parseCard);
    return {
      handNo: g.handNo, phase: g.phase, button: g.button,
      community: board,
      boardLimit: board.length,
      runout: !!g.runout,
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
    if (view.toAct !== O.mySeat) {
      O.sentHand = -1;
      // 내 차례가 지났으면 전송 대기·확인 타이머를 정리
      if (O.pendingPayload) {
        O.pendingPayload = null;
        if (O.confirmTimer) { clearTimeout(O.confirmTimer); O.confirmTimer = null; }
      }
    }
    App.setTable(view);
    updateRoomBar();
    // 중도 입장: 이번 판은 관전, 다음 핸드부터 참가
    var meSeat = view.seats[O.mySeat];
    if (meSeat && meSeat.sittingOut) {
      if (!O.waitNotified) { O.waitNotified = true; toast('이번 판이 끝나면 다음 핸드부터 참가해요'); }
      var st2 = $('roomStatus');
      if (st2) st2.textContent = '참가 대기';
    } else if (O.waitNotified && meSeat) {
      O.waitNotified = false;
      toast('이번 핸드부터 참가해요');
    }
    // 결과 표시 (한 사람씩 카드가 공개된 뒤 띄운다)
    var res = view.results;
    if (res && (view.phase === 'showdown' || view.phase === 'handover')) {
      // 내 전적을 바로 반영 (방장과 같은 경로, 판당 한 번)
      recordMyHand(view);
      flushChips();
    }
    if (res && view.handNo !== O.lastResultHand && (view.phase === 'showdown' || view.phase === 'handover')) {
      O.lastResultHand = view.handNo;
      if (O.resultTimer) { clearTimeout(O.resultTimer); O.resultTimer = null; }
      var handNo = view.handNo;
      showGuestResultSoon(handNo, res);
    }
    if (view.phase === 'preflop' && view.handNo !== O.lastResultHand) App.hideResult();
    if (O.lastResultHand !== view.handNo) {
      if (O.resultTimer) { clearTimeout(O.resultTimer); O.resultTimer = null; }
      App.hideResult();
    }
  }

  // 참가자 화면: 순차 공개가 끝난 뒤 결과 창을 띄우고, 도중에 판이 바뀌면 취소한다
  async function showGuestResultSoon(handNo, res) {
    var had = await withTimeout(waitShowdownReveal(), 8000, 'REVEAL_TIMEOUT').catch(function () { return false; });
    if (O.resultTimer) { clearTimeout(O.resultTimer); O.resultTimer = null; }
    O.resultTimer = setTimeout(function () {
      O.resultTimer = null;
      if (!O.room || !O.room.game || O.room.game.handNo !== handNo) return;
      App.showResult(res);
      var btn = $('btnNextHand');
      // 참가자는 결과 창을 직접 닫을 수 있어야 한다 (막혀서 방을 나가지 못하는 일 방지)
      if (btn) { btn.disabled = false; btn.textContent = '결과 닫기'; }
    }, had ? 380 : 1050);
  }

  function guestAction(action) {
    if (!O.room || O.isHost) return;
    var g = O.room.game;
    /* v8.1.1 — 조용히 무시하지 않는다 (버튼을 눌렀는데 아무 반응이 없는 원인) */
    if (!g) { failNote('게임 상태를 받지 못했어요 · 잠시 뒤 다시 눌러 주세요'); return; }
    if (g.turnSeat !== O.mySeat) { failNote('내 차례가 아니에요'); return; }
    var turnId = g.turnId || '';
    var now = Date.now();
    // 같은 턴에 두 번 눌렀을 때는 한 번만 보낸다
    if (O.sentTurn === turnId && O.pendingPayload && now - (O.sentAt || 0) < 1800) { toast('보내는 중이에요…'); return; }
    O.sentTurn = turnId;
    O.sentAt = now;
    // 시퀀스는 방 전체에서 증가해야 멱등 비교가 된다 (마지막 적용 값보다 크게)
    var lastApplied = Number((g.lastActionSeq) || 0);
    O.actionSeq = Math.max((O.actionSeq || 0) + 1, lastApplied + 1);
    O.pendingPayload = {
      seat: O.mySeat, uid: O.uid, type: action.type, to: action.to || 0,
      handNo: g.handNo, turnId: turnId, seq: O.actionSeq, at: now
    };
    sendAction(0);
    toast('보냈어요 · 차례를 넘기는 중…');
  }

  /* 액션 전송: 멱등 쓰기 + 실패 시 지수 백오프 재전송 + 반영 확인 */
  function sendAction(attempt) {
    var payload = O.pendingPayload;
    if (!payload || !O.roomId) return;
    var game = (O.room && O.room.game) || {};
    if (Number(game.lastActionSeq || 0) >= Number(payload.seq)) { O.pendingPayload = null; return; }
    var cur = game.pendingAction;
    if (cur && String(cur.turnId) === String(payload.turnId) && Number(cur.seq || 0) > Number(payload.seq)) {
      O.pendingPayload = null;
      return;
    }
    /* v8.1.1 — 같은 내 차례지만 턴이 새로 시작됐으면(스트리트 변경) 최신 turnId 로 다시 만든다 */
    if (payload.turnId && game.turnId && String(game.turnId) !== String(payload.turnId) && game.turnSeat === payload.seat) {
      payload = O.pendingPayload = Object.assign({}, payload, {
        turnId: game.turnId, seq: (O.actionSeq = Math.max(O.actionSeq || 0, Number(game.lastActionSeq || 0) + 1))
      });
    }
    if (game.turnSeat !== payload.seat) {                    // 차례가 지났으면 이유를 알린다
      O.pendingPayload = null;
      failNote('차례가 지나갔어요');
      return;
    }
    commitFields({ 'game.pendingAction': payload }, '행동 전송').then(function (ok) {
      if (ok === null) {
        if (attempt < ACTION_TRIES - 1) return retrySend(attempt);
        failNote('행동을 보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
        return;
      }
      armConfirm(payload, attempt);
    });
  }
  function retrySend(attempt) {
    var wait = ACTION_BACKOFF[Math.min(attempt, ACTION_BACKOFF.length - 1)];
    setTimeout(function () { sendAction(attempt + 1); }, wait);
  }
  function armConfirm(payload, attempt) {
    if (O.confirmTimer) { clearTimeout(O.confirmTimer); O.confirmTimer = null; }
    O.confirmTimer = setTimeout(function () {
      O.confirmTimer = null;
      var g = O.room && O.room.game;
      if (!g || !O.pendingPayload) return;
      /* v8.1.1 — 여전히 내 차례인데 turnId 가 바뀌었으면(스트리트가 넘어가며 방장이 내 액션을
       *  '지난 턴' 으로 버린 경우) 최신 턴 기준으로 다시 보낸다. 예전에는 그냥 멈춰서
       *  '베팅을 눌러도 응답이 없는' 것처럼 보였다. */
      if (g.turnSeat !== payload.seat) return;
      if (String(g.turnId) !== String(payload.turnId)) {
        if (attempt + 1 >= ACTION_TRIES) { failNote('행동이 서버에 닿지 않았어요. 다시 눌러 주세요.'); return; }
        O.pendingPayload = Object.assign({}, payload, { turnId: g.turnId || '', seq: (O.actionSeq = Math.max(O.actionSeq || 0, Number(g.lastActionSeq || 0) + 1)) });
        sendAction(attempt + 1);
        return;
      }
      if (attempt + 1 >= ACTION_TRIES) {
        failNote('행동이 서버에 닿지 않았어요. 연결을 확인해 주세요.');
        return;
      }
      sendAction(attempt + 1);
    }, ACTION_CONFIRM_MS);
  }

  /* ================= 채팅 =================
   * 방 문서(holdem_rooms/{roomId}) 안의 chat 배열(최근 40개)로 동기화한다.
   * 규칙을 바꾸지 않고도 로그인한 참가자끼리 실시간으로 주고받을 수 있다. */
  var CHAT_MAX = 40;

  function chatMessages() {
    var base = (O.room && Array.isArray(O.room.chat)) ? O.room.chat : [];
    if (!O.chatPending || !O.chatPending.length) return base;
    var ids = {};
    base.forEach(function (m) { if (m && m.id) ids[m.id] = 1; });
    var extra = O.chatPending.filter(function (m) { return m && !ids[m.id]; });
    if (!extra.length) { O.chatPending = []; return base; }
    return base.concat(extra);
  }

  function pushChatMsg(list, msg) {
    var out = (list || []).slice();
    if (out.some(function (m) { return m && m.id === msg.id; })) return out;
    out.push(msg);
    if (out.length > CHAT_MAX) out = out.slice(-CHAT_MAX);
    return out;
  }

  function sendChat(text) {
    var body = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!body) return Promise.resolve(null);
    if (!O.roomId || !O.backend || !O.user) return Promise.reject(new Error('NO_ROOM'));
    var msg = {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      uid: O.uid || '', name: nick(), text: body, ts: Date.now()
    };
    O.chatPending = (O.chatPending || []).concat([msg]);
    if (App && App.renderChat) App.renderChat(true);
    return commitRoom(function (data) {
      if (!data) return null;
      return { chat: pushChatMsg(data.chat, msg), updatedAt: Date.now() };
    }, '채팅').then(function (res) {
      if (!res || res.skipped === true && !res.rev) {
        // 반영되지 않았으면 낙관적 표시를 되돌린다
        if (!res) {
          O.chatPending = (O.chatPending || []).filter(function (m) { return m.id !== msg.id; });
          if (App && App.renderChat) App.renderChat(true);
          throw new Error('CHAT_FAIL');
        }
      }
      return msg;
    });
  }

  function onRoomChat(room) {
    if (!App || !App.renderChat) return;
    var list = (room && Array.isArray(room.chat)) ? room.chat : [];
    var sig = list.length + '|' + (list.length ? (list[list.length - 1].id || '') : '');
    if (sig === O.chatSig) return;
    O.chatSig = sig;
    // 서버에 반영된 내 메시지는 대기 목록에서 뺐다
    if (O.chatPending && O.chatPending.length) {
      var ids = {};
      list.forEach(function (m) { if (m && m.id) ids[m.id] = 1; });
      O.chatPending = O.chatPending.filter(function (m) { return m && !ids[m.id]; });
    }
    App.renderChat();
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
        '<div class="stat-row"><div class="stat"><b>' + money(p ? p.chips : 0) + '</b><span>지갑 칩(원)</span></div>' +
        '<div class="stat"><b>' + money(p ? (p.bank || 0) : 0) + '</b><span>통장(원)</span></div>' +
        '<div class="stat"><b>' + (p && p.handsPlayed || 0) + '</b><span>플레이</span></div>' +
        '<div class="stat"><b>' + (p && p.handsWon || 0) + '</b><span>우승</span></div></div>' +
        ((p && p.chips < 10000 && (p.bank || 0) < 10000) ? '<div class="warn">지갑에 플레이할 칩이 없어요. 홈의 💱 환전소에서 통장의 원을 칩으로 바꾸거나, 쿠폰·⚡ 빠른 8인 대전으로 모아 보세요.</div>' : '') +
        '<div class="field-mini">닉네임 <span style="color:#8ea396">방·테이블에서 이 이름으로 보여요</span></div>' +
        '<div class="row"><input class="input" id="nickInput" maxlength="12" value="' + esc(p ? p.nickname : nick()) + '">' +
        '<button class="btn ghost" data-act="save-nick">저장</button></div>' +
        '<button class="btn primary block" data-act="enter-online">온라인 방 열기</button>' +
        rulesBlock +
        '<button class="btn ghost block" data-act="signout">로그아웃</button>' +
        '<div class="note">닉네임은 2~12자로 바꿀 수 있고, 이미 들어간 방에는 다음 입장부터 적용돼요. 지갑의 칩(만원·10만·50만·100만원칩)은 온라인 방에서 베팅에 쓰이고, 실제 돈은 오가지 않아요.</div>';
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
    if (!O.uid) return Promise.resolve();
    var data = Object.assign({ nickname: nick() }, O.profile, { updatedAt: Date.now() });
    // 프로필(서버의 내 칩)을 읽기 전에는 칩·통장 값을 덮어쓰지 않는다 (2,000 초기화 방지)
    //  닉네임·전적 같은 다른 항목만 저장하고, 칩은 읽은 뒤 flushChips 로 보낸다.
    if (!O.chipsReady) { delete data.chips; delete data.bank; }
    // Firestore / 모의 서버 공통 경로 (연습 모드에서도 전적이 저장된다)
    if (O.backend && O.backend.merge) {
      return Promise.resolve(O.backend.merge('holdem_users/' + O.uid, data))
        .catch(function (err) { if (permDenied(err)) { O.rulesNeeded = true; paintAccount(); } });
    }
    if (!O.db) return Promise.resolve();
    return O.db.collection('holdem_users').doc(O.uid)
      .set(data, { merge: true })
      .catch(function (err) { if (permDenied(err)) { O.rulesNeeded = true; paintAccount(); } });
  }

  /* ================= 칩 자산 저장 (즉시 기록 + 짧은 디바운스 + 종료 시 플러시) =================
   * 베팅·쇼다운마다 칩이 바뀌므로 서버 쓰기를 매번 보내지 않고, 메모리·로컬 백업은 즉시,
   * Firestore 는 0.6초 모아서 쓴다. 화면을 벗어나거나 앱을 닫을 때(flushChips)는 바로 보낸다.
   * 진행 중인 내 칩을 서버 스냅샷이 예전 값으로 덮어쓰지 않도록 chipsDirty 로 막는다. */
  function queueChips(n) {
    O.pendingChips = Math.max(0, Math.floor(Number(n) || 0));
    O.chipsDirty = true;
    /* v8.2.1 — 파산(0원)·즉시 반영이 필요한 값은 0.6초를 기다리지 않고 바로 서버에 보낸다.
     *  지갑이 바뀌면 순위표 문서도 곧 다시 올린다(나가기 전에 손실이 순위표에 남게) */
    var bust = (O.pendingChips === 0);
    try {
      if (window.HM && HM.publishLbSoon) { if (bust) HM.publishLbNow(); else HM.publishLbSoon(); }
    } catch (e) { /* ignore */ }
    if (bust) { if (O.chipsTimer) clearTimeout(O.chipsTimer); O.chipsTimer = null; flushChips(); return; }
    if (O.chipsTimer) clearTimeout(O.chipsTimer);
    O.chipsTimer = setTimeout(function () { O.chipsTimer = null; flushChips(); }, 600);
  }

  function flushChips() {
    if (O.chipsTimer) { clearTimeout(O.chipsTimer); O.chipsTimer = null; }
    if (O.pendingChips == null) return Promise.resolve();
    // 서버의 내 칩을 아직 읽지 못했으면 쓰지 않고 잠시 뒤 다시 시도한다.
    //  (읽기 전 임시값·백업값이 옛 서버 값을 덮어써 지갑이 초기화되는 일을 막는다)
    if (!O.chipsReady && O.user) {
      O.chipsTimer = setTimeout(function () { O.chipsTimer = null; flushChips(); }, 500);
      return Promise.resolve();
    }
    var n = O.pendingChips;
    O.pendingChips = null;
    if (!O.uid || !O.backend || !O.user) { O.chipsDirty = false; return Promise.resolve(); }
    var at = Date.now();
    // 백엔드 공통(merge) — Firestore 는 doc.set(merge), 모의 서버는 POST /merge
    return Promise.resolve(O.backend.merge('holdem_users/' + O.uid, { nickname: nick(), chips: n, wonV: 2, updatedAt: at }))
      .then(function () { O.chipsDirty = false; O.chipsSavedAt = at; O.chipsReady = true; })
      .catch(function (err) {
        // 쓰지 못했으면 값을 되살려 잠시 뒤 다시 보낸다 (스냅샷이 예전 값으로 덮어쓰지도 않게)
        if (O.pendingChips == null) O.pendingChips = n;
        O.chipsDirty = true;
        if (permDenied(err)) { O.rulesNeeded = true; paintAccount(); return; }
        if (!O.user || !O.uid) return;
        if (O.chipsTimer) clearTimeout(O.chipsTimer);
        O.chipsTimer = setTimeout(function () { O.chipsTimer = null; flushChips(); }, 2500);
      });
  }

  /* 통장(보관 칩) 잔고 — 칩과 같은 방식으로 즉시 반영 + 디바운스 + 재시도 */
  function queueBank(n) {
    O.pendingBank = Math.max(0, Math.floor(Number(n) || 0));
    O.bankDirty = true;
    try { if (window.HM && HM.publishLbSoon) HM.publishLbSoon(); } catch (e) { /* ignore */ }
    if (O.bankTimer) clearTimeout(O.bankTimer);
    O.bankTimer = setTimeout(function () { O.bankTimer = null; flushBank(); }, 400);
  }

  function flushBank() {
    if (O.bankTimer) { clearTimeout(O.bankTimer); O.bankTimer = null; }
    if (O.pendingBank == null) return Promise.resolve();
    if (!O.chipsReady && O.user) {               // 프로필(통장 잔고)을 읽기 전에는 덮어쓰지 않는다
      O.bankTimer = setTimeout(function () { O.bankTimer = null; flushBank(); }, 500);
      return Promise.resolve();
    }
    var n = O.pendingBank;
    O.pendingBank = null;
    if (!O.uid || !O.backend || !O.user) { O.bankDirty = false; return Promise.resolve(); }
    return Promise.resolve(O.backend.merge('holdem_users/' + O.uid, { bank: n, wonV: 2, bankUpdatedAt: Date.now() }))
      .then(function () { O.bankDirty = false; })
      .catch(function (err) {
        if (O.pendingBank == null) O.pendingBank = n;
        O.bankDirty = true;
        if (permDenied(err)) { O.rulesNeeded = true; paintAccount(); return; }
        if (!O.user || !O.uid) return;
        if (O.bankTimer) clearTimeout(O.bankTimer);
        O.bankTimer = setTimeout(function () { O.bankTimer = null; flushBank(); }, 2500);
      });
  }

  // 로그인 계정의 로컬 칩 백업 (app.js 가 남긴다) — 서버 저장이 늦거나 실패해도 이어서 쓴다
  function readChipsBackup() {
    try {
      var v = JSON.parse(localStorage.getItem('holdem_chips_backup') || 'null');
      if (!v || !isFinite(Number(v.chips))) return null;
      return { chips: Math.max(0, Math.floor(Number(v.chips))), at: Number(v.at) || 0 };
    } catch (e) { return null; }
  }

  function readBankBackup() {
    try {
      var v = JSON.parse(localStorage.getItem('holdem_bank_backup') || 'null');
      if (!v || !isFinite(Number(v.bank))) return null;
      return { bank: Math.max(0, Math.floor(Number(v.bank))), at: Number(v.at) || 0 };
    } catch (e) { return null; }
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
    if (O.phase === 'evicted') { if (title) title.textContent = '연결이 끊겼어요'; renderBody(evictedHtml()); return; }
    if (title) title.textContent = '온라인 방';
    renderBody(lobbyHtml());
  }

  function evictedHtml() {
    var code = O.evictedCode || '';
    return '<div class="warn">⚠ 연결이 끊겨 방에서 나감 처리됐어요.' + (code ? ' <b>' + esc(code) + '</b>' : '') +
      '<br>다시 입장하면 새 좌석으로 들어가고, 진행 중인 판이었다면 다음 핸드부터 참가해요.</div>' +
      (code ? '<button class="btn primary block" type="button" data-act="evicted-rejoin">방에 다시 입장</button>' : '') +
      '<button class="btn ghost block" type="button" data-act="go-home">홈으로</button>';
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
    var sb = normSb(O.newRoomSb || 10000);
    var counts = [2, 3, 4, 5, 6, 7, 8].map(function (n) {
      return '<button type="button" data-act="count" data-v="' + n + '" class="' + (n === count ? 'sel' : '') + '">' + n + '</button>';
    }).join('');
    var blinds = [10000, 20000, 50000].map(function (v) {
      var lb = function (x) { return x >= 10000 ? (x / 10000) + '만' : String(x); };
      return '<button type="button" data-act="blind" data-v="' + v + '" class="' + (v === sb ? 'sel' : '') + '">' + lb(v) + ' / ' + lb(v * 2) + '</button>';
    }).join('');
    var nearOn = O.newRoomNearby !== false;
    return '<div class="hero"><div class="av">' + esc(firstChar(p.nickname)) + '</div>' +
      '<div class="meta"><b>@' + esc(p.nickname || nick()) + '</b><span>지갑 칩 ' + won(p.chips || 0) + ' · 통장 ' + won(p.bank || 0) + (O.rulesNeeded ? ' · 저장 안 됨' : ' · 동기화됨') +
      (O.net === 'retry' ? ' · 연결 재시도 중…' : '') + '</span></div></div>' +
      (O.error ? '<div class="warn">' + esc(O.error) + '</div>' : '') +
      chipShortCard() +
      '<div class="seg-card"><h3>방 만들기 <span>최대 8명 · 방장이 진행</span></h3>' +
      '<input class="input" id="roomName" placeholder="방 이름 (예: 시온의 방)" maxlength="20">' +
      '<div class="field-mini">최대 인원</div><div class="seg">' + counts + '</div>' +
      '<div class="field-mini">블라인드 (SB / BB)</div><div class="seg">' + blinds + '</div>' +
      '<button type="button" class="near-switch' + (nearOn ? ' on' : '') + '" data-act="nearby-switch" aria-pressed="' + (nearOn ? 'true' : 'false') + '">' +
        '<span class="ns-box" aria-hidden="true">' + (nearOn ? '✓' : '') + '</span>' +
        '<span class="ns-txt"><b>📍 근처 방 공개</b><span>반경 ' + NEARBY_RADIUS_KM + 'km 안의 친구 로비에 거리순으로 떠요 (대략 위치만 저장)</span></span></button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn primary block" data-act="create"' + (O.busy ? ' disabled' : '') + '>' + (O.busy ? '만드는 중…' : '방 만들기') + '</button></div>' +
      '<div class="seg-card"><h3>📍 근처 방 찾기 <span>반경 ' + NEARBY_RADIUS_KM + 'km · 거리순</span></h3>' +
        (O.nearbyMode
          ? '<div class="near-head"><b>내 주변</b><button type="button" class="near-toggle" data-act="nearby-off">전체 방 보기</button></div>' + nearbyRowsHtml()
          : '<button type="button" class="btn ghost block" data-act="nearby-on">📍 근처 방 찾기</button>' +
            '<div class="note">누르면 내 위치로 반경 ' + NEARBY_RADIUS_KM + 'km 안의 방을 가까운 순으로 보여줘요.</div>') +
        '</div>' +
      '<div class="seg-card"><h3>코드로 입장</h3>' +
      '<div class="row"><input class="input code-input" id="joinCode" maxlength="6" placeholder="ABC123" inputmode="text" autocapitalize="characters">' +
      '<button class="btn primary" data-act="join"' + (O.busy ? ' disabled' : '') + '>입장</button></div></div>' +
      rulesBlockHtml() +
      '<div class="note">방 코드·링크·QR을 친구에게 보내면 같이 칠 수 있어요. 내 홀카드는 나만 볼 수 있어요.</div>';
  }

  /* =========================================================
     👥 대기실 친구 초대 · 친구 추가 (v8.2.1)
     ---------------------------------------------------------
     · 대기실 한 화면에서 ① 지금 접속 중인 내 친구(그리고 접속자 전체)에게 「📩 초대」
       ② 닉네임으로 바로 친구 추가 ③ 같이 앉은 낯선 사람을 좌석에서 원클릭 추가
     · 초대는 v8.2.0 의 RTDB /invites 경로(HM.sendInvite)를 그대로 쓴다 — 30초 재전송 제한·3분 만료 동일
     *  친구 목록·접속 상태는 메타 엔진(window.HM)이 들고 있으므로 여기서는 그리기만 한다.
     ========================================================= */
  function hm() { return window.HM || null; }
  function friendOf(name) {
    var H = hm();
    var nk = String(name || '').trim().toLowerCase();
    if (!H || !H.friends || !nk) return null;
    var list = H.friends() || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].name || '').trim().toLowerCase() === nk) return list[i];
    }
    return null;
  }
  function isFriendName(name) { return !!friendOf(name); }
  /* 지금 이 방 좌석에 앉아 있는 사람인지 (uid 우선, 없으면 닉네임) */
  function inThisRoom(uid, name) {
    var seats = (O.room && O.room.seats) || [];
    var nk = String(name || '').trim().toLowerCase();
    return seats.some(function (s) {
      if (!s) return false;
      if (uid && s.uid && String(s.uid) === String(uid)) return true;
      return !!nk && String(s.name || '').trim().toLowerCase() === nk;
    });
  }
  function wrChip(on, when) {
    var w = String(when || '');
    return '<span class="live-chip ' + (on ? 'on' : 'off') + ' fr"><b>' + (on ? '●' : '○') + '</b>' +
      (on ? '온라인' : '오프라인') + ((!on && w) ? '<i>· ' + esc(w) + '</i>' : '') + '</span>';
  }
  /* 한 줄 — 아바타 · 닉네임 · 상태 · (초대 / 참여 중 / + 친구) */
  function wrRow(o) {
    var H = hm();
    var name = String(o.name || '플레이어');
    var who = esc(name);
    var right;
    if (o.me) right = '<span class="wr-tag">나</span>';
    else if (o.inRoom) right = '<span class="wr-tag">참여 중</span>';
    else if (o.online && H && H.inviteBtnHtml) right = H.inviteBtnHtml({ uid: o.uid || '', name: name }, 'wr-inv', 'data-invite-name');
    else right = '<span class="wr-tag off">오프라인</span>';
    var add = (!o.me && !o.isFriend && !o.inRoom && H && H.friendAdd)
      ? '<button type="button" class="wr-add1" data-act="wr-add" data-name="' + who + '" title="' + esc(name) + '님을 친구로 추가" aria-label="' + esc(name) + '님을 친구로 추가">+ 친구</button>'
      : '';
    return '<div class="wr-row">' +
      '<span class="wr-av">' + esc(firstChar(name)) + '</span>' +
      '<span class="wr-nm"><b>' + who + '</b>' + wrChip(!!o.online, o.seen) + '</span>' +
      add + right + '</div>';
  }
  function waitSocialHtml() {
    var H = hm();
    if (!H || !H.friends || !H.inviteBtnHtml) {
      return '<div class="wr-fr-head"><b>👥 친구 초대 · 추가</b></div>' +
        '<p class="wr-fr-hint">친구 기능을 아직 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
    }
    var tab = O.wrTab || 'online';
    var myName = String((O.profile && O.profile.nickname) || '').trim();
    var list = H.friends() || [];
    var onFriends = [], offFriends = [];
    list.forEach(function (f) {
      var nk = String((f && f.name) || '').trim();
      if (!nk || (myName && nk === myName)) return;
      var uid = (H.uidByName && H.uidByName(nk)) || '';
      var st = H.lbSeen ? H.lbSeen(uid, nk) : null;
      var row = { name: nk, uid: uid, online: !!(st && st.online), seen: (st && st.text) || '',
        isFriend: true, inRoom: inThisRoom(uid, nk) };
      (row.online ? onFriends : offFriends).push(row);
    });
    var lives = [];
    try {
      lives = (H.liveRows ? H.liveRows() : []).filter(function (p) {
        if (!p || p.me) return false;
        if (O.uid && String(p.uid) === String(O.uid)) return false;
        if (myName && String(p.name || '') === myName) return false;
        return true;
      }).map(function (p) {
        var nm = String(p.name || '플레이어');
        var uid = String(p.uid || '');
        var st = H.lbSeen ? H.lbSeen(uid, nm) : null;
        return { name: nm, uid: uid, online: !!(st && st.online), seen: (st && st.text) || '방금 전',
          isFriend: isFriendName(nm), inRoom: inThisRoom(uid, nm) };
      }).filter(function (r) { return r.online; });   /* 정말 접속 중인 사람만 — 초대 버튼과 상태가 어긋나지 않게 */
    } catch (e) { lives = []; }
    function tabBtn(v, label, n) {
      return '<button type="button" class="wr-tab' + (tab === v ? ' sel' : '') + '" data-act="wr-tab" data-v="' + v + '"' +
        ' aria-pressed="' + (tab === v ? 'true' : 'false') + '">' + label + ' <i>' + n + '</i></button>';
    }
    var rows = tab === 'live' ? lives : (tab === 'all' ? onFriends.concat(offFriends) : onFriends);
    var body = rows.length
      ? '<div class="wr-fr-list">' + rows.map(wrRow).join('') + '</div>'
      : (tab === 'live'
        ? '<p class="wr-fr-hint">지금 접속 중인 다른 플레이어가 없어요. 잠시 뒤 다시 확인해 주세요.</p>'
        : (tab === 'all'
          ? '<p class="wr-fr-hint">아직 친구가 없어요. 아래 칸에 닉네임을 넣어 바로 추가해 보세요.</p>'
          : '<p class="wr-fr-hint">지금 접속 중인 친구가 없어요. <b>접속자</b> 탭에서 바로 초대하거나, 아래 칸에서 친구를 추가해 보세요.</p>'));
    return '<div class="wr-fr-head"><b>👥 친구 초대 · 추가</b>' +
        '<span class="wr-fr-sum">온라인 친구 ' + onFriends.length + ' / ' + list.length + '</span></div>' +
      '<div class="wr-fr-tabs">' + tabBtn('online', '온라인 친구', onFriends.length) +
        tabBtn('live', '접속자', lives.length) + tabBtn('all', '내 친구', list.length) + '</div>' +
      body +
      '<form class="wr-fr-form" id="wrAddForm" autocomplete="off">' +
        '<input id="wrAddName" type="text" maxlength="16" placeholder="닉네임으로 친구 추가" aria-label="친구 닉네임">' +
        '<button type="submit">+ 친구 추가</button></form>' +
      '<p class="wr-fr-hint">초대는 3분 동안 유효하고, 같은 친구에게는 30초에 한 번 보낼 수 있어요.</p>';
  }
  /* 친구 패널만 다시 그린다 — 입력 중인 칸의 글자와 포커스를 지킨다 */
  function paintWaitSocial() {
    var host = $('wrSocialIn');
    if (!host) return;
    var html = waitSocialHtml();
    if (host.dataset.sig === html) return;
    var inp = $('wrAddName');
    var val = inp ? inp.value : '';
    var focused = !!inp && document.activeElement === inp;
    host.innerHTML = html;
    host.dataset.sig = html;
    var inp2 = $('wrAddName');
    if (inp2 && val && !inp2.value) inp2.value = val;
    if (focused && inp2) { try { inp2.focus(); } catch (e) { /* ignore */ } }
  }
  /* 패널의 「📩 초대」 — v8.2.0 초대 경로 그대로(30초 제한·3분 만료·방 가득 참 검사) */
  function waitInvite(btn) {
    var H = hm();
    if (!H || !H.sendInvite || (btn && btn.disabled)) return;
    var name = btn.getAttribute('data-invite-name') || '';
    var uid = btn.getAttribute('data-invite-uid') || '';
    btn.disabled = true;
    Promise.resolve(H.sendInvite({ name: name, uid: uid })).then(function (r) {
      if (r && r.ok) {
        toast('📩 ' + (name || '친구') + '님에게 초대를 보냈어요 · 3분 안에 수락하면 들어와요');
        try { if (H.sfx) H.sfx('gem'); } catch (e) { /* ignore */ }
      } else {
        toast((r && r.err) || '초대를 보내지 못했어요');
        try { if (H.sfx) H.sfx('error'); } catch (e) { /* ignore */ }
      }
      paintWaitSocial();
    });
  }
  /* 대기실에서 친구 추가 — 기존 친구 추가 로직(HM.friendAdd)을 그대로 쓴다 */
  function waitAddFriend(name) {
    var H = hm();
    if (!H || !H.friendAdd) return;
    var nm = String(name || '').trim();
    var r = H.friendAdd(nm, '');
    if (r && r.err) {
      toast(r.err);
      try { if (H.sfx) H.sfx('error'); } catch (e) { /* ignore */ }
      return;
    }
    toast('✚ ' + nm + '님을 친구로 추가했어요');
    try { if (H.sfx) H.sfx('click'); } catch (e) { /* ignore */ }
    O.wrTab = 'all';
    paintOnline();          /* 좌석의 「+ 친구」 버튼도 함께 정리된다 */
    paintWaitSocial();
  }

  function waitingHtml() {
    var room = O.room;
    var seats = room.seats || [];
    var slots = '';
    for (var k = 0; k < (room.maxPlayers || 8); k++) {
      var s = seats.filter(function (x) { return x.seat === k; })[0];
      if (s) {
        /* v8.2.1 — 같은 방에 앉은 다른 사람이 아직 친구가 아니면 좌석에서 바로 「+ 친구」 */
        var isMe = !!O.uid && s.uid === O.uid;
        var addable = !s.isBot && !!s.uid && !isMe && !isFriendName(s.name);
        slots += '<div class="oseat filled' + (s.uid === room.hostUid ? ' host' : '') + (addable ? ' has-add' : '') + '">' +
          '<span class="who">' + esc(s.name) + '</span>' +
          '<span class="sub">' + money(s.chips) + '</span>' +
          (s.isBot ? '<span class="tag">AI</span>' : (s.uid === room.hostUid ? '<span class="tag">방장</span>' : '')) +
          (addable ? '<button type="button" class="oseat-add" data-act="wr-add" data-name="' + esc(s.name) + '" ' +
            'title="' + esc(s.name) + '님을 친구로 추가" aria-label="' + esc(s.name) + '님을 친구로 추가">+ 친구</button>' : '') +
          '</div>';
      } else {
        slots += '<div class="oseat"><span class="sub">빈 자리</span></div>';
      }
    }
    var iAmHost = room.hostUid === O.uid;
    var bots = seats.filter(function (s) { return s.isBot; }).length;
    var qr = inviteQrSvg();
    var nearNote = room.location
      ? '📍 근처 방 공개 중 · 반경 ' + NEARBY_RADIUS_KM + 'km 안 친구의 로비에 <b>' + esc(room.name || '이 방') + '</b>이 거리와 함께 떠요'
      : '📍 근처 방 공개가 꺼져 있어요(위치를 못 받았거나 직접 껐어요). 코드·QR로는 그대로 들어올 수 있어요';
    return '<div class="room-code-big">' + esc(room.code || O.roomId) + '</div>' +
      '<div class="row"><button class="mini-btn" data-act="copy-code">코드 복사</button>' +
      '<button class="mini-btn" data-act="copy-link">링크 복사</button>' +
      '<span class="note" style="margin-left:auto">' + seats.length + '/' + (room.maxPlayers || 8) + '명</span></div>' +
      '<div class="seats-grid">' + slots + '</div>' +
      '<div class="wr-fr" id="wrSocial"><div class="wr-fr-in" id="wrSocialIn">' + waitSocialHtml() + '</div></div>' +
      '<div class="qr-card" id="waitQr">' +
        '<div class="qr-box">' + qr + '</div>' +
        '<div class="qr-meta"><b>📱 QR로 바로 입장</b>' +
        '<span>바로 옆에 있는 친구가 폰 카메라로 이 QR을 찍으면 코드 입력 없이 바로 들어옵니다.</span>' +
        '<code class="qr-url">' + esc(inviteLink()) + '</code></div>' +
      '</div>' +
      '<div class="note near-note">' + nearNote + '</div>' +
      (O.error ? '<div class="warn">' + esc(O.error) + '</div>' : '') +
      chipShortCard() +
      ((O.profile && Math.max(0, Math.floor(O.profile.chips || 0)) < MIN_UNIT)
        ? '' : '') +
      (iAmHost
        ? '<div class="row"><button class="btn ghost" data-act="add-bot">AI 추가</button>' +
          '<button class="btn ghost" data-act="remove-bot">AI 빼기</button></div>' +
          '<button class="btn primary block" data-act="start">게임 시작 (' + seats.length + '명 · AI ' + bots + ')</button>'
        : '<div class="note">방장이 시작하면 게임이 열려요. 창을 닫지 말고 기다려 주세요.</div>') +
      '<button class="btn ghost block" data-act="leave">방 나가기</button>' +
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
    var netTag = O.net === 'retry' ? ' · 연결 재시도 중…' : '';
    st.textContent = (O.isHost ? '방장' : '참가자') + (mine ? ' · ' + mine : '') + netTag + (O.rulesNeeded ? ' · 저장 안 됨' : '');
    st.classList.toggle('err', !!O.rulesNeeded || O.net === 'retry');
  }

  function addBot() {
    if (!O.isHost || !O.room) return;
    var stack = O.room.stack || START_CHIP_VALUE;
    var maxPlayers = O.room.maxPlayers || 8;
    var usedNames = (O.room.seats || []).map(function (s) { return s.name; });
    var pool = H.AI_NAMES.filter(function (n) { return usedNames.indexOf(n) < 0; });
    var name = pool.length ? pool[0] : '봇' + ((O.room.seats || []).length + 1);
    commitRoom(function (data) {
      if (!data) return null;
      if (data.hostUid && data.hostUid !== O.uid) throw new Error('HOST_LOST');
      var seats = (data.seats || []).slice();
      if (seats.length >= (data.maxPlayers || maxPlayers)) return null;
      var used = seats.map(function (s) { return s.seat; });
      var free = 0;
      while (used.indexOf(free) >= 0) free++;
      seats.push({ seat: free, uid: null, name: name, chips: stack, isBot: true });
      seats.sort(function (a, b) { return a.seat - b.seat; });
      return { seats: seats, updatedAt: Date.now() };
    }, 'AI 추가');
  }

  function removeBot() {
    if (!O.isHost || !O.room) return;
    commitRoom(function (data) {
      if (!data) return null;
      if (data.hostUid && data.hostUid !== O.uid) throw new Error('HOST_LOST');
      var seats = (data.seats || []).filter(function (s) { return !s.isBot; });
      if (seats.length === (data.seats || []).length) return null;
      return { seats: seats, updatedAt: Date.now() };
    }, 'AI 빼기');
  }

  /* ================= 이벤트 ================= */
  function bindOnline() {
    $('onlineBody').addEventListener('click', function (e) {
      var wiv = e.target.closest('.wr-inv[data-invite-name]');
      if (wiv) { waitInvite(wiv); return; }
      var jb = e.target.closest('[data-join]');
      if (jb) { joinByCode(jb.dataset.join); return; }
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'wr-tab') { O.wrTab = b.dataset.v || 'online'; paintWaitSocial(); return; }
      if (act === 'wr-add') { waitAddFriend(b.dataset.name); return; }
      if (act === 'open-account') { openAccount(); return; }
      if (act === 'exchange-all') { exchangeAllHere(); return; }
      if (act === 'go-home') {
        App.closeModal('onlineModal');
        if (O.phase === 'evicted') {
          O.phase = 'lobby'; O.evictedCode = '';
          try { App.setModeUI('single'); } catch (e) { /* ignore */ }
          if (App.clearTableToHome) App.clearTableToHome();
          else if (App.openHome) App.openHome();
          return;
        }
        if (App.openHome) App.openHome(); return;
      }
      if (act === 'evicted-rejoin') {
        var ec = O.evictedCode || '';
        O.evictedCode = ''; O.phase = 'lobby'; O.error = '';
        if (ec) joinByCode(ec); else paintOnline();
        return;
      }
      if (act === 'count') { O.newRoomCount = Number(b.dataset.v); paintOnline(); return; }
      if (act === 'blind') { O.newRoomSb = Number(b.dataset.v); paintOnline(); return; }
      if (act === 'nearby-switch') { O.newRoomNearby = (O.newRoomNearby === false); paintOnline(); return; }
      if (act === 'nearby-on') { findNearby(); return; }
      if (act === 'nearby-off') { hideNearby(); return; }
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
    $('onlineBody').addEventListener('submit', function (e) {
      if (!e.target || e.target.id !== 'wrAddForm') return;
      e.preventDefault();
      var el = $('wrAddName');
      waitAddFriend(el ? el.value : '');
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
        // 무료 리필 없음 — 쿠폰·빠른 대전 안내로만 보낸다
        App.closeModal('authModal');
        if (App && App.openNeedChips) App.openNeedChips();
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
    // 연결이 끊겼다 돌아오면 화면을 최신 상태로 다시 맞춘다
    window.addEventListener('offline', function () { netRetry(); });
    window.addEventListener('online', function () { handleResume('online'); });
    window.addEventListener('pageshow', function () { handleResume('pageshow'); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' || document.hidden) return;
      handleResume('visibilitychange');
    });
    // 대기실 친구 패널 — 접속 상태·초대 쿨다운이 바뀌면 목록만 조용히 다시 그린다(입력 중인 글자는 유지)
    setInterval(function () {
      if (O.phase !== 'waiting' || !O.room) return;
      var m = $('onlineModal');
      if (!m || m.hidden) return;
      paintWaitSocial();
    }, 2500);
    var q = /[?&]room=([A-Za-z0-9]{6})/.exec(location.search);
    if (q) O.pendingJoin = q[1].toUpperCase();
    setTimeout(function () {
      if (O.pendingJoin && O.user) { O.phase = 'lobby'; prepareJoin(O.pendingJoin); O.pendingJoin = null; }
      else if (O.pendingJoin) {
        var el = $('joinCode');
        if (el) el.value = O.pendingJoin;
      }
    }, 600);
    window.Online = {
      O: O, enter: enter, exitToSingle: exitToSingle, openAccount: openAccount,
      createRoom: createRoom, joinRoom: joinRoom, leaveRoom: leaveRoom,
      startGame: startGame, paint: paintOnline, rules: RULES_TEXT,
      openLobby: openLobby, joinByCode: joinByCode, prepareJoin: prepareJoin, refill: refill, copyInvite: copyInvite,
      exchangeAllHere: exchangeAllHere, publishMyChips: publishMyChips, chipShortCard: chipShortCard,
      requestRejoin: requestRejoin,
      isMock: MOCK,
      findNearby: findNearby, hideNearby: hideNearby, nearbyList: nearbyList, nearbyRowsHtml: nearbyRowsHtml,
      nearbyRadiusKm: NEARBY_RADIUS_KM, requestPosition: requestPosition,
      publishDecor: publishDecor,
      refreshLobby: function () { try { startLobbyWatch(true); } catch (e) { /* ignore */ } },
      signOutNow: function () {
        try {
          if (O.auth) O.auth.signOut();
          else if (MOCK) { sessionStorage.removeItem('holdem_mock_user'); location.reload(); return; }
        } catch (e) { /* ignore */ }
        leaveRoom(true);
        if (App && App.closeModal) App.closeModal('authModal');
      },
      qrSvg: inviteQrSvg, inviteUrl: function () { return location.origin + location.pathname + (O.room ? '?room=' + roomCode() : ''); },
      /* v8.2.1 — 대기실 친구 초대·추가 패널 */
      waitSocialHtml: waitSocialHtml, paintWaitSocial: paintWaitSocial, waitAddFriend: waitAddFriend,
      waitTab: function (v) { O.wrTab = v; paintWaitSocial(); return O.wrTab; },
      resync: resync, netState: function () { return O.net; }, resyncCount: function () { return O.resyncCount || 0; },
      freshLobbyRooms: freshLobbyRooms, resetBusy: function () { O.busy = false; },
      autoEndIdleRooms: autoEndIdleRooms, idleRoomsOf: idleRoomsOf, roomLastSignal: roomLastSignal,
      IDLE_END_MS: IDLE_END_MS, IDLE_END_GAP_MS: IDLE_END_GAP_MS,
      saveProfile: saveProfile, queueChips: queueChips, flushChips: flushChips,
      queueBank: queueBank, flushBank: flushBank,
      /* v8.2.0 — RTDB 실시간 서비스(접속 상태·초대)를 메타(순위표·친구) 화면에서도 쓴다 */
      rtReady: function () { return rtOn(); },
      rtPresenceMap: function () { return RT.presence || {}; },
      rtPresenceOf: rtPresenceOf, rtPresenceByNick: rtPresenceByNick, rtUserByNick: rtUserByNick,
      rtPingPresence: function () { if (RT.pingPresence) RT.pingPresence(true); },
      rtInviteSend: rtInviteSend, rtInviteList: rtInviteList, rtInviteClear: rtInviteClear,
      removeRoom: removeRoomEverywhere, mirrorRoomList: mirrorRoomList, roomDoc: roomDocOf,
      chatMessages: chatMessages, sendChat: sendChat,
      walletChips: function () { return O.profile ? Math.max(0, Math.floor(O.profile.chips || 0)) : 0; },
      debug: {
        turnLimitFor: turnLimitFor, armTurnTimeout: armTurnTimeout, TURN: TURN_LIMIT_MS,
        AWAY_STALE: AWAY_STALE_MS, presenceOfflineIn: presenceOfflineIn, evictDisconnected: evictDisconnected,
        watchdog: watchdogTick, maybeTakeover: maybeTakeover, hostCandidates: hostCandidates,
        HOST_STALE: HOST_STALE_MS, STALL: STALL_MS, nearbyKm: NEARBY_RADIUS_KM,
        resumeHostClock: resumeHostClock, handleResume: handleResume, fireTurnClock: fireTurnClock,
        FirestoreBackend: FirestoreBackend, retryTransient: retryTransient, TX_RETRY_BACKOFF: TX_RETRY_BACKOFF,
        LOBBY_TTL_MS: LOBBY_TTL_MS,
        pending: function () { return O.pendingPayload; },
        sendAction: function () { sendAction(0); },
        // 테스트용: 좌석 동기화 경로를 직접 점검한다
        publishSeatChips: publishSeatChips, pendingRoomSeats: pendingRoomSeats,
        showPendingSeats: showPendingSeats, syncRoomSeats: syncRoomSeatsIntoEngine,
        hostNewHand: hostNewHand, setRoom: function (r) { O.room = r; },
        publicState: publicState, foldSafeResult: foldSafeResult, buildView: buildView,
        setLimits: function (n, a, stale, hostStale) {
          if (n) TURN_LIMIT_MS = n;
          /* a(예전 복귀 대기 60초)는 v8.6.1 에서 없어졌다 — 호출 호환용으로만 남긴다 */
          if (stale) AWAY_STALE_MS = stale;
          if (hostStale) HOST_STALE_MS = hostStale;
        } }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
