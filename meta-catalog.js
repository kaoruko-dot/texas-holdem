/* 텍사스 홀덤 — 메타 카탈로그 (꾸미기 · 상자 · 업적 · 보스 · 이모티콘)
 *  이 파일은 "무엇이 있는지"만 담는다. 상태/저장/화면은 meta-core.js · meta-ui.js.
 */
(function () {
  'use strict';
  var CAT = {};

  /* ---------------- 등급 ---------------- */
  CAT.RARITY = {
    common: { key: 'common', name: '일반', ic: '⚪', refund: 15 },
    advanced: { key: 'advanced', name: '고급', ic: '🟢', refund: 40 },
    rare: { key: 'rare', name: '희귀', ic: '🟣', refund: 100 },
    legend: { key: 'legend', name: '전설', ic: '🟡', refund: 250 }
  };
  CAT.RARITY_ORDER = ['common', 'advanced', 'rare', 'legend'];

  /* ---------------- 아바타 ---------------- */
  /* free · req(업적/보스/챕터 조건) · price(칩) · gem(보석) · gacha(상자 한정) */
  CAT.AVATARS = [
    { id: 'a0', e: '♠', name: '새내기', free: true },
    { id: 'a1', e: '🐯', name: '호랑이', req: 'win1' },
    { id: 'a2', e: '🦊', name: '여우', req: 'hands10' },
    { id: 'a3', e: '😎', name: '쿨가이', price: 80000 },
    { id: 'a4', e: '🎩', name: '신사', price: 400000 },
    { id: 'a5', e: '🕶️', name: '하이롤러', req: 'streak3' },
    { id: 'a6', e: '🔥', name: '불꽃', req: 'streak5' },
    { id: 'a7', e: '🍀', name: '행운아', ch: 1 },
    { id: 'a8', e: '🦈', name: '카드 샤크', req: 'boss4' },
    { id: 'a9', e: '🐊', name: '악어', req: 'boss2' },
    { id: 'a10', e: '👑', name: '왕관', ch: 4 },
    { id: 'a11', e: '💎', name: '보석', gem: 150 },
    { id: 'a12', e: '🥂', name: '샴페인', gem: 320 },
    { id: 'a13', e: '🌙', name: '미드나잇', gem: 520 },
    { id: 'a14', e: '🐺', name: '늑대', gacha: true, rarity: 'advanced' },
    { id: 'a15', e: '🦄', name: '유니콘', gacha: true, rarity: 'rare' },
    { id: 'a16', e: '🏆', name: '챔피언', gacha: true, rarity: 'legend' },
    { id: 'a17', e: '🐲', name: '용', req: 'boss6' }
  ];

  /* ---------------- 프로필 테두리 ---------------- */
  CAT.FRAMES = [
    { id: 'f0', name: '기본', free: true },
    { id: 'f1', name: '청동', req: 'hands10' },
    { id: 'f2', name: '은빛', req: 'win5' },
    { id: 'f3', name: '황금', req: 'streak3' },
    { id: 'f4', name: '에메랄드', ch: 1 },
    { id: 'f5', name: '사파이어', price: 300000 },
    { id: 'f6', name: '샴페인 골드', price: 900000 },
    { id: 'f7', name: '핏빛', req: 'boss3' },
    { id: 'f8', name: '무쇠', req: 'hands50' },
    { id: 'f9', name: '전설의 광휘', ch: 4 },
    { id: 'f10', name: '용비늘', req: 'boss5' },
    { id: 'fg1', name: '로즈 쿼츠', gem: 60 },
    { id: 'fg2', name: '다이아 크리스탈', gem: 140 },
    { id: 'bf1', name: '수정 테두리', gacha: true, rarity: 'common' },
    { id: 'bf2', name: '구리 날개', gacha: true, rarity: 'common' },
    { id: 'bf3', name: '에메랄드 웨이브', gacha: true, rarity: 'advanced' },
    { id: 'bf4', name: '보랏빛 유성', gacha: true, rarity: 'rare' },
    { id: 'bf5', name: '무지개 보석 왕관', gacha: true, rarity: 'legend' }
  ];

  /* ---------------- 칭호 ---------------- */
  CAT.TITLES = [
    { id: '', name: '없음', free: true },
    { id: 't1', name: '첫 승', req: 'win1' },
    { id: 't2', name: '연승의 화신', req: 'streak5' },
    { id: 't3', name: '족보 장인', ch: 3 },
    { id: 't4', name: '보스 헌터', req: 'boss3' },
    { id: 't5', name: '전설의 샤크', req: 'boss6' },
    { id: 't6', name: '백만장자', req: 'rich1m' },
    { id: 't7', name: '상자의 지배자', req: 'box20' },
    { id: 't8', name: '라운지의 주인', ch: 1 },
    { id: 't9', name: '승부사', ch: 2 },
    { id: 'tp1', name: '하이롤러', price: 200000 },
    { id: 'tp2', name: '밤의 승부사', price: 800000 },
    { id: 'tp3', name: '카드의 신', price: 3000000 },
    { id: 'tg1', name: '보석 수집가', gem: 40 },
    { id: 'tg2', name: '샴페인 소사이어티', gem: 90 },
    { id: 'bt1', name: '행운아', gacha: true, rarity: 'common' },
    { id: 'bt2', name: '상자지기', gacha: true, rarity: 'common' },
    { id: 'bt3', name: '별을 뽑는 자', gacha: true, rarity: 'rare' },
    { id: 'bt4', name: '전설의 뽑기왕', gacha: true, rarity: 'legend' }
    /* v6 — 📅 7일 출석 완주 보상 (상점·상자에서는 나오지 않는다) */
    ,{ id: 'ta1', name: '라운지 출석왕', attend: true }
  ];

  /* ---------------- 배경 테마 ---------------- */
  /* 홈 배경 · 프로필 카드 · 테이블 펠트에 함께 적용된다 */
  CAT.BACKDROPS = [
    { id: 'b0', name: '기본 펠트', free: true, note: '다크 에메랄드 라운지' },
    { id: 'bp1', name: '미드나잇 오로라', price: 400000, note: '심야의 초록빛 오로라' },
    { id: 'bp2', name: '샴페인 라운지', price: 1200000, note: '금빛 조명이 흐르는 라운지' },
    { id: 'bp3', name: '네온 마카오', price: 2500000, note: '마젠타·시안 네온 격자' },
    { id: 'bp4', name: '심해 에메랄드', price: 5000000, note: '빛이 스며드는 깊은 바다' },
    { id: 'bp5', name: '우주 성운', price: 10000000, note: '별과 성운이 흐르는 우주' },
    { id: 'bp6', name: '황실의 전각', price: 20000000, note: '흑금 전각과 금빛 문양' },
    { id: 'bg1', name: '여명의 수정', gem: 80, note: '보랏빛 수정이 빛나는 새벽' },
    { id: 'bg2', name: '보석 정원', gem: 180, note: '보석이 꽃으로 피어난 정원' },
    { id: 'bb1', name: '별빛 펠트', gacha: true, rarity: 'common', note: '별가루가 내리는 초록 펠트' },
    { id: 'bb2', name: '에메랄드 동굴', gacha: true, rarity: 'advanced', note: '초록 빛이 고이는 동굴' },
    { id: 'bb3', name: '보랏빛 성운', gacha: true, rarity: 'rare', note: '성운이 흐르는 보랏빛 밤' },
    { id: 'bb4', name: '황금 신전', gacha: true, rarity: 'legend', note: '황금빛 신전의 보물창고' }
  ];

  /* ---------------- 이모티콘 ---------------- */
  CAT.EMOTES = [
    { id: 'e0', e: '👍', name: '따봉', free: true },
    { id: 'e1', e: '😂', name: 'ㅋㅋ', free: true },
    { id: 'e2', e: '😭', name: '억울', free: true },
    { id: 'e3', e: '😎', name: '쿨', free: true },
    { id: 'e4', e: '🔥', name: '불타오름', free: true },
    { id: 'e5', e: '💀', name: '사망', free: true },
    { id: 'e6', e: '🎉', name: '축하', free: true },
    { id: 'e7', e: '😱', name: '헉', free: true },
    { id: 'e8', e: '🤝', name: '굿게임', free: true },
    { id: 'e9', e: '🐟', name: '물고기', free: true },
    { id: 'ep1', e: '💎', name: '보석', gem: 20 },
    { id: 'ep2', e: '👑', name: '왕관', gem: 35 },
    { id: 'ep3', e: '🍾', name: '샴페인', gem: 50 },
    { id: 'eb1', e: '🍀', name: '네잎클로버', gacha: true, rarity: 'common' },
    { id: 'eb2', e: '🦈', name: '샤크', gacha: true, rarity: 'advanced' },
    { id: 'eb3', e: '🃏', name: '조커', gacha: true, rarity: 'rare' }
  ];

  /* ---------------- 상자 ---------------- */
  /* 확률표는 등급별 가중치(0~100). 같은 등급 안에서 아이템은 균등 추첨. */
  CAT.BOXES = [
    {
      id: 'box1', name: '일반 상자', ic: '🎁', price: 50000, tone: 'common',
      note: '가볍게 한 번 · 일반 등급 위주',
      odds: { common: 62, advanced: 25, rare: 9, legend: 4 },
      gemChance: 18, gemAmount: [10, 40], chipBack: [0.15, 0.6]
    },
    {
      id: 'box2', name: '고급 상자', ic: '🎀', price: 300000, tone: 'advanced',
      note: '고급 이상 확률 2배 · 5연차는 고급 1개 보장',
      odds: { common: 34, advanced: 44, rare: 17, legend: 5 },
      gemChance: 32, gemAmount: [25, 90], chipBack: [0.25, 0.9]
    },
    {
      id: 'box3', name: '전설 상자', ic: '👑', price: 1500000, tone: 'legend',
      note: '전설 확률 최고 · 5연차는 희귀 1개 보장',
      odds: { common: 12, advanced: 40, rare: 32, legend: 16 },
      gemChance: 55, gemAmount: [60, 220], chipBack: [0.3, 1.2]
    }
  ];

  /* 상자에서 나오는 꾸미기 풀 (등급별) */
  CAT.BOX_POOL = {};
  ['AVATARS', 'FRAMES', 'TITLES', 'BACKDROPS', 'EMOTES'].forEach(function (k) {
    CAT[k].forEach(function (it) {
      if (!it.gacha) return;
      var kind = { AVATARS: 'av', FRAMES: 'fr', TITLES: 'ti', BACKDROPS: 'bd', EMOTES: 'em' }[k];
      var r = it.rarity || 'common';
      (CAT.BOX_POOL[r] = CAT.BOX_POOL[r] || []).push({ kind: kind, id: it.id });
    });
  });

  /* ---------------- 업적 ---------------- */
  /* stat: 진행도 계산 키 (meta-core 의 achVal) · goal: 목표 · rew: 보상 */
  CAT.CHAPTERS = [
    {
      n: 1, name: '첫 테이블', tone: 'c1', ic: '🃏',
      note: '테이블에 앉아 첫 패를 받아 보세요',
      gems: 40, chips: 50000, reward: { fr: 'f4', ti: 't8', av: 'a7' },
      list: [
        { id: 'p1', ic: '🃏', name: '첫 핸드', desc: '핸드를 1번 플레이', stat: 'hands', goal: 1, gems: 5, chips: 2000 },
        { id: 'p10', ic: '🎴', name: '테이블 적응', desc: '핸드를 10번 플레이', stat: 'hands', goal: 10, gems: 8, chips: 5000 },
        { id: 'p50', ic: '🕰️', name: '라운지 단골', desc: '핸드를 50번 플레이', stat: 'hands', goal: 50, gems: 15, chips: 20000 },
        { id: 'w1', ic: '🏅', name: '첫 승리', desc: '핸드에서 1번 이기기', stat: 'wins', goal: 1, gems: 8, chips: 3000 },
        { id: 'w5', ic: '🎖️', name: '다섯 번의 승리', desc: '핸드에서 5번 이기기', stat: 'wins', goal: 5, gems: 12, chips: 10000 },
        { id: 'sd1', ic: '🔍', name: '쇼다운 승', desc: '쇼다운까지 가서 이기기', stat: 'sdWins', goal: 1, gems: 10, chips: 5000 }
      ]
    },
    {
      n: 2, name: '승부사', tone: 'c2', ic: '🔥',
      note: '연승과 올인, 큰 팟에 도전해 보세요',
      gems: 70, chips: 150000, reward: { fr: 'f6', ti: 't9' },
      list: [
        { id: 's3', ic: '📈', name: '3연승', desc: '3판 연속 우승', stat: 'bestStreak', goal: 3, gems: 12, chips: 15000 },
        { id: 's5', ic: '🚀', name: '5연승', desc: '5판 연속 우승', stat: 'bestStreak', goal: 5, gems: 20, chips: 40000 },
        { id: 'ai1', ic: '💥', name: '올인 승리', desc: '올인으로 1번 이기기', stat: 'allinWins', goal: 1, gems: 12, chips: 15000 },
        { id: 'ai5', ic: '⚡', name: '올인 5승', desc: '올인으로 5번 이기기', stat: 'allinWins', goal: 5, gems: 25, chips: 60000 },
        { id: 'big1', ic: '💰', name: '큰손', desc: '한 판에 50,000칩 이상 먹기', stat: 'maxWin', goal: 50000, gems: 20, chips: 30000 },
        { id: 'fold5', ic: '🃏', name: '블러프의 기술', desc: '상대를 폴드시켜 5번 이기기', stat: 'foldWins', goal: 5, gems: 12, chips: 20000 }
      ]
    },
    {
      n: 3, name: '족보 장인', tone: 'c3', ic: '♠',
      note: '홀덤의 10개 족보를 하나씩 완성해 보세요',
      gems: 120, chips: 400000, reward: { fr: 'f7', ti: 't3' },
      list: [
        { id: 'pair', ic: '🂢', name: '원 페어', desc: '원 페어로 3번 이기기', stat: 'cat1', goal: 3, gems: 8, chips: 15000 },
        { id: 'twopair', ic: '🂣', name: '투 페어', desc: '투 페어로 3번 이기기', stat: 'cat2', goal: 3, gems: 10, chips: 20000 },
        { id: 'trips', ic: '🂤', name: '트리플', desc: '트리플로 2번 이기기', stat: 'cat3', goal: 2, gems: 12, chips: 30000 },
        { id: 'straight', ic: '🂥', name: '스트레이트', desc: '스트레이트로 2번 이기기', stat: 'cat4', goal: 2, gems: 16, chips: 40000 },
        { id: 'flush', ic: '🂦', name: '플러시', desc: '플러시로 2번 이기기', stat: 'cat5', goal: 2, gems: 18, chips: 50000 },
        { id: 'fullhouse', ic: '🂧', name: '풀 하우스', desc: '풀 하우스로 1번 이기기', stat: 'cat6', goal: 1, gems: 22, chips: 60000 },
        { id: 'quads', ic: '🂨', name: '포카드', desc: '포카드로 1번 이기기', stat: 'cat7', goal: 1, gems: 28, chips: 80000 },
        { id: 'royal', ic: '👑', name: '로열 플러시', desc: '로열 스트레이트 플러시로 이기기', stat: 'cat9', goal: 1, gems: 40, chips: 150000 }
      ]
    },
    {
      n: 4, name: '보스 · 전설', tone: 'c4', ic: '🦈',
      note: '보스를 꺾고 라운지의 전설이 되어 보세요',
      gems: 300, chips: 1000000, reward: { fr: 'f9', av: 'a10', ti: 't5' },
      list: [
        { id: 'b1', ic: '🎯', name: '첫 관문', desc: '1:1 보스전 1단계 클리어', stat: 'bossWins', goal: 1, gems: 15, chips: 20000 },
        { id: 'b3', ic: '🛡️', name: '보스 헌터', desc: '보스 3단계 클리어', stat: 'bossMax', goal: 3, gems: 30, chips: 100000 },
        { id: 'b6', ic: '🏆', name: '전설 격파', desc: '보스 6단계 클리어', stat: 'bossMax', goal: 6, gems: 80, chips: 400000 },
        { id: 'box10', ic: '🎁', name: '상자 수집가', desc: '상자를 10번 열기', stat: 'boxes', goal: 10, gems: 25, chips: 60000 },
        { id: 'friend3', ic: '👥', name: '라운지 친구', desc: '친구 3명 등록', stat: 'friends', goal: 3, gems: 15, chips: 30000 },
        { id: 'rich1m', ic: '💎', name: '백만장자', desc: '총 자산 1,000,000칩 달성', stat: 'assets', goal: 1000000, gems: 50, chips: 0 }
      ]
    }
  ];

  /* ---------------- 1:1 보스전 ---------------- */
  /* entry: 입장료(칩) · bb: 빅블라인드 · style: 엔진 AI 성향 */
  CAT.BOSSES = [
    {
      lv: 1, name: '루키', ic: '🎯', tone: 'b1', entry: 5000, bb: 100,
      style: { key: 'rookie', label: '공격적', aggr: 0.72, bluff: 0.16, tight: 0.0, callThresh: -0.04 },
      tag: '첫 테이블의 루키', note: '무턱대고 베팅하는 편 — 좋은 패에 콜하면 이겨요',
      gems: 25, chips: 0, reward: { ti: 't14', fr: '' }
    },
    {
      lv: 2, name: '그라인더', ic: '🧊', tone: 'b2', entry: 20000, bb: 400,
      style: { key: 'grinder', label: '신중', aggr: 0.34, bluff: 0.06, tight: 0.12, callThresh: 0.06 },
      tag: '지치지 않는 신중파', note: '아무 패로도 들어오지 않아요 — 블러프로 흔들어 보세요',
      gems: 40, chips: 0, reward: { av: 'a9', ti: '' }
    },
    {
      lv: 3, name: '블러퍼', ic: '🎭', tone: 'b3', entry: 60000, bb: 1200,
      style: { key: 'bluffer', label: '블러프', aggr: 0.68, bluff: 0.32, tight: 0.06, callThresh: -0.02 },
      tag: '얼굴에 거짓말을 쓰는 자', note: '큰 베팅의 절반은 블러프 — 쉽게 접지 마세요',
      gems: 70, chips: 0, reward: { fr: 'f7', ti: '' }
    },
    {
      lv: 4, name: '카르텔', ic: '🕴️', tone: 'b4', entry: 200000, bb: 4000,
      style: { key: 'cartel', label: '계산', aggr: 0.52, bluff: 0.12, tight: 0.08, callThresh: 0.03 },
      tag: '확률로 사람을 이기는 자', note: '배당과 승률을 정확히 계산해요 — 팟 오즈를 지키세요',
      gems: 110, chips: 0, reward: { av: 'a8', ti: '' }
    },
    {
      lv: 5, name: '하이롤러', ic: '🥂', tone: 'b5', entry: 600000, bb: 12000,
      style: { key: 'highroller', label: '압박', aggr: 0.82, bluff: 0.26, tight: 0.05, callThresh: -0.08 },
      tag: '칩을 두려워하지 않는 자', note: '계속 압박해 옵니다 — 강한 패를 기다렸다 받아치세요',
      gems: 180, chips: 0, reward: { fr: 'f10', ti: '' }
    },
    {
      lv: 6, name: '전설의 샤크', ic: '🦈', tone: 'b6', entry: 2000000, bb: 40000,
      style: { key: 'shark', label: '냉혹', aggr: 0.7, bluff: 0.22, tight: 0.1, callThresh: 0.0 },
      tag: '라운지의 마지막 문지기', note: '성향을 바꿔 가며 덤벼요 — 한 번의 실수도 놓치지 않아요',
      gems: 300, chips: 0, reward: { av: 'a17', fr: 'bf5', ti: 't5' }
    }
  ];

  /* 보스전 보상 칭호(1단계)는 카탈로그에 없으면 자동 추가된다 (meta-core) */
  CAT.TITLES.push({ id: 't14', name: '첫 관문', req: 'boss1' });

  /* ---------------- 쿠폰형 보너스 없음(기존 쿠폰은 app.js) ---------------- */

  CAT.KIND_LABEL = { av: '아바타', fr: '테두리', ti: '칭호', bd: '배경', em: '이모티콘' };
  CAT.KIND_IC = { av: '😀', fr: '⭕', ti: '🏷️', bd: '🖼️', em: '💬' };

  window.HMCat = CAT;
})();
