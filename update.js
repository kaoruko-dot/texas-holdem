/* ==========================================================================
   update.js — 텍사스 홀덤 · 새 버전 알림 + 화면 안 「🔄 업데이트」 + 📋 패치 노트
   v8.4.5 (2026-12-18) · 🏆 쇼다운 결과 비교 박스에서 내가 이겼는데 상대를 「1등」으로 표기하던 오류 수정 · 빌드 20261218f

   · 50초마다 + 탭 복귀(visibilitychange · focus · online) 시 version.json 을 캐시 없이 확인한다.
   · 지금 화면의 빌드와 서버 빌드가 다르면 위쪽에 "새 버전이 나왔어요" 띠를 띄운다.
     (게임 중에는 판을 끊지 않는다 — 띠만 띄우고, 누를 때 바뀐다)
   · [🔄 업데이트] 를 누르면 Cache Storage · Service Worker 를 정리하고 ?v=<빌드> 로 새로 연다.
     계정·칩·꾸미기 같은 localStorage 기록은 건드리지 않는다.
   · 화면 구석 버전 표시(📋 v7.0.0)를 누르면 이 패치 노트가 열린다.
   ========================================================================== */
(function () {
  'use strict';

  var metaV = document.querySelector('meta[name="app-version"]');
  var metaB = document.querySelector('meta[name="app-build"]');
  var APP_VERSION = ((metaV && metaV.content) || '8.4.5').trim();
  var APP_BUILD = ((metaB && metaB.content) || window.HOLDEM_BUILD || '').trim();

  var VERSION_URL = 'version.json';
  var POLL_MS = 50000;
  var FIRST_CHECK_MS = 2500;
  var DISMISS_KEY = 'holdem.upd.dismiss';

  /* ---------------- 패치 노트 (최신이 위) ---------------- */
  var NOTES = [
    {
      v: '8.4.5', date: '2026-12-18', latest: true,
      items: [
        '🏆 **내가 이겼는데 아래 비교 박스에 상대가 「1등 · 레오 👑」로 뜨던 오류를 고쳤습니다** — 쇼다운 결과의 「내 베스트 5장 vs …」 비교 카드가 이제 실제 순위대로 표시돼요',
        '🥈 **내가 단독 1등이면 오른쪽 비교 카드는 「2등 · 이름」** — 👑와 금빛 1등 테두리를 떼고, 소제목도 「내 베스트 5장 vs 2등 베스트 5장」으로 바뀝니다',
        '🥇 **내가 졌을 때만 상대를 「1등 · 이름 👑」으로** — 여러 명이 팟을 나눠 가졌으면 「공동 1등 · 이름」으로 표시합니다',
        '🤝 **공동 우승(스플릿)이면 양쪽 다 공동 1등** — 비교 카드 「공동 1등 · 이름」, 상단 배너 「공동 승리! N명」, 순위표도 우승자 모두 👑1위로 표기합니다(손익이 같은 사람은 같은 순위)',
        '🃏 **모두 폴드로 이긴 판**은 비교 소제목이 「내 패 · 상대는 모두 폴드」로, 3명 이상 사이드 팟에서도 실제 가장 강한 패를 1등으로 가립니다',
        '📜 최근 10핸드 · 승패 이유 문장 · 손익 표기는 기존 규칙 그대로이며, 결과 창의 순위·승자 표기를 전 경로 점검했습니다'
      ]
    },
    {
      v: '8.4.4', date: '2026-12-18',
      items: [
        '📱 **폰에서 가끔 아래 베팅 버튼(폴드 · 체크/콜 · 레이즈)이 안 보이던 문제를 고쳤습니다** — 원인을 모두 찾아 막았어요',
        '🏆 **업적 달성 알림이 베팅 버튼을 덮던 문제** — 게임 중에는 업적 토스트가 화면 아래가 아니라 상단바 아래 가운데에 뜨고, 「보상 받기」 버튼만 누를 수 있어 그 아래 버튼이 가려지지 않습니다',
        '📐 **주소창·툴바가 떠서 화면이 낮아진 세로 폰** — 높이 520px 이하 세로 화면이 가로 모드용 옆 패널 레이아웃으로 잘못 바뀌어 테이블이 72px로 찌그러지던 문제를 고쳤습니다(가로 방향일 때만 옆 패널)',
        '📊 **내 차례에 분석 시트를 열어도 베팅 버튼이 그대로 보입니다** — 분석 바텀시트가 액션 바 높이만큼 위로 올라가고, 내 차례에는 채팅 시트가 열리지 않고 턴이 끝난 뒤에 열어요',
        '⌨️ 채팅 시트를 닫을 때 입력칸 포커스를 풀어 **소프트 키보드가 남아 하단 버튼을 가리던 문제**를 고쳤습니다',
        '🛡️ 세로 폴드·체크/콜·레이즈 줄은 어떤 화면 높이에서도 맨 아래에 고정(flex-shrink:0)되고 테이블만 줄어듭니다 · 관전 복귀·온라인 재접속 직후에도 버튼이 그대로 보여요'
      ]
    },
    {
      v: '8.4.3', date: '2026-12-18',
      items: [
        '💰 **파산해 관전할 때 다시 참여할 금액을 직접 정합니다** — 25%·50% 비율 버튼을 없애고 **만원 단위 입력칸**을 두었어요. 「+1만 · +10만 · +50만 · 전액」 버튼으로 빠르게 채우고, 지갑/통장에서 꺼낼 수 있는 최대 금액도 함께 보여 줍니다',
        '🪙 **지갑/통장에서 꺼낸 돈은 실제로 빠집니다** — 특히 ⚡ 빠른 8인 대전에서 지갑 칩으로 다시 앉았다가 다시 파산하면 지갑에 있던 돈이 그대로 남던 문제를 고쳤습니다. 이제 꺼낸 만큼 지갑에서 차감되고, 다시 파산하면 돌아오지 않아요',
        '🦈 **보스전 패배 때 입장료가 두 번 빠지던 문제** — 입장료를 낸 뒤 지면 지갑에서 입장료가 한 번 더 빠져나가던 계산을 바로잡았습니다',
        '🚪 **온라인 방을 나간 직후 화면이 옛 테이블·지갑으로 돌아가던 문제** — 나간 뒤 늦게 도착한 옛 방 스냅샷을 버리도록 고쳤습니다',
        '⚖️ 승·패·올인·사이드팟·재참여·재파산·방 퇴장마다 **지갑 + 통장 합계와 손익 표시(결과 창 · 오늘 손익 · 최근 핸드)** 가 1원도 어긋나지 않는지 전 경로를 점검했습니다'
      ]
    },
    {
      v: '8.4.2', date: '2026-12-18',
      items: [
        '🃏 **올인 뒤에 혼자 베팅하던 버그를 고쳤습니다** — 두 명이 남았을 때 한 명이 숏스택으로 올인하고 상대가 콜만 하면, 패를 다 깐 다음에도 그 상대에게 베팅 차례가 다시 열리던 문제입니다(올인한 사람은 이미 다 걸었는데 혼자 베팅을 할 수 있었어요)',
        '🎴 **이제 베팅할 상대가 없으면 바로 런아웃합니다** — 폴드하지 않은 사람 가운데 칩이 남은 사람이 1명 이하면(상대가 모두 올인) 다음 스트리트에 베팅 턴을 열지 않고, 남은 사람 전원의 패를 먼저 공개한 뒤 공통패를 1장씩 깔고 쇼다운으로 갑니다',
        '🤝 **3명 이상일 때 사이드 팟은 그대로 베팅합니다** — 한 명이 올인해도 칩이 남은 사람이 2명 이상이면 패를 공개하지 않고 플랍·턴·리버 베팅을 정상적으로 이어 갑니다',
        '📱 싱글(연습·빠른 대전·보스전)과 온라인 방(방장·참가자 화면) 모두 같은 규칙으로 고쳤습니다'
      ]
    },
    {
      v: '8.4.1', date: '2026-12-18',
      items: [
        '🏷️ **칭호 상자 가격이 한눈에 보입니다** — 상점 › 🎁 상자 뽑기의 칭호 상자 3종(일반 100,000 · 희귀 200,000 · 고급 1,000,000원)에서 작은 회색 글씨로만 보이던 가격을 **금색 가격 배지**로 키웠습니다. 열기 버튼에도 「🏷️ 100,000원에 열기」처럼 같은 금액이 적혀 있어요 (일반 상자 뽑기 카드도 같은 모양)',
        '📱 **폰에서 꾸미기 탭이 잘리던 문제** — 화면 높이가 모자라면 「🎨 꾸미기 · 😀 이모티콘」 탭과 안내 줄이 납작하게 눌려 위쪽이 잘리고, 「아바타 · 테두리 · 칭호 · 배경」 줄이 1px로 사라지던 것을 고쳤습니다. 이제 어떤 폰 높이에서도 탭·카테고리 줄은 고정되고 목록만 스크롤돼요',
        '🖼️ 꾸미기 화면을 640px 이하 폰에서도 **장착 현황 2열 요약 + 카드 3열**로 — 400px 넘는 안드로이드 폰(412px 등)에서도 넓게 보입니다',
        '🎫 **게임 좌석의 칭호가 잘리지 않습니다** — 폰에서 칭호 배지를 숨기던 것을 바꿔 「별을 뽑는 자」 같은 긴 칭호도 한 줄에 들어가고, 좌석 판이 부풀거나 글자가 반으로 잘리지 않아요 (좌석 폭을 조금 넓히고 말줄임으로만 줄입니다)',
        '🪙 **내 베팅금 배지가 「내 패 · 도우미」 줄을 덮지 않습니다** — 좌석 아래로 내려오는 베팅금·족보 배지 자리를 테이블 안에 미리 비워 두고, 맨 아래 내 좌석은 배지까지 계산해 한 번 더 올립니다',
        '📐 아주 낮은 폰 화면(높이 680px 이하)에서는 카드 패를 한 단계 줄여 좌석끼리 스치지 않게 했습니다'
      ]
    },
    {
      v: '8.4.0', date: '2026-12-18',
      items: [
        '🔍 **상품 상세보기가 생겼습니다** — 꾸미기·상점에서 카드를 누르면 작은 칸이 아니라 **실제 모습을 크게** 보여 줍니다. 아바타·테두리·칭호·배경은 **내 프로필 카드에 그대로 얹어서**, 이모티콘은 게임에서 뜨는 말풍선 모양 그대로 보여 줘요',
        '⚡ **한 번에 처리하는 길도 그대로** — 카드 아래 **「⚡ 바로 장착」·「⚡ 바로 구매」** 칩을 누르면 예전처럼 한 번에 장착/해제·구매합니다. 장착 중인 카드는 「✔ 장착 중」 칩이라 바로 해제돼요',
        '🛒 **상세보기 창 안에서 다 됩니다** — 장착·해제 · 구매 · 되팔기. 구매와 되팔기는 기존 확인 줄(지갑 → 통장 · 기준가 50%)을 그대로 거쳐요',
        '💎 가격·보유 상태를 한눈에 — 정가에서 할인된 금액, 지금 결제하면 지갑에서 얼마·통장에서 얼마가 나가는지, 보석이 몇 개 부족한지까지 창 안에 적어 둡니다',
        '📜 **누적 업적에 「🛒 상점 소비」 계열이 생겼습니다** — 상점·상자에서 쓴 금액이 10만 → 50만 → 300만 → 1,000만 → 3,000만원으로 이어지고, 마지막 단계에서 칭호 **「소비의 제왕」** 이 열립니다',
        '♻️ **예전에 산 상품값도 소급됩니다** — 지금 가진 유료 상품의 기준가 합계를 한 번만 계산해 넣기 때문에, 바로 「받기」가 열려 있을 수 있어요(지급템·상자 한정은 제외)',
        '📋 **순위표에서 「○ 오프라인 · 3시간 전」 칩을 없앴습니다** — 접속 중이면 닉네임 앞에 아주 작은 초록 점 하나만 찍혀서 닉네임·칭호·자본이 넓고 선명하게 보입니다(친구 목록의 접속 표시는 그대로)',
        '🚫 **테스트 계정은 순위표에 오르지 않습니다** — 자동화·테스트 닉네임으로 도는 계정의 기록이 실제 순위에 섞이지 않게 했습니다(지갑·기록은 건드리지 않아요)'
      ]
    },
    {
      v: '8.3.0', date: '2026-12-17', latest: false,
      items: [
        '📜 **누적 업적 탭이 생겼습니다** — 업적 창의 여섯 번째 탭입니다. 한 칸이 한 계열이고, **단계를 받으면 바로 다음 단계 목표가 열립니다**. 계열은 12개: 🎴총 플레이 · 🏆총 승리 · 💰한 판 최고 획득 · 🔍쇼다운 승 · ⚡올인 승 · 🔥최고 연승 · ♠프리미엄 족보 · 🏠풀 하우스 이상 · 👑포카드·로열 · 🦈보스 격파 · 🎁상자 개봉 · 📅누적 출석 (모두 61단계)',
        '🔄 **예전 기록이 그대로 소급됩니다** — 지금까지 쌓인 전적(핸드 수·승리·최고 획득·연승·족보별 승리·보스·상자·출석)에서 누적 값을 읽어, 이미 넘긴 단계는 **바로 「받기」** 할 수 있습니다. 한 계열에서 조건을 여러 단계 넘겼으면 이어서 계속 받아집니다',
        '🎁 **「안 받은 보상 모두 받기」** — 이제 단발 업적과 누적 단계를 한 번에 받고, 받은 보상(건수 · 💎 · 원)을 **한 줄 요약 배너**로 띄웁니다(20초 뒤 자동으로 사라짐)',
        '🔴 **빨간 배지** — 받을 보상이 있는 챕터·누적 탭에 개수 배지가 붙어, 어디에 뭐가 남았는지 한눈에 보입니다',
        '📱 **폰 꾸미기 창 수정(390px)** — 꾸미기에서 「아바타 · 테두리 · 칭호 · 배경」 탭이 **1px로 눌려 글자가 사라지던 문제**를 고쳤습니다(목록이 좁으면 탭 줄이 줄어들던 것이 원인). 이제 목록만 스크롤되고 탭 줄은 위에 붙어 있어 스크롤해도 계속 보입니다',
        '🖼️ **폰 꾸미기 카드가 잘리지 않습니다** — 390px에서 카드를 3줄로 배치하고 미리보기의 장착 4칸을 두 줄로 접어, 카드·안내·상점 버튼까지 한 화면에 들어옵니다(가로 넘침 0 · 360px도 확인)'
      ]
    },
    {
      v: '8.2.3', date: '2026-12-17', latest: false,
      items: [
        '🧭 **좌석 배지가 한 줄로 가지런히** — 이름 아래에 「🔥연승 · 칭호 · 성향 · 🛡관리자」 배지가 **한 줄**로 서고, 칩은 그 아래 줄에 옵니다. 전에는 배지가 이름 밑에 세로로 쌓여서 배지가 붙은 좌석만 플레이트가 41px→66px(폰 26px→51px)까지 길쭉해지고 줄이 어긋났습니다',
        '📏 **모든 좌석 높이가 같습니다** — 한 좌석이라도 배지를 달면 나머지 좌석도 배지 줄 높이를 비워 두어, 판이 진행되며 연승·칭호가 붙었다 빠져도 플레이트가 들썩이지 않습니다',
        '📱 **폰에서는 🔥연승만** — 좌석 폭이 좁아 성향·칭호·관리자 글자는 접고 연승 배지만 남깁니다(글자가 뭉개지지 않게). 성향·칭호·관리자는 순위표·프로필·결과 창에서 그대로 보입니다',
        '⭐ **이모티콘 즐겨찾기** — 꾸미기 › 😀 이모티콘에서 카드를 누르면 ★로 담기고 다시 누르면 빠집니다. 담은 임티는 **게임 중 😀 팔레트 맨 앞**에 담은 순서대로 뜨고 ★ 표시가 붙습니다',
        '🔎 **「⭐ 즐겨찾기」 칩** — 팔레트 위 칩을 누르면 즐겨찾기만 모아 봅니다. 한 번 더 누르면 전체로 돌아옵니다(24개까지 담기 · 같은 계정이면 기기·서버에 함께 저장됩니다)',
        '📋 **패치 노트 가독성** — 노트에 쓴 굵게 표시가 별표 두 개 그대로 보이던 것을 실제 굵은 글씨로 그립니다'
      ]
    },
    {
      v: '8.2.2', date: '2026-12-17', latest: false,
      items: [
        '🧩 **홈 화면 겹침 수정** — 「최근 만난 상대 · 1승 11패 · 내 지갑·계정」이 아래 **환전소·쿠폰함·섯다** 줄과 겹치던 문제를 고쳤습니다. 화면이 낮을 때(1024×768·1280×800) 자산 카드의 높이가 갇혀 내용이 카드 밖으로 삐져나왔습니다 — 이제 내용이 길면 홈이 자연스럽게 스크롤되고, 화면이 넉넉하면 예전처럼 한 화면에 채워집니다(390·820·1024·1180·1280·1440 폭 모두 확인)',
        '🂠 **올인 공통패가 한 장씩 정확히** — 올인 상태에서 공통패를 깔 때 플랍 3장째와 턴 카드가 붙어 나오거나, 화면을 다녀오면 카드가 뒤로 갔다 앞으로 가던 문제를 고쳤습니다. 이제 홀카드를 모두 깐 뒤 **1.2초 후 첫 카드부터 2초 간격으로 5장**이 차례로 깔립니다',
        '👀 **런아웃 중에는 승률·분석을 숨깁니다** — 방장 화면처럼 참가자 화면에서도 남은 카드가 있는 동안에는 조합/승률을 보여 주지 않고 「카드 공개 중」만 띄웁니다. 단계 표시(프리플랍·플랍·턴·리버)도 깔린 카드 수에 맞춰 두 화면이 같게 나옵니다',
        '💸 **파산한 내 손실이 그대로 반영됩니다** — 상대의 이익만 오르고 내 손실이 서버·순위표에 남지 않던 문제를 고쳤습니다. 지갑이 **0원이 되면 곧바로** 서버에 저장하고(0.6초 대기 없이), 방을 나가거나 앱을 닫을 때도 잔고와 순위표를 즉시 다시 올립니다. 화면을 닫아도 다음에 열면 마지막 기기 기록으로 한 번 더 맞춥니다',
        '📊 **순위표가 곧 따라옵니다** — 지갑·통장이 바뀌면 2.5초 안에 내 순위표 줄도 다시 올라갑니다(예전에는 5분에 한 번·업적이 바뀔 때만 올라가 파산하고 나간 사람의 순위표가 옛 잔고로 남았습니다)'
      ]
    },
    {
      v: '8.2.1', date: '2026-12-17', latest: false,
      items: [
        '👥 **방 대기실 안에서 친구 초대·추가가 다 됩니다** — 좌석 바로 아래에 「👥 친구 초대 · 추가」 패널이 생겼습니다. 이 화면을 벗어나지 않고 친구를 부르거나 새로 추가할 수 있어요',
        '📩 **온라인 친구는 한 번에 초대** — 지금 접속 중(● 온라인)인 내 친구가 목록에 뜨고, 「📩 초대」를 누르면 이 방 초대장이 바로 갑니다. 이미 이 방에 있는 친구는 「참여 중」, 오프라인 친구는 「오프라인」으로 표시되고, 같은 친구에게는 30초에 한 번·초대는 3분 동안 유효한 규칙은 그대로입니다',
        '🟢 **접속자 탭** — 친구가 아니어도 지금 접속 중인 플레이어가 모두 보여서, 방에 들어온 낯선 사람에게도 바로 초대를 보낼 수 있습니다',
        '✚ **닉네임으로 바로 친구 추가** — 패널 아래 칸에 닉네임을 넣고 「+ 친구 추가」를 누르면 끝입니다(이미 친구면 알려 줍니다)',
        '🪑 **좌석에서 원클릭 추가** — 같은 방에 앉은 다른 사람이 아직 친구가 아니면 그 좌석 아래에 「+ 친구」 버튼이 생깁니다. 누르면 바로 친구 목록에 들어가고 버튼은 사라집니다',
        '📱 **폰 화면 정리** — 390px에서 코드·좌석·친구 패널·QR·AI 추가·게임 시작이 겹치거나 밀리지 않고 위에서 아래로 깔끔하게 이어집니다(가로 넘침 0). 친구가 많아지면 목록만 안에서 스크롤돼요',
        '⌨️ QR 안내 문구의 오타("들어용니다" → "들어옵니다")도 고쳤습니다'
      ]
    },
    {
      v: '8.2.0', date: '2026-12-17', latest: false,
      items: [
        '🚀 **실시간 방·접속 상태·친구 초대를 Firebase Realtime Database(RTDB)** 로 옮겼습니다 — 방·좌석·게임 진행·채팅이 초당으로 오가도 무료 한도(하루 읽기 5만·쓰기 2만 건)에 걸리지 않습니다',
        '🂠 **내 패는 그대로 비공개** — 내 홀카드는 `/rooms/방코드/hands/내 계정` 한 칸에만 저장되고 본인 계정만 읽을 수 있습니다. 다른 사람이 읽으려 하면 서버가 거부하고, 쇼다운에서 공개된 카드만 모두에게 보입니다',
        '🟢 **접속 상태가 즉시 정확해졌습니다** — 접속 중이면 초록 점, 창을 닫으면 곧바로 오프라인. 예전처럼 순위표에 20초마다 신호를 쓰지 않아 Firestore 쓰기도 크게 줄었습니다',
        '📩 **친구 방 초대가 바로 도착** — 초대를 보내면 받는 사람 화면에 즉시 뜨고, 수락하면 바로 그 방으로 들어갑니다(30초 재전송 제한·3분 만료는 그대로)',
        '💰 **돈·기록은 그대로** — 통장·지갑·4종 칩·업적·꾸미기·상점·순위표는 지금처럼 Firestore에 있어 기존 계정과 잔고가 그대로 보존됩니다',
        '🧹 **버려진 방 자동 정리** — 브라우저를 그냥 닫아 나간 방은 접속자가 사라진 10분 뒤(또는 3시간 동안 신호가 없으면) 서버에서 흔적까지 지웁니다',
        '📊 방 목록(로비)도 RTDB `/room_list` 로 옮겨 로비를 열어도 Firestore 읽기를 쓰지 않습니다'
      ]
    },
    {
      v: '8.1.1', date: '2026-12-17', latest: false,
      items: [
        '🚑 초대를 받아 들어가면 대기실이 아니라 **빈 싱글 테이블**로 넘어가던 문제를 고쳤습니다 — 이제 입장이 실제로 성공하기 전에는 게임 화면으로 넘어가지 않고, 온라인 대기실(참가자 목록)이 먼저 열립니다',
        '💱 지갑이 0원이라 참가·초대 수락이 막히던 문제 — v8 원화 개편으로 기존 계정은 돈이 전부 통장에 있어 지갑이 0원이었습니다. 이제 지갑이 비어도 대기실에 들어가고, 대기실의 「통장 ○○원 → 칩으로 바꾸기」 버튼 한 번으로 칩을 만들어 바로 앉습니다 (지갑도 통장도 비었으면 쿠폰·빠른 대전 안내)',
        '🎫 지갑 칩이 없는 참가자는 테이블에 앉지 않습니다 — 방장이 시작해도 그 사람은 다음 핸드부터 참가 대기로 남고, 환전하면 다음 핸드부터 합류합니다 (예전에는 0원 좌석이 방 스택만큼 칩을 받는 문제가 있었습니다)',
        '🔔 베팅 버튼을 눌렀는데 아무 반응이 없던 문제 — 내 차례가 아니거나 전송이 실패하면 이유를 토스트로 알려 줍니다. 서버 응답이 없을 때는 12초 안에 잠금이 풀려 다시 누를 수 있습니다',
        '📉 서버가 붐빌 때 생기던 멈춤 — Firestore 할당량 초과(429)도 일시 오류로 보고 자동으로 다시 시도하고, 게임 중에는 방 목록 구독을 꺼서 읽기를 줄였습니다. 그래도 계속 뜨면 무료 할당량(하루 읽기 5만 건)을 다 쓴 것이라 한국시간 17:00에 초기화됩니다',
        '👆 폰에서 버튼을 빠르게 두 번 누르면 화면이 확대되거나 한 번이 씹히던 문제를 없앴습니다(touch-action) — 폰에서 베팅·입장 버튼 높이도 44~48px로 넓혔습니다 (섯다 v2.20.1 방식)'
      ]
    },
    {
      v: '8.1.0', date: '2026-12-17', latest: false,
      items: [
        '📱 폰 전용 화면 — 휴대폰(360~480px)으로 열면 태블릿·PC와 다른 배치로 보입니다. 게임 기능·버튼·정보는 하나도 빠지지 않았고, 폰 화면에 맞춰 크기·간격·줄바꿈만 다시 잡았습니다',
        '📱 홈 — 통장·지갑을 나란히 놓고 4종 칩·환전소 버튼을 한눈에 봅니다. 게임 모드 6칸은 그림과 글자를 줄여 컴팩트하게, 순위표·온라인 로비·하단 편의 기능(환전소·쿠폰함·섯다·족보표·게임 방법·설정·전적·친구·저장 코드·업적·이벤트·최근 10핸드·패치 노트)은 3~4칸 그리드로 가지런히 놓았습니다',
        '👆 베팅 버튼을 엄지 크기로 — 최소/2배/3배/½팟/팟/올인(36px), 4종 칩 버튼(40px), −/+ 스텝(38px), 폴드·체크/콜·레이즈(48px)로 키웠습니다. 슬라이더 손잡이도 20px로 커져 폰에서 밀기 쉽습니다',
        '🃏 표와 베팅 컨트롤이 한 화면에 — 폰 세로 화면에서 스크롤 없이 상대 좌석·공용 카드·내 패와 베팅 버튼이 모두 들어옵니다. 좌석은 폰 폭에 맞춰 조금 작게 배치해 서로 겹치지 않습니다',
        '📱 상단 도구 줄 — 채팅·가이드·족보·도우미·효과음·설정·새 게임을 한 줄에 두고, 폰 폭이 좁으면 옆으로 밀어서 씁니다(버튼 높이 36px)',
        '🔄 가로로 돌리면 — 표는 왼쪽, 베팅 컨트롤은 오른쪽 세로 패널로 나뉘어 낮은 화면에서도 표가 찌그러지지 않습니다',
        '🪟 모달 — 환전소·상점·꾸미기·업적·보스전·출석·설정 창이 폰 화면 안에서 스크롤되고, 상점 탭은 한 줄로 밀어서 고릅니다. 닫기 버튼도 44px로 커졌습니다',
        '🛡️ 태블릿·PC 화면은 그대로 — 760px 이상에서는 예전과 같은 배치입니다 (좌석 132px, 도구 줄 한 줄, 홈 2·3단)',
        '📩 온라인 친구 초대 — 친구 목록·실시간 접속자·상대 프로필에서 지금 접속 중(● 온라인)인 사람 옆에 「📩 초대」 버튼이 생깁니다. 오프라인 친구는 버튼이 꺼지고 이유가 표시됩니다',
        '🔔 초대 받기 — 초대받은 화면 맨 위에 「○○님이 초대했어요! [방 이름] · 방 코드 · 2분 남음」 배너가 뜨고, [수락]을 누르면 그 방 코드로 자동 입장합니다. 다른 방에 있으면 그 방을 정리하고 옮겨 갑니다',
        '⏱️ 초대는 3분 동안 유효하고, 같은 사람에게는 30초에 한 번만 보낼 수 있어요. [거절]한 초대는 다시 뜨지 않습니다 (12초 뒤 배너는 작은 칩으로 접히고, 누르면 다시 펴집니다)',
        '🛡️ Firestore 규칙은 그대로 — 초대장은 내 공개 순위표 문서(holdem_leaderboard)의 inv 필드로만 오가고, 남의 문서는 읽기만 합니다'
      ]
    },
    {
      v: '8.0.1', date: '2026-12-17', latest: false,
      items: [
        '💰 통장 전액 한 번에 환전 — 환전소 「통장 → 칩」 칸 맨 아래에 「💱 통장 전액 칩으로 환전」 버튼이 생겼습니다. 통장에 있는 돈을 한 번에 칩으로 바꾸고, 누르기 전에 100만원칩·50만원칩·10만원칩·만원칩이 각각 몇 장으로 바뀔지 미리 볼 수 있습니다',
        '🧮 큰 칩부터 나눠 줍니다 — 통장 잔액의 만원 단위는 100만원칩 → 50만원칩 → 10만원칩 → 만원칩 순서로 가장 적은 장수가 되게 바뀝니다 (예: 659,660원 → 50만원칩 1장 · 10만원칩 1장 · 만원칩 5장)',
        '🪙 만원 미만 잔돈은 통장에 그대로 — 예를 들어 9,660원 같은 잔돈은 환전되지 않고 통장에 남습니다. 통장이 10,000원보다 적으면 버튼이 꺼지고 안내가 나옵니다',
        '↔️ 기존 「모든 칩을 통장으로 되돌리기」와 같은 자리에 같은 모양으로 넣어, 한 번에 칩으로 바꾸고 한 번에 되돌리기가 짝을 이룹니다'
      ]
    },
    {
      v: '8.0.0', date: '2026-12-17', latest: false,
      items: [
        '💱 원화 통장 + 4종류 칩 개편 — 기존 계정의 칩을 1칩 = 2원으로 일괄 환전해 전액 통장(원)으로 옮겼습니다 (예: 100,000칩 → 200,000원). 예전 지갑 칩은 0으로 초기화되고, 이제 게임에 앉으려면 💱 환전소에서 통장의 원을 칩으로 바꿉니다',
        '🪙 4종류 칩 — 만원칩(10,000원 · 레드/크림) · 10만원칩(100,000원 · 블랙/골드) · 50만원칩(500,000원 · 퍼플) · 100만원칩(1,000,000원 · 버건디/샴페인골드). 실제 카지노 홀덤 칩처럼 엣지 스팟·안쪽 링·중앙 액면가를 넣은 SVG 칩으로 디자인했습니다',
        '💱 환전소 창 신설 (홈 자산 카드 · 하단 유틸 바) — 통장의 원을 원하는 개수만큼 4종류 칩으로 바꾸고, 가진 칩을 다시 통장(원)으로 되돌릴 수 있습니다',
        '🎟 쿠폰 보상 원화 전환 — 5천칩 쿠폰(6종)은 사용 시 10,000원이 통장으로 들어옵니다. 10,000칩 쿠폰은 20,000원, 상점·상자·보스전·업적·출석·이벤트·럭키카드·족보퀴즈 보상과 가격도 모두 원화(×2) 기준으로 맞췄습니다',
        '🃏 베팅 계산식 개편 — 블라인드 기본 1만/2만원(SB 10,000 / BB 20,000), 베팅·레이즈·정산은 만원(10,000원) 단위. 레이즈 상자에 4종 칩 버튼(+1만·+10만·+50만·+100만)이 생겼고 슬라이더·−/+ 스텝도 만원 단위로 움직입니다',
        '⚡ 빠른 8인 대전은 30만원 고정 시작(딴 만큼만 통장 적립), 파산 후 관전에서는 통장의 원을 환전해 다음 핸드부터 다시 참여합니다. 만원 미만 잔돈은 통장(원)으로 자동 환산됩니다',
        '🛡️ 기존 안정화 기능(온라인 방·중도 입장·올인 런아웃·유령 방 정리·접속 상태·사진 이모티콘·칭호 상자·관리자 콘솔)은 그대로 유지됩니다',
        '📺 (섯다 v2.20.0 반영) 온라인 방 참가자 화면에서도 베팅·폴드·체크·쇼다운·카드 배분 효과음이 방장 화면과 같게 납니다 — 액션 배지와 칩 날아가는 연출은 예전처럼 양쪽 화면에 함께 보입니다',
        '🎁 (섯다 v2.20.0 반영) 관리자가 지급하거나 전체 뿌리기로 받은 꾸미기·칭호는 상점에 「🎁 지급템 (되팔기 불가)」로 표시되고 되팔 수 없습니다 (저장 코드에도 함께 기록)'
      ]
    },
    {
      v: '7.5.0', date: '2026-12-17', latest: false,
      items: [
        '👥 순위표·친구·상대 프로필에 접속 상태가 함께 보입니다 — 지금 접속 중이면 「● 온라인」, 아니면 「○ 오프라인 · 3분 전」처럼 마지막 접속 시간까지 나옵니다. 섯다 v2.19.2 의 접속 상태 표시를 홀덤 방식(Firestore 순위표 기록)으로 옮겼습니다',
        '🕒 앱을 그냥 닫고 나간 사람이 5분 동안 「접속 중」으로 보이던 문제를 고쳤습니다 — 이제 마지막 신호(내 기록은 20초마다 갱신)가 75초 안일 때만 접속 중으로 봅니다. 나간 직후에는 「방금 전」→「1분 전」으로 바로 바뀝니다',
        '👥 실시간 접속자 목록과 홈의 「접속 N명」도 같은 기준이라, 이미 나간 사람이 숫자에 섮지 않습니다',
        '📱 휴대폰 390px 화면에서도 상태 칩이 줄바꿈·넘침 없이 한 줄에 들어갑니다'
      ]
    },
    {
      v: '7.4.2', date: '2026-12-17', latest: false,
      items: [
        '🂠 참가자(친구) 화면에서도 상대 좌석 카드 뒷면이 보입니다 — 방장 화면에만 보이던 상대 카드 2장이 이제 모든 화면에서 같게 보입니다. 섯다 v2.19.1 이 되살린 「상대 좌석 카드 뒷면」을 홀덤 방식(Firestore 공개 문서)에 맞춰 옮겼습니다',
        '🙈 뒷면은 표시용일 뿐입니다 — 폴드·나감·관전·참가 대기 좌석에는 카드가 남지 않고, 상대 카드 값은 여전히 공개 문서에도 다른 사람 화면에도 담기지 않습니다',
        '🎬 카드를 처음 나눠 줄 때 뒷면이 딜링 애니메이션으로 도착하고, 쇼다운에서 공개될 때 앞면으로 뒤집히는 연출도 방장 화면과 같아졌습니다'
      ]
    },
    {
      v: '7.4.1', date: '2026-12-17', latest: false,
      items: [
        '🏷️ 칭호 상자 3종 가격을 내렸습니다 — 🏷️ 일반 50,000칩(기존 60,000) · 🎖️ 희귀 100,000칩(기존 220,000) · 👑 고급 500,000칩(기존 550,000)',
        '🎁 상자에서 나오는 칭호와 확률표, 이미 가진 칭호의 💎 환급은 그대로입니다'
      ]
    },
    {
      v: '7.4.0', date: '2026-12-17',
      items: [
        '🧹 버려진 방 자동 정리 — 브라우저를 그냥 닫거나 연결이 끊긴 채로 남은 방은 3시간 뒤 로비를 보는 계정이 알아서 「끝난 방」으로 닫습니다. 섯다 v2.19.0 이 서버에서 자동으로 지우는 방 정리를, 서버가 스스로 지워 주지 않는 홀덤 방식(Firestore)에 맞춰 옮겼습니다',
        '🙅 정리된 방에 코드로 들어가면 「오래 접속이 없던 방이라 정리했어요」라고 알려 줍니다 (그 전에는 방장이 닫은 방과 구분이 없었습니다)',
        '🛡️ 살아 있는 방은 건드리지 않습니다 — 접속 중인 사람은 8초마다 신호를 남기고, 방을 닫기 전에 한 번 더 확인한 뒤 닫습니다(한 번에 3개 · 10분에 한 번)',
        '🔎 덕분에 오래된 방이 쌓여도 로비 목록(최대 30개)이 새로 열린 친구 방을 가리지 않습니다'
      ]
    },
    {
      v: '7.3.1', date: '2026-12-17',
      items: [
        '🏷️ 상점 › 칭호 카드에서 업적 해금 조건(예: 「🌊 리버 카드로 역전승 10회」)이 잘리지 않고 두 줄로 보이도록 고쳤습니다'
      ]
    },
    {
      v: '7.3.0', date: '2026-12-16',
      items: [
        '🏷️ 새 칭호 22종 — 🏅 업적 해금 8종 · 🛒 상점 판매 8종(10만~100만칩) · 🥚 상자 전용 이스터에그 6종',
        '🏅 업적 칭호: 리버의 지배자 · 올인의 신(올인 쇼다운 10회 이상 승률 80%) · 블러프 마스터 · 포커페이스 · 넛츠 헌터 · 칩 리더 · 로열 플러시 · 폴드의 미학(30핸드 이상 · 프리플랍/플랍 폴드율 55% 이상)',
        '🏷️ 칭호 상자 3종 — 일반(60,000칩) · 희귀(220,000칩) · 고급(550,000칩) → v7.4.1에서 50,000 / 100,000 / 500,000칩으로 조정, 상자마다 확률표 표시 · 중복은 💎 환급',
        '🥚 이스터에그 칭호(오늘도 기부천사·손이 운다·쫄보의 정석·콜만 하는 사람·이번 판은 진짜다·패는 좋았다)는 상점에 없고 상자에서만 낮은 확률로 나오며, 당첨되면 전용 빛·광선 연출이 뜹니다',
        '🔘 화면 구석 📋 버전·패치 노트 버튼과 빌드 표시를 크게 키웠습니다 — 40px 터치 영역(휴대폰에서도 누르기 쉽게)',
        '🃏 카드 스킨 기능은 넣지 않았습니다 (요청으로 제외)'
      ]
    },
    {
      v: '7.2.0', date: '2026-12-16',
      items: [
        '🛠 관리자 권한 쿠폰 — 쿠폰함에 관리자 코드를 넣으면 그 계정에 관리자 권한이 붙습니다(계정에 저장 · 새로고침·재접속에도 유지)',
        '🛠 관리자 콘솔 — 홈 위 「🛠 관리자」 버튼: 칩·보석 지급/차감/설정 · 모든 꾸미기·칭호·사진 이모티콘 전체 해금 · 진행 초기화 · 꾸미기 초기화',
        '📢 공지 띠 · 🎁 전체 뿌리기 · 👥 유저 지령(칩·보석·꾸미기·닉네임·정지·강제 로그아웃·순위표 숨김) — 공개 순위표 기록을 통해 다른 화면에도 전달됩니다',
        '🚪 열린 방 관리 — 진행 중인 방을 관리자가 닫을 수 있습니다',
        '👑 관리자 전용 꾸미기 — 🛡️ 운영자 · 👑 GM 아바타, 관리자 테두리, 「관리자」·「총괄 운영자」 칭호와 닉네임 옆 「관리자」 배지',
        '🔄 새 버전 알림 — 새 빌드가 올라오면 화면 맨 위에 「업데이트」 띠가 뜨고, 버튼 한 번으로 캐시를 비켜 새 버전으로 바뀝니다',
        '🖼️ 사진 이모티콘 20종은 해금 전에는 상점 목록에 아예 보이지 않습니다(쿠폰 입력 후 20종 표시)'
      ]
    },
    {
      v: '7.0.0', date: '2026-12-16',
      items: [
        '🎉 라운지 이벤트 — 매일 한국 시간으로 정해지는 3장의 홀덤 이벤트(오늘의 족보·리버 대역전·블러프의 순간·빅 팟 사냥·연승 피버·올인 더블업·포켓 페어·숏스택의 기적 …)',
        '🌙 미드나잇 라운지 — 매일 21:00~24:00 에만 열리는 시간대 이벤트 (2승 → 60,000칩 + 💎30)',
        '🎓 족보 퀴즈 — 하루 5문제, 7장 중 최고의 5장 족보 맞히기 · 다 맞히면 💎5',
        '🂠 럭키 카드 — 하루 1번, 4장 중 한 장을 골라 칩·보석 획득 (최대 100,000칩 + 💎5)',
        '🏅 새 업적 14종 · 5장 「라운지 이벤트」 — 완주 보상은 라운지 골드 테두리 · 「라운지 마스터」 칭호 · 이벤트 마스터 아바타',
        '🏷️ 플레이 성향 — 내 기록으로 정해지는 「상어형 · 역전형 · 마술사형 · 거북이형 …」 태그(홈·순위표·접속자·좌석)',
        '🎁 보스 클리어 보상 — 1~6단계 보스를 깰 때마다 칩도 함께 지급 (2만 → 400만)',
        '📜 최근 10핸드 — 승패·손익·족보·팟을 한 화면에서',
        '⏱️ 내 턴 제한시간 바 — 넓게, 부드럽게 줄어들고, 마지막 5초에는 색과 맥박으로 강조',
        '📋 패치 노트와 🔄 업데이트 — 새 버전이 나오면 화면 위에 알려 주고, 버튼 한 번으로 바뀝니다'
      ]
    },
    {
      v: '6.0.0', date: '2026-12-16',
      items: [
        '🛒 상점 · 🎨 꾸미기 분리 — 꾸미기는 장착만, 상점은 사고팔기(되팔기 기준가 50%)',
        '📅 7일 출석 · ⚡ 오늘의 특가 · 🎁 무료 상자(3시간/1일/5일)',
        '🔥 연승 불꽃 배지 · 😀 게임 하단 이모티콘과 안 가리는 말풍선 · NEW 배지'
      ]
    },
    {
      v: '5.0.0', date: '2026-12-16',
      items: [
        '💎 보석 · 🎁 상자 뽑기(일반/고급/전설) · 🦈 1:1 보스전 6단계',
        '🏅 기록 업적 4챕터 · 🏆 순위표 · 👥 실시간 접속자 · 💾 저장 코드 · 🔊 효과음'
      ]
    },
    {
      v: '4.0.0', date: '2026-12-16',
      items: [
        '👁 파산 관전 모드 · 💬 채팅 · 🎟 쿠폰함 · 🤝 중도 입장',
        '🃏 순차 패 공개 · 🎬 쇼다운 스포트라이트'
      ]
    }
  ];

  /* ---------------- 스타일 주입 (홀덤 라운지 톤) ---------------- */
  if (!document.getElementById('updStyle')) {
    var st = document.createElement('style');
    st.id = 'updStyle';
    st.textContent = [
      '.updbar{position:fixed;left:0;right:0;top:8px;margin:0 auto;width:calc(100% - 16px);max-width:560px;z-index:320;',
      'display:flex;align-items:center;gap:9px;padding:9px 9px 9px 12px;border-radius:14px;',
      'background:linear-gradient(140deg,rgba(26,54,41,.98),rgba(9,26,19,.985));',
      'border:1px solid rgba(239,203,131,.42);color:#ffeec2;',
      'box-shadow:0 16px 38px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07);',
      'font-size:12px;font-weight:700;line-height:1.35;animation:updIn .28s ease-out}',
      '.updbar[hidden]{display:none}',
      '.updbar .ub-ic{font-size:16px;flex:0 0 auto}',
      '.updbar .ub-txt{flex:1 1 auto;min-width:0}',
      '.updbar .ub-txt b{color:#f7e6bd;font-weight:900}',
      '.updbar .ub-txt small{display:block;font-size:10px;font-weight:600;color:#9fb5a8}',
      '.updbar .ub-go{flex:0 0 auto;height:29px;padding:0 12px;border-radius:9px;border:0;',
      'background:linear-gradient(180deg,#f7dfa4,#d9ae5c);color:#22190a;font-size:11.5px;font-weight:900}',
      '.updbar .ub-x{flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.16);',
      'background:rgba(255,255,255,.06);color:#cfe1d6;font-size:12px}',
      '@keyframes updIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}',
      /* v7.3 — 🔘 버전·패치 노트 버튼 확대 (섯다 v2.18.0 처럼 40px 터치 · 글자·아이콘 확대) */
      '.ver-pill{min-height:40px; height:40px; padding:0 16px; font-size:13.5px; gap:7px; cursor:pointer;',
      'border-color:rgba(239,203,131,.38); background:rgba(239,203,131,.10); color:#f4e4c0; transition:background .15s, border-color .15s, transform .1s}',
      '.ver-pill:hover,.ver-pill:focus-visible{background:rgba(239,203,131,.2); border-color:rgba(239,203,131,.6); color:#fff6e2}',
      '.ver-pill:active{transform:translateY(1px)}',
      '.ver-pill b{font-weight:900;color:#ffe9b8;font-size:13.5px}',
      '#buildChip.build-chip{display:inline-block; margin-left:8px; font-size:11.5px; font-weight:800; color:#cfe0d5;',
      'padding:6px 10px; border-radius:999px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.06); cursor:pointer}',
      '@media (max-width:420px){ .ver-pill{min-height:40px; height:40px; padding:0 13px; font-size:12.5px} .ver-pill b{font-size:12.5px} }',
      '.ev-dot{font-style:normal;min-width:14px;height:14px;padding:0 4px;border-radius:999px;display:inline-grid;place-items:center;',
      'font-size:9px;font-weight:900;color:#20160a;background:linear-gradient(180deg,#f7dfa4,#e2b45f);margin-left:3px}',
      '.ev-dot[hidden]{display:none}',
      '.pn-list{display:flex;flex-direction:column;gap:10px;padding:4px 2px 2px}',
      '.pn-card{border-radius:14px;padding:12px 14px;background:rgba(255,255,255,.035);border:1px solid rgba(239,203,131,.18)}',
      '.pn-card.latest{background:linear-gradient(150deg,rgba(239,203,131,.12),rgba(255,255,255,.03));border-color:rgba(239,203,131,.42)}',
      '.pn-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
      '.pn-head b{font-size:13.5px;color:#f7e6bd}',
      '.pn-head span{font-size:10px;color:#93a89c}',
      '.pn-head em{font-style:normal;font-size:9px;font-weight:900;color:#20160a;background:linear-gradient(180deg,#f7dfa4,#e2b45f);border-radius:999px;padding:2px 7px}',
      '.pn-card ul{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:5px}',
      '.pn-card li{font-size:11.5px;line-height:1.5;color:#cfe1d6}',
      '.pn-foot{padding:10px 2px 2px;font-size:10.5px;color:#8fa697}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------------- 새 버전 띠 ---------------- */
  var barEl = null, pendingBuild = '', pendingVer = '', pendingNote = '';
  function ensureBar() {
    if (barEl && document.body.contains(barEl)) return barEl;
    barEl = document.createElement('div');
    barEl.className = 'updbar';
    barEl.id = 'updBar';
    barEl.hidden = true;
    barEl.setAttribute('role', 'status');
    barEl.setAttribute('aria-live', 'polite');
    barEl.innerHTML = '<span class="ub-ic" aria-hidden="true">✨</span><span class="ub-txt"><b id="updBarTitle">새 버전이 나왔어요</b>' +
      '<small id="updBarSub">지금 화면은 구버전 — 눌러서 바로 바꿀 수 있어요</small></span>' +
      '<button class="ub-go" type="button" id="updGo">🔄 업데이트</button>' +
      '<button class="ub-x" type="button" id="updX" aria-label="닫기">✕</button>';
    document.body.appendChild(barEl);
    barEl.querySelector('#updGo').addEventListener('click', function () { hardUpdate(pendingBuild); });
    barEl.querySelector('#updX').addEventListener('click', function () {
      try { sessionStorage.setItem(DISMISS_KEY, pendingBuild); } catch (e) { /* ignore */ }
      barEl.hidden = true;
    });
    return barEl;
  }
  /* 새 버전/새 빌드 → 화면 맨 위 띠. 문구는 섯다와 같은 결로(버전이 올라갔으면 v표기) */
  function showBar(info) {
    var build = (info && info.build) || '';
    if (!build) return;
    pendingBuild = build;
    pendingVer = (info && info.version) || '';
    pendingNote = (info && info.notes) || '';
    try { if (sessionStorage.getItem(DISMISS_KEY) === build) return; } catch (e) { /* ignore */ }
    var el = ensureBar();
    var title = el.querySelector('#updBarTitle');
    var sub = el.querySelector('#updBarSub');
    var go = el.querySelector('#updGo');
    if (title) {
      title.textContent = (pendingVer && pendingVer !== APP_VERSION)
        ? '새 버전(v' + pendingVer + ')이 업데이트되었어요!'
        : '새 빌드가 올라왔어요!';
    }
    if (sub) {
      sub.textContent = pendingNote
        ? String(pendingNote).slice(0, 110)
        : ('지금 화면 v' + APP_VERSION + ' → 새 빌드 ' + build + ' · 눌러서 바로 바꿀 수 있어요');
    }
    if (go) { go.disabled = false; go.textContent = '🔄 업데이트'; }
    el.hidden = false;
  }

  function clearCaches() {
    try {
      if (window.caches && caches.keys) {
        caches.keys().then(function (keys) {
          keys.forEach(function (k) { try { caches.delete(k); } catch (e) { /* ignore */ } });
        }).catch(function () { /* ignore */ });
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations().then(function (rs) {
          rs.forEach(function (r) { try { r.unregister(); } catch (e) { /* ignore */ } });
        }).catch(function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }
  function hardUpdate(build) {
    var go = barEl && barEl.querySelector('#updGo');
    if (go) { go.disabled = true; go.textContent = '⏳ 업데이트 중…'; }
    clearCaches();
    var u;
    try { u = new URL(location.href); } catch (e) { location.reload(); return; }
    if (build) u.searchParams.set('v', build);
    else u.searchParams.set('v', String(Date.now()));
    u.searchParams.set('_r', String(Date.now()));
    var next = u.toString();
    try { history.replaceState(null, '', next); } catch (e) { /* ignore */ }
    /* 캐시 삭제가 끝날 틈을 아주 짧게 준 뒤 새 주소로 연다 (localStorage 기록은 건드리지 않는다) */
    setTimeout(function () { location.replace(next); }, 60);
  }
  window.HMUpdateNow = hardUpdate;

  /* ---------------- 버전 확인 ---------------- */
  function inRoom() {
    try { return !!(window.Online && window.Online.O && window.Online.O.roomId); } catch (e) { return false; }
  }
  function check() {
    if (!window.fetch) return;
    if (!/^https?:$/.test(location.protocol)) return;
    fetch('./' + VERSION_URL + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var srv = j && j.build ? String(j.build) : '';
        if (!srv || !APP_BUILD || srv === APP_BUILD) return;
        /* 게임 중이든 아니든 판을 끊지 않는다 — 띠만 띄우고, 누를 때 바뀐다.
           (첫 로드 때는 index.html 의 캐시 버스팅이 이미 새 주소로 한 번 열어 준다) */
        showBar({ build: srv, version: j.version || '', notes: j.notes || '' });
      })
      .catch(function () { /* 오프라인 등 → 그냥 진행 */ });
  }

  /* ---------------- 📋 패치 노트 ---------------- */
  var pnHost = null;
  /* v8.2.3 — 노트에 쓴 **굵게** 표시가 별표 그대로 보이던 것을 굵은 글씨로 그린다 */
  function mdBold(t) { return String(t == null ? '' : t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  function buildNotes() {
    return '<div class="pn-list">' + NOTES.map(function (n) {
      return '<section class="pn-card' + (n.latest ? ' latest' : '') + '">' +
        '<div class="pn-head"><b>v' + n.v + '</b><span>' + (n.date || '') + '</span>' +
        (n.latest ? '<em>최신</em>' : '') + '</div>' +
        '<ul>' + n.items.map(function (t) { return '<li>' + mdBold(t) + '</li>'; }).join('') + '</ul>' +
        '</section>';
    }).join('') + '</div>' +
      '<p class="pn-foot">지금 화면 v' + APP_VERSION + ' · 빌드 ' + (APP_BUILD || '—') +
      ' · 새 버전이 나오면 화면 위에 🔄 업데이트 띠가 뜹니다.</p>';
  }
  function openNotes() {
    if (!pnHost) {
      pnHost = document.createElement('div');
      pnHost.className = 'modal meta-modal';
      pnHost.id = 'patchModal';
      pnHost.hidden = true;
      pnHost.innerHTML = '<div class="sheet meta"><div class="sheet-head"><h2>📋 패치 노트</h2>' +
        '<span class="mh-gems">v' + APP_VERSION + ' · 텍사스 홀덤</span>' +
        '<button class="icon-x" type="button" aria-label="닫기" data-pn-close="1">✕</button></div>' +
        '<div class="meta-scroll" id="patchBody"></div></div>';
      document.body.appendChild(pnHost);
      pnHost.addEventListener('click', function (e) {
        if (e.target.closest('[data-pn-close]')) { pnHost.hidden = true; }
      });
    }
    var body = pnHost.querySelector('#patchBody');
    if (body) body.innerHTML = buildNotes();
    pnHost.hidden = false;
    try { if (window.HM && HM.sfx) HM.sfx('open'); } catch (e) { /* ignore */ }
  }
  window.HMOpenNotes = openNotes;

  function bind() {
    /* v8.2.2 — 아래 구석 버전 칩이 index.html 에 박혀 있던 v8.1.1 로 남아 있었다. 실제 버전을 적는다 */
    var vtxt = document.getElementById('verChipText');
    if (vtxt && APP_VERSION) vtxt.textContent = 'v' + APP_VERSION;
    var chip = document.getElementById('verChip');
    if (chip) {
      chip.addEventListener('click', function (e) { e.preventDefault(); openNotes(); });
    }
    var chip2 = document.getElementById('buildChip');
    if (chip2) chip2.addEventListener('click', function (e) { e.preventDefault(); openNotes(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') check();
    });
    window.addEventListener('focus', function () { check(); });
    window.addEventListener('online', function () { check(); });
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(check, POLL_MS);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
