# 텍사스 홀덤 (가상 칩)

실제 돈 없이 가상 칩으로만 즐기는 텍사스 홀덤 웹 게임입니다.
**싱글(AI 대전)** 과 **온라인 방(친구와 최대 8명)** 두 가지 모드, 초보자 튜토리얼, 실시간 족보 도우미, 족보표를 제공합니다.

- 라이브: https://kaoruko-dot.github.io/texas-holdem/
- 실제 결제·도박 요소 없음 (가상 칩 전용, 칩이 0이 되면 무료 리필)

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 화면 구조 (테이블·액션·모달·계정/온라인 시트) |
| `styles.css` | 다크 에메랄드 펠트 + 골드 테마, 모바일/데스크톱 반응형 |
| `engine.js` | 홀덤 엔진 (덱/셔플, 5·7장 족보 판정, 키커 비교, 사이드 팟, 스플릿 팟, 베팅 라운드, AI 판단) |
| `app.js` | UI 렌더링, 진행 제어, 튜토리얼·족보표·도우미, 칩 리필 |
| `online.js` | Firebase 계정, 온라인 방(로비·대기실·호스트 권한 진행·비공개 홀카드) |
| `RULES.md` | Firestore 규칙(그대로 붙여넣기용) |
| `manifest.json`, `icon-*.png`, `apple-touch-icon.png` | 홈 화면(PWA) 아이콘 |
| `.nojekyll` | GitHub Pages Jekyll 처리 비활성화 |

## 게임 규칙

- 52장 덱 셔플, 홀 카드 2장, 프리플랍 → 플랍(3장) → 턴(1장) → 리버(1장) → 쇼다운
- 딜러 버튼은 매 핸드 시계방향 순환, SB/BB 자동 징수 (헤즈업은 버튼이 SB)
- 올인·사이드 팟·스플릿 팟, 7장 중 최고 5장 판정(키커 비교), 짧은 올인은 레이즈 재개 없음
- 칩이 0이 되면 무료 리필, AI는 자동 리바이

## 온라인 방

1. 상단 **온라인** → 로그인(또는 새 계정).
   - `allowance-planner` Firebase 프로젝트를 그대로 쓰고, 아이디는 `@allowance.app` 가상 이메일로 만들어집니다. (용돈 플래너·공부 플래너와 같은 계정)
2. **방 만들기**(이름·최대 인원 2~8·블라인드) 또는 **코드로 입장**(6자리) / 링크 `?room=CODE`.
3. 대기실에서 방장이 **AI 추가**로 빈 자리를 채우고 **게임 시작**.
4. 방장 클라이언트가 진행을 맡고(host-authoritative), 참가자는 자기 턴에 액션만 보냅니다. 30초 무응답은 자동 체크/폴드.

### 저장 구조

```
holdem_users/{uid}                  닉네임, 칩 잔액(기본 10,000), 플레이/우승 전적, 리필 횟수
holdem_rooms/{roomId}               방 정보 + 공개 게임 상태
  game.seats[]                      좌석별 칩·베팅·폴드·올인·최근 액션·공개 여부
  game.community / pot / turnSeat / turnId / result / pendingAction
holdem_rooms/{roomId}/hands/{uid}   그 사람의 홀카드 2장 (본인만 읽기)
```

- 홀카드는 `hands/{uid}` 문서에만 저장되고 규칙상 **본인만 읽기** 가능 → 남의 패를 볼 수 없습니다. 쇼다운 때만 `game.seats[].revealed`로 공개됩니다.
- 참가자는 자기 턴에 `game.pendingAction`(턴 식별자 `turnId` 포함)을 쓰고, 방장이 검증·반영해 턴을 진행합니다.

### Firestore 규칙

`RULES.md`의 블록을 Firebase 콘솔 → Firestore Database → 규칙의 `service cloud.firestore { ... }` 안에 추가하세요.
규칙이 없으면 방 만들기·입장 시 `permission-denied(403)`가 나고 화면에 규칙 안내와 복사 버튼이 표시됩니다. (싱글 플레이·튜토리얼·족보표는 규칙과 무관하게 동작)

## 로컬 확인

```bash
python3 -m http.server 8790
# http://127.0.0.1:8790/
```
