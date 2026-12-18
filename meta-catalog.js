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
  /* free · req(업적/보스/챕터 조건) · price(원) · gem(보석) · gacha(상자 한정) */
  CAT.AVATARS = [
    { id: 'a0', e: '♠', name: '새내기', free: true },
    { id: 'a1', e: '🐯', name: '호랑이', req: 'win1' },
    { id: 'a2', e: '🦊', name: '여우', req: 'hands10' },
    { id: 'a3', e: '😎', name: '쿨가이', price: 100000 },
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
    { id: 'a17', e: '🐲', name: '용', req: 'boss6' },
    /* v7 — 🎉 이벤트 챕터 완주 보상 (상점·상자에서는 나오지 않는다) */
    { id: 'a18', e: '🎉', name: '이벤트 마스터', ch: 5 },
    /* v7.2 — 🛠 관리자 전용 (관리자 코드로만 열린다 · 상점·상자·특가에 나오지 않는다) */
    { id: 'a20', e: '🛡️', name: '운영자', admin: true },
    { id: 'a21', e: '👑', name: 'GM', admin: true }
  ];

  /* ---------------- 프로필 테두리 ---------------- */
  CAT.FRAMES = [
    { id: 'f0', name: '기본', free: true },
    { id: 'f1', name: '청동', req: 'hands10' },
    { id: 'f2', name: '은빛', req: 'win5' },
    { id: 'f3', name: '황금', req: 'streak3' },
    { id: 'f4', name: '에메랄드', ch: 1 },
    { id: 'f5', name: '사파이어', price: 500000 },
    { id: 'f6', name: '샴페인 골드', price: 1000000 },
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
    { id: 'bf5', name: '무지개 보석 왕관', gacha: true, rarity: 'legend' },
    /* v7 — 이벤트 챕터 완주 보상 */
    { id: 'f11', name: '라운지 골드', ch: 5 },
    /* v7.2 — 🛠 관리자 전용 테두리 */
    { id: 'fa', name: '관리자', admin: true }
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
    { id: 'tp1', name: '하이롤러', price: 100000 },
    { id: 'tp2', name: '밤의 승부사', price: 600000 },
    { id: 'tp3', name: '카드의 신', price: 2000000 },
    { id: 'tg1', name: '보석 수집가', gem: 40 },
    { id: 'tg2', name: '샴페인 소사이어티', gem: 90 },
    { id: 'bt1', name: '행운아', gacha: true, rarity: 'common' },
    { id: 'bt2', name: '상자지기', gacha: true, rarity: 'common' },
    { id: 'bt3', name: '별을 뽑는 자', gacha: true, rarity: 'rare' },
    { id: 'bt4', name: '전설의 뽑기왕', gacha: true, rarity: 'legend' }
    /* v6 — 📅 7일 출석 완주 보상 (상점·상자에서는 나오지 않는다) */
    ,{ id: 'ta1', name: '라운지 출석왕', attend: true }
    /* v7.2 — 🛠 관리자 전용 칭호 */
    ,{ id: 'tad', name: '관리자', admin: true }
    ,{ id: 'tad2', name: '총괄 운영자', admin: true, shine: true }
    /* v7.3 — 🏅 업적 해금 전용 칭호 8종 (상점·칭호 상자에는 절대 나오지 않는다 · achOnly)
     *  req 는 meta-core 의 reqMet 조건과 연결된다. desc 는 해금 조건 안내(꾸미기·상점 잠금 표시) */
    ,{ id: 'tr1', name: '리버의 지배자', achOnly: true, req: 'river10', desc: '🌊 리버 카드로 역전승 10회' }
    ,{ id: 'tr2', name: '올인의 신', achOnly: true, req: 'allinGod', desc: '⚡ 올인 쇼다운 10회 이상 · 승률 80% 이상' }
    ,{ id: 'tr3', name: '블러프 마스터', achOnly: true, req: 'bluff20', desc: '🎭 원·투 페어 이하로 쇼다운 승리 20회' }
    ,{ id: 'tr4', name: '포커페이스', achOnly: true, req: 'fold10', desc: '🧊 쇼다운 없이(폴드로) 승리 10회' }
    ,{ id: 'tr5', name: '넛츠 헌터', achOnly: true, req: 'nuts15', desc: '🎯 넛츠(보드 기준 최강 패)로 승리 15회' }
    ,{ id: 'tr6', name: '칩 리더', achOnly: true, req: 'chiplead20', desc: '👑 테이블에서 가장 많은 칩으로 20핸드 시작' }
    ,{ id: 'tr7', name: '로열 플러시', achOnly: true, req: 'royal1', desc: '♠ 로열 스트레이트 플러시 완성' }
    ,{ id: 'tr8', name: '폴드의 미학', achOnly: true, req: 'tight', desc: '🧘 30핸드 이상 · 프리플랍/플랍 폴드율 55% 이상 (타이트 운영)' }
    /* v7.3 — 🏷️ 상점 판매 칭호 8종 (칭호 상자에서도 나온다) */
    ,{ id: 'ts1', name: '운명을 거스르는 자', price: 2000000, note: '역전의 손끝' }
    ,{ id: 'ts2', name: '패를 읽는 자', price: 200000, note: '상대의 손을 읽는 눈' }
    ,{ id: 'ts3', name: '피도 눈물도 없는', price: 700000, note: '테이블의 냉혈한' }
    ,{ id: 'ts4', name: '테이블의 포식자', price: 200000, note: '칩을 삼키는 자' }
    ,{ id: 'ts5', name: '무표정의 사신', price: 700000, note: '표정 없는 승부사' }
    ,{ id: 'ts6', name: '마지막 한 장의 기적', price: 700000, note: '리버의 기적을 부르는 자' }
    ,{ id: 'ts7', name: '심리전의 제왕', price: 200000, note: '베팅으로 사람을 흔든다' }
    ,{ id: 'ts8', name: '판을 뒤집는 자', price: 2000000, note: '한 판으로 모든 것을 바꾼다' }
    /* v7.3 — 🥚 칭호 상자 전용 이스터에그 6종 (상점 미판매 · 상자에서만) */
    ,{ id: 'te1', name: '오늘도 기부천사', egg: true, note: '오늘도 정성껏 기부했습니다' }
    ,{ id: 'te2', name: '손이 운다', egg: true, note: '패가 안 풀려 손이 저절로 운다' }
    ,{ id: 'te3', name: '쫄보의 정석', egg: true, note: '레이즈는 무서워요' }
    ,{ id: 'te4', name: '콜만 하는 사람', egg: true, note: '콜! 그다음도 콜!' }
    ,{ id: 'te5', name: '이번 판은 진짜다', egg: true, note: '이번엔 진짜 갑니다' }
    ,{ id: 'te6', name: '패는 좋았다', egg: true, note: '패는 좋았는데… 결과는…' }
  ];

  /* ---------------- 배경 테마 ---------------- */
  /* 홈 배경 · 프로필 카드 · 테이블 펠트에 함께 적용된다 */
  CAT.BACKDROPS = [
    { id: 'b0', name: '기본 펠트', free: true, note: '다크 에메랄드 라운지' },
    { id: 'bp1', name: '미드나잇 오로라', price: 100000, note: '심야의 초록빛 오로라' },
    { id: 'bp2', name: '샴페인 라운지', price: 240000, note: '금빛 조명이 흐르는 라운지' },
    { id: 'bp3', name: '네온 마카오', price: 500000, note: '마젠타·시안 네온 격자' },
    { id: 'bp4', name: '심해 에메랄드', price: 800000, note: '빛이 스며드는 깊은 바다' },
    { id: 'bp5', name: '우주 성운', price: 1300000, note: '별과 성운이 흐르는 우주' },
    { id: 'bp6', name: '황실의 전각', price: 2000000, note: '흑금 전각과 금빛 문양' },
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
    { id: 'eb3', e: '🃏', name: '조커', gacha: true, rarity: 'rare' },
    /* v7.x — 🖼️ 사진 이모티콘 20종 (쿠폰 해금 전용 · 오늘의 특가·상자 풀에는 나오지 않는다)
     *  · couponOnly: 상점 해금 쿠폰(UNLOCK_COUPONS[meme20])을 입력해야 구매 가능
     *  · coupon: 이모티콘 1종을 즉시 지급하는 고유 쿠폰 코드
     *  · 흰 글씨 9종 3,000,000원 또는 💎300 / 노란 글씨 11종 5,000,000원 또는 💎500 (v8.5.0 원·보석 둘 다 구매 가능) */
    { id: 'm01', e: '🖼️', name: '우마이', img: 'assets/emotes/m01.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-UMAI-73' },
    { id: 'm02', e: '🖼️', name: '묻고 더블로 가!', img: 'assets/emotes/m02.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-DOUBLE-48' },
    { id: 'm03', e: '🖼️', name: '나이쨔', img: 'assets/emotes/m03.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-NAICHA-64' },
    { id: 'm04', e: '🖼️', name: '고민되네', img: 'assets/emotes/m04.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-GOMIN-19' },
    { id: 'm05', e: '🖼️', name: '다이', img: 'assets/emotes/m05.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-DAI-52' },
    { id: 'm06', e: '🖼️', name: '우우~', img: 'assets/emotes/m06.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-UUU-37' },
    { id: 'm07', e: '🖼️', name: '안해', img: 'assets/emotes/m07.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-ANHAE-85' },
    { id: 'm08', e: '🖼️', name: '이거지', img: 'assets/emotes/m08.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-IGEOJI-41' },
    { id: 'm09', e: '🖼️', name: '콜', img: 'assets/emotes/m09.webp', price: 3000000, gem: 300, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-CALL-67' },
    { id: 'm10', e: '🖼️', name: '(불구경)', img: 'assets/emotes/m10.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-BUL-93' },
    { id: 'm11', e: '🖼️', name: '(화남)', img: 'assets/emotes/m11.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-HWANAM-58' },
    { id: 'm12', e: '🖼️', name: '(꿀잠)', img: 'assets/emotes/m12.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-KKULJAM-20' },
    { id: 'm13', e: '🖼️', name: '(멘붕)', img: 'assets/emotes/m13.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-MENBUNG-14' },
    { id: 'm14', e: '🖼️', name: '(동공지진)', img: 'assets/emotes/m14.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-DONGGONG-79' },
    { id: 'm15', e: '🖼️', name: '(기억삭제)', img: 'assets/emotes/m15.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-DELETE-31' },
    { id: 'm16', e: '🖼️', name: '(언짢)', img: 'assets/emotes/m16.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-UNJJAM-46' },
    { id: 'm17', e: '🖼️', name: '(두두등장)', img: 'assets/emotes/m17.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-DUDU-82' },
    { id: 'm18', e: '🖼️', name: '(표정관리)', img: 'assets/emotes/m18.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-POKJUNG-55' },
    { id: 'm19', e: '🖼️', name: '(의심)', img: 'assets/emotes/m19.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-UISIM-28' },
    { id: 'm20', e: '🖼️', name: '(쪼는 중)', img: 'assets/emotes/m20.webp', price: 5000000, gem: 500, couponOnly: true, unlockPack: 'meme20', coupon: 'MEME-JJOLE-70' }
  ];

  /* ---------------- 상점 해금 쿠폰 (v7.x) ----------------
     코드를 쿠폰함에 입력하면 meta.unlockedPacks[key] 에 영구 저장된다.
     photoPack(20종) 은 couponOnly 아이템이라 이 해금 전에는 살 수 없다. */
  CAT.UNLOCK_COUPONS = {
    'MEMESTICKER20': 'meme20'
  };
  CAT.UNLOCK_PACKS = {
    'meme20': { name: '사진 이모티콘 20종', n: 20 }
  };

  /* ---------------- 🛠 관리자 코드 쿠폰 (v7.2) ----------------
     쿠폰함에 이 코드를 넣으면 그 계정에 관리자 권한(meta.isAdmin)이 붙는다.
     · 코드는 평문 비교만 하고 화면 어디에도 표시하지 않는다
     · 관리자 권한은 계정 meta(Firestore holdem_users/{uid}.meta)로 함께 저장되어
       새로고침·다른 기기에서도 유지된다
     · 관리자 전용 꾸미기(🛡️ 운영자 · 관리자 테두리 · 관리자 칭호)가 함께 열린다 */
  CAT.ADMIN_COUPON = 'HOLDEM-GM-7QK3-9XT4';
  CAT.ADMIN_ITEMS = [
    { kind: 'av', id: 'a20' }, { kind: 'av', id: 'a21' },
    { kind: 'fr', id: 'fa' },
    { kind: 'ti', id: 'tad' }, { kind: 'ti', id: 'tad2' }
  ];

  /* ---------------- 🏷️ 칭호 상자 3종 (v7.3) ----------------
     · 일반/희귀/고급 — 등급표(tier) 가중치로 칭호를 뽑는다
     · 이스터에그(egg) 칭호는 세 상자 모두에 낮은 확률로 들어 있고, 당첨되면 전용 연출이 뜬다
     · achOnly(업적 해금) 칭호는 어떤 상자에도 넣지 않는다 (CAT.TITLE_BOXES 에 등장하지 않음)
     · v7.4.1 (2026-12-17) 가격 조정 — 일반 50,000 · 희귀 100,000 · 고급 500,000칩 → v8 원화 ×2: 100,000 · 200,000 · 1,000,000원 */
  CAT.TITLE_BOXES = [
    {
      id: 'tb1', name: '일반 칭호상자', ic: '🏷️', price: 100000, tone: 'common',
      note: '기본·20만원 칭호 위주 · 이스터에그 아주 낮음',
      weights: { free: 30, low: 52, mid: 15, high: 2, egg: 1 },
      refund: { free: 5, low: 15, mid: 40, high: 120, egg: 200 },
      table: '기본 칭호 30% · 20만원 칭호 52% · 70만원 칭호 15% · 200만원 칭호 2% · 🥚 이스터에그 1%'
    },
    {
      id: 'tb2', name: '희귀 칭호상자', ic: '🎖️', price: 200000, tone: 'advanced',
      note: '기본~200만원 (200만원은 극히 낮음) · 이스터에그 낮음',
      weights: { free: 12, low: 48, mid: 33, high: 4, egg: 3 },
      refund: { free: 8, low: 25, mid: 60, high: 180, egg: 260 },
      table: '기본 칭호 12% · 20만원 칭호 48% · 70만원 칭호 33% · 200만원 칭호 4% · 🥚 이스터에그 3%'
    },
    {
      id: 'tb3', name: '고급 칭호상자', ic: '👑', price: 1000000, tone: 'legend',
      note: '70만원 ~ 200만원 · 이스터에그 조금 높음',
      weights: { free: 0, low: 0, mid: 55, high: 39, egg: 6 },
      refund: { free: 0, low: 0, mid: 90, high: 260, egg: 320 },
      table: '70만원 칭호 55% · 200만원 칭호 39% · 🥚 이스터에그 6%'
    }
  ];

  /* ---------------- 상자 ---------------- */
  /* 확률표는 등급별 가중치(0~100). 같은 등급 안에서 아이템은 균등 추첨. */
  CAT.BOXES = [
    {
      id: 'box1', name: '일반 상자', ic: '🎁', price: 100000, tone: 'common',
      note: '가볍게 한 번 · 일반 등급 위주',
      odds: { common: 62, advanced: 25, rare: 9, legend: 4 },
      gemChance: 18, gemAmount: [10, 40], chipBack: [0.15, 0.6]
    },
    {
      id: 'box2', name: '고급 상자', ic: '🎀', price: 500000, tone: 'advanced',
      note: '고급 이상 확률 2배 · 5연차는 고급 1개 보장',
      odds: { common: 34, advanced: 44, rare: 17, legend: 5 },
      gemChance: 32, gemAmount: [25, 90], chipBack: [0.25, 0.9]
    },
    {
      id: 'box3', name: '전설 상자', ic: '👑', price: 2000000, tone: 'legend',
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
      gems: 30, chips: 100000, reward: { fr: 'f4', ti: 't8', av: 'a7' },
      list: [
        { id: 'p1', ic: '🃏', name: '첫 핸드', desc: '핸드를 1번 플레이', stat: 'hands', goal: 1, gems: 4, chips: 10000 },
        { id: 'p10', ic: '🎴', name: '테이블 적응', desc: '핸드를 10번 플레이', stat: 'hands', goal: 10, gems: 6, chips: 10000 },
        { id: 'p50', ic: '🕰️', name: '라운지 단골', desc: '핸드를 50번 플레이', stat: 'hands', goal: 50, gems: 12, chips: 40000 },
        { id: 'w1', ic: '🏅', name: '첫 승리', desc: '핸드에서 1번 이기기', stat: 'wins', goal: 1, gems: 6, chips: 6000 },
        { id: 'w5', ic: '🎖️', name: '다섯 번의 승리', desc: '핸드에서 5번 이기기', stat: 'wins', goal: 5, gems: 9, chips: 20000 },
        { id: 'sd1', ic: '🔍', name: '쇼다운 승', desc: '쇼다운까지 가서 이기기', stat: 'sdWins', goal: 1, gems: 8, chips: 10000 }
      ]
    },
    {
      n: 2, name: '승부사', tone: 'c2', ic: '🔥',
      note: '연승과 올인, 큰 팟에 도전해 보세요',
      gems: 50, chips: 300000, reward: { fr: 'f6', ti: 't9' },
      list: [
        { id: 's3', ic: '📈', name: '3연승', desc: '3판 연속 우승', stat: 'bestStreak', goal: 3, gems: 9, chips: 30000 },
        { id: 's5', ic: '🚀', name: '5연승', desc: '5판 연속 우승', stat: 'bestStreak', goal: 5, gems: 15, chips: 80000 },
        { id: 'ai1', ic: '💥', name: '올인 승리', desc: '올인으로 1번 이기기', stat: 'allinWins', goal: 1, gems: 9, chips: 30000 },
        { id: 'ai5', ic: '⚡', name: '올인 5승', desc: '올인으로 5번 이기기', stat: 'allinWins', goal: 5, gems: 20, chips: 120000 },
        { id: 'big1', ic: '💰', name: '큰손', desc: '한 판에 100,000원 이상 먹기', stat: 'maxWin', goal: 100000, gems: 15, chips: 60000 },
        { id: 'fold5', ic: '🃏', name: '블러프의 기술', desc: '상대를 폴드시켜 5번 이기기', stat: 'foldWins', goal: 5, gems: 9, chips: 40000 }
      ]
    },
    {
      n: 3, name: '족보 장인', tone: 'c3', ic: '♠',
      note: '홀덤의 10개 족보를 하나씩 완성해 보세요',
      gems: 90, chips: 800000, reward: { fr: 'f7', ti: 't3' },
      list: [
        { id: 'pair', ic: '🂢', name: '원 페어', desc: '원 페어로 3번 이기기', stat: 'cat1', goal: 3, gems: 6, chips: 30000 },
        { id: 'twopair', ic: '🂣', name: '투 페어', desc: '투 페어로 3번 이기기', stat: 'cat2', goal: 3, gems: 8, chips: 40000 },
        { id: 'trips', ic: '🂤', name: '트리플', desc: '트리플로 2번 이기기', stat: 'cat3', goal: 2, gems: 9, chips: 60000 },
        { id: 'straight', ic: '🂥', name: '스트레이트', desc: '스트레이트로 2번 이기기', stat: 'cat4', goal: 2, gems: 12, chips: 80000 },
        { id: 'flush', ic: '🂦', name: '플러시', desc: '플러시로 2번 이기기', stat: 'cat5', goal: 2, gems: 14, chips: 100000 },
        { id: 'fullhouse', ic: '🂧', name: '풀 하우스', desc: '풀 하우스로 1번 이기기', stat: 'cat6', goal: 1, gems: 16, chips: 120000 },
        { id: 'quads', ic: '🂨', name: '포카드', desc: '포카드로 1번 이기기', stat: 'cat7', goal: 1, gems: 21, chips: 160000 },
        { id: 'royal', ic: '👑', name: '로열 플러시', desc: '로열 스트레이트 플러시로 이기기', stat: 'cat9', goal: 1, gems: 30, chips: 300000 }
      ]
    },
    {
      n: 4, name: '보스 · 전설', tone: 'c4', ic: '🦈',
      note: '보스를 꺾고 라운지의 전설이 되어 보세요',
      gems: 225, chips: 2000000, reward: { fr: 'f9', av: 'a10', ti: 't5' },
      list: [
        { id: 'b1', ic: '🎯', name: '첫 관문', desc: '1:1 보스전 1단계 클리어', stat: 'bossWins', goal: 1, gems: 12, chips: 40000 },
        { id: 'b3', ic: '🛡️', name: '보스 헌터', desc: '보스 3단계 클리어', stat: 'bossMax', goal: 3, gems: 24, chips: 200000 },
        { id: 'b6', ic: '🏆', name: '전설 격파', desc: '보스 6단계 클리어', stat: 'bossMax', goal: 6, gems: 60, chips: 800000 },
        { id: 'box10', ic: '🎁', name: '상자 수집가', desc: '상자를 10번 열기', stat: 'boxes', goal: 10, gems: 20, chips: 120000 },
        { id: 'friend3', ic: '👥', name: '라운지 친구', desc: '친구 3명 등록', stat: 'friends', goal: 3, gems: 12, chips: 60000 },
        { id: 'rich1m', ic: '💎', name: '백만장자', desc: '총 자산 2,000,000원 달성', stat: 'assets', goal: 2000000, gems: 40, chips: 0 }
      ]
    },
    {
      n: 5, name: '라운지 이벤트', tone: 'c5', ic: '🎉',
      note: '오늘의 이벤트 · 족보 퀴즈 · 럭키 카드에 참여해 보세요',
      gems: 150, chips: 1600000, reward: { fr: 'f11', ti: 't15', av: 'a18' },
      list: [
        { id: 'ev1', ic: '🎉', name: '첫 이벤트 보상', desc: '오늘의 이벤트 보상을 1번 받기', stat: 'evClaims', goal: 1, gems: 8, chips: 40000 },
        { id: 'ev10', ic: '🎪', name: '이벤트 단골', desc: '이벤트 보상을 10번 받기', stat: 'evClaims', goal: 10, gems: 24, chips: 160000 },
        { id: 'q10', ic: '🎓', name: '족보 우등생', desc: '족보 퀴즈에서 10문제 맞히기', stat: 'quizRight', goal: 10, gems: 9, chips: 30000 },
        { id: 'q50', ic: '📚', name: '족보 박사', desc: '족보 퀴즈에서 50문제 맞히기', stat: 'quizRight', goal: 50, gems: 28, chips: 240000 },
        { id: 'lk7', ic: '🎴', name: '럭키 카드', desc: '럭키 카드를 7번 뽑기', stat: 'luckyPicks', goal: 7, gems: 12, chips: 60000 },
        { id: 'rv1', ic: '🌊', name: '리버 대역전', desc: '리버에서 뒤집어 1번 이기기', stat: 'riverWins', goal: 1, gems: 9, chips: 50000 },
        { id: 'rv10', ic: '🌊', name: '역전의 명수', desc: '리버 역전승 10번', stat: 'riverWins', goal: 10, gems: 24, chips: 200000 },
        { id: 'bl1', ic: '🎭', name: '블러프의 순간', desc: '원 페어 이하로 쇼다운 승리 1번', stat: 'bluffWins', goal: 1, gems: 8, chips: 40000 },
        { id: 'bl10', ic: '🃏', name: '거쉬운 얼굴', desc: '블러프 승리 10번', stat: 'bluffWins', goal: 10, gems: 24, chips: 180000 },
        { id: 'bp5', ic: '💰', name: '빅 팟 사냥', desc: '50,000원 이상 팟을 5번 쟁탈', stat: 'bigPots', goal: 5, gems: 15, chips: 120000 },
        { id: 'pp3', ic: '🃏', name: '포켓 페어', desc: '포켓 페어로 3번 이기기', stat: 'pocketWins', goal: 3, gems: 9, chips: 60000 },
        { id: 'tag1', ic: '🏷️', name: '나의 성향', desc: '20핸드를 채우고 플레이 성향 얻기', stat: 'tagged', goal: 1, gems: 8, chips: 40000 },
        { id: 'fold20', ic: '🧊', name: '냉정한 폴드', desc: '폴드로 침치기 20번', stat: 'folds', goal: 20, gems: 9, chips: 50000 },
        { id: 'st10', ic: '🔥', name: '10연승', desc: '10판 연속 우승', stat: 'bestStreak', goal: 10, gems: 40, chips: 600000 }
      ]
    },
    {
      n: 6, name: '상경', tone: 'c6', ic: '🚉',
      note: '보스전 챕터2 「상경 일지」 — 부산에서 서울까지 여섯 도시의 보스를 쓰러뜨리는 여정',
      gems: 120, chips: 1500000, reward: { ti: 't17' },
      list: [
        { id: 'ch2_busan', ic: '🌉', name: '부산 상륙', desc: '보스전 챕터2 — 부산 항구도시 갈매기를 파산시킵니다', stat: 'ch2_busan', goal: 1, chips: 400000, gems: 25 },
        { id: 'ch2_daegu', ic: '⚾', name: '대구 돌파', desc: '보스전 챕터2 — 대구 푸른피 에이스를 파산시킵니다', stat: 'ch2_daegu', goal: 1, chips: 450000, gems: 28 },
        { id: 'ch2_daejeon', ic: '🥐', name: '대전 제압', desc: '보스전 챕터2 — 대전 튀김소보로 대마왕을 파산시킵니다', stat: 'ch2_daejeon', goal: 1, chips: 550000, gems: 32 },
        { id: 'ch2_cheonan', ic: '🌰', name: '천안 분신 격파', desc: '보스전 챕터2 — 천안 호두 브라더스 형제를 모두 파산시킵니다', stat: 'ch2_cheonan', goal: 1, chips: 700000, gems: 40 },
        { id: 'ch2_suwon', ic: '🏯', name: '수원 성문 통과', desc: '보스전 챕터2 — 수원 왕갈비 뱀파이어를 파산시킵니다', stat: 'ch2_suwon', goal: 1, chips: 900000, gems: 50 },
        { id: 'ch2_seoul', ic: '👑', name: '서울 정복', desc: '보스전 챕터2 — 서울 장회장(하우스 주인)을 파산시킵니다', stat: 'ch2_seoul', goal: 1, chips: 1500000, gems: 80 },
        { id: 'ch2_tremble', ic: '🫨', name: '흔들려도 승리', desc: '손떨림이 걸린 판에서 승리합니다', stat: 'ch2_tremble', goal: 1, chips: 350000, gems: 20 },
        { id: 'ch2_memory', ic: '🧠', name: '기억 밖의 승리', desc: '기억상실 상태에서 한 판을 이깁니다', stat: 'ch2_memory', goal: 1, chips: 500000, gems: 30 },
        { id: 'ch2_dark', ic: '🌑', name: '어둠 속 승리', desc: '깜깜이(프리플랍 홀카드 1장 가림) 판에서 승리합니다', stat: 'ch2_dark', goal: 1, chips: 450000, gems: 25 },
        { id: 'ch2_dizzy', ic: '🌀', name: '어지러운 승리', desc: '어지러움이 발동한 판에서 승리합니다', stat: 'ch2_dizzy', goal: 1, chips: 600000, gems: 35 },
        { id: 'ch2_silence', ic: '🤫', name: '침묵을 뚫고', desc: '분노 침묵이 걸린 판에서 승리합니다 (폴드 금지 · 보스 올인 금지)', stat: 'ch2_silence', goal: 1, chips: 650000, gems: 35 },
        { id: 'ch2_flip', ic: '🃏', name: '엎은 판도 다시', desc: '판 엎기로 한 판을 무효로 당하고도 그 대결에서 끝내 보스를 파산시킵니다', stat: 'ch2_flip', goal: 1, chips: 650000, gems: 40 },
        { id: 'ch2_bleed', ic: '🩸', name: '피를 흘려도', desc: '출혈 · 흡혈이 걸린 판에서 승리합니다', stat: 'ch2_bleed', goal: 1, chips: 500000, gems: 30 },
        { id: 'ch2_nocharm', ic: '🚫', name: '맨몸 상경', desc: '부적을 하나도 챙기지 않고 도시 보스를 클리어합니다', stat: 'ch2_nocharm', goal: 1, chips: 700000, gems: 45 },
        { id: 'ch2_charms', ic: '🧿', name: '부적의 지혜', desc: '정화 부적과 예지 부적을 모두 챙겨 도시 보스를 클리어합니다', stat: 'ch2_charms', goal: 1, chips: 450000, gems: 25 },
        { id: 'ch2_phase2', ic: '🔥', name: '장회장의 진심', desc: '서울 장회장 2페이즈(자금 30% 이하)에 돌입한 뒤 그를 파산시킵니다', stat: 'ch2_phase2', goal: 1, chips: 1000000, gems: 60 }
      ]
    }
  ];

  /* ---------------- 📜 누적 업적 (12계열 · v8.3.0) ----------------
     섯다 v2.21.0 의 「누적 업적」 탭을 홀덤 통계로 다시 설계한 것.
     · 한 계열이 단계(stages)를 이어 가고, 지금 단계를 받으면 바로 다음 단계 목표가 열린다.
     · 누적 값은 이미 쌓여 있는 전적(meta-core 의 achVal)에서 읽으므로 예전 계정도 그대로 소급된다.
     · stat 은 achVal 이 아는 키, g 는 그 단계 목표, chips(원) · gems(보석) 는 그 단계 보상. */
  CAT.CHAIN_TAB = 7;   /* v8.6.0 — Chapter 6 「상경」이 생겨 누적(체인) 탭은 7번으로 밀린다 */
  CAT.CHAINS = [
    {
      id: 'clPlay', ic: '🎴', name: '총 플레이', desc: '모든 모드 합쳐 누적 판 수', unit: '판', stat: 'hands',
      stages: [
        { g: 10, chips: 15000, gems: 2 },
        { g: 50, chips: 40000, gems: 4 },
        { g: 200, chips: 100000, gems: 6 },
        { g: 600, chips: 220000, gems: 9 },
        { g: 1500, chips: 480000, gems: 15 },
        { g: 3000, chips: 900000, gems: 24 }
      ]
    },
    {
      id: 'clWin', ic: '🏆', name: '총 승리', desc: '누적 우승 횟수', unit: '승', stat: 'wins',
      stages: [
        { g: 5, chips: 20000, gems: 2 },
        { g: 30, chips: 50000, gems: 4 },
        { g: 100, chips: 120000, gems: 6 },
        { g: 300, chips: 260000, gems: 9 },
        { g: 700, chips: 560000, gems: 15 }
      ]
    },
    {
      id: 'clBigWin', ic: '💰', name: '한 판 최고 획득', desc: '한 판에서 가장 많이 딴 금액', unit: '원', stat: 'maxWin',
      stages: [
        { g: 20000, chips: 25000, gems: 3 },
        { g: 100000, chips: 65000, gems: 5 },
        { g: 500000, chips: 160000, gems: 8 },
        { g: 2000000, chips: 350000, gems: 12 },
        { g: 8000000, chips: 750000, gems: 18 }
      ]
    },
    {
      id: 'clSd', ic: '🔍', name: '쇼다운 승', desc: '끝까지 까보고 이긴 횟수', unit: '승', stat: 'sdWins',
      stages: [
        { g: 3, chips: 20000, gems: 2 },
        { g: 20, chips: 50000, gems: 4 },
        { g: 60, chips: 120000, gems: 6 },
        { g: 150, chips: 260000, gems: 9 },
        { g: 300, chips: 560000, gems: 15 }
      ]
    },
    {
      id: 'clAllin', ic: '⚡', name: '올인 승리', desc: '올인한 판에서 이긴 횟수', unit: '회', stat: 'allinWins',
      stages: [
        { g: 2, chips: 20000, gems: 2 },
        { g: 10, chips: 50000, gems: 4 },
        { g: 40, chips: 120000, gems: 6 },
        { g: 100, chips: 260000, gems: 9 },
        { g: 200, chips: 560000, gems: 15 }
      ]
    },
    {
      id: 'clStreak', ic: '🔥', name: '최고 연승', desc: '한 번에 이어 간 최다 연승', unit: '연승', stat: 'bestStreak',
      stages: [
        { g: 3, chips: 20000, gems: 2 },
        { g: 5, chips: 50000, gems: 4 },
        { g: 8, chips: 120000, gems: 6 },
        { g: 12, chips: 260000, gems: 9 },
        { g: 20, chips: 560000, gems: 15 }
      ]
    },
    {
      id: 'clPremium', ic: '♠', name: '프리미엄 족보', desc: '스트레이트 · 플러시 · 풀 하우스 이상으로 이긴 판', unit: '승', stat: 'cat4plus',
      stages: [
        { g: 2, chips: 25000, gems: 3 },
        { g: 10, chips: 65000, gems: 5 },
        { g: 30, chips: 160000, gems: 8 },
        { g: 80, chips: 350000, gems: 12 },
        { g: 200, chips: 750000, gems: 18 }
      ]
    },
    {
      id: 'clHouse', ic: '🏠', name: '풀 하우스 이상', desc: '풀 하우스 · 포카드 · 스트레이트 플러시로 이긴 판', unit: '승', stat: 'cat6plus',
      stages: [
        { g: 1, chips: 25000, gems: 3 },
        { g: 5, chips: 65000, gems: 5 },
        { g: 15, chips: 160000, gems: 8 },
        { g: 40, chips: 350000, gems: 12 },
        { g: 100, chips: 750000, gems: 18 }
      ]
    },
    {
      id: 'clRoyal', ic: '👑', name: '포카드 · 로열', desc: '포카드 · 스트레이트 플러시 · 로열 플러시로 이긴 판', unit: '승', stat: 'cat7plus',
      stages: [
        { g: 1, chips: 25000, gems: 3 },
        { g: 3, chips: 65000, gems: 5 },
        { g: 8, chips: 160000, gems: 8 },
        { g: 20, chips: 350000, gems: 12 },
        { g: 50, chips: 750000, gems: 18 }
      ]
    },
    {
      id: 'clBoss', ic: '🦈', name: '보스 격파', desc: '1:1 보스전에서 이긴 횟수', unit: '승', stat: 'bossWins',
      stages: [
        { g: 1, chips: 25000, gems: 3 },
        { g: 5, chips: 65000, gems: 5 },
        { g: 15, chips: 160000, gems: 8 },
        { g: 40, chips: 350000, gems: 12 },
        { g: 100, chips: 750000, gems: 18 }
      ]
    },
    {
      id: 'clBox', ic: '🎁', name: '상자 개봉', desc: '상자를 연 누적 횟수', unit: '회', stat: 'boxes',
      stages: [
        { g: 3, chips: 15000, gems: 2 },
        { g: 15, chips: 40000, gems: 4 },
        { g: 50, chips: 100000, gems: 6 },
        { g: 150, chips: 220000, gems: 9 },
        { g: 400, chips: 480000, gems: 15 }
      ]
    },
    {
      id: 'clAttend', ic: '📅', name: '누적 출석', desc: '7일 출석표에서 채운 날 수', unit: '일', stat: 'attend',
      stages: [
        { g: 1, chips: 15000, gems: 2 },
        { g: 3, chips: 40000, gems: 4 },
        { g: 7, chips: 100000, gems: 6 },
        { g: 15, chips: 220000, gems: 9 },
        { g: 30, chips: 480000, gems: 15 }
      ]
    },
    /* v8.4.0 — 🛒 상점 소비 (섯다 v2.25.0 「누적 상점 소비」 방식)
       상점에서 아이템을 사고 상자를 연 금액만 쌓인다(보스 입장료·통장 입출금은 빠진다).
       마지막 단계에서 칭호 「소비의 제왕」이 열린다. 예전에 산 것은 기준가 합계로 소급된다. */
    {
      id: 'clSpend', ic: '🛒', name: '상점 소비', desc: '상점·상자에서 쓴 누적 금액', unit: '원', stat: 'shopSpent',
      stages: [
        { g: 100000, chips: 25000, gems: 3 },
        { g: 500000, chips: 65000, gems: 5 },
        { g: 3000000, chips: 160000, gems: 8 },
        { g: 10000000, chips: 350000, gems: 12 },
        { g: 30000000, chips: 750000, gems: 18, ti: 't16' }
      ]
    }
  ];

  /* ---------------- 1:1 보스전 ---------------- */
  /* entry: 입장료(원) · sb/bb: 블라인드(원, 만원 단위) · style: 엔진 AI 성향 */
  CAT.BOSSES = [
    {
      lv: 1, name: '루키', ic: '🎯', tone: 'b1', entry: 100000, sb: 10000, bb: 20000,
      style: { key: 'rookie', label: '공격적', aggr: 0.72, bluff: 0.16, tight: 0.0, callThresh: -0.04 },
      tag: '첫 테이블의 루키', note: '무턱대고 베팅하는 편 — 좋은 패에 콜하면 이겨요',
      gems: 25, chips: 40000, reward: { ti: 't14', fr: '' }
    },
    {
      lv: 2, name: '그라인더', ic: '🧊', tone: 'b2', entry: 300000, sb: 10000, bb: 20000,
      style: { key: 'grinder', label: '신중', aggr: 0.34, bluff: 0.06, tight: 0.12, callThresh: 0.06 },
      tag: '지치지 않는 신중파', note: '아무 패로도 들어오지 않아요 — 블러프로 흔들어 보세요',
      gems: 40, chips: 120000, reward: { av: 'a9', ti: '' }
    },
    {
      lv: 3, name: '블러퍼', ic: '🎭', tone: 'b3', entry: 600000, sb: 20000, bb: 40000,
      style: { key: 'bluffer', label: '블러프', aggr: 0.68, bluff: 0.32, tight: 0.06, callThresh: -0.02 },
      tag: '얼굴에 거짓말을 쓰는 자', note: '큰 베팅의 절반은 블러프 — 쉽게 접지 마세요',
      gems: 70, chips: 360000, reward: { fr: 'f7', ti: '' }
    },
    {
      lv: 4, name: '카르텔', ic: '🕴️', tone: 'b4', entry: 1000000, sb: 50000, bb: 100000,
      style: { key: 'cartel', label: '계산', aggr: 0.52, bluff: 0.12, tight: 0.08, callThresh: 0.03 },
      tag: '확률로 사람을 이기는 자', note: '배당과 승률을 정확히 계산해요 — 팟 오즈를 지키세요',
      gems: 110, chips: 1000000, reward: { av: 'a8', ti: '' }
    },
    {
      lv: 5, name: '하이롤러', ic: '🥂', tone: 'b5', entry: 2000000, sb: 100000, bb: 200000,
      style: { key: 'highroller', label: '압박', aggr: 0.82, bluff: 0.26, tight: 0.05, callThresh: -0.08 },
      tag: '칩을 두려워하지 않는 자', note: '계속 압박해 옵니다 — 강한 패를 기다렸다 받아치세요',
      gems: 180, chips: 3000000, reward: { fr: 'f10', ti: '' }
    },
    {
      lv: 6, name: '전설의 샤크', ic: '🦈', tone: 'b6', entry: 5000000, sb: 200000, bb: 400000,
      style: { key: 'shark', label: '냉혹', aggr: 0.7, bluff: 0.22, tight: 0.1, callThresh: 0.0 },
      tag: '라운지의 마지막 문지기', note: '성향을 바꿔 가며 덤벼요 — 한 번의 실수도 놓치지 않아요',
      gems: 300, chips: 8000000, reward: { av: 'a17', fr: 'bf5', ti: 't5' }
    }
  ];

  /* ---------------- 🚉 보스전 챕터2 「상경 일지」 (v8.6.0 · 섯다 v2.26.0 반영) ----------------
     · 챕터1(1:1 보스전) 1~6단계를 모두 클리어하면 열린다 (부산 → 대구 → 대전 → 천안 → 수원 → 서울)
     · 홀덤에 맞게 다시 설계한 기믹 9종 — 분신은 3인 테이블(호·두), 어지러움은 패 분석의 승률·추천을 흔든다
     · 입장료 · 보스 자금 배율 · 기믹 확률 · 부적 가격은 이 한 곳에서 조절한다
     · 카드 분배는 기존 엔진 셔플 그대로 100% 공정 — 기믹은 정보·조작·자금만 방해한다 */
  CAT.BOSS2 = {
    maxCharms: 2,
    charms: {
      purify: { id: 'purify', name: '정화 부적', icon: '🧿', price: 60, desc: '판에 걸린 기믹 1개를 해제합니다 (판 엎기 · 분신은 해제 불가)' },
      foresight: { id: 'foresight', name: '예지 부적', icon: '🔮', price: 40, desc: '이번 대결 동안 다음 판에 걸릴 기믹을 미리 보여 줍니다' }
    },
    gimmicks: {
      tremble: { id: 'tremble', name: '손떨림', icon: '🫨', chance: 0.50, desc: '이번 판 베팅 버튼(폴드 · 체크/콜 · 레이즈) 위치가 무작위로 섞입니다' },
      amnesia: { id: 'amnesia', name: '기억상실', icon: '🧠', chance: 0.25, showMs: 3000, desc: '내 홀카드를 3초간 보여준 뒤 뒷면으로 뒤집습니다 — 다시 볼 수 없습니다' },
      dark: { id: 'dark', name: '깜깜이', icon: '🌑', chance: 0.20, desc: '프리플랍 동안 내 홀카드 1장을 뒷면으로 표시합니다' },
      bleed: { id: 'bleed', name: '출혈', icon: '🩸', chance: 0.70, rate: 0.02, desc: '판이 끝날 때마다 내 테이블 칩의 2%가 차감됩니다' },
      drain: { id: 'drain', name: '흡혈', icon: '🧛', chance: 0.50, rate: 0.20, desc: '보스가 판을 이기면 판돈의 20%를 보스 자금에 추가로 회복합니다' },
      dizzy: { id: 'dizzy', name: '어지러움', icon: '🌀', chance: 0.10, desc: '패 분석의 승률 · 추천이 무작위로 흔들려 믿을 수 없게 됩니다' },
      flip: { id: 'flip', name: '판 엎기', icon: '🃏', once: 1, potRatio: 0.30, desc: '보스가 지기 직전 판을 무효로 뒤엎습니다 — 대결당 1회' },
      twin: { id: 'twin', name: '분신', icon: '👥', desc: '두 형제(호 · 두)와 3인 테이블 — 둘 다 파산시켜야 클리어' },
      silence: { id: 'silence', name: '분노 침묵', icon: '🤫', chance: 0.20, desc: '폴드 버튼 비활성화 · 보스는 올인 불가 (카드를 받기 전에 미리 알림)' }
    },
    seoul: { pool: ['tremble', 'amnesia', 'dark', 'bleed', 'drain'], pick: 2, phase2: 0.30 },
    bosses: [
      {
        id: 'busan', city: '부산', cityTag: '항구도시 갈매기', name: '항구도시 갈매기', face: '🕊️',
        fee: 1000000, mult: 2, sb: 50000, bb: 100000,
        style: { key: 'ch2_busan', label: '노련', aggr: 0.58, bluff: 0.18, tight: 0.03, callThresh: 0.0 },
        gimmicks: ['tremble'],
        intro: '어이, 선착장에 발 들였으면 배가 출렁일 때 네 손도 같이 출렁인다는 걸 알아 둬라.',
        defeat: '큭… 파도에 밀려난 건 이번이 처음이군. 대구 녀석은 발이 빠르니 단단히 잡아라.',
        clear: { chips: 1500000, gems: 30 }
      },
      {
        id: 'daegu', city: '대구', cityTag: '푸른피 에이스', name: '푸른피 에이스', face: '⚾',
        fee: 1000000, mult: 2, sb: 50000, bb: 100000,
        style: { key: 'ch2_daegu', label: '정밀', aggr: 0.48, bluff: 0.10, tight: 0.06, callThresh: 0.04 },
        gimmicks: ['amnesia'],
        intro: '…자욱… 내 공을 받아 본 순간부터, 넌 네 패가 뭔지 기억하지 못할 거다.',
        defeat: '…구자욱을 보내고도… 결국 내 공도 무너지는군. 대전의 빵집 주인은 나보다 독하다.',
        clear: { chips: 1500000, gems: 30 }
      },
      {
        id: 'daejeon', city: '대전', cityTag: '튀김소보로 대마왕', name: '튀김소보로 대마왕', face: '🥐',
        fee: 1500000, mult: 2, sb: 100000, bb: 200000,
        style: { key: 'ch2_daejeon', label: '블러프', aggr: 0.68, bluff: 0.30, tight: 0.05, callThresh: -0.02 },
        gimmicks: ['flip', 'dark'],
        intro: '어서 오세요~ 갓 구운 튀김소보로 하나… 밀가루 좀 날려도 놀라지 마세요.',
        defeat: '아이고~ 이 반죽은 덜 부풀었네요… 다음은 천안, 호두 형제가 기다릴 거예요.',
        flipLine: '이 판은 덜 익었어. 다시 굽는다!',
        clear: { chips: 2200000, gems: 40 }
      },
      {
        id: 'cheonan', city: '천안', cityTag: '호두 브라더스', name: '호두 브라더스', face: '🌰',
        fee: 2000000, mult: 2.5, sb: 200000, bb: 400000,
        style: { key: 'ch2_cheonan', label: '계산', aggr: 0.52, bluff: 0.08, tight: 0.06, callThresh: 0.03 },
        gimmicks: ['twin', 'silence'],
        twins: [
          { key: 'ho', name: '호', face: '🌰', style: { key: 'ch2_ho', label: '냉정', aggr: 0.50, bluff: 0.08, tight: 0.06, callThresh: 0.03 } },
          { key: 'du', name: '두', face: '🌰', style: { key: 'ch2_du', label: '다혈질', aggr: 0.82, bluff: 0.22, tight: 0.02, callThresh: -0.06 } }
        ],
        intro: '…호두 한 알을 반으로 쪼개면 우리 둘이다. 어느 쪽이 남아도 껍질에 손을 베이지 마라.',
        defeat: '…두… 형아…',
        rage: { ho: '…두를 건드렸군', du: '형아!! 가만 안 둬!' },
        clear: { chips: 3000000, gems: 50 }
      },
      {
        id: 'suwon', city: '수원', cityTag: '왕갈비 뱀파이어', name: '왕갈비 뱀파이어', face: '🧛',
        fee: 3000000, mult: 2.5, sb: 300000, bb: 600000,
        style: { key: 'ch2_suwon', label: '압박', aggr: 0.78, bluff: 0.20, tight: 0.04, callThresh: -0.05 },
        gimmicks: ['bleed', 'drain'],
        intro: '성문 앞을 지나려면 통행세는 피로 내야지… 네 칩에서 한 방울씩 빨아 가겠다.',
        defeat: '붉은 달이… 지네. 성문이 그대를 통과시키는군. 서울의 장회장은 나와 급이 다르다.',
        bleedLine: '갈비 뜯기듯 빠져나가는구나!',
        drainLine: '피가 냉큼 빨려 들어오는군!',
        clear: { chips: 4500000, gems: 65 }
      },
      {
        id: 'seoul', city: '서울', cityTag: '장회장 (하우스 주인)', name: '장회장', face: '👑',
        fee: 5000000, mult: 3, sb: 500000, bb: 1000000,
        style: { key: 'ch2_seoul', label: '냉혹', aggr: 0.62, bluff: 0.15, tight: 0.10, callThresh: 0.01 },
        gimmicks: ['flip'],
        intro: '천만 인구의 도시에서 천만 원을 쥐고 앉았다. 내 테이블에 올랐으면 끝까지 버텨 보시지.',
        defeat: '…내 펜트하우스 아래 한강이 이처럼 차갑게 내려다보이는군. 서울의 밤은 이제 네 것이다.',
        phase2Line: '…재미있군. 이제 진짜를 보여 주지.',
        clear: { chips: 10000000, gems: 120 }
      }
    ]
  };

  /* 보스전 보상 칭호(1단계)는 카탈로그에 없으면 자동 추가된다 (meta-core) */
  CAT.TITLES.push({ id: 't14', name: '첫 관문', req: 'boss1' });
  /* v8.4.0 — 🛒 누적 상점 소비 마지막 단계 보상 칭호 (업적으로만 열린다 · 상점·상자에 나오지 않음) */
  CAT.TITLES.push({ id: 't16', name: '소비의 제왕', achOnly: true, desc: '🛒 상점·상자 누적 소비 3,000만원' });
  /* v7 — 이벤트 챕터 완주 보상 칭호 */
  CAT.TITLES.push({ id: 't15', name: '라운지 마스터', ch: 5 });
  /* v8.6.0 — 🚉 보스전 챕터2 「상경 일지」 칭호 (챕터6 올클리어 · 서울 클리어) */
  CAT.TITLES.push({ id: 't17', name: '상경의 지배자', ch: 6 });
  CAT.TITLES.push({ id: 't18', name: '서울의 주인', req: 'ch2_seoul' });

  /* ---------------- 쿠폰형 보너스 없음(기존 쿠폰은 app.js) ---------------- */

  /* ---------------- 🎉 라운지 이벤트 (v7) ----------------
     · 섯다 v2.10~v2.16 의 이벤트(미션·미니게임)를 홀덤만의 재미로 다시 설계한 것
     · 하루에 3개가 날짜(한국 시간)로 정해져 열리고, 진행도는 핸드가 끝날 때마다 쌓인다
     · kind: onHand 가 진행도를 올리는 방식 · goal: 목표 횟수 · unit: 표시 단위 */
  CAT.EV_HANDS = [
    { cat: 1, name: '원 페어', ic: '🃏' },
    { cat: 2, name: '투 페어', ic: '🎴' },
    { cat: 3, name: '트리플', ic: '♠' },
    { cat: 4, name: '스트레이트', ic: '🪜' },
    { cat: 5, name: '플러시', ic: '🌊' },
    { cat: 6, name: '풀 하우스', ic: '🏠' }
  ];

  /* 고정 이벤트 — 오늘의 3개 중 2개가 날짜 시드로 여기서 뽑힌다 */
  CAT.EVENTS = [
    {
      id: 'river', ic: '🌊', name: '리버 대역전', kind: 'river', goal: 1, unit: '회', tone: 'epic',
      chips: 80000, gems: 20,
      desc: '리버 카드로 판을 뒤집어 이기기',
      tip: '턴까지 상대에게 뒤지고 있다가 리버에서 내 패가 완성되어 이긴 판만 인정돼요.'
    },
    {
      id: 'bluff', ic: '🎭', name: '블러프의 순간', kind: 'bluff', goal: 2, unit: '회', tone: 'cool',
      chips: 60000, gems: 15,
      desc: '원 페어 이하의 약한 패로 쇼다운 승리',
      tip: '쇼다운까지 가서 하이카드·원 페어로 이기면 블러프 성공이에요.'
    },
    {
      id: 'bigpot', ic: '💰', name: '빅 팟 사냥', kind: 'bigpot', goal: 1, unit: '회', tone: 'gold',
      chips: 70000, gems: 18,
      desc: '한 판에 50,000원 이상 팟을 가져가기',
      tip: '블라인드가 큰 테이블이나 큰 베팅이 오가면 쉽게 넘어요.'
    },
    {
      id: 'streak', ic: '🔥', name: '연승 피버', kind: 'streak', goal: 3, unit: '연승', tone: 'fire',
      chips: 90000, gems: 22,
      desc: '3연승 달성하기',
      tip: '오늘 이벤트 화면을 열었을 때부터의 연승이 아니라, 지금 내 연승 기록이에요.'
    },
    {
      id: 'allin', ic: '⚡', name: '올인 더블업', kind: 'allin', goal: 2, unit: '회', tone: 'fire',
      chips: 60000, gems: 15,
      desc: '올인으로 2번 이기기',
      tip: '올인한 판에서 이기면 하나씩 쌓여요.'
    },
    {
      id: 'pocket', ic: '🃏', name: '포켓 페어', kind: 'pocket', goal: 2, unit: '회', tone: 'deal',
      chips: 50000, gems: 12,
      desc: '포켓 페어(같은 숫자 두 장)로 2번 이기기',
      tip: 'AA·KK처럼 같은 숫자 두 장으로 시작해 이기면 됩니다.'
    },
    {
      id: 'showdown', ic: '🔍', name: '쇼다운 명승부', kind: 'sd', goal: 3, unit: '회', tone: 'deal',
      chips: 64000, gems: 16,
      desc: '쇼다운까지 가서 3번 이기기',
      tip: '폴드 승리는 세지 않아요 — 끝까지 까보고 이겨야 해요.'
    },
    {
      id: 'shortallin', ic: '🦈', name: '숏스택의 기적', kind: 'shortallin', goal: 1, unit: '회', tone: 'epic',
      chips: 100000, gems: 25,
      desc: '내 스택이 테이블 평균보다 적은 채로 올인해 이기기',
      tip: '칩이 적을 때 올인해서 이겨야 짜릿하죠.'
    },
    {
      id: 'steady', ic: '🧊', name: '냉정한 판단', kind: 'fold', goal: 4, unit: '회', tone: 'cool',
      chips: 30000, gems: 8,
      desc: '오늘 4번 폴드해서 칩 지키기',
      tip: '버리는 것도 실력 — 좋지 않은 패는 접어 두세요.'
    },
    {
      id: 'firstwin', ic: '🌅', name: '오늘의 첫 승', kind: 'firstwin', goal: 1, unit: '승', tone: 'gold',
      chips: 24000, gems: 6,
      desc: '오늘 첫 승리를 챙기기',
      tip: '하루를 여는 단 한 번의 승리 — 이벤트 화면에 들어와도 돼요.'
    }
  ];

  /* 🌙 시간대 이벤트 — 매일 21:00~24:00 (한국 시간) 에만 열리는 보너스 카드 */
  CAT.EV_NIGHT = {
    id: 'night', ic: '🌙', name: '미드나잇 라운지', kind: 'night', goal: 2, unit: '승', tone: 'night',
    chips: 120000, gems: 30,
    desc: '밤 9시 ~ 12시 사이에 2승',
    tip: '라운지 조명이 가장 낮아지는 시간 — 이 시간의 승리만 집계돼요.',
    from: 21, to: 24
  };

  /* 🂠 럭키 카드 — 하루 1번, 4장 중 하나를 골라 보상을 뽑는다 (홀덤 감성의 미니 뽑기) */
  CAT.LUCKY = [
    { w: 40, chips: 20000, label: '20,000원' },
    { w: 25, chips: 40000, label: '40,000원' },
    { w: 15, chips: 80000, label: '80,000원' },
    { w: 10, gems: 3, label: '💎 3' },
    { w: 7, gems: 8, label: '💎 8' },
    { w: 3, chips: 200000, gems: 5, label: '💰 200,000원 + 💎 5' }
  ];

  /* 🎓 족보 퀴즈 — 하루 5문제 · 7장(홀 2 + 보드 5) 중 최고의 5장 족보 맞히기 */
  CAT.QUIZ_PER_DAY = 5;
  CAT.QUIZ_OPTIONS = 4;

  CAT.KIND_LABEL = { av: '아바타', fr: '테두리', ti: '칭호', bd: '배경', em: '이모티콘' };
  CAT.KIND_IC = { av: '😀', fr: '⭕', ti: '🏷️', bd: '🖼️', em: '💬' };

  window.HMCat = CAT;
})();
