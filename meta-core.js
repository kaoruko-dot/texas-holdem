/* 텍사스 홀덤 — 메타 엔진 (보석 · 상자 · 업적 · 보스 · 순위표 · 친구 · 저장 코드 · 효과음)
 *  화면은 meta-ui.js, 아이템 목록은 meta-catalog.js.
 */
(function () {
  'use strict';
  var CAT = window.HMCat;
  var HM = {};
  var KEY = 'holdem_meta_v5';
  var LB_COLL = 'holdem_leaderboard';

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function floor(v) { return Math.max(0, Math.floor(num(v))); }
  function money(n) { return (Math.round(num(n))).toLocaleString('ko-KR'); }
  function dayKey(d) {
    d = d || new Date();
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  /* 한국 시간(Asia/Seoul) 오늘 날짜 — 출석·특가는 이 날짜를 기준으로 바뀜다 */
  function dayKeyKST() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) { return dayKey(); }
  }
  /* 어떤 시각(ms)이 한국 시간으로 무슨 날인지 — 순위표의 '오늘자 이익'이 어제 값으로 남지 않게 */
  function dayKeyAtKST(ms) {
    var n = num(ms);
    if (!n) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(n));
    } catch (e) { return dayKey(new Date(n)); }
  }
  function fmtCool(ms) {
    var s = Math.max(0, Math.ceil(num(ms) / 1000));
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + '일 ' + h + '시간';
    if (h > 0) return h + '시간 ' + m + '분';
    return Math.max(1, m) + '분';
  }
  function App() { return window.HoldemApp || null; }
  function Onl() { return window.Online || null; }
  function profile() { var O = Onl(); return (O && O.O && O.O.user) ? (O.O.profile || {}) : null; }
  function loggedIn() { var O = Onl(); return !!(O && O.O && O.O.user); }

  /* =========================================================
     상태
     ========================================================= */
  var M = {
    v: 5,
    at: 0,
    gems: 0,
    owned: { av: ['a0'], fr: ['f0'], ti: [''], bd: ['b0'], em: ['e0', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9'] },
    equip: { av: 'a0', fr: 'f0', ti: '', bd: 'b0' },
    ach: {
      hands: 0, wins: 0, sdWins: 0, streak: 0, bestStreak: 0,
      allinWins: 0, maxWin: 0, foldWins: 0, cats: {},
      bossWins: 0, bossMax: 0, boxes: 0,
      /* v7 — 이벤트·성향·최근 핸드용 카운터 */
      folds: 0, sdSeen: 0, riverWins: 0, bluffWins: 0, bigPots: 0, pocketWins: 0,
      evClaims: 0, quizRight: 0, luckyPicks: 0, quizDone: 0,
      /* v7.3 — 🏅 칭호 업적용 세부 카운터 */
      allinSeen: 0, allinSdWins: 0, nutsWins: 0, chipLead: 0, pfFolds: 0, flopFolds: 0,
      /* v8.4.0 — 🛒 누적 상점 소비(원) · 예전 보유분 소급을 한 번만 하는 표시 */
      shopSpent: 0, spendSeed: 0
    },
    claimed: {},        // 업적 id → 받은 시각
    chapClaimed: {},    // 챕터 n → 받은 시각
    boss: [],           // 클리어한 단계
    /* v8.6.0 — 🚉 보스전 챕터2 「상경 일지」: 클리어한 도시 · 보유/챙긴 부적 · 극복 카운터 */
    ch2: { cleared: [], purify: 0, foresight: 0, loadPurify: 0, loadForesight: 0, cnt: {} },
    friends: [],        // [{ name, code, at }]
    recent: [],         // 최근 만난 상대 [{ name, at }]
    today: { date: '', base: 0, spent: 0 },
    boxes: 0,
    /* v6 — 출석 · 무료 상자 쿨타임 · 오늘의 특가 · 새로 얻은 꾸미기 표시 */
    att: { day: 0, last: '', cyc: 0, total: 0 },
    bx: {},
    deal: { d: '', items: [] },
    newItems: {},
    /* v8.2.3 — ⭐ 즐겨찾기한 이모티콘 id (꾸미기·팔레트 공용) */
    favEm: [],
    /* v7.x — 쿠폰으로 영구 해금한 상점 상품팩 (예: meme20 = 사진 이모티콘 20종) */
    unlockedPacks: {},
    /* v7.2 — 🛠 관리자 권한(쿠폰으로 부여) · 관리자 채널 수신 기록 · 관리자 정지(지령) */
    isAdmin: false,
    adminAt: 0,
    adChannel: { notice: null, gift: null, cmds: [] },
    adSeen: { notice: '', gift: [], cmd: [] },
    susp: { on: false, reason: '', at: 0 },
    sound: true,
    lbOn: true,
    hideLb: false,
    /* v7 — 🎉 라운지 이벤트 · 🎓 족보 퀴즈 · 🂠 럭키 카드 · 📜 최근 핸드 */
    ev: { d: '', prog: {}, claimed: {}, night: 0 },
    quiz: { d: '', done: 0, right: 0, q: null, answered: null, claimed: 0 },
    lucky: { d: '', pick: 0, rew: '' },
    hist: [],
    wonV: 2,
    /* v8 · 섯다 v2.20.0 방식 — 관리자 지급·뿌리기로 받은 아이템(되팔기 불가) */
    giftItems: {}
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function normOwned(raw) {
    var out = { av: ['a0'], fr: ['f0'], ti: [''], bd: ['b0'], em: [] };
    var src = (raw && typeof raw === 'object') ? raw : {};
    ['av', 'fr', 'ti', 'bd', 'em'].forEach(function (k) {
      var list = Array.isArray(src[k]) ? src[k] : null;
      if (!list) return;
      var keep = {};
      list.forEach(function (id) { if (typeof id === 'string') keep[id] = 1; });
      out[k] = Object.keys(keep);
    });
    // 기본 아이템은 항상 보유
    if (out.av.indexOf('a0') < 0) out.av.push('a0');
    if (out.fr.indexOf('f0') < 0) out.fr.push('f0');
    if (out.ti.indexOf('') < 0) out.ti.push('');
    if (out.bd.indexOf('b0') < 0) out.bd.push('b0');
    CAT.EMOTES.forEach(function (e) { if (e.free && out.em.indexOf(e.id) < 0) out.em.push(e.id); });
    return out;
  }

  function norm(raw) {
    var s = clone(M);
    if (!raw || typeof raw !== 'object') return s;
    s.gems = floor(raw.gems);
    s.owned = normOwned(raw.owned);
    var eq = raw.equip || {};
    s.equip = {
      av: s.owned.av.indexOf(eq.av) >= 0 ? eq.av : 'a0',
      fr: s.owned.fr.indexOf(eq.fr) >= 0 ? eq.fr : 'f0',
      ti: s.owned.ti.indexOf(eq.ti) >= 0 ? (eq.ti || '') : '',
      bd: s.owned.bd.indexOf(eq.bd) >= 0 ? eq.bd : 'b0'
    };
    var a = raw.ach || {};
    s.ach = {
      hands: floor(a.hands), wins: floor(a.wins), sdWins: floor(a.sdWins),
      streak: floor(a.streak), bestStreak: floor(a.bestStreak),
      allinWins: floor(a.allinWins), maxWin: floor(a.maxWin), foldWins: floor(a.foldWins),
      cats: (a.cats && typeof a.cats === 'object') ? a.cats : {},
      bossWins: floor(a.bossWins), bossMax: floor(a.bossMax), boxes: floor(a.boxes),
      folds: floor(a.folds), sdSeen: floor(a.sdSeen), riverWins: floor(a.riverWins),
      bluffWins: floor(a.bluffWins), bigPots: floor(a.bigPots), pocketWins: floor(a.pocketWins),
      evClaims: floor(a.evClaims), quizRight: floor(a.quizRight), luckyPicks: floor(a.luckyPicks),
      quizDone: floor(a.quizDone),
      allinSeen: floor(a.allinSeen), allinSdWins: floor(a.allinSdWins), nutsWins: floor(a.nutsWins), chipLead: floor(a.chipLead),
      pfFolds: floor(a.pfFolds), flopFolds: floor(a.flopFolds),
      /* v8.4.0 — 🛒 상점 소비 누적 (음수·소수 방지) */
      shopSpent: Math.max(0, floor(a.shopSpent)), spendSeed: a.spendSeed ? 1 : 0
    };
    s.claimed = (raw.claimed && typeof raw.claimed === 'object') ? raw.claimed : {};
    s.chapClaimed = (raw.chapClaimed && typeof raw.chapClaimed === 'object') ? raw.chapClaimed : {};
    s.boss = (Array.isArray(raw.boss) ? raw.boss : []).map(function (n) { return Math.max(0, Math.floor(num(n))); })
      .filter(function (n, i, arr) { return n >= 1 && n <= CAT.BOSSES.length && arr.indexOf(n) === i; });
    /* v8.6.0 — 🚉 보스전 챕터2 진행 · 부적 · 카운터 정리 */
    s.ch2 = normCh2(raw.ch2);
    s.friends = (Array.isArray(raw.friends) ? raw.friends : []).slice(0, 30).map(function (f) {
      return { name: String((f && f.name) || '').slice(0, 16), code: String((f && f.code) || '').slice(0, 12), at: num(f && f.at) };
    }).filter(function (f) { return !!f.name; });
    s.recent = (Array.isArray(raw.recent) ? raw.recent : []).slice(0, 8).map(function (f) {
      return { name: String((f && f.name) || '').slice(0, 16), at: num(f && f.at) };
    }).filter(function (f) { return !!f.name; });
    var t = raw.today || {};
    /* v8 — 칩 → 원 개편: 예전 칩 단위 오늘 기준값은 원화 자산과 섞이지 않게 초기화 */
    s.today = (raw.wonV === 2)
      ? { date: String(t.date || ''), base: floor(t.base), spent: floor(t.spent) }
      : { date: '', base: 0, spent: 0 };
    s.wonV = 2;
    s.boxes = floor(raw.boxes);
    var at = raw.att || {};
    s.att = {
      day: Math.min(7, floor(at.day)), last: String(at.last || '').slice(0, 10),
      cyc: floor(at.cyc), total: floor(at.total)
    };
    s.bx = {};
    var bx = (raw.bx && typeof raw.bx === 'object') ? raw.bx : {};
    Object.keys(bx).forEach(function (k) { if (/^box[123]$/.test(k)) s.bx[k] = num(bx[k]); });
    var dl = raw.deal || {};
    s.deal = {
      d: String(dl.d || '').slice(0, 10),
      items: (Array.isArray(dl.items) ? dl.items : []).slice(0, 3).map(function (x) {
        return { kind: String((x && x.kind) || ''), id: String((x && x.id) || ''), off: Math.max(0, Math.min(55, floor(x && x.off))) };
      }).filter(function (x) { return !!x.id; })
    };
    s.newItems = {};
    var ni = (raw.newItems && typeof raw.newItems === 'object') ? raw.newItems : {};
    Object.keys(ni).forEach(function (k) { if (k.indexOf(':') > 0) s.newItems[k] = num(ni[k]); });
    /* v8 — 🎁 지급템 표시 (저장 코드에도 함께 기록된다) */
    s.giftItems = {};
    var gi = (raw.giftItems && typeof raw.giftItems === 'object') ? raw.giftItems : {};
    Object.keys(gi).forEach(function (k) { if (k.indexOf(':') > 0 && gi[k]) s.giftItems[String(k).slice(0, 24)] = 1; });
    /* v7.x — 쿠폰 해금 상품팩 (영구) */
    s.unlockedPacks = {};
    var upk = (raw.unlockedPacks && typeof raw.unlockedPacks === 'object') ? raw.unlockedPacks : {};
    Object.keys(upk).forEach(function (k) {
      if (upk[k] && typeof k === 'string') s.unlockedPacks[k.slice(0, 32)] = num(upk[k]) || 1;
    });
    /* v7 — 이벤트 진행/수령 · 퀴즈 · 럭키 카드 · 최근 핸드 */
    var ev = raw.ev || {};
    s.ev = { d: String(ev.d || '').slice(0, 10), prog: {}, claimed: {}, night: floor(ev.night) };
    var pr = (ev.prog && typeof ev.prog === 'object') ? ev.prog : {};
    Object.keys(pr).forEach(function (k) { s.ev.prog[String(k).slice(0, 20)] = floor(pr[k]); });
    var cl = (ev.claimed && typeof ev.claimed === 'object') ? ev.claimed : {};
    Object.keys(cl).forEach(function (k) { s.ev.claimed[String(k).slice(0, 20)] = num(cl[k]); });
    var qz = raw.quiz || {};
    s.quiz = {
      d: String(qz.d || '').slice(0, 10), done: floor(qz.done),
      right: floor(qz.right), q: Array.isArray(qz.q) ? qz.q.slice(0, 8) : null,
      answered: (typeof qz.answered === 'number') ? qz.answered : null,
      claimed: qz.claimed ? 1 : 0
    };
    var lk = raw.lucky || {};
    s.lucky = { d: String(lk.d || '').slice(0, 10), pick: floor(lk.pick), rew: String(lk.rew || '').slice(0, 40) };
    s.hist = (Array.isArray(raw.hist) ? raw.hist : []).slice(0, 10).map(function (x) {
      return {
        t: num(x && x.t), won: !!(x && x.won), net: Math.round(num(x && x.net)),
        cat: (x && x.cat != null) ? floor(x.cat) : -1, pot: floor(x && x.pot),
        reason: String((x && x.reason) || '').slice(0, 10)
      };
    });
    /* v7.2 — 🛠 관리자 권한 · 관리자 채널 수신 기록 · 정지 상태 */
    s.isAdmin = raw.isAdmin === true;
    s.adminAt = num(raw.adminAt);
    var ach = (raw.adChannel && typeof raw.adChannel === 'object') ? raw.adChannel : {};
    s.adChannel = {
      notice: (ach.notice && ach.notice.id) ? {
        id: String(ach.notice.id).slice(0, 40), text: String(ach.notice.text || '').slice(0, 160), at: num(ach.notice.at)
      } : null,
      gift: (ach.gift && ach.gift.id) ? {
        id: String(ach.gift.id).slice(0, 40), title: String(ach.gift.title || '').slice(0, 40),
        chips: floor(ach.gift.chips), gems: floor(ach.gift.gems),
        kind: String(ach.gift.kind || '').slice(0, 4), item: String(ach.gift.item || '').slice(0, 8), at: num(ach.gift.at)
      } : null,
      cmds: (Array.isArray(ach.cmds) ? ach.cmds : []).slice(-12).map(function (c) {
        if (!c || !c.id) return null;
        return {
          id: String(c.id).slice(0, 40), to: String(c.to || '').slice(0, 16), t: String(c.t || '').slice(0, 10),
          v: num(c.v), set: c.set ? 1 : 0, kind: String(c.kind || '').slice(0, 4),
          item: String(c.item || '').slice(0, 8), reason: String(c.reason || '').slice(0, 60), at: num(c.at)
        };
      }).filter(Boolean)
    };
    var ads = raw.adSeen || {};
    s.adSeen = {
      notice: String(ads.notice || '').slice(0, 40),
      gift: (Array.isArray(ads.gift) ? ads.gift : []).slice(-40).map(function (x) { return String(x || '').slice(0, 40); }),
      cmd: (Array.isArray(ads.cmd) ? ads.cmd : []).slice(-80).map(function (x) { return String(x || '').slice(0, 40); })
    };
    var sp = raw.susp || {};
    s.susp = { on: sp.on === true, reason: String(sp.reason || '').slice(0, 60), at: num(sp.at) };
    s.sound = raw.sound !== false;
    s.hideLb = raw.hideLb === true;
    /* v8.2.3 — ⭐ 즐겨찾기한 이모티콘(최대 24개 · 중복 제거) */
    s.favEm = (Array.isArray(raw.favEm) ? raw.favEm : [])
      .map(function (x) { return String(x || '').slice(0, 8); })
      .filter(function (x, i, arr) { return x && arr.indexOf(x) === i; })
      .slice(0, 24);
    s.at = num(raw.at);
    return s;
  }

  var loaded = false;
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    M = norm(raw);
    loaded = true;
    rollDay();
  }

  var saveTimer = null;
  function save(now) {
    /* 첫 load 전에는 저장하지 않는다 — 부팅 전 화면 갱신이 저장된 기록을 기본값으로 덮어쓰지 않게 */
    if (!loaded) return;
    M.at = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { /* ignore */ }
    if (now) { pushServer(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(pushServer, 1400);
  }

  /* 로그인 계정에는 meta 사본을 함께 남긴다 (기기 백업 · 새 기기 복원) */
  function pushServer() {
    if (!loggedIn()) return;
    var O = Onl();
    if (O && O.saveProfile) {
      try { O.saveProfile({ meta: JSON.parse(JSON.stringify(M)) }); } catch (e) { /* ignore */ }
    }
    publishLb();
  }

  /* 서버에 더 최신 meta 가 있으면 받아 온다 */
  function adoptFromProfile() {
    var p = profile();
    if (!p || !p.meta) return false;
    var srv = norm(p.meta);
    if (!srv.at || srv.at <= (M.at || 0)) return false;
    M = srv;
    seedShopSpend(true);   /* v8.4.0 — 다른 기기에서 온 기록에도 상점 소비 소급은 한 번만 */
    rollDay();
    try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { /* ignore */ }
    if (HM.onChange) HM.onChange();
    return true;
  }

  function rollDay() {
    if (!loaded) return;
    var today = dayKey();
    if (M.today.date === today) return;
    var base = 0;
    try { base = App() ? App().totalAssets() : 0; } catch (e) { base = 0; }
    M.today = { date: today, base: Math.max(0, Math.floor(base)), spent: 0 };
    save();
  }

  /* =========================================================
     효과음 (Web Audio 합성 · 외부 파일 없음)
     ========================================================= */
  var AC = null, AC_BAD = false;
  function ac() {
    if (AC || AC_BAD) return AC;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) { AC_BAD = true; return null; }
      AC = new C();
    } catch (e) { AC_BAD = true; return null; }
    return AC;
  }
  function blip(opts) {
    var ctx = ac();
    if (!ctx || !M.sound) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var t0 = ctx.currentTime + (opts.delay || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(opts.f0 || 440, t0);
      if (opts.f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t0 + (opts.dur || 0.12));
      var vol = Math.max(0, Math.min(1, opts.vol == null ? 0.16 : opts.vol));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, (opts.dur || 0.12) / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.12));
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + (opts.dur || 0.12) + 0.02);
    } catch (e) { /* ignore */ }
  }
  function noise(opts) {
    var ctx = ac();
    if (!ctx || !M.sound) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var dur = opts.dur || 0.08, t0 = ctx.currentTime + (opts.delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, opts.fall || 2.2);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var g = ctx.createGain(); g.gain.value = opts.vol == null ? 0.12 : opts.vol;
      var f = ctx.createBiquadFilter(); f.type = opts.filter || 'bandpass';
      f.frequency.value = opts.freq || 2200; f.Q.value = opts.q || 0.9;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  var SFX = {
    click: function () { blip({ f0: 620, f1: 760, dur: 0.05, vol: 0.06, type: 'triangle' }); },
    deal: function () { noise({ freq: 2600, dur: 0.09, vol: 0.1, q: 1.4 }); noise({ freq: 2000, dur: 0.08, vol: 0.07, delay: 0.06 }); },
    chip: function () { noise({ freq: 4200, dur: 0.05, vol: 0.1, q: 2 }); blip({ f0: 900, f1: 620, dur: 0.07, vol: 0.05, type: 'square' }); },
    call: function () { noise({ freq: 3200, dur: 0.06, vol: 0.08, delay: 0.02 }); },
    check: function () { blip({ f0: 340, f1: 300, dur: 0.09, vol: 0.08, type: 'sine' }); noise({ freq: 1400, dur: 0.04, vol: 0.05 }); },
    fold: function () { noise({ freq: 1200, dur: 0.14, vol: 0.08, fall: 1.2 }); blip({ f0: 260, f1: 170, dur: 0.14, vol: 0.06 }); },
    raise: function () { noise({ freq: 3800, dur: 0.06, vol: 0.1 }); noise({ freq: 4400, dur: 0.06, vol: 0.08, delay: 0.05 }); blip({ f0: 720, f1: 980, dur: 0.08, vol: 0.05 }); },
    allin: function () {
      [0, 0.07, 0.14, 0.21].forEach(function (d, i) { noise({ freq: 3000 + i * 600, dur: 0.07, vol: 0.1, delay: d }); });
      blip({ f0: 300, f1: 900, dur: 0.4, vol: 0.1, type: 'sawtooth', delay: 0.05 });
    },
    showdown: function () {
      [523, 659, 784].forEach(function (f, i) { blip({ f0: f, dur: 0.22, vol: 0.09, type: 'triangle', delay: i * 0.09 }); });
    },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { blip({ f0: f, dur: 0.26, vol: 0.1, type: 'triangle', delay: i * 0.1 }); });
    },
    lose: function () { [392, 330, 262].forEach(function (f, i) { blip({ f0: f, dur: 0.24, vol: 0.09, type: 'sine', delay: i * 0.12 }); }); },
    gem: function () { [1318, 1568, 2093].forEach(function (f, i) { blip({ f0: f, dur: 0.3, vol: 0.07, type: 'sine', delay: i * 0.06 }); }); },
    box: function () {
      blip({ f0: 120, f1: 60, dur: 0.34, vol: 0.12, type: 'sawtooth' });
      noise({ freq: 900, dur: 0.3, vol: 0.06, delay: 0.1 });
    },
    rare: function () {
      [784, 1047, 1318, 1568, 2093].forEach(function (f, i) { blip({ f0: f, dur: 0.34, vol: 0.08, type: 'triangle', delay: i * 0.08 }); });
    },
    boss: function () {
      blip({ f0: 90, f1: 55, dur: 0.5, vol: 0.14, type: 'sawtooth' });
      noise({ freq: 400, dur: 0.5, vol: 0.07, fall: 1.4 });
    },
    error: function () { blip({ f0: 240, f1: 180, dur: 0.16, vol: 0.08, type: 'square' }); },
    open: function () { blip({ f0: 520, f1: 880, dur: 0.14, vol: 0.06, type: 'triangle' }); },
    /* 상자 오픈 연출용 — 낮게 울리는 흔들림 + 빛이 모이는 상승음 */
    unbox: function () {
      noise({ freq: 460, dur: 0.5, vol: 0.07, fall: 1.6, filter: 'lowpass', q: 0.7 });
      blip({ f0: 96, f1: 74, dur: 0.52, vol: 0.1, type: 'sawtooth' });
      [660, 880, 1174].forEach(function (f, i) {
        blip({ f0: f, f1: f * 1.5, dur: 0.2, vol: 0.05, type: 'triangle', delay: 0.16 + i * 0.16 });
      });
    }
  };
  HM.sfx = function (name) {
    if (!M.sound) return;
    var fn = SFX[name];
    if (fn) { try { fn(); } catch (e) { /* ignore */ } }
  };
  HM.soundOn = function () { return M.sound !== false; };
  HM.setSound = function (on) {
    M.sound = !!on;
    save();
    if (M.sound) HM.sfx('click');
    if (HM.onSound) HM.onSound();
  };
  /* 첫 사용자 동작에서 오디오를 깨운다 (모바일 자동재생 정책) */
  function armAudio() {
    var wake = function () {
      ac();
      document.removeEventListener('pointerdown', wake, true);
      document.removeEventListener('keydown', wake, true);
    };
    document.addEventListener('pointerdown', wake, true);
    document.addEventListener('keydown', wake, true);
  }

  /* =========================================================
     재화 (칩 결제 · 보석)
     ========================================================= */
  function wallet() { return App() ? App().walletChips() : 0; }
  function bank() { return App() ? App().bankChips() : 0; }
  /* v8 — 상점·보상·환급으로 받는 금액(원)은 통장으로 들어간다 */
  function rewardWon(n) {
    var A = App();
    if (!A || !n) return 0;
    if (A.rewardWon) return A.rewardWon(n);
    if (A.walletAdd) return A.walletAdd(n);
    return 0;
  }
  HM.rewardWon = rewardWon;
  function assets() { return wallet() + bank(); }
  HM.wallet = wallet; HM.bank = bank; HM.assets = assets;

  /* 손 지갑 → 통장 순서로 결제한다. 모자라면 아무것도 건드리지 않는다. */
  function payChips(price) {
    var need = Math.max(0, Math.floor(num(price)));
    if (!need) return { err: '가격이 없는 상품이에요' };
    var w = wallet(), b = bank();
    if (w + b < need) {
      return { err: '돈이 모자라요 — 필요 ' + money(need) + '원 · 지갑 칩 ' + money(w) + ' + 통장 ' + money(b) + ' (' + money(need - w - b) + '원 부족)' };
    }
    var fromW = Math.min(w, need), fromB = need - fromW;
    if (fromW > 0) App().walletSet(w - fromW);
    if (fromB > 0) App().bankSet(b - fromB);
    try { App().flushWallet && App().flushWallet(); } catch (e) { /* ignore */ }
    return { ok: true, paid: need, fromWallet: fromW, fromBank: fromB };
  }
  HM.payChips = payChips;

  function gems() { return floor(M.gems); }
  HM.gems = gems;
  function addGems(n) {
    n = Math.round(num(n));
    if (!n) return gems();
    M.gems = Math.max(0, floor(M.gems + n));
    save();
    if (n > 0) HM.sfx('gem');
    if (HM.onChange) HM.onChange();
    return M.gems;
  }
  HM.addGems = addGems;
  function payGems(n) {
    n = Math.max(0, Math.floor(num(n)));
    if (!n) return { err: '가격이 없는 상품이에요' };
    if (M.gems < n) return { err: '💎 보석이 모자라요 — 필요 ' + money(n) + ' · 보유 ' + money(M.gems) };
    M.gems -= n;
    save();
    return { ok: true, paid: n };
  }
  HM.payGems = payGems;

  /* 오늘 수익률 — 상자·상점 지출은 따로 빼서 손익 %가 왜곡되지 않게 한다 */
  function todayInfo() {
    rollDay();
    var a = assets();
    var base = M.today.base || 0;
    var spent = M.today.spent || 0;
    var net = (a + spent) - base;
    var rate = base > 0 ? (net / base) * 100 : 0;
    return { date: M.today.date, base: base, spent: spent, now: a, net: net, rate: rate };
  }
  HM.today = todayInfo;
  function spend(amount) {
    var n = Math.max(0, Math.floor(num(amount)));
    if (!n) return;
    rollDay();
    M.today.spent = Math.max(0, floor(M.today.spent + n));
    save();
  }
  HM.spend = spend;

  /* v8.4.0 — 🛒 누적 상점 소비 (섯다 v2.25.0 「누적 상점 소비」 계열)
     · 상점에서 아이템을 산 금액과 상자를 연 금액만 쌓는다 (보스 입장료·통장 입출금은 빠진다).
     · 예전에 산 상품은 한 번만 기준가 합계로 소급한다(spendSeed).
     · 업적 계열 clSpend 가 achVal('shopSpent') 로 읽는다. */
  function noteShopSpend(amount) {
    var n = Math.max(0, Math.floor(num(amount)));
    if (!n) return;
    if (!M.ach || typeof M.ach !== 'object') M.ach = {};
    M.ach.shopSpent = Math.max(0, floor(num(M.ach.shopSpent) + n));
  }
  HM.noteShopSpend = noteShopSpend;
  /* 지금 가진 유료 상품의 기준가 합계 — 예전 기록 소급용(지급템·상자 한정·관리자 템은 뺀다) */
  function ownedListValue() {
    var sum = 0;
    ['av', 'fr', 'ti', 'bd', 'em'].forEach(function (k) {
      (M.owned[k] || []).forEach(function (id) {
        var it = itemOf(k, id);
        if (!it || !it.id || !it.price) return;
        if (it.gacha || it.admin || it.achOnly || it.attend) return;
        if (M.giftItems && M.giftItems[k + ':' + id]) return;
        sum += Math.max(0, floor(it.price));
      });
    });
    return sum;
  }
  /** 한 번만 — 예전에 사 둔 상품값을 소급해 넣는다(되팔기로 줄지 않는다) */
  function seedShopSpend(quiet) {
    if (!M.ach || M.ach.spendSeed) return false;
    var est = ownedListValue();
    M.ach.shopSpent = Math.max(floor(num(M.ach.shopSpent)), est);
    M.ach.spendSeed = 1;
    if (!quiet) save(true);
    return true;
  }
  HM.seedShopSpend = seedShopSpend;

  /* =========================================================
     v6 — 📅 7일 출석 · ⚡ 오늘의 특가 · 🎁 무료 상자 · ♻️ 되팔기 · 🔥 연승
     =========================================================
     · 출석·특가는 한국 시간(Asia/Seoul) 날짜 기준 — 하루에 한 번 / 하루 동안 같은 상품
     · 무료 상자는 일반 3시간 · 고급 24시간 · 전설 5일마다 1회 (칩을 받지 않는다)
     · 되팔기는 기준가(정가)의 50% — 상자 한정은 팔지 않는다
     ========================================================= */
  /* ---- 📅 7일 출석 ---- */
  var ATT_DAYS = [
    { chips: 10000, gems: 2 },
    { chips: 10000, gems: 3 },
    { chips: 20000, gems: 4 },
    { chips: 30000, gems: 6 },
    { chips: 50000, gems: 8 },
    { chips: 80000, gems: 10 },
    { chips: 200000, gems: 30, ti: 'ta1' }
  ];
  function attInfo() {
    var a = M.att || { day: 0, last: '', cyc: 0, total: 0 };
    var today = dayKeyKST();
    var claimed = a.last === today;
    return {
      day: Math.min(7, floor(a.day)), last: a.last, cyc: floor(a.cyc), total: floor(a.total),
      today: today, claimedToday: claimed, nextDay: a.day >= 7 ? 1 : floor(a.day) + 1,
      can: !claimed
    };
  }
  HM.attend = attInfo;
  HM.ATT_DAYS = function () { return ATT_DAYS.map(function (r) { return { chips: r.chips, gems: r.gems, ti: r.ti || '' }; }); };
  function attClaim() {
    var info = attInfo();
    if (info.claimedToday) return { err: '오늘은 이미 받았어요 — 내일 다시 출석할 수 있어요', already: true, day: info.nextDay };
    var d = Math.max(1, Math.min(7, info.day >= 7 ? 1 : info.day + 1));
    var rew = ATT_DAYS[d - 1];
    var a = M.att;
    if (a.day >= 7) { a.day = 0; a.cyc = floor(a.cyc) + 1; }
    var gems = rew.gems;
    var title = '';
    if (rew.ti) {
      var it = itemOf('ti', rew.ti);
      if (it && !owns('ti', it.id)) { grant('ti', it.id); title = it.name; }
      else gems += 50;
    }
    if (rew.chips) { rewardWon(rew.chips); }
    addGems(gems);
    a.day = d;
    a.last = info.today;
    a.total = floor(a.total) + 1;
    save(true);
    HM.sfx('chip');
    if (d === 7) setTimeout(function () { HM.sfx('rare'); }, 220);
    if (HM.onChange) HM.onChange();
    return { ok: true, day: d, chips: rew.chips, gems: gems, title: title, att: attInfo() };
  }
  HM.claimAttend = attClaim;

  /* ---- ⚡ 오늘의 특가 ---- */
  function hashNum(s) {
    var h = 2166136261, t = String(s || '');
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* 특가 후보 — 아직 안 산 상점 상품(쩐·💎), 상자 한정은 제외 */
  function dealPool() {
    var out = [];
    ['av', 'fr', 'ti', 'bd', 'em'].forEach(function (k) {
      listOf(k).forEach(function (it) {
        if (!it || !it.id || it.gacha || it.attend || it.egg || it.achOnly || it.admin) return;
        /* 쿠폰 전용(사진 이모티콘 20종)은 오늘의 특가 풀에서도 뺀다 — 해금 전/후 모두 무작위 할인으로 풀리지 않게 */
        if (it.couponOnly || it.unlockPack) return;
        if (!(it.price || it.gem)) return;
        if (owns(k, it.id)) return;
        out.push({ kind: k, id: it.id });
      });
    });
    return out.sort(function (a, b) { return (a.kind + ':' + a.id).localeCompare(b.kind + ':' + b.id); });
  }
  function buildDeals(key) {
    var pool = dealPool();
    var rnd = mulberry(hashNum('deal:' + key));
    var val = function (x) {
      var it = itemOf(x.kind, x.id) || {};
      return Math.max(floor(it.price), floor(it.gem) * 10000);
    };
    /* 새 가격대(원 100,000~2,000,000)에 맞춘 3단 티어 — 저가 · 중가 · 고가/보석 */
    var tiers = [
      pool.filter(function (x) { return val(x) <= 200000; }),
      pool.filter(function (x) { return val(x) > 200000 && val(x) <= 800000; }),
      pool.filter(function (x) { return val(x) > 800000; })
    ];
    var items = [];
    var offOne = function () { return 20 + 5 * Math.floor(rnd() * 7); };   /* 20~50% */
    tiers.forEach(function (t) {
      if (!t.length || items.length >= 3) return;
      var pick = t[Math.floor(rnd() * t.length)];
      items.push({ kind: pick.kind, id: pick.id, off: offOne() });
    });
    if (items.length < 3) {
      var rest = pool.filter(function (x) { return !items.some(function (i) { return i.kind === x.kind && i.id === x.id; }); });
      while (items.length < 3 && rest.length) {
        var p = rest.splice(Math.floor(rnd() * rest.length), 1)[0];
        items.push({ kind: p.kind, id: p.id, off: offOne() });
      }
    }
    M.deal = { d: key, items: items };
    try { save(); } catch (e) { /* ignore */ }
    return items;
  }
  function dealsToday() {
    var key = dayKeyKST();
    if (!M.deal || M.deal.d !== key || !Array.isArray(M.deal.items) || !M.deal.items.length) buildDeals(key);
    return (M.deal.items || []).filter(function (x) {
      return x && x.id && itemOf(x.kind, x.id) && !owns(x.kind, x.id);
    });
  }
  HM.deals = dealsToday;
  function dealOff(kind, id) {
    var found = null;
    dealsToday().forEach(function (x) { if (x.kind === kind && x.id === id) found = x.off; });
    return found == null ? 0 : found;
  }
  HM.dealOff = dealOff;
  /* 지금 이 상품의 실제 결제 금액 — 특가가 걸려 있으면 할인된 값
     v8.5.0 — 한 상품이 원(price)과 보석(gem) 둘 다로 팔릴 수 있다(🖼️ 사진 이모티콘 20종: 300만원/300💎 · 500만원/500💎).
     chips·gems 를 각각 계산하고, base 는 원 기준가(원이 없으면 보석 기준가), gemBase 는 보석 기준가다. */
  function priceNow(kind, id) {
    var it = itemOf(kind, id);
    if (!it) return { chips: 0, gems: 0, off: 0, base: 0, gemBase: 0, kind: '' };
    var off = dealOff(kind, id);
    var out = { chips: 0, gems: 0, off: off, base: 0, gemBase: 0, kind: '' };
    if (it.price) {
      var p = floor(it.price);
      var cut = Math.max(1, Math.round(p * (100 - off) / 100 / 100) * 100);
      out.chips = off ? cut : p;
      out.base = p;
    }
    if (it.gem) {
      var g = floor(it.gem);
      out.gems = Math.max(1, Math.round(g * (100 - off) / 100));
      out.gemBase = g;
      if (!out.base) out.base = g;
    }
    out.kind = (it.price && it.gem) ? 'both' : (it.gem ? 'gem' : 'chip');
    return out;
  }
  HM.priceNow = priceNow;

  /* ---- 🎁 무료 상자 쿨타임 ---- */
  var BOX_FREE = { box1: 3 * 3600 * 1000, box2: 24 * 3600 * 1000, box3: 5 * 24 * 3600 * 1000 };
  function boxFreeLeft(id) {
    var cool = BOX_FREE[id] || 0;
    if (!cool) return 0;
    var at = num(M.bx[id]);
    if (!at) return 0;
    return Math.max(0, at + cool - Date.now());
  }
  function boxFreeReady(id) { return !!BOX_FREE[id] && boxFreeLeft(id) <= 0; }
  HM.boxFreeLeft = boxFreeLeft;
  HM.boxFreeReady = boxFreeReady;
  HM.boxFreeCool = function (id) { return BOX_FREE[id] || 0; };
  HM.anyFreeBox = function () { return CAT.BOXES.some(function (b) { return boxFreeReady(b.id); }); };

  /* ---- 🎁 지급템 (관리자 지급·전체 뿌리기) — 되팔기 불가 (섯다 v2.20.0 방식) ---- */
  function markGift(kind, id) {
    if (!kind || !id) return;
    if (!M.giftItems || typeof M.giftItems !== 'object') M.giftItems = {};
    M.giftItems[kind + ':' + id] = 1;
  }
  function isGift(kind, id) { return !!(M.giftItems && M.giftItems[kind + ':' + id]); }
  HM.markGift = markGift;
  HM.isGift = isGift;

  /* ---- ♻️ 되팔기 (기준가의 50%) ---- */
  function sellValue(kind, id) {
    var it = itemOf(kind, id);
    if (!it) return { chips: 0, gems: 0 };
    /* v8.5.0 — 원·보석 둘 다 가격이 있는 상품(사진 이모티콘)은 예전처럼 원 기준가의 50%를 돌려준다 */
    if (it.price) return { chips: Math.max(1, Math.round(floor(it.price) * 0.5 / 100) * 100), gems: 0 };
    if (it.gem) return { chips: 0, gems: Math.max(1, Math.round(floor(it.gem) * 0.5)) };
    return { chips: 0, gems: 0 };
  }
  HM.sellValue = sellValue;
  function sellable(kind, id) {
    var it = itemOf(kind, id);
    if (!it || !owns(kind, id) || it.gacha) return false;
    if (isGift(kind, id)) return false;              // 🎁 지급템은 되팔 수 없다
    var v = sellValue(kind, id);
    return !!(v.chips || v.gems);
  }
  HM.sellable = sellable;
  function sell(kind, id) {
    var it = itemOf(kind, id);
    if (!it) return { err: '없는 상품이에요' };
    if (!owns(kind, id)) return { err: '보유하지 않은 상품이에요' };
    if (!sellable(kind, id)) return { err: '이 상품은 되팔 수 없어요 — 상자에서만 나오는 한정 아이템' };
    var v = sellValue(kind, id);
    M.owned[kind] = (M.owned[kind] || []).filter(function (x) { return x !== id; });
    var un = false;
    if (kind !== 'em' && M.equip[kind] === id) {
      M.equip[kind] = baseOf(kind);
      un = true;
    }
    if (v.chips) {
      rewardWon(v.chips);
      /* 되판 돈은 쓴 돈을 되돌려 받는 것 — 오늘 손익이 이득으로 보이지 않게 지출에서 뺀다 */
      rollDay();
      M.today.spent = Math.max(0, floor(M.today.spent - v.chips));
    }
    if (v.gems) addGems(v.gems);
    var nk = kind + ':' + id;
    if (M.newItems) delete M.newItems[nk];
    save(true);
    HM.sfx('chip');
    if (HM.onChange) HM.onChange();
    if (un && HM.onEquip) HM.onEquip(kind, M.equip[kind]);
    return { ok: true, chips: v.chips, gems: v.gems, unequipped: un };
  }
  HM.sell = sell;

  /* ---- 🔥 연승 ---- */
  function streakNow() { return floor(M.ach.streak); }
  HM.streak = streakNow;

  /* ---- NEW 배지 (새로 얻은 꾸미기) ---- */
  function markNew(kind, id) {
    if (!kind || !id) return;
    if (!M.newItems || typeof M.newItems !== 'object') M.newItems = {};
    M.newItems[kind + ':' + id] = Date.now();
  }
  function clearNew(kind, id) { if (M.newItems) delete M.newItems[kind + ':' + id]; }
  HM.markNew = markNew;
  HM.clearNew = clearNew;
  HM.isNew = function (kind, id) { return !!(M.newItems && M.newItems[kind + ':' + id]); };
  HM.newCount = function (kind) {
    var n = 0;
    Object.keys(M.newItems || {}).forEach(function (k) { if (!kind || k.indexOf(kind + ':') === 0) n++; });
    return n;
  };

  /* =========================================================
     꾸미기 소유/장착
     ========================================================= */
  var LISTS = { av: 'AVATARS', fr: 'FRAMES', ti: 'TITLES', bd: 'BACKDROPS', em: 'EMOTES' };
  /* 종류별 기본(장착 해제) 값 */
  var BASE = { av: 'a0', fr: 'f0', ti: '', bd: 'b0' };
  function baseOf(kind) { return BASE[kind] || ''; }
  HM.baseOf = baseOf;
  function listOf(kind) { return CAT[LISTS[kind]] || []; }
  HM.listOf = listOf;
  function itemOf(kind, id) {
    var list = listOf(kind);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  HM.itemOf = itemOf;
  function owns(kind, id) { return (M.owned[kind] || []).indexOf(id) >= 0; }
  HM.owns = owns;
  function grant(kind, id) {
    if (!itemOf(kind, id)) return false;
    if (!Array.isArray(M.owned[kind])) M.owned[kind] = [];
    if (M.owned[kind].indexOf(id) < 0) { M.owned[kind].push(id); markNew(kind, id); }
    return true;
  }
  HM.grant = grant;

  /* ---- 🖼️ 사진 이모티콘 — 채팅·말풍선·말풍선 밖 렌더 도우미 ----
   *  사진 이모티콘은 채팅에 [em:m01] 같은 토큰으로 실려 상대방 화면에서도 같은 그림이 뜬다.
   *  텍스트 이모지는 예전처럼 이모지 글자 그대로를 쓴다. */
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function emoteToken(it) {
    if (!it) return '';
    return it.img ? '[em:' + it.id + ']' : String(it.e == null ? '' : it.e);
  }
  HM.emoteToken = emoteToken;
  function emoteFromText(txt) {
    var m = /^\[em:([a-zA-Z0-9_]+)\]$/.exec(String(txt == null ? '' : txt).trim());
    if (!m) return null;
    var it = itemOf('em', m[1]);
    return (it && it.img) ? it : null;
  }
  HM.emoteFromText = emoteFromText;
  function emoteImgTag(it, cls) {
    if (!it || !it.img) return '';
    return '<img class="' + (cls || 'em-pic') + '" src="' + escHtml(it.img) + '" alt="' + escHtml(it.name || '') + '" draggable="false">';
  }
  HM.emoteImgTag = emoteImgTag;

  /* ---- ⭐ 이모티콘 즐겨찾기 (v8.2.3 · 섯다 v2.22.0 방식) ----
   *  꾸미기 › 😀 이모티콘에서 담고, 게임 중 😀 팔레트 맨 앞에 그 순서로 뜬다.
   *  저장값은 꾸미기와 팔레트가 같은 M.favEm 하나다(기기·서버에 함께 저장). */
  function favEmIds() {
    var out = [];
    var raw = Array.isArray(M.favEm) ? M.favEm : [];
    for (var i = 0; i < raw.length && out.length < 24; i++) {
      var id = String(raw[i] || '');
      if (!id || out.indexOf(id) >= 0) continue;
      if (!itemOf('em', id)) continue;
      out.push(id);
    }
    return out;
  }
  HM.favEmIds = favEmIds;
  function favEmotes() {
    return favEmIds().map(function (id) { return itemOf('em', id); }).filter(function (x) { return !!x; });
  }
  HM.favEmotes = favEmotes;
  HM.isFavEm = function (id) { return favEmIds().indexOf(String(id || '')) >= 0; };
  function toggleFavEm(id) {
    id = String(id || '');
    if (!itemOf('em', id)) return { err: '없는 이모티콘이에요' };
    if (!owns('em', id)) return { err: '아직 보유하지 않은 이모티콘이에요' };
    var list = favEmIds();
    var at = list.indexOf(id);
    if (at >= 0) {
      list.splice(at, 1);
    } else {
      if (list.length >= 24) return { err: '⭐ 즐겨찾기는 24개까지 담을 수 있어요' };
      list.push(id);
    }
    M.favEm = list;
    save(true);
    HM.sfx('click');
    if (HM.onChange) HM.onChange();
    return { ok: true, on: at < 0, count: list.length };
  }
  HM.toggleFavEm = toggleFavEm;

  /* 조건(req/ch/보스) 충족 여부 */
  function reqMet(req) {
    if (!req) return false;
    var a = M.ach;
    switch (req) {
      case 'win1': return a.wins >= 1;
      case 'win5': return a.wins >= 5;
      case 'hands10': return a.hands >= 10;
      case 'hands50': return a.hands >= 50;
      case 'streak3': return a.bestStreak >= 3;
      case 'streak5': return a.bestStreak >= 5;
      case 'boss1': return M.boss.indexOf(1) >= 0;
      case 'boss2': return M.boss.indexOf(2) >= 0;
      case 'boss3': return M.boss.indexOf(3) >= 0;
      case 'boss4': return M.boss.indexOf(4) >= 0;
      case 'boss5': return M.boss.indexOf(5) >= 0;
      case 'boss6': return M.boss.indexOf(6) >= 0;
      case 'ch2_seoul': return ch2Of().cleared.indexOf('seoul') >= 0;
      case 'rich1m': return assets() >= 2000000;
      case 'box20': return M.ach.boxes >= 20;
      /* v7.3 — 🏅 칭호 업적 */
      case 'river10': return floor(a.riverWins) >= 10;
      case 'allinGod': return floor(a.allinSeen) >= 10 && (floor(a.allinSdWins) / Math.max(1, floor(a.allinSeen))) >= 0.8;
      case 'bluff20': return floor(a.bluffWins) >= 20;
      case 'fold10': return floor(a.foldWins) >= 10;
      case 'nuts15': return floor(a.nutsWins) >= 15;
      case 'chiplead20': return floor(a.chipLead) >= 20;
      case 'royal1': return floor((a.cats && a.cats['9']) || 0) >= 1;
      case 'tight': return floor(a.hands) >= 30 && ((floor(a.pfFolds) + floor(a.flopFolds)) / Math.max(1, floor(a.hands))) >= 0.55;
      default: return false;
    }
  }
  HM.reqMet = reqMet;

  /* 잠금 해제 여부 (구매/상자 전용은 잠금 아님) */
  function unlocked(it) {
    if (!it) return false;
    if (it.admin) return adminActive();      /* v7.2 — 관리자 전용(관리자 코드 인증 계정만) */
    if (it.free) return true;
    if (it.attend) return false;            /* 출석 완주 보상 — 상점·상자에서는 열리지 않는다 */
    if (it.couponOnly) return packUnlocked(it.unlockPack);   /* 쿠폰 해금 전용 상품 */
    if (it.req) return reqMet(it.req);
    if (it.ch) return !!M.chapClaimed[it.ch];
    if (it.price || it.gem || it.gacha) return true;
    return false;
  }
  HM.unlocked = unlocked;

  /* ---- 🔓 쿠폰 해금 상품팩 (meta.unlockedPacks 에 영구 저장 · 계정 meta 로 동기화) ---- */
  function packUnlocked(key) {
    return !!(key && M.unlockedPacks && M.unlockedPacks[key]);
  }
  HM.packUnlocked = packUnlocked;
  function unlockPack(key) {
    if (!key) return false;
    if (!M.unlockedPacks || typeof M.unlockedPacks !== 'object') M.unlockedPacks = {};
    var fresh = !M.unlockedPacks[key];
    M.unlockedPacks[key] = Date.now();
    save(true);
    if (fresh && HM.onChange) HM.onChange();
    return fresh;
  }
  HM.unlockPack = unlockPack;

  /* =========================================================
     🛠️ 관리자 (v7.2) — 쿠폰으로 권한 부여 · 전용 꾸미기 ·
     공지/전체 뿌리기/개인 지령 (내 공개 순위표 문서의 「ad」 칸으로 전달)
     ---------------------------------------------------------
     · Firestore 규칙상 남의 계정 문서는 고칠 수 없다(holdem_users 는 본인만 쓰기).
       그래서 섯다의 MQTT 지령처럼 **관리자 자신의 공개 순위표 문서**에 지령을 남기고,
       각 클라이언트가 읽어서 자기 계정에 적용한다(칩·보석·꾸미기는 원래 기기에서 계산·저장).
     · 순위표는 누구나 읽을 수 있는 공개 컬렉션이라 규칙을 바꾸지 않아도 동작한다.
     ========================================================= */
  function adminActive() { return !!M.isAdmin; }
  HM.adminActive = adminActive;

  function adminBadge(cls) {
    return adminActive() ? '<span class="ad-badge' + (cls ? ' ' + cls : '') + '">관리자</span>' : '';
  }
  HM.adminBadge = adminBadge;

  /* 관리자 권한 켜기/끄기 — 전용 꾸미기를 함께 열고 닫는다 */
  function setAdmin(on) {
    on = !!on;
    var was = !!M.isAdmin;
    M.isAdmin = on;
    M.adminAt = on ? Date.now() : 0;
    (CAT.ADMIN_ITEMS || []).forEach(function (it) {
      if (!it || !it.kind || !it.id) return;
      if (!Array.isArray(M.owned[it.kind])) M.owned[it.kind] = [];
      if (on) {
        if (M.owned[it.kind].indexOf(it.id) < 0) M.owned[it.kind].push(it.id);
      } else {
        M.owned[it.kind] = M.owned[it.kind].filter(function (x) { return x !== it.id; });
        if (M.equip[it.kind] === it.id) M.equip[it.kind] = baseOf(it.kind);
      }
    });
    save(true);
    if (HM.onChange) HM.onChange();
    if (HM.onAdmin) HM.onAdmin(on, was);
    return { ok: true, admin: on, was: was };
  }
  HM.setAdmin = setAdmin;

  /* 재화 — 지급(+) · 차감(−) · 설정(set) */
  function adminChips(n, mode) {
    var v = Math.max(0, Math.floor(num(n)));
    var A = App();
    if (!A) return { err: '잠시 뒤에 다시 시도해 주세요' };
    if (mode === 'set') {
      var cur = wallet();
      var d = v - cur;
      if (d > 0) A.walletAdd(d);
      else if (d < 0 && A.walletSet) A.walletSet(Math.max(0, v));
      else if (d < 0) A.walletAdd(0);
      if (A.paintHome) A.paintHome();
      return { ok: true, chips: wallet(), delta: d };
    }
    var amt = mode === 'minus' ? -v : v;
    if (amt < 0 && wallet() + amt < 0) return { err: '지갑 칩이 모자라요' };
    var next = A.walletSet ? A.walletSet(Math.max(0, wallet() + amt)) : wallet();
    if (A.paintHome) A.paintHome();
    return { ok: true, chips: next, delta: amt };
  }
  HM.adminChips = adminChips;

  function adminGems(n, mode) {
    var v = Math.max(0, Math.floor(num(n)));
    if (mode === 'set') {
      var d = v - gems();
      if (d) addGems(d);
      return { ok: true, gems: gems(), delta: d };
    }
    var amt = mode === 'minus' ? -v : v;
    if (amt < 0 && gems() + amt < 0) return { err: '보석이 모자라요' };
    addGems(amt);
    return { ok: true, gems: gems(), delta: amt };
  }
  HM.adminGems = adminGems;

  /* 전체 해금 — 상점에 있는 모든 꾸미기(사진 이모티콘 20종 포함)를 지급 */
  function adminUnlockAll() {
    var added = 0;
    ['av', 'fr', 'ti', 'bd', 'em'].forEach(function (k) {
      listOf(k).forEach(function (it) {
        if (!it || !it.id) return;
        if (it.admin && !adminActive()) return;
        if (M.owned[k] && M.owned[k].indexOf(it.id) >= 0) return;
        grant(k, it.id); added++;
      });
    });
    /* 사진 이모티콘 상점 해금 팩도 함께 */
    M.unlockedPacks = M.unlockedPacks || {};
    Object.keys(CAT.UNLOCK_PACKS || {}).forEach(function (key) { M.unlockedPacks[key] = M.unlockedPacks[key] || Date.now(); });
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, added: added, owned: ['av', 'fr', 'ti', 'bd', 'em'].reduce(function (n, k) { return n + (M.owned[k] || []).length; }, 0) };
  }
  HM.adminUnlockAll = adminUnlockAll;

  /* 꾸미기 초기화 — 기본값만 남긴다 (재화·전적은 건드리지 않는다) */
  function adminResetCosmetics() {
    M.owned = { av: ['a0'], fr: ['f0'], ti: [''], bd: ['b0'], em: ['e0'] };
    CAT.EMOTES.forEach(function (e) { if (e.free && M.owned.em.indexOf(e.id) < 0) M.owned.em.push(e.id); });
    (CAT.ADMIN_ITEMS || []).forEach(function (it) {
      if (adminActive() && M.owned[it.kind].indexOf(it.id) < 0) M.owned[it.kind].push(it.id);
    });
    M.equip = { av: 'a0', fr: 'f0', ti: '', bd: 'b0' };
    M.unlockedPacks = {};
    save(true);
    if (HM.onChange) HM.onChange();
    if (HM.onEquip) HM.onEquip('bd', 'b0');
    return { ok: true };
  }
  HM.adminResetCosmetics = adminResetCosmetics;

  /* 진행 초기화 — 출석 · 무료 상자 쿨타임 · 오늘의 특가 · 럭키 카드 · 족보 퀴즈 · 이벤트 · 최근 핸드 · 업적 */
  function adminResetProgress() {
    M.att = { day: 0, last: '', cyc: 0, total: 0 };
    M.bx = {};
    M.deal = { d: '', items: [] };
    M.lucky = { d: '', pick: 0, rew: '' };
    M.quiz = { d: '', done: 0, right: 0, q: null, answered: null, claimed: 0 };
    M.ev = { d: '', prog: {}, claimed: {}, night: 0 };
    M.hist = [];
    M.claimed = {}; M.chapClaimed = {};
    M.ach = {
      hands: 0, wins: 0, sdWins: 0, streak: 0, bestStreak: 0, allinWins: 0, maxWin: 0, foldWins: 0, cats: {},
      bossWins: 0, bossMax: 0, boxes: 0, folds: 0, sdSeen: 0, riverWins: 0, bluffWins: 0, bigPots: 0,
      pocketWins: 0, evClaims: 0, quizRight: 0, luckyPicks: 0, quizDone: 0,
      allinSeen: 0, allinSdWins: 0, nutsWins: 0, chipLead: 0, pfFolds: 0, flopFolds: 0
    };
    M.boss = [];
    M.today = { date: '', base: 0, spent: 0 };
    M.adSeen = { notice: '', gift: [], cmd: [] };
    M.susp = { on: false, reason: '', at: 0 };
    M.newItems = {};
    save(true);
    rollDay();
    if (HM.onChange) HM.onChange();
    return { ok: true };
  }
  HM.adminResetProgress = adminResetProgress;

  /* ---- 관리자 채널 (내 공개 순위표 문서의 「ad」) ---- */
  function adminChannelDoc() {
    if (!adminActive()) return null;
    var ch = M.adChannel || {};
    return {
      v: 1,
      notice: ch.notice || null,
      gift: ch.gift || null,
      cmds: Array.isArray(ch.cmds) ? ch.cmds.slice(-12) : []
    };
  }
  HM.adminChannelDoc = adminChannelDoc;

  function adminPushChannel(patch) {
    if (!M.adChannel || typeof M.adChannel !== 'object') M.adChannel = { notice: null, gift: null, cmds: [] };
    var ch = M.adChannel;
    if (patch.notice !== undefined) ch.notice = patch.notice;
    if (patch.gift !== undefined) ch.gift = patch.gift;
    if (patch.cmd) {
      if (!Array.isArray(ch.cmds)) ch.cmds = [];
      ch.cmds = ch.cmds.concat([patch.cmd]).slice(-12);
    }
    save(true);
    publishLb();
    return ch;
  }

  /* 공지 — 모든 화면 위에 띄운다 */
  function adminPostNotice(text) {
    var t = String(text == null ? '' : text).trim().slice(0, 160);
    if (!t) return { err: '공지 내용을 입력해 주세요' };
    adminPushChannel({ notice: { id: 'n' + Date.now(), text: t, at: Date.now() } });
    return { ok: true, text: t };
  }
  HM.adminPostNotice = adminPostNotice;
  function adminClearNotice() { adminPushChannel({ notice: null }); return { ok: true }; }
  HM.adminClearNotice = adminClearNotice;

  /* 전체 뿌리기 — 접속 중이든 아니든 다음에 열 때 1회 받는다 */
  function adminGift(opts) {
    opts = opts || {};
    var chips = Math.max(0, Math.floor(num(opts.chips)));
    var gemsN = Math.max(0, Math.floor(num(opts.gems)));
    var kind = String(opts.kind || ''), id = String(opts.id || '');
    if (!chips && !gemsN && !(kind && id)) return { err: '지급할 칩·보석·꾸미기를 하나 이상 정해 주세요' };
    if (kind && id && !itemOf(kind, id)) return { err: '없는 꾸미기예요' };
    var gift = {
      id: 'g' + Date.now(), title: String(opts.title || '').slice(0, 40),
      chips: chips, gems: gemsN, kind: kind, item: id, at: Date.now()
    };
    /* 내 계정에도 바로 받는다 */
    adminPushChannel({ gift: gift });
    return { ok: true, gift: gift };
  }
  HM.adminGift = adminGift;

  /* 개인 지령 — 특정 닉네임에게만 (칩·보석·꾸미기·닉네임·정지·로그아웃·순위표) */
  function adminCommand(to, t, v, extra) {
    to = String(to == null ? '' : to).trim().slice(0, 16);
    if (!to) return { err: '대상 닉네임을 입력해 주세요' };
    var cmd = { id: 'c' + Date.now() + Math.floor(Math.random() * 1000), to: to, t: String(t || ''), v: v, at: Date.now() };
    if (extra && typeof extra === 'object') {
      if (extra.kind) cmd.kind = String(extra.kind);
      if (extra.item) cmd.item = String(extra.item);
      if (extra.set) cmd.set = 1;
      if (extra.reason) cmd.reason = String(extra.reason).slice(0, 60);
    }
    adminPushChannel({ cmd: cmd });
    return { ok: true, cmd: cmd };
  }
  HM.adminCommand = adminCommand;

  /* 내가 남의(관리자) 지령·공지·뿌리기를 읽어 내 계정에 적용한다 */
  function applyGift(g, fromName) {
    var chips = Math.max(0, Math.floor(num(g && g.chips)));
    var gemsN = Math.max(0, Math.floor(num(g && g.gems)));
    var A = App();
    if (chips && A) { rewardWon(chips); if (A.paintHome) A.paintHome(); }
    if (gemsN) addGems(gemsN);
    if (g && g.kind && g.item && grant(String(g.kind), String(g.item))) markGift(String(g.kind), String(g.item));
    save(true);
    if (HM.onAdminGift) HM.onAdminGift({ title: String((g && g.title) || ''), chips: chips, gems: gemsN, kind: g && g.kind, item: g && g.item, by: fromName || '' });
  }

  function applyCommand(c, fromName) {
    var t = String(c.t || '');
    var v = c.v;
    var A = App();
    if (t === 'chips') {
      var n = Math.round(num(v));
      if (A) {
        if (c.set) { A.walletSet(Math.max(0, n)); }
        else { A.walletSet(Math.max(0, wallet() + n)); }
        if (A.paintHome) A.paintHome();
      }
    } else if (t === 'gems') {
      var gn = Math.round(num(v));
      if (c.set) addGems(Math.max(0, gn) - gems());
      else addGems(gn);
    } else if (t === 'item') {
      if (c.kind && c.item && grant(String(c.kind), String(c.item))) markGift(String(c.kind), String(c.item));
    } else if (t === 'rename') {
      var nn = String(v || '').trim().slice(0, 12);
      var O = Onl();
      if (nn && O && O.saveProfile) O.saveProfile({ nickname: nn });
    } else if (t === 'suspend') {
      M.susp = { on: !!num(v), reason: String(c.reason || '').slice(0, 60), at: Date.now() };
    } else if (t === 'logout') {
      var O2 = Onl();
      if (O2 && O2.signOutNow) O2.signOutNow();
    } else if (t === 'lb') {
      M.hideLb = !num(v);
      M.lbOn = !M.hideLb;
    }
    save(true);
    if (HM.onAdminCmd) HM.onAdminCmd({ t: t, v: v, kind: c.kind, item: c.item, reason: c.reason, by: fromName || '' });
  }

  /* 순위표를 읽을 때마다 관리자 문서(ad)를 확인 — 공지·뿌리기·내 지령을 1회씩 적용 */
  function processAdminChannel() {
    var me = ((profile() || {}).nickname || '');
    var changed = false;
    (LB.rows || []).forEach(function (r) {
      if (!r || !r.ad) return;
      if (LB.myUid && r.uid === LB.myUid) return;      // 내 문서(내가 관리자면 내가 쓴 지령)는 건너뛴다
      var ad = r.ad || {};
      var by = String(r.name || '관리자');
      if (ad.notice && ad.notice.id && String(ad.notice.id) !== M.adSeen.notice) {
        M.adSeen.notice = String(ad.notice.id).slice(0, 40);
        changed = true;
        if (HM.onAdminNotice) HM.onAdminNotice({ text: String(ad.notice.text || '').slice(0, 160), by: by });
      }
      if (ad.gift && ad.gift.id && M.adSeen.gift.indexOf(String(ad.gift.id)) < 0) {
        M.adSeen.gift.push(String(ad.gift.id));
        changed = true;
        applyGift(ad.gift, by);
      }
      (Array.isArray(ad.cmds) ? ad.cmds : []).forEach(function (c) {
        if (!c || !c.id) return;
        var id = String(c.id);
        if (M.adSeen.cmd.indexOf(id) >= 0) return;
        var myUid = LB.myUid || '';
        if (!c.to || (c.to !== me && c.to !== (profile() || {}).nickname && c.to !== myUid)) return;
        M.adSeen.cmd.push(id);
        changed = true;
        applyCommand(c, by);
      });
    });
    if (changed) save(true);
    return changed;
  }
  HM.processAdminChannel = processAdminChannel;
  /* 순위표를 즉시 다시 읽는다 (관리자 지령·공지를 바로 확인) */
  HM.refreshLb = function () { try { lbSubscribe(true); } catch (e) { /* ignore */ } };

  /* 정지 상태 (관리자 지령으로만 켜진다) */
  function suspended() { return { on: !!(M.susp && M.susp.on), reason: (M.susp && M.susp.reason) || '' }; }
  HM.suspended = suspended;

  /* 방 강제 종료 — Firestore 규칙상 로그인 사용자는 방 문서를 고칠 수 있다(allow update) */
  function adminCloseRoom(code) {
    var O = Onl();
    var S = O && O.O;
    code = String(code || '').trim().toUpperCase();
    if (!code) return Promise.resolve({ err: '방 코드가 없어요' });
    if (!S || !S.backend || !S.backend.merge) return Promise.resolve({ err: '서버에 연결되어 있지 않아요' });
    if (!loggedIn()) return Promise.resolve({ err: '로그인해야 방을 닫을 수 있어요' });
    return Promise.resolve(S.backend.merge('holdem_rooms/' + code, { status: 'ended', closedBy: 'admin', closedAt: Date.now() }))
      .then(function () { return { ok: true, code: code }; })
      .catch(function () { return { err: '방을 닫지 못했어요 (권한 또는 연결 확인)' }; });
  }
  HM.adminCloseRoom = adminCloseRoom;

  function reqText(it) {
    if (!it) return '';
    if (it.req && it.desc) return it.desc;      /* v7.3 — 업적 칭호는 조건 문장을 그대로 */
    if (it.free) return '기본';
    if (it.admin) return adminActive() ? '관리자 전용' : '🔒 관리자 전용';
    if (it.attend) return '출석 7일 완주';
    if (it.couponOnly && !packUnlocked(it.unlockPack)) return '🔒 쿠폰 해금 필요';
    if (it.gacha) return '상자 한정 · ' + (CAT.RARITY[it.rarity] || {}).name;
    if (it.price && it.gem) return money(it.price) + '원 · 💎' + money(it.gem);
    if (it.price) return money(it.price) + '원';
    if (it.gem) return '💎 ' + money(it.gem);
    if (it.ch) return '챕터 ' + it.ch + ' 올클리어';
    var map = {
      win1: '첫 승리', win5: '5승', hands10: '10핸드', hands50: '50핸드',
      streak3: '3연승', streak5: '5연승', boss1: '보스 1단계', boss2: '보스 2단계',
      boss3: '보스 3단계', boss4: '보스 4단계', boss5: '보스 5단계', boss6: '보스 6단계',
      rich1m: '총 자산 200만원', box20: '상자 20회'
    };
    return map[it.req] || '조건 달성';
  }
  HM.reqText = reqText;

  function equip(kind, id) {
    if (kind === 'em') return { err: '이모티콘은 장착하지 않아요' };
    if (!owns(kind, id)) return { err: '아직 보유하지 않은 아이템이에요' };
    M.equip[kind] = id;
    clearNew(kind, id);
    save(true);
    HM.sfx('click');
    if (HM.onChange) HM.onChange();
    if (HM.onEquip) HM.onEquip(kind, id);
    return { ok: true };
  }
  HM.equip = equip;

  /* v8.5.0 — 보석 1개 = 10,000원 기준 (사진 이모티콘 300💎 = 3,000,000원 · 500💎 = 5,000,000원과 같은 값) */
  var GEM_WON = 10000;
  /* 어떤 방법으로 살지 — 'chips'(원) · 'gem'(보석). 따로 고르지 않으면 원 가격이 있으면 원, 없으면 보석 */
  function buyMethodOf(it, opts) {
    var want = (typeof opts === 'string') ? opts : ((opts && opts.pay) || '');
    if (want === 'gem' || want === 'chips') return want;
    return it.price ? 'chips' : 'gem';
  }
  /* 칩/보석으로 구매 — ⚡ 오늘의 특가가 걸려 있으면 할인된 금액으로 결제한다
     v8.5.0 — opts 로 결제 수단을 고를 수 있다: buy(kind, id) · buy(kind, id, 'gem') · buyWithGems(kind, id) */
  function buy(kind, id, opts) {
    var it = itemOf(kind, id);
    if (!it) return { err: '없는 상품이에요' };
    if (owns(kind, id)) return { err: '이미 보유한 아이템이에요', already: true };
    if (it.gacha) return { err: '상자에서만 나오는 한정 아이템이에요 — 🎁 상자 뽑기에서 도전해 보세요' };
    if (it.attend) return { err: '출석 7일을 완주하면 받는 칭호예요' };
    if (it.couponOnly && !packUnlocked(it.unlockPack)) {
      return { err: '🔒 쿠폰 해금이 필요해요 — 🎟 쿠폰함에서 상점 해금 쿠폰을 입력해 주세요', locked: true };
    }
    if (it.req || it.ch) {
      if (!unlocked(it)) return { err: '아직 잠겨 있어요 — ' + reqText(it) + ' 조건을 달성하면 열려요' };
    }
    var method = buyMethodOf(it, opts);
    var res;
    var dp = priceNow(kind, id);
    if (method === 'gem') {
      if (!it.gem) return { err: '보석으로는 살 수 없는 상품이에요' };
      res = payGems(dp.gems);
      if (res.err) return res;
      /* v8.5.0 — 보석으로 산 것도 🛒 누적 상점 소비에 쌓는다 (1💎 = 10,000원 기준) */
      noteShopSpend(dp.gems * GEM_WON);
    } else if (it.price) {
      res = payChips(dp.chips);
      if (res.err) return res;
      spend(dp.chips);
      noteShopSpend(dp.chips);   /* v8.4.0 — 🛒 누적 상점 소비 */
    } else {
      return { err: method === 'chips' ? '원으로는 살 수 없는 상품이에요' : '구매할 수 없는 상품이에요' };
    }
    grant(kind, id);
    save(true);
    if (method === 'gem') HM.sfx('gem'); else HM.sfx('chip');
    if (HM.onChange) HM.onChange();
    return { ok: true, paid: res.paid, method: method, off: dp.off, listPrice: (method === 'gem' ? floor(it.gem) : floor(it.price)) };
  }
  HM.buy = buy;
  /* v8.5.0 — 💎 보석으로 결제 (사진 이모티콘 300💎 / 500💎 등) */
  function buyWithGems(kind, id) { return buy(kind, id, 'gem'); }
  HM.buyWithGems = buyWithGems;

  /* =========================================================
     상자 뽑기
     ========================================================= */
  /* =========================================================
     🏷️ 칭호 (v7.3) — 업적 8종 · 상점 8종 · 칭호 상자 전용 이스터에그 6종
     ========================================================= */
  /* 칭호 등급 — 상자 풀·확률표·환급이 모두 이 값을 쓴다 */
  function titleTier(it) {
    if (!it) return '';
    if (it.egg) return 'egg';
    if (it.admin) return 'admin';
    if (it.achOnly) return 'ach';
    if (!it.id) return '';                       // '없음' 칭호
    if (it.price >= 2000000) return 'high';
    if (it.price >= 700000) return 'mid';
    if (it.price > 0) return 'low';
    return 'free';
  }
  HM.titleTier = titleTier;
  function titleTierList(tier) {
    return listOf('ti').filter(function (it) {
      if (!it || typeof it.id !== 'string' || !it.id) return false;
      return titleTier(it) === tier;
    });
  }
  HM.titleTierList = titleTierList;
  function titleBoxOf(id) {
    var list = CAT.TITLE_BOXES || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  HM.titleBoxOf = titleBoxOf;
  /* 칭호 상자 확률표(등급별 %) — 상점·상자 안내에 그대로 쓴다 */
  function titleBoxOdds(box) {
    if (!box) return [];
    var w = box.weights || {};
    var sum = 0;
    Object.keys(w).forEach(function (k) { sum += Math.max(0, num(w[k])); });
    var names = { free: '기본 칭호', low: '20만원 칭호', mid: '70만원 칭호', high: '200만원 칭호', egg: '🥚 이스터에그' };
    return ['free', 'low', 'mid', 'high', 'egg'].map(function (k) {
      return { tier: k, name: names[k], pct: sum ? Math.round((Math.max(0, num(w[k])) / sum) * 1000) / 10 : 0, n: titleTierList(k).length };
    });
  }
  HM.titleBoxOdds = titleBoxOdds;

  /* 칭호 상자 열기 — 1회 · 중복이면 등급별 💎 환급 */
  function openTitleBox(boxId) {
    var box = titleBoxOf(boxId);
    if (!box) return { err: '없는 상자예요' };
    var pay = payChips(box.price);
    if (pay.err) return pay;
    spend(box.price);
    noteShopSpend(box.price);   /* v8.4.0 — 🛒 누적 상점 소비 */
    var pool = [];
    ['free', 'low', 'mid', 'high', 'egg'].forEach(function (tier) {
      var w = Math.max(0, num((box.weights || {})[tier]));
      if (!w) return;
      titleTierList(tier).forEach(function (it) { pool.push({ it: it, w: w, tier: tier }); });
    });
    if (!pool.length) return { err: '상자에 든 칭호가 없어요' };
    var total = pool.reduce(function (n, x) { return n + x.w; }, 0);
    var roll = Math.random() * total, pick = pool[pool.length - 1];
    for (var i = 0; i < pool.length; i++) { roll -= pool[i].w; if (roll <= 0) { pick = pool[i]; break; } }
    var it = pick.it;
    var dup = owns('ti', it.id);
    var refund = 0;
    if (dup) {
      refund = Math.max(1, Math.round(num(((box.refund || {})[pick.tier]) || 10)));
      addGems(refund);
    } else {
      grant('ti', it.id);
    }
    M.ach.boxes = floor(M.ach.boxes + 1);
    save(true);
    HM.sfx(pick.tier === 'egg' ? 'rare' : 'box');
    if (HM.onChange) HM.onChange();
    checkAchievements(true);
    return {
      ok: true, box: box, price: box.price,
      item: { id: it.id, name: it.name, tier: pick.tier, egg: pick.tier === 'egg', dup: dup, refund: refund, note: it.note || '' }
    };
  }
  HM.openTitleBox = openTitleBox;

  function boxOf(id) {
    for (var i = 0; i < CAT.BOXES.length; i++) if (CAT.BOXES[i].id === id) return CAT.BOXES[i];
    return null;
  }
  function pickRarity(box, forceMin) {
    var odds = box.odds;
    var order = CAT.RARITY_ORDER;
    var minIdx = 0;
    if (forceMin) minIdx = Math.max(0, order.indexOf(forceMin));
    var total = 0, weights = [];
    order.forEach(function (r) {
      var w = (order.indexOf(r) < minIdx) ? 0 : (odds[r] || 0);
      weights.push(w); total += w;
    });
    if (total <= 0) return 'common';
    var roll = Math.random() * total;
    for (var i = 0; i < order.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return order[i];
    }
    return order[order.length - 1];
  }

  /* 한 번 뽑기 결과: { type:'cos'|'gem'|'chips', kind, id, rarity, refund, amount } */
  function drawOne(box, usedInThisOpen, forceMin) {
    var rarity = pickRarity(box, forceMin);
    // 같은 등급 아이템 중 아직 없는 것을 먼저 고른다
    var pool = (CAT.BOX_POOL[rarity] || []).slice();
    var fresh = pool.filter(function (p) { return !owns(p.kind, p.id); });
    if (fresh.length && Math.random() < 0.82) pool = fresh;
    if (!pool.length) {
      // 그 등급에 꾸미기가 없으면 보석으로
      var g = box.gemAmount[0] + Math.floor(Math.random() * (box.gemAmount[1] - box.gemAmount[0] + 1));
      return { type: 'gem', amount: g, rarity: rarity };
    }
    var pick = pool[Math.floor(Math.random() * pool.length)];
    var dup = owns(pick.kind, pick.id);
    if (dup) {
      return {
        type: 'cos', kind: pick.kind, id: pick.id, rarity: rarity, dup: true,
        refund: (CAT.RARITY[rarity] || {}).refund || 15
      };
    }
    return { type: 'cos', kind: pick.kind, id: pick.id, rarity: rarity, dup: false };
  }

  /* 꾸미기가 아니라 보석/칩이 나오는 경우를 섞어 상자의 손실을 완화한다 */
  function rollExtra(box) {
    var r = Math.random() * 100;
    if (r < (box.gemChance || 0)) {
      var g = box.gemAmount[0] + Math.floor(Math.random() * (box.gemAmount[1] - box.gemAmount[0] + 1));
      return { type: 'gem', amount: g };
    }
    if (r < (box.gemChance || 0) + 26) {
      var back = box.chipBack || [0.15, 0.6];
      var amt = Math.round(box.price * (back[0] + Math.random() * (back[1] - back[0])) / 100) * 100;
      /* 캐시백이 상자 가격을 넘지 않도록 상한(0.85배) — 열수록 이익이 되는 구간을 막는다 */
      amt = Math.min(amt, Math.round(box.price * 0.85 / 100) * 100);
      if (amt > 0) return { type: 'chips', amount: amt };
    }
    return null;
  }

  function openBox(boxId, count, opts) {
    var box = boxOf(boxId);
    if (!box) return { err: '없는 상자예요' };
    var free = !!(opts && opts.free);
    count = !free && count === 5 ? 5 : 1;
    var price = free ? 0 : box.price * count;
    if (free) {
      if (!boxFreeReady(box.id)) return { err: '아직 무료로 열 수 있는 시간이 아니에요 — ' + fmtCool(boxFreeLeft(box.id)) + ' 뒤에 다시 오세요' };
      M.bx[box.id] = Date.now();
    } else {
      var pay = payChips(price);
      if (pay.err) return pay;
      spend(price);
      noteShopSpend(price);   /* v8.4.0 — 🛒 누적 상점 소비 */
    }
    M.boxes = floor(M.boxes + count);
    M.ach.boxes = floor(M.ach.boxes + count);

    var out = [];
    var gotAv = false, gotFr = false, legend = false;
    for (var i = 0; i < count; i++) {
      var forceMin = '';
      if (count === 5 && i === 0) forceMin = (box.id === 'box3') ? 'rare' : 'advanced';
      var one = drawOne(box, out, forceMin);
      /* 무료 상자는 칩을 돌려주지 않는다 (빈 상자→칩 환급 악용 방지) */
      var extra = free ? null : rollExtra(box);
      var entry = { main: one, extra: extra };
      if (one.type === 'cos') {
        if (one.dup) {
          addGems(one.refund);
        } else {
          grant(one.kind, one.id);
        }
        if (one.kind === 'av') gotAv = true;
        if (one.kind === 'fr') gotFr = true;
        if (one.rarity === 'legend') legend = true;
      } else if (one.type === 'gem') {
        addGems(one.amount);
      }
      if (extra && extra.type === 'gem') addGems(extra.amount);
      if (extra && extra.type === 'chips') {
        // 상자에서 돌려받는 칩은 소비를 되돌린다 (오늘 손익 왜곡 방지)
        if (M.today.spent >= extra.amount) M.today.spent = Math.max(0, M.today.spent - extra.amount);
        rewardWon(extra.amount);
      }
      out.push(entry);
    }
    M.ach.boxes = floor(M.ach.boxes);
    save(true);
    checkAchievements(true);
    HM.sfx(legend ? 'rare' : 'box');
    if (HM.onChange) HM.onChange();
    return { ok: true, box: box, count: count, price: price, free: free, items: out };
  }
  HM.openBox = openBox;
  HM.openFreeBox = function (boxId) { return openBox(boxId, 1, { free: true }); };

  /* 확률표 문구 */
  function boxOdds(box) {
    return CAT.RARITY_ORDER.map(function (r) {
      var o = box.odds[r] || 0;
      var pool = (CAT.BOX_POOL[r] || []).length;
      return { rarity: r, pct: o, pool: pool };
    });
  }
  HM.boxOdds = boxOdds;

  /* =========================================================
     v7 — 🎉 라운지 이벤트 · 🎓 족보 퀴즈 · 🂠 럭키 카드 · 🏷️ 성향 · 📜 최근 핸드
     ---------------------------------------------------------
     · 섯다 v2.10~v2.16 의 이벤트(미션·미니게임)는 운영자(MQTT retained)가 여는 구조였다.
       홀덤에는 운영자 계정이 없으므로, 서버 없이도 모든 사람에게 같은 재미가 돌아가도록
       "한국 시간 날짜로 정해지는 오늘의 이벤트 3장 + 시간대 이벤트 + 두 가지 미니게임"으로 다시 설계했다.
     · 조건은 전부 홀덤의 실제 플레이(족보·리버 역전·블러프·빅 팟·올인·폴드)에서 나온다.
     · 진행도·수령은 하루(KST)마다 새로 시작하고, 보상은 칩·💎(지갑 → 통장 구조 그대로).
     ========================================================= */
  function evHash(str) {
    var h = 2166136261;
    var t = String(str || '');
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function evRng(seed) {
    var a = evHash(seed);
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* 한국 시간 기준 시각 조각 (날짜·시) — 자정까지 남은 시간과 미드나잇 라운지 판정에 쓴다 */
  function kstParts(ms) {
    var d = new Date(ms == null ? Date.now() : ms);
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { if (p.type !== 'literal') o[p.type] = p.value; });
      return { y: num(o.year), mo: num(o.month), d: num(o.day), h: num(o.hour) % 24, mi: num(o.minute), s: num(o.second) };
    } catch (e) { /* Intl 실패 → 기기 시각 */ }
    return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
  }
  function evLeftMs() {
    var p = kstParts();
    return Math.max(0, ((24 - p.h) * 3600 - p.mi * 60 - p.s) * 1000);
  }
  HM.evLeftMs = evLeftMs;

  /* ---- 오늘의 이벤트 (날짜 시드로 모두에게 같은 3장) ---- */
  function evBuildDay(dkey) {
    var rnd = evRng('holdem-lounge-ev-' + dkey);
    var hands = CAT.EV_HANDS || [];
    var hand = hands[Math.floor(rnd() * hands.length)] || hands[0];
    var pool = (CAT.EVENTS || []).slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    var out = [{
      id: 'handday', kind: 'cat', cat: hand.cat, ic: hand.ic,
      name: '오늘의 족보 · ' + hand.name, unit: '회', tone: 'hand', goal: 1,
      chips: 40000, gems: 10,
      desc: hand.name + '로 1번 이기기',
      tip: '오늘의 지정 족보는 ' + hand.name + ' — 조금만 기다리면 충분히 노려볼 수 있어요.'
    }];
    pool.slice(0, 2).forEach(function (p) {
      out.push({
        id: p.id, kind: p.kind, ic: p.ic, name: p.name, unit: p.unit, tone: p.tone,
        goal: p.goal, chips: p.chips, gems: p.gems, desc: p.desc, tip: p.tip
      });
    });
    return out;
  }
  function evEnsure() {
    var today = dayKeyKST();
    if (!M.ev || typeof M.ev !== 'object') M.ev = { d: '', prog: {}, claimed: {}, night: 0 };
    if (M.ev.d !== today) {
      M.ev = { d: today, prog: {}, claimed: {}, night: 0 };
      save();
    }
    if (!M.ev.prog || typeof M.ev.prog !== 'object') M.ev.prog = {};
    if (!M.ev.claimed || typeof M.ev.claimed !== 'object') M.ev.claimed = {};
    return M.ev;
  }
  function nightOpen() { var h = kstParts().h; return h >= (CAT.EV_NIGHT.from || 21) && h < (CAT.EV_NIGHT.to || 24); }
  function evNight() {
    var n = CAT.EV_NIGHT;
    return {
      id: n.id, kind: n.kind, ic: n.ic, name: n.name, unit: n.unit, tone: n.tone,
      goal: n.goal, chips: n.chips, gems: n.gems, desc: n.desc, tip: n.tip,
      from: n.from, to: n.to, open: nightOpen()
    };
  }
  function evToday() {
    evEnsure();
    return { d: M.ev.d, list: evBuildDay(M.ev.d || dayKeyKST()), night: evNight(), leftMs: evLeftMs(), kst: kstParts() };
  }
  HM.events = evToday;
  function evProg(id) { var e = evEnsure(); return floor(e.prog[id] || 0); }
  HM.evProg = evProg;
  function evClaimed(id) { var e = evEnsure(); return !!e.claimed[id]; }
  HM.evClaimed = evClaimed;
  function evReady(ev) { return !!ev && evProg(ev.id) >= ev.goal && !evClaimed(ev.id); }
  HM.evReady = evReady;
  /* 보상을 받을 수 있는 이벤트 수 (홈 배지) */
  function evClaimableCount() {
    var t = evToday();
    var n = 0;
    t.list.forEach(function (ev) { if (evReady(ev)) n++; });
    if (t.night.open && evReady(t.night)) n++;
    return n;
  }
  HM.evClaimable = evClaimableCount;

  function evClaim(id) {
    evEnsure();
    var t = evToday();
    var ev = null, night = false;
    t.list.forEach(function (x) { if (x.id === id) ev = x; });
    if (!ev && id === CAT.EV_NIGHT.id) { ev = t.night; night = true; }
    if (!ev) return { err: '지금은 열리지 않은 이벤트예요' };
    if (night && !t.night.open) return { err: '🌙 미드나잇 라운지는 밤 9시부터 12시까지만 열려요' };
    if (evClaimed(id)) return { err: '이미 보상을 받았어요' };
    if (evProg(id) < ev.goal) return { err: '아직 목표를 채우지 못했어요' };
    M.ev.claimed[id] = Date.now();
    var got = [];
    if (ev.chips) { rewardWon(ev.chips); got.push(money(ev.chips) + '원'); }
    if (ev.gems) { addGems(ev.gems); got.push('💎' + money(ev.gems)); }
    M.ach.evClaims = floor(M.ach.evClaims + 1);
    save(true);
    HM.sfx('win');
    if (HM.onChange) HM.onChange();
    checkAchievements(false);
    return { ok: true, id: id, name: ev.name, chips: ev.chips || 0, gems: ev.gems || 0, got: got };
  }
  HM.claimEvent = evClaim;

  /* 한 판이 끝날 때마다 진행도 갱신 — app.js 가 넘겨 주는 요약을 그대로 읽는다 */
  function evOnHand(sum) {
    if (!sum || !sum.me) return 0;
    evEnsure();
    var t = evToday();
    var me = sum.me;
    var changed = 0;
    var newlyReady = [];
    function bump(id, amount, replace) {
      var cur = floor(M.ev.prog[id] || 0);
      var next = replace != null ? floor(replace) : cur + Math.max(0, floor(amount));
      next = Math.max(0, Math.min(9999, next));
      if (next !== cur) { M.ev.prog[id] = next; changed++; }
    }
    var list = t.list.slice();
    if (t.night.open) list.push(t.night);
    list.forEach(function (ev) {
      if (!ev || evClaimed(ev.id)) return;
      var before = floor(M.ev.prog[ev.id] || 0);
      var win = !!me.won;
      switch (ev.kind) {
        case 'cat': if (win && me.cat === ev.cat) bump(ev.id, 1); break;
        case 'river': if (win && me.comeback) bump(ev.id, 1); break;
        case 'bluff': if (win && me.bluff) bump(ev.id, 1); break;
        case 'bigpot': if (win && floor(sum.pot) >= 50000) bump(ev.id, 1); break;
        case 'streak': bump(ev.id, 0, Math.max(before, floor(me.streakAfter != null ? me.streakAfter : M.ach.streak))); break;
        case 'allin': if (win && me.allin) bump(ev.id, 1); break;
        case 'pocket': if (win && me.pocket) bump(ev.id, 1); break;
        case 'sd': if (win && me.sd) bump(ev.id, 1); break;
        case 'shortallin': if (win && me.allin && me.short) bump(ev.id, 1); break;
        case 'fold': if (me.folded) bump(ev.id, 1); break;
        case 'firstwin': if (win) bump(ev.id, 1); break;
        case 'night': if (win) bump(ev.id, 1); break;
        default: break;
      }
      var after = floor(M.ev.prog[ev.id] || 0);
      if (before < ev.goal && after >= ev.goal) newlyReady.push({ id: ev.id, name: ev.name, ic: ev.ic, chips: ev.chips, gems: ev.gems });
    });
    if (changed) {
      save();
      if (HM.onEventProgress) { try { HM.onEventProgress(newlyReady); } catch (e) { /* ignore */ } }
    }
    return newlyReady.length;
  }
  HM.onHandEvent = evOnHand;

  /* ---- 🎓 족보 퀴즈 (하루 5문제 · 7장 중 최고 5장 맞히기) ---- */
  function quizEnsure() {
    var today = dayKeyKST();
    if (!M.quiz || typeof M.quiz !== 'object') M.quiz = { d: '', done: 0, right: 0, q: null, answered: null };
    if (M.quiz.d !== today) {
      M.quiz = { d: today, done: 0, right: 0, q: null, answered: null, claimed: 0 };
      save();
    }
    return M.quiz;
  }
  function quizCatName(hand) {
    if (!hand) return '하이카드';
    if (hand.cat === 8 && hand.tie && hand.tie[0] === 14) return '로열 스트레이트 플러시';
    var names = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀 하우스', '포카드', '스트레이트 플러시'];
    return names[hand.cat] || '하이카드';
  }
  var QUIZ_ALL = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀 하우스', '포카드', '스트레이트 플러시'];
  function quizMake(key) {
    var H = window.Holdem;
    if (!H || !H.createDeck) return null;
    var rnd = evRng('holdem-quiz-' + key);
    var deck = H.createDeck();
    H.shuffle(deck, rnd);
    var cards = deck.slice(0, 7);
    var hand = H.evaluate7(cards);
    var name = quizCatName(hand);
    var others = QUIZ_ALL.filter(function (n) { return n !== name; });
    for (var i = others.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = others[i]; others[i] = others[j]; others[j] = t;
    }
    var opts = [name].concat(others.slice(0, (CAT.QUIZ_OPTIONS || 4) - 1));
    for (var k = opts.length - 1; k > 0; k--) {
      var m = Math.floor(rnd() * (k + 1));
      var s = opts[k]; opts[k] = opts[m]; opts[m] = s;
    }
    return {
      cards: cards.map(function (c) { return H.cardId(c); }),
      hole: 2,
      options: opts,
      correct: opts.indexOf(name),
      name: name
    };
  }
  function quizState() {
    var q = quizEnsure();
    var per = CAT.QUIZ_PER_DAY || 5;
    return {
      d: q.d, done: floor(q.done), right: floor(q.right), per: per,
      left: Math.max(0, per - floor(q.done)), doneAll: floor(q.done) >= per,
      q: q.q, answered: (q.answered == null ? null : q.answered), claimed: !!q.claimed,
      chips: floor(q.right) * 5000, gems: floor(q.right) >= per ? 5 : (floor(q.right) >= 3 ? 2 : 0)
    };
  }
  HM.quiz = quizState;
  function quizNext() {
    var q = quizEnsure();
    var per = CAT.QUIZ_PER_DAY || 5;
    if (floor(q.done) >= per) { q.answered = null; save(); return quizState(); }
    if (q.answered != null || !q.q) {
      q.answered = null;
      q.q = quizMake(q.d + '-q' + (floor(q.done) + 1));
      save();
    }
    return quizState();
  }
  HM.quizNext = quizNext;
  function quizAnswer(pick) {
    var q = quizEnsure();
    var per = CAT.QUIZ_PER_DAY || 5;
    if (q.done >= per) return { err: '오늘 ' + per + '문제를 다 풀었어요 — 내일 다시 도전!' };
    if (!q.q) quizNext();
    if (!q.q) return { err: '문제를 만들지 못했어요' };
    if (q.answered != null) return { err: '이미 답했어요' };
    pick = Math.round(num(pick));
    if (pick < 0 || pick >= q.q.options.length) return { err: '보기에 없는 답이에요' };
    var right = pick === q.q.correct;
    q.answered = pick;
    q.done = floor(q.done) + 1;
    if (right) { q.right = floor(q.right) + 1; M.ach.quizRight = floor(M.ach.quizRight + 1); }
    M.ach.quizDone = floor(M.ach.quizDone + 1);
    save(true);
    HM.sfx(right ? 'gem' : 'error');
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return { ok: true, right: right, correct: q.q.correct, name: q.q.name, state: quizState() };
  }
  HM.quizAnswer = quizAnswer;
  function quizClaim() {
    var q = quizEnsure();
    var per = CAT.QUIZ_PER_DAY || 5;
    if (q.claimed) return { err: '이미 오늘 보상을 받았어요' };
    if (floor(q.done) < per) return { err: per + '문제를 모두 풀면 보상을 받을 수 있어요' };
    var chips = floor(q.right) * 5000;
    var gems = floor(q.right) >= per ? 5 : (floor(q.right) >= 3 ? 2 : 0);
    q.claimed = 1;
    if (chips) rewardWon(chips);
    if (gems) addGems(gems);
    save(true);
    HM.sfx('win');
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return { ok: true, chips: chips, gems: gems, right: floor(q.right) };
  }
  HM.claimQuiz = quizClaim;

  /* ---- 🂠 럭키 카드 (하루 1번 · 4장 중 하나) ---- */
  function luckyEnsure() {
    var today = dayKeyKST();
    if (!M.lucky || typeof M.lucky !== 'object') M.lucky = { d: '', pick: 0, rew: '' };
    if (M.lucky.d !== today) { M.lucky = { d: today, pick: 0, rew: '' }; save(); }
    return M.lucky;
  }
  function luckyState() {
    var l = luckyEnsure();
    return { d: l.d, pick: floor(l.pick), picked: floor(l.pick) > 0, rew: String(l.rew || '') };
  }
  HM.luckyCard = luckyState;
  function luckyPick(idx) {
    var l = luckyEnsure();
    if (l.pick) return { err: '오늘은 이미 카드를 뽑았어요 — 내일 다시!' };
    idx = Math.max(0, Math.min(3, Math.round(num(idx))));
    var rnd = evRng('holdem-lucky-' + l.d + '-' + idx);
    var roll = rnd() * 100, acc = 0, got = null;
    (CAT.LUCKY || []).forEach(function (x) {
      if (got) return;
      acc += num(x.w);
      if (roll <= acc) got = x;
    });
    if (!got) got = (CAT.LUCKY || [])[0] || { chips: 20000, label: '20,000원' };
    l.pick = idx + 1;
    l.rew = got.label;
    if (got.chips) rewardWon(got.chips);
    if (got.gems) addGems(got.gems);
    M.ach.luckyPicks = floor(M.ach.luckyPicks + 1);
    save(true);
    HM.sfx(got.gems || num(got.chips) >= 200000 ? 'rare' : 'gem');
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return { ok: true, label: got.label, chips: got.chips || 0, gems: got.gems || 0 };
  }
  HM.luckyPick = luckyPick;

  /* ---- 🏷️ 플레이 성향 (섯다의 「무슨형」을 홀덤 답게) ---- */
  var STYLE_MAP = {
    comeback: { ic: '🌊', name: '역전형', note: '리버에서 판을 뒤집는 승부사' },
    bluff: { ic: '🎭', name: '마술사형', note: '약한 패로도 이겨내는 블러퍼' },
    bomb: { ic: '💣', name: '폭탄형', note: '한 방에 거는 승부' },
    turtle: { ic: '🐢', name: '거북이형', note: '좋은 패만 기다리는 신중파' },
    sniper: { ic: '🎯', name: '정밀형', note: '쇼다운에서 강한 계산파' },
    shark: { ic: '🦈', name: '상어형', note: '테이블을 지배하는 승률' },
    whale: { ic: '💰', name: '큰손형', note: '큰 팟을 노리는 하이롤러' },
    ice: { ic: '🧊', name: '냉정형', note: '버릴 건 버리는 계산파' },
    friendly: { ic: '🐑', name: '순한형', note: '끝까지 따라가 보는 낭만파' },
    pair: { ic: '🂡', name: '페어형', note: '포켓 페어를 사랑하는 타입' },
    free: { ic: '🎲', name: '자유형', note: '때에 따라 달라지는 올라운더' },
    rookie: { ic: '🐣', name: '첫걸음형', note: '20핸드부터 성향이 정해져요' }
  };
  function tagOf(key, note) {
    var t = STYLE_MAP[key] || STYLE_MAP.free;
    return { key: STYLE_MAP[key] ? key : 'free', ic: t.ic, name: t.name, note: note || t.note };
  }
  HM.styleOf = function (key) { return key ? tagOf(String(key)) : null; };
  function styleTag() {
    var a = M.ach;
    var h = floor(a.hands);
    if (h < 20) return tagOf('rookie', h + '/20핸드 — 성향은 20핸드부터 정해져요');
    var winRate = a.wins / h;
    var foldRate = a.folds / h;
    var allinRate = a.allinWins / h;
    var sdRate = a.sdSeen ? a.sdWins / a.sdSeen : 0;
    if (a.riverWins >= 3) return tagOf('comeback');
    if (a.bluffWins >= 3) return tagOf('bluff');
    if (allinRate >= 0.15) return tagOf('bomb');
    if (foldRate >= 0.55) return tagOf('turtle');
    if (sdRate >= 0.6 && a.sdSeen >= 10) return tagOf('sniper');
    if (winRate >= 0.42) return tagOf('shark');
    if (a.bigPots >= 3) return tagOf('whale');
    if (foldRate >= 0.4) return tagOf('ice');
    if (foldRate <= 0.2 && winRate < 0.35) return tagOf('friendly');
    if (a.pocketWins >= 5) return tagOf('pair');
    return tagOf('free');
  }
  HM.styleTag = styleTag;

  /* ---- 📜 최근 10핸드 ---- */
  function pushHist(sum) {
    var me = sum.me || {};
    M.hist.unshift({
      t: Date.now(), won: !!me.won, net: Math.round(num(me.net)),
      cat: (me.cat == null ? -1 : floor(me.cat)), pot: floor(sum.pot),
      reason: String(sum.reason || '').slice(0, 10)
    });
    M.hist = M.hist.slice(0, 10);
  }
  function recentHands() { return (M.hist || []).slice(); }
  HM.recentHands = recentHands;
  HM.CAT_NAMES = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀 하우스', '포카드', '스트레이트 플러시', '로열 스트레이트 플러시'];


  /* =========================================================
     업적
     ========================================================= */
  function achVal(stat) {
    var a = M.ach;
    if (/^cat\d+$/.test(stat)) return floor(a.cats[stat.slice(3)] || 0);
    switch (stat) {
      case 'hands': return a.hands;
      case 'wins': return a.wins;
      case 'sdWins': return a.sdWins;
      case 'bestStreak': return a.bestStreak;
      case 'allinWins': return a.allinWins;
      case 'maxWin': return a.maxWin;
      case 'foldWins': return a.foldWins;
      case 'bossWins': return a.bossWins;
      case 'bossMax': return a.bossMax;
      /* v8.6.0 — 🚉 보스전 챕터2 「상경 일지」 업적 판정 */
      case 'ch2_busan': case 'ch2_daegu': case 'ch2_daejeon': case 'ch2_cheonan': case 'ch2_suwon': case 'ch2_seoul':
        return ch2Of().cleared.indexOf(stat.slice(4)) >= 0 ? 1 : 0;
      case 'ch2_tremble': return ch2CntOf('trembleWin');
      case 'ch2_memory': return ch2CntOf('memoryWin');
      case 'ch2_dark': return ch2CntOf('darkWin');
      case 'ch2_dizzy': return ch2CntOf('dizzyWin');
      case 'ch2_silence': return ch2CntOf('silenceWin');
      case 'ch2_flip': return ch2CntOf('flipWin');
      case 'ch2_bleed': return ch2CntOf('bleedWin') + ch2CntOf('drainWin');
      case 'ch2_nocharm': return ch2CntOf('noCharmClear');
      case 'ch2_charms': return ch2CntOf('bothCharmClear');
      case 'ch2_phase2': return ch2CntOf('phase2Win');
      case 'boxes': return M.ach.boxes;
      case 'friends': return (M.friends || []).length;
      case 'assets': return assets();
      /* v7 — 이벤트·성향 카운터 */
      case 'folds': return a.folds;
      case 'riverWins': return a.riverWins;
      case 'bluffWins': return a.bluffWins;
      case 'bigPots': return a.bigPots;
      case 'pocketWins': return a.pocketWins;
      case 'evClaims': return a.evClaims;
      case 'quizRight': return a.quizRight;
      case 'luckyPicks': return a.luckyPicks;
      case 'tagged': return a.hands >= 20 ? 1 : 0;
      /* v8.3.0 — 📜 누적 업적 계열이 보는 묶음 값 */
      case 'cat4plus': return catSum(4);
      case 'cat6plus': return catSum(6);
      case 'cat7plus': return catSum(7);
      case 'attend': return floor((M.att || {}).total);
      /* v8.4.0 — 🛒 누적 상점 소비 계열 */
      case 'shopSpent': return floor((M.ach || {}).shopSpent);
      default: return 0;
    }
  }
  /* 족보 n 이상(스트레이트플러시는 8, 로열은 9로 따로 쌓인다)으로 이긴 판의 합 */
  function catSum(from) {
    var cats = (M.ach && M.ach.cats) || {};
    var s = 0;
    for (var k = from; k <= 9; k++) s += floor(cats[String(k)]);
    return s;
  }
  HM.achVal = achVal;

  function achList() {
    var out = [];
    CAT.CHAPTERS.forEach(function (ch) {
      ch.list.forEach(function (a) {
        var cur = achVal(a.stat);
        out.push({
          id: a.id, ch: ch.n, ic: a.ic, name: a.name, desc: a.desc,
          goal: a.goal, cur: Math.min(a.goal, cur), done: cur >= a.goal,
          gems: a.gems || 0, chips: a.chips || 0,
          claimed: !!M.claimed[a.id]
        });
      });
    });
    return out;
  }
  HM.achList = achList;

  function chapterInfo(n) {
    var ch = null;
    CAT.CHAPTERS.forEach(function (c) { if (c.n === n) ch = c; });
    if (!ch) return null;
    var list = achList().filter(function (a) { return a.ch === n; });
    var done = list.filter(function (a) { return a.done; }).length;
    return {
      n: ch.n, name: ch.name, ic: ch.ic, tone: ch.tone, note: ch.note,
      total: list.length, done: done, cleared: done >= list.length && list.length > 0,
      claimed: !!M.chapClaimed[n], gems: ch.gems, chips: ch.chips, reward: ch.reward,
      list: list
    };
  }
  HM.chapterInfo = chapterInfo;
  function achProgress() {
    var all = achList();
    return { total: all.length, done: all.filter(function (a) { return a.done; }).length };
  }
  HM.achProgress = achProgress;

  function claimableCount() {
    return achList().filter(function (a) { return a.done && !a.claimed; }).length;
  }
  HM.claimableCount = claimableCount;

  function claimAch(id) {
    var found = null;
    achList().forEach(function (a) { if (a.id === id) found = a; });
    if (!found) return { err: '없는 업적이에요' };
    if (!found.done) return { err: '아직 달성하지 못했어요' };
    if (found.claimed) return { err: '이미 보상을 받았어요' };
    M.claimed[id] = Date.now();
    if (found.gems) addGems(found.gems);
    if (found.chips) { rewardWon(found.chips); }
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, gems: found.gems, chips: found.chips };
  }
  HM.claimAch = claimAch;

  function claimChapter(n) {
    var c = chapterInfo(n);
    if (!c) return { err: '없는 챕터예요' };
    if (!c.cleared) return { err: (c.total - c.done) + '개 더 달성하면 올클리어 보상이 열려요' };
    if (c.claimed) return { err: '이미 올클리어 보상을 받았어요' };
    M.chapClaimed[n] = Date.now();
    addGems(c.gems);
    if (c.chips) rewardWon(c.chips);
    var got = [];
    var rw = c.reward || {};
    ['av', 'fr', 'ti'].forEach(function (k) {
      if (rw[k] && grant(k, rw[k])) got.push(k);
    });
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, gems: c.gems, chips: c.chips, items: got };
  }
  HM.claimChapter = claimChapter;

  /* =========================================================
     📜 누적 업적 (v8.3.0 · 섯다 v2.21.0 방식)
     ---------------------------------------------------------
     · 한 계열(CAT.CHAINS)이 단계 체인을 이루고, 지금 단계를 받으면 다음 단계가 열린다.
     · 누적 값은 이미 쌓여 있는 전적(achVal)에서 읽으므로 예전 기록도 소급 반영된다.
     · 수령 기록은 기존 M.claimed 에 「계열id#단계」 열쇠로 담아 단발 업적 기록과 섞이지 않는다.
     ========================================================= */
  function chainOf(id) {
    var list = CAT.CHAINS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function chainKey(c, i) { return c.id + '#' + (Number(i) + 1); }
  function chainStageClaimed(c, i) { return !!M.claimed[chainKey(c, i)]; }
  function chainStat(c) {
    try { return Math.max(0, floor(achVal(c.stat))); } catch (e) { return 0; }
  }
  /** 계열 하나의 지금 상태 — 지금 단계 · 받은 단계 수 · 다음 단계 */
  function chainRow(c) {
    var n = c.stages.length;
    var idx = 0;
    while (idx < n && chainStageClaimed(c, idx)) idx++;
    var cur = chainStat(c);
    var all = idx >= n;
    var si = all ? n - 1 : idx;
    var st = c.stages[si] || { g: 1, chips: 0, gems: 0 };
    var goal = Math.max(1, floor(st.g));
    return {
      c: c, id: c.id, ic: c.ic, name: c.name, desc: c.desc, unit: c.unit || '', stat: c.stat,
      stages: n, idx: si, stageNo: si + 1, claimed: idx, allClaimed: all,
      cur: cur, goal: goal, reached: cur >= goal,
      next: all ? null : (c.stages[si + 1] || null),
      chips: floor(st.chips), gems: floor(st.gems), ti: st.ti || '',
      can: !all && cur >= goal,
      pct: Math.max(0, Math.min(100, Math.round((cur / goal) * 100))),
      nextGoal: (!all && c.stages[si + 1]) ? Math.max(1, floor(c.stages[si + 1].g)) : 0,
      nextChips: (!all && c.stages[si + 1]) ? floor(c.stages[si + 1].chips) : 0,
      nextGems: (!all && c.stages[si + 1]) ? floor(c.stages[si + 1].gems) : 0
    };
  }
  function chainRows() { return (CAT.CHAINS || []).map(chainRow); }
  HM.chainRows = chainRows;
  function chainTotals() {
    var total = 0, claimed = 0, doneChains = 0, open = 0;
    chainRows().forEach(function (r) {
      total += r.stages;
      claimed += r.claimed;
      if (r.allClaimed) doneChains++;
      if (r.can) open++;
    });
    return { total: total, claimed: claimed, doneChains: doneChains, open: open, chains: (CAT.CHAINS || []).length };
  }
  HM.chainTotals = chainTotals;
  /** 지금 받을 수 있는 누적 보상 단계 수 — 빨간 배지·「모두 받기」가 같이 본다 */
  function chainClaimableN() {
    var n = 0;
    (CAT.CHAINS || []).forEach(function (c) {
      var cur = chainStat(c);
      var i = 0;
      while (i < c.stages.length && chainStageClaimed(c, i)) i++;
      for (; i < c.stages.length; i++) {
        if (cur >= Math.max(1, floor(c.stages[i].g))) n++;
        else break;
      }
    });
    return n;
  }
  HM.chainClaimableN = chainClaimableN;
  /** 단발 업적 + 누적 단계를 합친 「받을 보상」 수 */
  function claimableAllCount() { return claimableCount() + chainClaimableN(); }
  HM.claimableAllCount = claimableAllCount;

  /** 단계 하나 수령 — 그 자리에서 다음 단계가 열린다 (화면·알림은 부르는 쪽 책임) */
  function chainClaimRaw(c, row) {
    var r = row || chainRow(c);
    if (r.allClaimed) return { err: '이미 모든 단계를 받았어요', already: true };
    if (!r.reached) return { err: '아직 조건을 못 채웠어요 — ' + chainValText(c, r.cur) + ' / ' + chainValText(c, r.goal) };
    var st = c.stages[r.idx];
    M.claimed[chainKey(c, r.idx)] = Date.now();
    var gems = floor(st.gems), chips = floor(st.chips);
    if (gems) addGems(gems);
    if (chips) rewardWon(chips);
    /* v8.4.0 — 마지막 단계가 칭호를 함께 주는 계열(🛒 상점 소비 → 「소비의 제왕」) */
    var titleGot = '';
    if (st.ti && !owns('ti', st.ti)) {
      grant('ti', st.ti);
      var tiIt = itemOf('ti', st.ti);
      titleGot = tiIt ? tiIt.name : '';
    }
    return { ok: true, id: c.id, name: c.name, stage: r.idx + 1, stages: c.stages.length, chips: chips, gems: gems, title: titleGot };
  }
  /** 계열 카드의 「받기」 — 지금 단계 하나 */
  function claimChain(id) {
    var c = chainOf(id);
    if (!c) return { err: '없는 누적 업적이에요' };
    var got = chainClaimRaw(c, chainRow(c));
    if (got.err) return got;
    save(true);
    if (HM.onChange) HM.onChange();
    return got;
  }
  HM.claimChain = claimChain;
  /** 「모두 받기」 — 계열마다 지금 단계부터 조건을 넘긴 다음 단계까지 연달아 받는다 */
  function claimChainAll(bag) {
    var sum = bag || { count: 0, chips: 0, gems: 0 };
    (CAT.CHAINS || []).forEach(function (c) {
      for (var guard = 0; guard < 24; guard++) {
        var r = chainRow(c);
        if (r.allClaimed || !r.reached) break;
        var got = chainClaimRaw(c, r);
        if (got.err) break;
        sum.count++;
        sum.chips += got.chips;
        sum.gems += got.gems;
      }
    });
    if (sum.count) { save(true); if (HM.onChange) HM.onChange(); }
    return sum;
  }
  HM.claimChainAll = claimChainAll;
  /** 누적 값 표시 — 금액 계열은 「1,200,000원」 */
  function chainValText(c, v) {
    var n = Math.max(0, floor(v));
    return (c.unit === '원' ? money(n) + '원' : money(n) + (c.unit || ''));
  }
  HM.chainValText = chainValText;
  /** 카드 안 좁은 자리용 짧은 표시 — 100만 이상은 「320만원」 */
  function chainValShort(c, v) {
    var n = Math.max(0, floor(v));
    if (n >= 1000000) {
      var man = Math.round(n / 10000);
      return (man >= 10000 ? Math.round(man / 10000) + '억' : money(man) + '만') + (c.unit === '원' ? '원' : (c.unit || ''));
    }
    return chainValText(c, n);
  }
  HM.chainValShort = chainValShort;

  /* 새로 달성한 업적이 있으면 알려 준다 */
  var seenDone = {};
  function checkAchievements(quiet) {
    var fresh = [];
    achList().forEach(function (a) {
      if (a.done && !a.claimed && !seenDone[a.id]) { seenDone[a.id] = 1; fresh.push(a); }
      if (!a.done) delete seenDone[a.id];
    });
    if (fresh.length && !quiet && HM.onNewAch) HM.onNewAch(fresh);
    return fresh;
  }
  HM.checkAchievements = checkAchievements;

  /* 게임 한 판 요약을 받아 업적 카운터·이벤트 진행도·최근 핸드를 갱신한다 */
  function onHand(sum) {
    if (!sum || !sum.me) return;
    var a = M.ach;
    var me = sum.me;
    a.hands += 1;
    if (me.folded) {
      a.folds = floor(a.folds + 1);
      /* v7.3 — 폴드의 미학: 프리플랍/플랍에서 접은 판 */
      if (me.foldPhase === 'preflop') a.pfFolds = floor(a.pfFolds + 1);
      else if (me.foldPhase === 'flop') a.flopFolds = floor(a.flopFolds + 1);
    }
    if (sum.reason === 'showdown' && !me.folded) a.sdSeen = floor(a.sdSeen + 1);
    /* 올인의 신: 올인한 판이 쇼다운까지 간 횟수(표본) */
    if (me.allin && sum.reason === 'showdown') a.allinSeen = floor(a.allinSeen + 1);
    /* 칩 리더: 이 핸드를 테이블 최다 칩으로 시작 */
    if (me.chipLead) a.chipLead = floor(a.chipLead + 1);
    if (me.won && me.nuts) a.nutsWins = floor(a.nutsWins + 1);
    if (me.won) {
      a.wins += 1;
      a.streak += 1;
      a.bestStreak = Math.max(a.bestStreak, a.streak);
      if (me.sd) a.sdWins += 1;
      if (me.allin) a.allinWins += 1;
      if (me.allin && me.sd) a.allinSdWins = floor(a.allinSdWins + 1);
      if (sum.reason === 'fold') a.foldWins += 1;
      if (me.comeback) a.riverWins = floor(a.riverWins + 1);
      if (me.bluff) a.bluffWins = floor(a.bluffWins + 1);
      if (me.pocket) a.pocketWins = floor(a.pocketWins + 1);
      if (floor(sum.pot) >= 50000) a.bigPots = floor(a.bigPots + 1);
      var gain = Math.max(0, Math.round(num(me.net)));
      if (gain > a.maxWin) a.maxWin = gain;
      if (me.cat != null && me.cat >= 1) {
        var key = String(me.cat === 8 ? (me.royal ? 9 : 8) : me.cat);
        a.cats[key] = floor((a.cats[key] || 0) + 1);
      }
    } else {
      a.streak = 0;
    }
    pushHist(sum);
    save();
    /* v7 — 오늘의 이벤트 진행도 (연승은 갱신된 연승 기록을 그대로 넘긴다) */
    me.streakAfter = a.streak;
    evOnHand(sum);
    if (HM.onChange) HM.onChange();
    checkAchievements(false);
  }
  HM.onHand = onHand;

  /* =========================================================
     1:1 보스전
     ========================================================= */
  function bossOf(lv) {
    for (var i = 0; i < CAT.BOSSES.length; i++) if (CAT.BOSSES[i].lv === lv) return CAT.BOSSES[i];
    return null;
  }
  HM.bossOf = bossOf;
  function bossState(lv) {
    var b = bossOf(lv);
    if (!b) return null;
    var cleared = M.boss.indexOf(lv) >= 0;
    var prev = lv <= 1 ? true : M.boss.indexOf(lv - 1) >= 0;
    return {
      lv: lv, boss: b, cleared: cleared, locked: !prev && !cleared,
      affordable: assets() >= b.entry
    };
  }
  HM.bossState = bossState;
  function bossClearedMax() { return M.boss.length ? Math.max.apply(null, M.boss) : 0; }
  HM.bossMax = bossClearedMax;

  function startBoss(lv) {
    var st = bossState(lv);
    if (!st) return { err: '없는 단계예요' };
    if (st.locked) return { err: '이전 단계를 먼저 클리어해 주세요' };
    var b = st.boss;
    if (assets() < b.entry) {
      return { err: '입장료가 모자라요 — 필요 ' + money(b.entry) + '원 · 보유 ' + money(assets()) + '원 (통장 포함)' };
    }
    var A = App();
    if (!A || !A.startBossGame) return { err: '지금은 보스전을 시작할 수 없어요' };
    var pay = payChips(b.entry);
    if (pay.err) return pay;
    /* v8.4.3 — 보스전 입장료는 테이블 스택이 된다. 지갑 모델은 '테이블 스택만큼이 지갑에 있다'고 보고
     *  판 손익(스택 - 시작 스택)을 지갑에 반영하므로, 입장료를 낸 직후 지갑에 그 금액을 다시 얹어 둔다.
     *  (예전에는 입장료를 낸 뒤 판에서 지면 syncWallet 이 입장료를 한 번 더 빼앗았다) */
    if (pay.paid) A.walletAdd(pay.paid);
    var res = A.startBossGame({
      lv: lv, name: b.name, ic: b.ic, entry: b.entry, sb: b.sb, bb: b.bb, style: b.style
    });
    if (res && res.err) {
      // 테이블을 열지 못했으면 방금 지갑에 얹어 둔 입장료를 거둬 원래 출처대로 돌려준다
      A.walletSet(Math.max(0, A.walletChips() - pay.paid));
      if (pay.fromWallet) A.walletAdd(pay.fromWallet);
      if (pay.fromBank) A.bankAdd ? A.bankAdd(pay.fromBank) : A.bankSet(bank() + pay.fromBank);
      return res;
    }
    HM.sfx('boss');
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, boss: b };
  }
  HM.startBoss = startBoss;

  /* 보스전 종료 — app.js 가 결과를 알려 준다 */
  function onBossEnd(result, info) {
    info = info || {};
    var lv = info.lv || 0;
    var b = bossOf(lv);
    if (!b) return null;
    var out = { lv: lv, boss: b, win: result === 'win', gems: 0, chips: 0, items: [], first: false };
    if (result === 'win') {
      var first = M.boss.indexOf(lv) < 0;
      out.first = first;
      if (first) {
        M.boss.push(lv);
        M.boss.sort(function (x, y) { return x - y; });
      }
      M.ach.bossWins = floor(M.ach.bossWins + 1);
      M.ach.bossMax = Math.max(M.ach.bossMax, lv);
      var g = b.gems || 0;
      var c = floor(b.chips);
      if (first) {
        out.gems = g; out.chips = c;
        addGems(g);
        /* v2.16 '보스 클리어 보상' 반영 — 업적·보석과 별도로 칩을 바로 준다 */
        if (c) rewardWon(c);
      } else { out.gems = 0; out.chips = 0; }
      var rw = b.reward || {};
      ['av', 'fr', 'ti'].forEach(function (k) {
        if (rw[k] && first && grant(k, rw[k])) out.items.push({ kind: k, id: rw[k] });
      });
      HM.sfx('win');
    } else {
      HM.sfx('lose');
    }
    save(true);
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return out;
  }
  HM.onBossEnd = onBossEnd;

  /* =========================================================
     🚉 보스전 챕터2 「상경 일지」 (v8.6.0 · 섯다 v2.26.0 반영)
     ---------------------------------------------------------
     · 챕터1 보스 6단계를 모두 격파하면 열린다 — 부산 → 대구 → 대전 → 천안 → 수원 → 서울
     · 보석 부적(정화 60 · 예지 40)은 입장 전 최대 2개까지 챙기고 입장할 때 소모된다
     · 진행·부적·극복 카운터는 기존 계정 meta(holdem_users/{uid}.meta) 안에 함께 저장된다
     ========================================================= */
  var CH2 = (CAT.BOSS2 || { bosses: [], gimmicks: {}, charms: {} });
  var CH2_IDS = (CH2.bosses || []).map(function (b) { return b.id; });
  var CH2_CNT_KEYS = ['memoryWin', 'dizzyWin', 'silenceWin', 'trembleWin', 'darkWin', 'bleedWin', 'drainWin', 'flipWin', 'phase2Win', 'noCharmClear', 'bothCharmClear'];
  function normCh2(raw) {
    var c = (raw && typeof raw === 'object') ? raw : {};
    var cin = (c.cnt && typeof c.cnt === 'object') ? c.cnt : {};
    var cnt = {};
    CH2_CNT_KEYS.forEach(function (k) { cnt[k] = floor(cin[k]); });
    var list = Array.isArray(c.cleared) ? c.cleared.map(String) : [];
    return {
      cleared: CH2_IDS.filter(function (id) { return list.indexOf(id) >= 0; }),
      purify: Math.min(99, floor(c.purify)), foresight: Math.min(99, floor(c.foresight)),
      loadPurify: Math.min(2, floor(c.loadPurify)), loadForesight: Math.min(2, floor(c.loadForesight)),
      cnt: cnt
    };
  }
  function ch2Of() {
    if (!M.ch2 || typeof M.ch2 !== 'object' || !Array.isArray(M.ch2.cleared)) M.ch2 = normCh2(M.ch2);
    return M.ch2;
  }
  function ch2Def(id) {
    var list = CH2.bosses || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || null;
  }
  HM.ch2Def = ch2Def;
  function ch2Index(id) { for (var i = 0; i < CH2_IDS.length; i++) if (CH2_IDS[i] === id) return i; return -1; }
  function ch2Cleared() { return ch2Of().cleared.slice(); }
  HM.ch2Cleared = ch2Cleared;
  function ch2Unlocked() { return M.boss.length >= CAT.BOSSES.length; }
  HM.ch2Unlocked = ch2Unlocked;
  function ch2CityUnlocked(id) {
    if (!ch2Unlocked()) return false;
    var i = ch2Index(id);
    if (i < 0) return false;
    return i <= 0 || ch2Of().cleared.indexOf(CH2_IDS[i - 1]) >= 0;
  }
  HM.ch2CityUnlocked = ch2CityUnlocked;
  function ch2Funds(def) {
    if (!def) return 0;
    return Math.round((Number(def.fee) || 0) * (Number(def.mult) || 1) / 100) * 100;
  }
  HM.ch2Funds = ch2Funds;
  function ch2G(id) { return (CH2.gimmicks && CH2.gimmicks[id]) || { id: id, name: id, icon: '', desc: '', chance: 0 }; }
  HM.ch2G = ch2G;
  function ch2CntAdd(key, n) {
    var w = ch2Of();
    if (CH2_CNT_KEYS.indexOf(String(key)) < 0) return 0;
    w.cnt[key] = floor(w.cnt[key]) + Math.max(1, Math.floor(num(n) || 1));
    save();
    return w.cnt[key];
  }
  HM.ch2CntAdd = ch2CntAdd;
  function ch2CntOf(key) { return floor(ch2Of().cnt[key]); }
  HM.ch2CntOf = ch2CntOf;
  function ch2BuyCharm(id, n) {
    var c = CH2.charms && CH2.charms[id];
    if (!c) return { err: '없는 부적이에요' };
    var cnt = Math.max(1, Math.round(Number(n) || 1));
    var cost = c.price * cnt;
    var pay = payGems(cost);
    if (pay.err) return pay;
    var w = ch2Of();
    w[id] = Math.min(99, floor(w[id]) + cnt);
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, id: id, count: w[id], paid: cost };
  }
  HM.ch2BuyCharm = ch2BuyCharm;
  function ch2SetLoad(id, n) {
    var c = CH2.charms && CH2.charms[id];
    if (!c) return { err: '없는 부적이에요' };
    var w = ch2Of();
    var own = floor(w[id]);
    var otherLoad = floor(w[id === 'purify' ? 'loadForesight' : 'loadPurify']);
    var maxByTotal = Math.max(0, (CH2.maxCharms || 2) - otherLoad);
    var v = Math.max(0, Math.min(own, maxByTotal, Math.round(Number(n) || 0)));
    w[id === 'purify' ? 'loadPurify' : 'loadForesight'] = v;
    save();
    if (HM.onChange) HM.onChange();
    return { ok: true, id: id, load: v, total: floor(w.loadPurify) + floor(w.loadForesight) };
  }
  HM.ch2SetLoad = ch2SetLoad;
  function ch2ConsumeLoad() {
    var w = ch2Of();
    var maxC = CH2.maxCharms || 2;
    var p = Math.min(maxC, floor(w.loadPurify), floor(w.purify));
    var f = Math.min(maxC, floor(w.loadForesight), floor(w.foresight));
    if (p + f > maxC) f = Math.max(0, maxC - p);
    if (p + f > maxC) p = Math.max(0, maxC - f);
    w.purify = Math.max(0, floor(w.purify) - p);
    w.foresight = Math.max(0, floor(w.foresight) - f);
    w.loadPurify = 0; w.loadForesight = 0;
    save(true);
    return { purify: p, foresight: f };
  }
  function ch2State() {
    var w = ch2Of();
    return {
      unlocked: ch2Unlocked(), cleared: w.cleared.slice(),
      bosses: (CH2.bosses || []).map(function (b) {
        return {
          id: b.id, city: b.city, cityTag: b.cityTag, name: b.name, face: b.face, fee: b.fee, mult: b.mult,
          funds: ch2Funds(b), twins: !!b.twins, gimmicks: (b.gimmicks || []).slice(),
          unlocked: ch2CityUnlocked(b.id), cleared: w.cleared.indexOf(b.id) >= 0,
          intro: b.intro, defeat: b.defeat, clear: { chips: (b.clear || {}).chips || 0, gems: (b.clear || {}).gems || 0 }
        };
      }),
      charms: { purify: w.purify, foresight: w.foresight, loadPurify: w.loadPurify, loadForesight: w.loadForesight, max: CH2.maxCharms || 2 },
      cnt: Object.assign({}, w.cnt)
    };
  }
  HM.ch2State = ch2State;
  /* 검증용 — 클리어한 도시를 직접 지정한다 */
  HM.ch2SetCleared = function (arr) {
    var w = ch2Of();
    var list = Array.isArray(arr) ? arr.map(String) : [];
    w.cleared = CH2_IDS.filter(function (id) { return list.indexOf(id) >= 0; });
    save(true);
    if (HM.onChange) HM.onChange();
    return w.cleared.slice();
  };
  /* 검증용 — 보유 부적 수를 직접 지정한다 */
  HM.ch2SetCharms = function (purify, foresight) {
    var w = ch2Of();
    w.purify = Math.max(0, Math.min(99, floor(purify)));
    w.foresight = Math.max(0, Math.min(99, floor(foresight)));
    save(true);
    if (HM.onChange) HM.onChange();
    return { purify: w.purify, foresight: w.foresight };
  };

  /* 도시 보스 입장 — 입장료를 내고(지갑→통장) 챙긴 부적을 소모한 뒤 app.js 에 테이블을 연다 */
  function startBoss2(id) {
    if (!ch2Unlocked()) return { err: '챕터1 보스 6단계를 모두 클리어해야 상경 일지가 열려요' };
    var def = ch2Def(id);
    if (!def) return { err: '없는 도시예요' };
    if (!ch2CityUnlocked(def.id)) {
      var prev = ch2Def(CH2_IDS[ch2Index(def.id) - 1]);
      var pl = prev ? (prev.city.charCodeAt(prev.city.length - 1) - 0xAC00) % 28 === 0 ? '를' : '을' : '';
      return { err: (prev ? prev.city + pl : '이전 도시를') + ' 먼저 클리어해 주세요' };
    }
    if (assets() < def.fee) return { err: '입장료가 모자라요 — 필요 ' + money(def.fee) + '원 · 보유 ' + money(assets()) + '원 (통장 포함)' };
    var A = App();
    if (!A || !A.startBossGame) return { err: '지금은 보스전을 시작할 수 없어요' };
    var pay = payChips(def.fee);
    if (pay.err) return pay;
    if (pay.paid) A.walletAdd(pay.paid);     // 테이블 스택 몫 (startBoss 와 같은 지갑 모델)
    var brought = ch2ConsumeLoad();
    /* 서울 장회장 — 1페이즈 기믹 2종 랜덤 + 판 엎기 1회 */
    var gims;
    if (def.id === 'seoul') {
      var pool = (CH2.seoul && CH2.seoul.pool ? CH2.seoul.pool : []).slice();
      for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
      gims = pool.slice(0, (CH2.seoul && CH2.seoul.pick) || 2).concat(['flip']);
    } else gims = (def.gimmicks || []).slice();
    var res = A.startBossGame({
      lv: 0, name: def.name, ic: def.face, entry: def.fee, sb: def.sb, bb: def.bb, style: def.style,
      ch2: {
        id: def.id, city: def.city, cityTag: def.cityTag, name: def.name, face: def.face,
        fee: def.fee, mult: def.mult, funds: ch2Funds(def), gimmicks: gims,
        twins: def.twins ? def.twins.map(function (t) { return { key: t.key, name: t.name, face: t.face, style: t.style }; }) : null,
        rage: def.rage || null, flipLine: def.flipLine || '', bleedLine: def.bleedLine || '', drainLine: def.drainLine || '',
        phase2Line: def.phase2Line || '', brought: brought
      }
    });
    if (res && res.err) {
      var w = ch2Of();
      w.purify += brought.purify; w.foresight += brought.foresight;
      A.walletSet(Math.max(0, A.walletChips() - pay.paid));
      if (pay.fromWallet) A.walletAdd(pay.fromWallet);
      if (pay.fromBank) A.bankAdd ? A.bankAdd(pay.fromBank) : A.bankSet(bank() + pay.fromBank);
      return res;
    }
    HM.sfx('boss');
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, boss: def, city: def.city };
  }
  HM.startBoss2 = startBoss2;

  /* 상경 보스전 종료 — app.js 가 결과를 알려 준다 */
  function onBoss2End(result, info) {
    info = info || {};
    var def = ch2Def(info.id);
    if (!def) return null;
    var w = ch2Of();
    var win = result === 'win';
    var out = {
      ch2: true, win: win, id: def.id, city: def.city, cityTag: def.cityTag, name: def.name, ic: def.face,
      fee: def.fee, entry: def.fee, gems: 0, chips: 0, first: false, cleared: w.cleared.slice(),
      nextId: '', next: null, items: []
    };
    if (win) {
      var first = w.cleared.indexOf(def.id) < 0;
      out.first = first;
      if (first) {
        w.cleared.push(def.id);
        w.cleared = CH2_IDS.filter(function (id) { return w.cleared.indexOf(id) >= 0; });
      }
      var crw = def.clear || {};
      var g = floor(crw.gems), c = floor(crw.chips);
      out.gems = g; out.chips = c;
      if (g) addGems(g);
      if (c) rewardWon(c);
      /* 극복 카운터 — 부적 없이/둘 다 챙겨 클리어, 판 엎기 당하고도 격파, 장회장 2페이즈 격파 */
      if (!info.brought || (!info.brought.purify && !info.brought.foresight)) ch2CntAdd('noCharmClear', 1);
      if (info.brought && info.brought.purify > 0 && info.brought.foresight > 0) ch2CntAdd('bothCharmClear', 1);
      if (info.flipUsed && info.flipSurvived) ch2CntAdd('flipWin', 1);
      if (def.id === 'seoul' && info.phase2Reached) ch2CntAdd('phase2Win', 1);
      HM.sfx('win');
    } else {
      HM.sfx('lose');
    }
    var idx = ch2Index(def.id);
    var nextDef = idx >= 0 && idx + 1 < CH2_IDS.length ? ch2Def(CH2_IDS[idx + 1]) : null;
    out.cleared = w.cleared.slice();
    out.nextId = nextDef ? nextDef.id : '';
    out.next = nextDef || null;
    save(true);
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return out;
  }
  HM.onBoss2End = onBoss2End;

  /* =========================================================
     순위표 (실제 공개 기록만 — 연습용 AI 라이벌 없음)
     ---------------------------------------------------------
     · 순위표에는 로그인한 실제 플레이어의 공개 문서와 내 기록만 올린다.
     · AI 봇/가상 라이벌은 어떤 경우에도 채워 넣지 않는다(비로그인·규칙 미게시 포함).
     ========================================================= */
  var LB = { rows: [], state: 'idle', err: '', unsub: null, mine: null, at: 0, max: 0 };
  HM.lb = LB;
  var LB_LIMIT = 500;          // 서버 전체 순위표 — 30명에서 잘리지 않게 넉넉히
  /* v7.5 (섯다 v2.19.2 방식) — 접속 중인지는 '지금도 신호가 오는가'로만 판단한다.
     앱이 열려 있는 동안 내 기록은 20초마다 다시 올라가므로(at 갱신), 마지막 신호가
     75초(20초 × 3번 + 여유) 안이면 접속 중으로 본다.
     예전에는 '최근 5분 안에 기록이 있으면 접속 중'으로 봐서, 앱을 그냥 닫고 나간
     사람도 5분 동안 초록 점(접속 중)으로 남아 있었다. */
  var LB_ONLINE_MS = 75 * 1000;
  /* v8.2.0 — 접속 여부는 RTDB /presence 가 기준이다(onDisconnect 로 창을 닫으면 즉시 오프라인).
   *  RTDB 를 못 쓰는 환경(모의 모드 등)에서는 예전처럼 순위표의 마지막 신호(75초)로 판정한다. */
  var RT_LIVE_MS = 95 * 1000;
  function rtPresence(uid) {
    var O = Onl();
    if (!O || !O.rtPresenceOf) return null;
    var id = String(uid || '');
    return id ? O.rtPresenceOf(id) : null;
  }
  function rtPresenceByNick(name) {
    var O = Onl();
    if (!O || !O.rtPresenceByNick) return null;
    return name ? O.rtPresenceByNick(name) : null;
  }
  function rtLive(p) {
    if (!p) return false;
    var at = num(p.at);
    return !!p.online && (!at || (Date.now() - at) < RT_LIVE_MS);
  }
  /* uid(또는 닉네임) → { live, at } : RTDB 접속 상태를 먼저 보고, 없으면 순위표 신호로 */
  function liveInfo(uid, name, lbAt) {
    var p = rtPresence(uid);
    if (!p && name) { var hit = rtPresenceByNick(name); if (hit) p = hit.p; }
    if (p) return { live: rtLive(p), at: num(p.at) || num(lbAt), src: 'rt' };
    var at = num(lbAt);
    return { live: !!at && (Date.now() - at) <= LB_ONLINE_MS, at: at, src: 'lb' };
  }
  /* 순위표를 서버 전체로 열기 위해 Firebase 콘솔에 붙여 넣을 규칙 블록(기존 규칙 안에 추가) */
  HM.LB_RULES = 'match /holdem_leaderboard/{uid} {\n  allow read: if true;\n  allow write: if request.auth != null && request.auth.uid == uid;\n}';

  function myRow() {
    var p = profile() || {};
    var w = wallet(), b = bank();
    var t = todayInfo();
    return {
      uid: 'me', me: true,
      name: (p.nickname || '나'),
      total: w + b, chips: w, bank: b,
      gems: gems(),
      av: M.equip.av, fr: M.equip.fr, ti: M.equip.ti, bd: M.equip.bd,
      st: streakNow(),
      admin: adminActive(),
      tg: styleTag().key,
      todayNet: t.net, todayRate: t.rate,
      at: Date.now()
    };
  }

  /*
     서버 전체 순위표 — 접속 중이 아니어도, 로그인하지 않아도 서버에 남은 기록을 모두 보여 준다.
      · holdem_leaderboard 문서는 유저가 앱을 닫아도 지워지지 않는다(마지막으로 기록한 값이 남는다).
      · 그래서 접속자 목록(liveRows)과 달리 lbRows()는 시간과 무관하게 전부 넣는다.
      · 대신 '오늘자 이익'은 기록 날짜가 오늘(KST)일 때만 인정한다(어제 값이 오늘 이익으로 보이지 않게).
      · 접속 중(online)인지는 마지막 신호(at)가 75초 안인지로만 정한다(v7.5 · 섯다 v2.19.2 방식).
       기록은 남아 있지만 신호가 끊긴 사람은 live:false + seenText(마지막 접속 「N분 전」)로 표시한다.
  */
  /* v8.4.0 — 🚫 테스트 계정 (섯다 v2.24.1 방식)
     · ?test=1 · 자동화 브라우저(webdriver) · 테스트 닉네임으로 도는 계정은 순위표에 올리지 않는다.
     · 지갑·기록 같은 저장 데이터는 건드리지 않는다(순위표 문서만 안 쓴다). */
  var TEST_NAME_RE = /^(dbg|test|테스트|dummy|e2e|qa\b|검증)/i;
  function isTestName(name) { return TEST_NAME_RE.test(String(name || '').trim()); }
  function testEnv() {
    try {
      if (window.__HOLDEM_TEST__) return 'flag';
      if (/[?&]test=1(&|$)/.test(String(location.search || ''))) return 'url';
      if (navigator.webdriver) return 'webdriver';
    } catch (e) { /* ignore */ }
    return '';
  }
  function lbBlocked() { return !!(testEnv() || isTestName(myRow().name)); }
  HM.lbBlocked = lbBlocked;
  HM.isTestName = isTestName;

  function lbRows() {
    var rows = [];
    var seen = {};
    var now = Date.now();
    var today = dayKeyKST();
    (LB.rows || []).forEach(function (r) {
      if (!r || !r.name) return;
      /* v8.4.0 — 테스트 계정 기록은 순위표에 보이지 않는다 */
      if (isTestName(r.name)) return;
      if (r.hidden) return;
      var uid = r.uid || r.id || r.name;
      if (seen[uid]) return;
      seen[uid] = 1;
      var at = num(r.at);
      var dayOk = r.day ? (String(r.day) === today) : (!at ? false : dayKeyAtKST(at) === today);
      rows.push({
        uid: uid, name: String(r.name).slice(0, 16),
        total: floor(r.total != null ? r.total : (num(r.chips) + num(r.bank))),
        chips: floor(r.chips), bank: floor(r.bank), gems: floor(r.gems),
        av: r.av || 'a0', fr: r.fr || 'f0', ti: r.ti || '', bd: r.bd || 'b0',
        st: floor(r.st), tg: String(r.tg || ''),
        todayNet: dayOk ? num(r.todayNet) : 0,
        todayRate: dayOk ? num(r.todayRate) : 0,
        at: at, dayOk: dayOk,
        admin: !!r.admin,
        ad: (r.ad && typeof r.ad === 'object') ? r.ad : null,
        live: (function () { var li = liveInfo(uid, r.name, at); return li.live; })(),
        seen: (function () { var li = liveInfo(uid, r.name, at); return li.at || at; })(),
        seenText: seenAgo((function () { var li = liveInfo(uid, r.name, at); return li.at || at; })())
      });
    });
    var me = myRow();
    me.live = true; me.dayOk = true; me.seen = me.at; me.seenText = '방금 전';
    var myUid = LB.myUid || '';
    // 내 서버 기록은 이 기기의 값이 더 최신이므로 그 줄을 내 값으로 바꿔 준다
    var myIdx = -1;
    if (myUid) rows.forEach(function (r, i) { if (r.uid === myUid) myIdx = i; });
    if (myIdx >= 0) {
      var srv = rows[myIdx];
      if (!M.hideLb) rows[myIdx] = Object.assign({}, me, { uid: myUid, name: srv.name || me.name, live: true });
      else rows.splice(myIdx, 1);
    } else if (!M.hideLb) {
      rows.push(me);
    }
    rows.forEach(function (r) { if (r.me) r.isMe = true; });
    var usedPublic = rows.filter(function (r) { return !r.me; }).length > 0;
    return { rows: rows, source: usedPublic ? 'public' : 'local', hidden: !!M.hideLb, live: rows.filter(function (r) { return r.live; }).length };
  }
  HM.lbRows = lbRows;

  function publishLb() {
    var O = Onl();
    var S = O && O.O;
    if (!loggedIn() || !S || !S.backend || !S.backend.merge || !S.uid) return;
    if (lbBlocked()) return;   /* v8.4.0 — 테스트 계정은 순위표에 올리지 않는다 */
    var rows = myRow();
    var doc = {
      lb: '1', uid: S.uid, name: rows.name,
      chips: rows.chips, bank: rows.bank, total: rows.total, gems: rows.gems,
      av: rows.av, fr: rows.fr, ti: rows.ti, bd: rows.bd, st: rows.st,
      tg: rows.tg,
      todayNet: rows.todayNet, todayRate: Math.round(rows.todayRate * 10) / 10,
      day: dayKeyKST(),
      hidden: !!M.hideLb, at: Date.now(), updatedAt: Date.now()
    };
    /* v7.2 — 🛠 관리자 표시 + 공지/뿌리기/지령 채널 (규칙 변경 없이 공개 순위표 문서로 전달) */
    if (adminActive()) {
      doc.admin = true;
      var ch = adminChannelDoc();
      if (ch) doc.ad = ch;
    }
    try {
      Promise.resolve(S.backend.merge(LB_COLL + '/' + S.uid, doc)).catch(function () {
        LB.state = 'denied';
        if (HM.onLb) HM.onLb();
      });
    } catch (e) { LB.state = 'denied'; }
  }
  HM.publishLb = publishLb;

  /* v8.2.1 — 지갑·통장이 바뀌면 순위표 문서도 곧 다시 올린다.
   *  예전에는 5분 주기·meta 저장 때만 올라가서, 파산하고 방을 나간 사람의 순위표가
   *  옛 잔고로 남았다(이긴 사람은 계속 놀아서 새 값이 올라감). */
  var lbSoonTimer = null;
  function publishLbSoon(ms) {
    if (!loggedIn()) return;
    if (lbSoonTimer) return;
    lbSoonTimer = setTimeout(function () { lbSoonTimer = null; if (loggedIn()) publishLb(); }, Math.max(0, ms == null ? 2500 : ms));
  }
  HM.publishLbSoon = publishLbSoon;
  HM.publishLbNow = function () {
    if (lbSoonTimer) { clearTimeout(lbSoonTimer); lbSoonTimer = null; }
    if (loggedIn()) publishLb();
  };

  /* 순위표 구독 — 로그인 여부와 무관하게 서버를 읽는다.
   *  (규칙이 `allow read: if true` 로 게시되면 비로그인 방문자도 서버 전체 순위표를 본다)
   *  권한이 없으면 조용히 내 기록만 보여 주고 안내 문구를 띄운다. */
  function lbSubscribe(force) {
    var O = Onl();
    var S = O && O.O;
    if (!S || !S.backend || !S.backend.list) return false;
    if (LB.unsub && !force) return true;
    if (LB.unsub) { try { LB.unsub(); } catch (e) { /* ignore */ } LB.unsub = null; }
    LB.myUid = S.uid || '';
    if (LB.state !== 'ok') LB.state = 'loading';
    try {
      LB.unsub = S.backend.list(LB_COLL, 'lb', '1', function (rows) {
        LB.rows = Array.isArray(rows) ? rows : [];
        LB.max = Math.max(LB.max, LB.rows.length);
        LB.state = 'ok'; LB.err = ''; LB.at = Date.now();
        try { processAdminChannel(); } catch (e) { /* ignore */ }
        if (HM.onLb) HM.onLb();
      }, function (e) {
        var code = String((e && (e.code || e.message)) || e || '');
        LB.err = code;
        LB.state = /permission-denied|insufficient|no-db/i.test(code) ? 'denied' : 'offline';
        LB.unsub = null;         // 다음 주기에 한 번 더 시도한다(규칙 게시·재로그인 후 자동 복구)
        if (HM.onLb) HM.onLb();
      }, { max: LB_LIMIT });
    } catch (e) { LB.state = 'denied'; LB.unsub = null; return false; }
    return true;
  }
  HM.lbSubscribe = lbSubscribe;
  /* 마지막 신호 시각 → 「방금 전 / N분 전 / N시간 전 / N일 전」 (접속 상태 표시용) */
  function seenAgo(ms) {
    var at = Number(ms) || 0;
    if (!(at > 0)) return '';
    var d = Date.now() - at;
    if (!(d > 0) || d < 60 * 1000) return '방금 전';
    var m = Math.floor(d / 60000);
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }
  HM.seenAgo = seenAgo;
  /* 친구 목록처럼 순위표 밖에 있는 사람의 접속 상태 — 닉네임(또는 uid)으로 순위표 기록을 찾는다.
     기록이 없으면 null(모르는 사람) — 화면에서는 상태 칩을 그리지 않는다. */
  function lbSeen(uid, name) {
    var id = String(uid || '');
    var nk = String(name || '').trim().toLowerCase();
    if (!id && !nk) return null;
    /* RTDB 접속 상태가 있으면 그것이 가장 정확하다(창을 닫으면 즉시 오프라인) */
    var p = id ? rtPresence(id) : null;
    var pid = id;
    if (!p && nk) { var rh = rtPresenceByNick(name); if (rh) { p = rh.p; pid = rh.uid; } }
    if (p) {
      var live = rtLive(p);
      var at = num(p.at);
      return { online: live, at: at, text: live ? '온라인' : seenAgo(at), me: !!pid && pid === (LB.myUid || '') };
    }
    var hit = null;
    lbRows().rows.forEach(function (r) {
      if (hit) return;
      if ((id && String(r.uid) === id) || (nk && String(r.name).trim().toLowerCase() === nk)) hit = r;
    });
    if (!hit) return null;
    return { online: !!hit.live, at: Number(hit.seen) || 0,
      text: hit.live ? '온라인' : seenAgo(hit.seen), me: !!hit.me };
  }
  HM.lbSeen = lbSeen;
  /* 실시간 접속자 — 공개 순위표에서 지금도 신호가 오는(75초 안) 사람 + 나 */
  function liveRows() {
    var now = Date.now();
    var mine = myRow();
    mine.me = true; mine.isMe = true; mine.liveAt = now;
    var out = [mine];
    var seen = {};
    var myUid = (LB.myUid || '');
    if (myUid) seen[myUid] = 1;
    (LB.rows || []).forEach(function (r) {
      if (!r || !r.name) return;
      if (r.hidden) return;
      var uid = r.uid || r.id || r.name;
      if (seen[uid]) return;
      var at = num(r.at);
      if (!at || (now - at) > LB_ONLINE_MS) return;
      seen[uid] = 1;
      out.push({
        uid: uid, name: String(r.name).slice(0, 16),
        total: floor(r.total != null ? r.total : (num(r.chips) + num(r.bank))),
        chips: floor(r.chips), bank: floor(r.bank), gems: floor(r.gems),
        av: r.av || 'a0', fr: r.fr || 'f0', ti: r.ti || '', bd: r.bd || 'b0',
        st: floor(r.st), tg: String(r.tg || ''), todayNet: num(r.todayNet), todayRate: num(r.todayRate),
        liveAt: at, seenText: seenAgo(at)
      });
    });
    /* RTDB /presence 에만 있는 사람(순위표 기록이 아직 없는 새 계정)도 접속자로 보여 준다 */
    var O = Onl();
    var pmap = (O && O.rtPresenceMap) ? (O.rtPresenceMap() || {}) : {};
    Object.keys(pmap).forEach(function (uid) {
      if (seen[uid]) return;
      var p = pmap[uid];
      if (!p || !rtLive(p)) return;
      seen[uid] = 1;
      out.push({
        uid: uid, name: String(p.nick || '플레이어').slice(0, 16),
        total: 0, chips: 0, bank: 0, gems: 0,
        av: p.av || 'a0', fr: p.fr || 'f0', ti: p.ti || '', bd: 'b0', st: 0, tg: '',
        todayNet: 0, todayRate: 0, liveAt: num(p.at), seenText: '방금 전'
      });
    });
    out.sort(function (a, b) {
      if (a.me !== b.me) return a.me ? -1 : 1;
      return (b.liveAt || 0) - (a.liveAt || 0);
    });
    return out;
  }
  HM.liveRows = liveRows;
  function onlineCount() { return Math.max(1, liveRows().length); }
  HM.onlineCount = onlineCount;

  function lbSetHidden(hide) {
    M.hideLb = !!hide;
    save(true);
    if (hide) {
      var O = Onl();
      var S = O && O.O;
      if (loggedIn() && S && S.backend && S.backend.merge) {
        try { S.backend.merge(LB_COLL + '/' + S.uid, { hidden: true, at: Date.now() }); } catch (e) { /* ignore */ }
      }
    }
    if (HM.onLb) HM.onLb();
    if (HM.onChange) HM.onChange();
    return { ok: true, hidden: M.hideLb };
  }
  HM.lbSetHidden = lbSetHidden;

  /* =========================================================
     📩 온라인 친구 초대 (v8.1.0)
     ---------------------------------------------------------
     · v8.2.0 — 초대는 RTDB /invites/{받는 사람 uid} 로 보낸다(즉시 도착, Firestore 읽기 없음).
       - 보내는 사람: /invites/{받는사람uid}/{sid} 한 칸만 쓴다(규칙: 로그인 사용자면 write).
       - 받는 사람: 자기 /invites/{내 uid} 를 onValue 로 구독해 배너가 바로 뜨고, 수락하면 그 칸을 지운다.
       - RTDB 를 못 쓰는 환경에서는 예전처럼 내 순위표 문서의 inv 필드로 보내고, 받는 쪽도
         순위표 목록에서 찾는다(구버전 앱과 섞여 있어도 초대가 오간다).
     · 초대장은 3분이 지나면 저절로 만료되고, 같은 친구에게는 30초에 한 번만 보낸다.
     · 방 문서(holdem_rooms)는 건드리지 않아 게임 상태 쓰기와 겹치지 않는다.
     ========================================================= */
  var INV_TTL_MS = 3 * 60 * 1000;      // 초대 유지 시간
  var INV_COOL_MS = 30 * 1000;         // 같은 사람에게 다시 보내기까지
  var INV = { sent: {}, dismissed: {}, accepted: {}, last: null, inbox: [] };

  function myUidNow() { var O = Onl(); return String((O && O.O && O.O.uid) || ''); }
  function myNick() {
    var p = profile() || {};
    return String(p.nickname || '').trim() || '플레이어';
  }
  HM.myNick = myNick;
  /* 지금 내가 앉아 있는 온라인 방 (없으면 null) */
  function myRoom() {
    var O = Onl(); var S = O && O.O;
    if (!S || !S.roomId || !S.room) return null;
    var r = S.room || {};
    var seats = Array.isArray(r.seats) ? r.seats : [];
    return {
      code: String(S.roomId || ''),
      name: String(r.name || r.roomName || '온라인 방').slice(0, 20),
      players: seats.length,
      max: Number(r.maxPlayers) || 8,
      isHost: !!S.isHost,
      status: String(r.status || 'waiting')
    };
  }
  HM.myRoom = myRoom;
  /* 닉네임으로 그 사람의 서버 uid 찾기 (친구 목록에는 닉네임만 저장된다) */
  function uidByName(name) {
    var nk = String(name || '').trim().toLowerCase();
    if (!nk) return '';
    var O0 = Onl();
    if (O0 && O0.rtPresenceByNick) {
      var rh = O0.rtPresenceByNick(name);
      if (rh && rh.uid) return String(rh.uid);
    }
    var rows = (LB.rows || []);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r && r.name && String(r.name).trim().toLowerCase() === nk && r.uid) return String(r.uid);
    }
    return '';
  }
  HM.uidByName = uidByName;
  /* 접속 상태 — 온라인일 때만 초대할 수 있다 */
  function onlineNow(target) {
    var uid = String((target && target.uid) || '');
    var name = String((target && target.name) || '').trim();
    if (!uid && name) uid = uidByName(name);
    var st = lbSeen(uid, name);
    return { online: !!(st && st.online), seen: st };
  }
  HM.onlineNow = onlineNow;
  /* 초대 가능 여부 + 안 되는 이유(버튼 비활성 안내에 쓰인다) */
  function inviteCheck(target) {
    if (!loggedIn()) return { ok: false, why: '로그인하면 친구를 초대할 수 있어요' };
    var room = myRoom();
    if (!room) return { ok: false, why: '온라인 방에 들어가면 초대할 수 있어요' };
    var uid = String((target && target.uid) || '');
    var name = String((target && target.name) || '').trim();
    if (!uid && name) uid = uidByName(name);
    if (!uid && !name) return { ok: false, why: '초대할 상대를 찾지 못했어요' };
    if ((uid && uid === myUidNow()) || (!uid && name && name === myNick())) return { ok: false, why: '나 자신은 초대할 수 없어요' };
    var on = onlineNow({ uid: uid, name: uid ? '' : name });
    if (!on.online) return { ok: false, why: '지금 오프라인이에요' };
    var key = uid || name;
    var at = num(INV.sent[key]);
    if (at && Date.now() - at < INV_COOL_MS) {
      var left = Math.ceil((INV_COOL_MS - (Date.now() - at)) / 1000);
      return { ok: false, why: '방금 초대했어요 · ' + left + '초 뒤 다시' };
    }
    var seats = (room.players >= room.max);
    if (seats) return { ok: false, why: '방이 가득 찼어요 (' + room.players + '/' + room.max + ')' };
    return { ok: true, room: room, uid: uid, name: name };
  }
  HM.inviteCheck = inviteCheck;

  /* 초대 보내기 — 내 순위표 문서의 inv 필드에 초대장을 남긴다 */
  function sendInvite(target) {
    var chk = inviteCheck(target || {});
    if (!chk.ok) return Promise.resolve({ err: chk.why });
    var O = Onl(); var S = O && O.O;
    if (!S || !S.backend || !S.backend.merge || !S.uid) return Promise.resolve({ err: '지금은 초대를 보낼 수 없어요' });
    var now = Date.now();
    var sid = 'i' + now.toString(36) + Math.floor(Math.random() * 46656).toString(36);
    var inv = {
      sid: sid,
      to: chk.uid || '',
      toName: chk.name || '',
      from: myNick(),
      fromUid: S.uid,
      room: chk.room.code,
      roomName: chk.room.name,
      at: now,
      exp: now + INV_TTL_MS
    };
    var key = chk.uid || chk.name;
    INV.sent[key] = now;
    INV.last = inv;
    /* 받는 사람 uid — 아는 값 → RTDB 접속 상태의 닉네임 → 순위표 순으로 찾는다 */
    var toUid = String(chk.uid || '');
    if (!toUid && O.rtUserByNick) { try { toUid = String(O.rtUserByNick(chk.name) || ''); } catch (e) { toUid = ''; } }
    var useRt = !!(toUid && O.rtInviteSend && (!O.rtReady || O.rtReady()));
    var task;
    if (useRt) {
      task = O.rtInviteSend(toUid, inv);
    } else {
      task = Promise.resolve(S.backend.merge(LB_COLL + '/' + S.uid, { inv: inv, at: now }));
    }
    return Promise.resolve(task)
      .then(function () { if (HM.onInvite) HM.onInvite(); return { ok: true, inv: inv, via: useRt ? 'rtdb' : 'lb' }; })
      .catch(function (e) {
        delete INV.sent[key];
        var code = String((e && (e.code || e.message)) || e || '');
        return { err: /permission|denied|insufficient|PERMISSION_DENIED/i.test(code)
          ? '초대를 보내지 못했어요 · 잠시 뒤 다시 시도해 주세요'
          : '초대를 보내지 못했어요 · 잠시 뒤 다시 시도해 주세요' };
      });
  }
  HM.sendInvite = sendInvite;

  /* 나에게 온 초대장 찾기 — 이미 있는 순위표 구독 결과에서 찾으므로 추가 읽기가 없다 */
  function incomingInvite() {
    var me = myUidNow();
    var nick = myNick();
    if (!me && !loggedIn()) return null;
    var now = Date.now();
    var room = myRoom();
    var best = null;
    var O = Onl();
    /* 1) RTDB 초대함 (v8.2.0 — 즉시 도착) */
    var inbox = [];
    if (O && O.rtInviteList) { try { inbox = O.rtInviteList() || []; } catch (e) { inbox = []; } }
    inbox = inbox.concat(INV.inbox || []);
    inbox.forEach(function (inv) {
      if (!inv || typeof inv !== 'object') return;
      var exp = num(inv.exp);
      if (!exp || exp <= now) return;
      if (String(inv.fromUid || '') === me) return;
      var sid = String(inv.sid || '');
      if (sid && (INV.dismissed[sid] || INV.accepted[sid])) return;
      if (room && String(inv.room || '') === room.code) return;   // 이미 그 방에 있다
      if (!best || num(inv.at) > num(best.at)) best = inv;
    });
    if (best) return best;
    /* 2) 예전 방식(순위표 문서의 inv 필드)으로 온 초대장 */
    (LB.rows || []).forEach(function (r) {
      var inv = r && r.inv;
      if (!inv || typeof inv !== 'object') return;
      var exp = num(inv.exp);
      if (!exp || exp <= now) return;
      var to = String(inv.to || '');
      var mine = (me && to && to === me) || (!to && String(inv.toName || '') === nick);
      if (!mine) return;
      if (String(inv.fromUid || '') === me) return;
      var sid = String(inv.sid || '');
      if (sid && (INV.dismissed[sid] || INV.accepted[sid])) return;
      if (room && String(inv.room || '') === room.code) return;   // 이미 그 방에 있다
      if (!best || num(inv.at) > num(best.at)) best = inv;
    });
    return best;
  }
  HM.incomingInvite = incomingInvite;

  function inviteSecondsLeft(inv) {
    var exp = num(inv && inv.exp);
    return exp ? Math.max(0, Math.ceil((exp - Date.now()) / 1000)) : 0;
  }
  HM.inviteSecondsLeft = inviteSecondsLeft;

  function dismissInvite(sid) {
    if (sid) INV.dismissed[String(sid)] = Date.now();
    var O = Onl();
    if (sid && O && O.rtInviteClear) { try { O.rtInviteClear(String(sid)); } catch (e) { /* ignore */ } }
    if (HM.onInvite) HM.onInvite();
    return { ok: true };
  }
  HM.dismissInvite = dismissInvite;

  /* 수락 — 다른 방에 있으면 정리하고 초대받은 방 코드로 들어간다 */
  function acceptInvite(inv) {
    inv = inv || incomingInvite();
    if (!inv || !inv.room) return { err: '초대 정보가 없어요' };
    var code = String(inv.room).toUpperCase();
    INV.accepted[String(inv.sid || code)] = Date.now();
    var O = Onl();
    if (inv.sid && O && O.rtInviteClear) { try { O.rtInviteClear(String(inv.sid)); } catch (e) { /* ignore */ } }
    if (!O || !O.joinByCode) return { err: '온라인 기능을 불러오지 못했어요' };
    var cur = myRoom();
    if (cur && cur.code !== code) { try { O.leaveRoom(true); } catch (e) { /* ignore */ } }
    try { if (HM.closeModal) HM.closeModal('inviteModal'); } catch (e) { /* ignore */ }
    if (HM.onInvite) HM.onInvite();
    /* v8.1.1 — 홈을 먼저 닫지 않는다.
     *  예전에는 closeHome() 이 먼저 빈 싱글 테이블을 드러내고, 이어지는 입장이 지갑 0원·실패로
     *  조용히 끝나면 사용자가 그 빈 테이블에 그대로 남았다(choi123 제보 사진).
     *  이제는 온라인 대기실을 먼저 열고, 입장이 실제로 성공해야만 게임 테이블로 넘어간다. */
    setTimeout(function () {
      try {
        if (O.prepareJoin) O.prepareJoin(code);
        else O.joinByCode(code);
      } catch (e) { /* ignore */ }
    }, cur ? 260 : 60);
    return { ok: true, code: code, from: inv.from, roomName: inv.roomName };
  }
  HM.acceptInvite = acceptInvite;

  /* 디버깅·시험용 */
  HM.inviteDebug = function () {
    return { ttl: INV_TTL_MS, cool: INV_COOL_MS, sent: INV.sent, dismissed: INV.dismissed, accepted: INV.accepted, last: INV.last };
  };
  /* 시험에서 초대장을 심을 때 (받는 쪽) */
  HM.inviteInject = function (inv) {
    INV.inbox = (INV.inbox || []).filter(function (x) { return x && x.sid !== inv.sid; }).concat([inv]);
    LB.rows = (LB.rows || []).filter(function (r) { return !(r && r.inv && r.inv.sid === inv.sid); });
    LB.rows.push({ lb: '1', uid: 'test-sender', name: inv.from || '테스트', inv: inv, at: Date.now() });
    if (HM.onLb) HM.onLb();
    if (HM.onInvite) HM.onInvite();
  };

  /* =========================================================
     친구 · 최근 상대
     ========================================================= */
  function friendAdd(name, code) {
    name = String(name || '').trim().slice(0, 16);
    if (!name) return { err: '닉네임을 입력해 주세요' };
    if (name === ((profile() || {}).nickname || '')) return { err: '나 자신은 추가할 수 없어요' };
    if (M.friends.some(function (f) { return f.name === name; })) return { err: '이미 친구 목록에 있어요' };
    if (M.friends.length >= 30) return { err: '친구는 30명까지 등록할 수 있어요' };
    M.friends.push({ name: name, code: String(code || '').slice(0, 12), at: Date.now() });
    save(true);
    checkAchievements(false);
    if (HM.onChange) HM.onChange();
    return { ok: true };
  }
  HM.friendAdd = friendAdd;
  function friendDel(name) {
    M.friends = M.friends.filter(function (f) { return f.name !== name; });
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true };
  }
  HM.friendDel = friendDel;
  function friends() { return (M.friends || []).slice(); }
  HM.friends = friends;
  function recent() { return (M.recent || []).slice(); }
  HM.recent = recent;

  /* 온라인 방·테이블에서 만난 상대를 기억한다 */
  function rememberOpponents(names) {
    if (!Array.isArray(names) || !names.length) return;
    var mine = (profile() || {}).nickname || '나';
    var changed = false;
    names.forEach(function (n) {
      n = String(n || '').trim().slice(0, 16);
      if (!n || n === mine || n === '나') return;
      M.recent = (M.recent || []).filter(function (r) { return r.name !== n; });
      M.recent.unshift({ name: n, at: Date.now() });
      changed = true;
    });
    if (changed) {
      M.recent = M.recent.slice(0, 8);
      save();
    }
  }
  HM.rememberOpponents = rememberOpponents;

  /* 친구 코드 — 계정이 있으면 uid 앞 6자리, 없으면 기기에 만든 코드 */
  function myCode() {
    var O = Onl();
    if (loggedIn() && O && O.O.uid) return String(O.O.uid).replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase();
    var local = '';
    try { local = localStorage.getItem('holdem_mycode') || ''; } catch (e) { local = ''; }
    if (!local) {
      local = '';
      var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (var i = 0; i < 6; i++) local += alpha[Math.floor(Math.random() * alpha.length)];
      try { localStorage.setItem('holdem_mycode', local); } catch (e) { /* ignore */ }
    }
    return local;
  }
  HM.myCode = myCode;

  /* =========================================================
     저장 코드 (내보내기 / 복원)
     ========================================================= */
  function b64enc(str) {
    try { return btoa(unescape(encodeURIComponent(str))); } catch (e) { return ''; }
  }
  function b64dec(str) {
    try { return decodeURIComponent(escape(atob(str))); } catch (e) { return ''; }
  }

  function exportCode() {
    var payload = {
      v: 5, at: Date.now(),
      chips: wallet(), bank: bank(),
      meta: clone(M)
    };
    delete payload.meta.at;
    return 'HDM5-' + b64enc(JSON.stringify(payload));
  }
  HM.exportCode = exportCode;

  function importCode(code) {
    var raw = String(code || '').trim().replace(/\s+/g, '');
    if (!raw) return { err: '저장 코드를 붙여 넣어 주세요' };
    var body = raw.indexOf('HDM5-') === 0 ? raw.slice(5) : raw;
    var json = b64dec(body);
    if (!json) return { err: '저장 코드를 읽지 못했어요 (복사가 잘렸는지 확인해 주세요)' };
    var obj = null;
    try { obj = JSON.parse(json); } catch (e) { return { err: '저장 코드 형식이 아니에요' }; }
    if (!obj || typeof obj !== 'object') return { err: '저장 코드 형식이 아니에요' };
    var A = App();
    if (!A) return { err: '잠시 뒤에 다시 시도해 주세요' };
    var chips = floor(obj.chips), bankV = floor(obj.bank);
    if (obj.meta) M = norm(obj.meta);
    M.at = Date.now();
    rollDay();
    if (typeof chips === 'number') A.walletSet(chips);
    if (typeof bankV === 'number') A.bankSet(bankV);
    try { A.flushWallet && A.flushWallet(); } catch (e) { /* ignore */ }
    save(true);
    if (HM.onChange) HM.onChange();
    return { ok: true, chips: chips, bank: bankV, gems: gems() };
  }
  HM.importCode = importCode;

  /* =========================================================
     부팅 · 주기 작업
     ========================================================= */
  var booted = false;
  function init() {
    if (booted) return;
    booted = true;
    load();
    if (seedShopSpend(true)) save(true);   /* v8.4.0 — 예전에 산 상품값을 한 번만 소급 */
    armAudio();

    // 프로필(서버 meta)이 늦게 도착할 수 있으니 몇 번 확인한다
    //  순위표 구독은 로그인과 무관하게 준비되는 즉시 시작한다(비로그인 방문자도 서버 전체 기록을 본다)
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      lbSubscribe();
      if (loggedIn()) {
        adoptFromProfile();
        publishLb();
        if (HM.onChange) HM.onChange();
      }
      if (tries > 40) clearInterval(t);      // 48초까지 backend 준비를 기다린다
    }, 1200);

    // 오늘 기준금/순위 갱신
    setInterval(function () { rollDay(); if (HM.onChange) HM.onChange(); }, 60000);

    // 순위표는 30초에 한 번, 내 기록은 20초에 한 번 올린다
    /* v8.2.0 — 20초마다 순위표 문서를 쓰던 하트비트를 없앴다(Firestore 쓰기 절약).
     *  접속 상태는 RTDB /presence 가 담당하고, 순위표 기록은 5분에 한 번 + 값이 바뀔 때만 올린다. */
    setInterval(function () { if (loggedIn()) publishLb(); }, 5 * 60 * 1000);
    setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      if (!LB.unsub) lbSubscribe();
    }, 30000);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { save(true); }
      else {
        rollDay();
        if (!LB.unsub) lbSubscribe();
        /* 화면으로 돌아오면 바로 내 접속 신호를 다시 올린다(백그라운드에서 끊긴 신호 복구) */
        if (loggedIn()) publishLb();
        if (HM.onChange) HM.onChange();
      }
    });
    window.addEventListener('beforeunload', function () { save(true); });
    setTimeout(function () { lbSubscribe(); if (!loggedIn()) { if (HM.onLb) HM.onLb(); } }, 900);
  }

  Object.defineProperty(HM, 'M', { get: function () { return M; }, configurable: true });
  HM.get = function () { return M; };
  HM.state = function () { return M; };
  HM.save = save;
  HM.init = init;
  HM.dayKey = dayKey;
  HM.money = money;
  HM.decor = function () { return { av: M.equip.av, fr: M.equip.fr, ti: M.equip.ti, bd: M.equip.bd }; };
  HM.avatarOf = function (kind) {
    var it = itemOf('av', M.equip.av);
    return it ? it.e : '♠';
  };
  HM.titleOf = function () {
    var it = itemOf('ti', M.equip.ti);
    return it ? (it.id ? it.name : '') : '';
  };
  HM.notify = function (msg) { if (App()) App().toast(msg); };

  window.HM = HM;
})();
