# Firebase 규칙 (v8.2.0 — 실시간 방은 Realtime Database, 돈·기록은 Firestore)

> **v8.2.0부터 방·좌석·게임 상태·내 패·접속 상태·친구 초대는 Realtime Database(RTDB)로 옮겼습니다.**
> 아래 “Realtime Database 규칙”이 실제로 동작에 필요한 규칙이고, 그 뒤의 Firestore 규칙은 계정·순위표용으로 계속 필요합니다.
> (Firestore의 `holdem_rooms` 블록은 이제 쓰지 않지만 남겨 두어도 문제없습니다.)

## Realtime Database 규칙 (콘솔 → Realtime Database → 규칙)

```json
{
  "rules": {
    "room_list": {
      ".read": "auth != null",
      "$code": { ".write": "auth != null" }
    },
    "rooms": {
      "$code": {
        "meta":     { ".read": "auth != null", ".write": "auth != null" },
        "state":    { ".read": "auth != null", ".write": "auth != null" },
        "seats":    { ".read": "auth != null", ".write": "auth != null" },
        "actions":  { ".read": "auth != null", ".write": "auth != null" },
        "chat":     { ".read": "auth != null", ".write": "auth != null" },
        "hands": {
          "$uid": {
            ".read":  "auth != null && auth.uid == $uid",
            ".write": "auth != null"
          }
        }
      }
    },
    "presence": {
      ".read": "auth != null",
      "$uid": { ".write": "auth != null && auth.uid == $uid" }
    },
    "invites": {
      "$uid": {
        ".read":  "auth != null && auth.uid == $uid",
        ".write": "auth != null"
      }
    }
  }
}
```

- `rooms/$code` 에는 `.read`/`.write` 를 주지 않습니다 — 주면 그 아래 `hands/{uid}` 까지 열려 **남의 패를 볼 수 있게** 됩니다. 그래서 방 데이터는 `meta`·`state` 로 나눠 읽고 씁니다(여러 경로 동시 쓰기는 경로별로 검사됩니다).
- `hands/{uid}` 읽기는 본인 계정만. 쓰기는 방장이 딜링해야 해서 로그인 사용자 전체에 열려 있습니다.
- `presence/{uid}` 는 본인만 쓸 수 있고(창을 닫으면 `onDisconnect` 가 `online:false` 로 바꿉니다), `invites/{uid}` 는 받는 사람만 읽습니다.
- 실서버 검증(2026-12-17): 다른 계정으로 `GET /rooms/{코드}/hands/{남의 uid}` → `401 Permission denied`, `GET /rooms/{코드}/hands` 전체 → `401`, `GET /rooms/{코드}` 통째 → `401`.

---

# Firestore 규칙 (계정 · 순위표 — 계속 필요)

Firebase 콘솔 → **Firestore Database → 규칙**에서 기존 `service cloud.firestore { match /databases/{database}/documents { ... } }` **안에** 아래 블록들을 추가하고 **게시**하세요. (기존 규칙은 지우지 마세요.)

```
match /holdem_users/{uid} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}

match /holdem_rooms/{roomId} {
  allow read: if request.auth != null;
  allow create: if request.auth != null;
  allow update, delete: if request.auth != null;

  match /hands/{uid} {
    // 내 홀카드만 읽을 수 있다 (남의 패 훔쳐보기 방지)
    allow read: if request.auth != null && request.auth.uid == uid;
    // 방장이 딜링해야 하므로 쓰기는 로그인 사용자에게 허용
    allow write: if request.auth != null;
  }
}

// v5 — 순위표 · 실시간 접속자 (로그인한 사람끼리 닉네임·칩·꾸미기만 공유)
match /holdem_leaderboard/{uid} {
  allow read: if request.auth != null;
  allow write: if request.auth != null && request.auth.uid == uid;
}
```

## 참고

- `holdem_users/{uid}`: 본인 문서만 읽고 쓸 수 있습니다. **v5의 보석·꾸미기·업적·보스·친구·저장 코드(meta)** 와 **v6의 출석(`att`)·무료 상자 쿨타임(`bx`)·오늘의 특가(`deal`)·NEW 표시(`newItems`)**, **v7의 이벤트 진행/수령(`ev`)·족보 퀴즈(`quiz`)·럭키 카드(`lucky`)·최근 10핸드(`hist`)** 도 이 문서의 `meta` 필드 안에 함께 저장되므로 **규칙을 바꿀 필요가 없습니다.** (v7 이벤트는 서버에 아무것도 쓰지 않고 이 기기 기록으로만 판정합니다.)
- `holdem_rooms/{roomId}`: 로그인한 참가자면 읽고 쓸 수 있습니다(방장이 상태를 갱신하고, 참가자는 `game.pendingAction`·`chat`·`presence`만 기록).
  - 게임 내 채팅은 **방 문서 안의 `chat` 배열(최근 40개)** 로 동기화하므로 **규칙을 바꿀 필요가 없습니다** (기존 `allow update` 로 충분).
  - 진행 중인 방에 들어온 사람은 `seats[].waitingNextHand` 로 표시되고, 다음 핸드부터 좌석에 합류합니다.
  - v5부터 좌석에 `decor`(아바타·테두리·칭호·배경)가 함께 실려 상대 화면에도 꾸미기가 보입니다. 같은 `allow update`로 동작합니다.
  - 새 버전은 상태 변경을 **트랜잭션(`runTransaction`)** 으로 처리합니다. 규칙은 이전과 같아도 되고, 규칙을 바꿀 필요는 없습니다.
  - `location`에는 **소수 3자리(≈110m)로 반올림한 위치**만 저장됩니다. 근처 방 목록을 쓰지 않게 하려면 방 만들 때 `📍 근처 방 공개`를 끄면 됩니다.
  - 홈 대시보드의 `온라인 로비`는 이 읽기 권한으로 `status`가 `waiting`·`playing`인 방을 목록으로 보여 줍니다(방 이름·코드·인원·블라인드). 목록을 막고 싶다면 `allow read`를 본인이 참여한 방으로 좁히면 되고, 그때는 대시보드가 "방 목록을 불러오지 못했어요" 안내로 바뀌고 코드 입장은 그대로 동작합니다.
- `holdem_rooms/{roomId}/hands/{uid}`: **읽기는 본인만**. 쓰기는 방장이 각 참가자의 패를 배분해야 해서 로그인 사용자 전체에 열려 있습니다. (친구끼리 가상 칩으로 노는 용도라 이 정도로 두었습니다. 더 엄격하게 하려면 방장 uid를 방 문서의 `hostUid`와 비교하는 조건을 추가하면 됩니다.)
- `holdem_leaderboard/{uid}`: **v5 순위표·실시간 접속자**가 쓰는 공개 컬렉션입니다.
  - 문서 하나에 `{ lb:'1', uid, name, chips, bank, total, gems, av, fr, ti, bd, st, todayNet, todayRate, hidden, at }` 만 저장합니다(홀카드·연락처·결제 정보 없음). **v6에서 `st`(현재 연승), v7에서 `tg`(플레이 성향 태그) 필드가 더해졌지만 필드 단위 검증이 없어 규칙은 그대로여도 됩니다.**
  - **v8.1(2026-12-17) 📩 온라인 친구 초대도 이 문서를 씁니다.** 초대하는 사람이 **자기 문서**의 `inv` 필드에 `{ sid, to(받는 사람 uid), toName, from, fromUid, room(방 코드), roomName, at, exp(3분 뒤 만료) }` 를 적고, 받는 사람은 이미 구독 중인 순위표 목록에서 `inv.to == 내 uid` 인 초대를 찾습니다. **남의 문서는 읽기만 하므로 규칙을 바꿀 필요가 없습니다** (`allow write: if request.auth.uid == uid` 그대로).
    2026-12-17 실서버 확인: 내 문서 쓰기 200 · 남의 문서 읽기 200 · 남의 문서 쓰기 403 · `lb == '1'` 목록 질의 200.
  - **읽기는 누구나**(`allow read: if true` — 로그인하지 않은 방문자도 서버 전체 순위표를 봅니다), 쓰기는 본인 문서만. 남의 순위표 기록은 고칠 수 없습니다.
  - 순위표는 **접속 중이 아니어도** 서버에 남은 기록으로 표시됩니다(최근 5분 안에 기록한 사람만 초록 점 '접속 중'). 로그인하지 않아도 서버 전체 순위를 읽습니다.
  - **이 블록을 게시하지 않으면** `permission-denied`가 나서 앱은 조용히 **내 기록 한 줄만** 보여 주고, 순위표 하단에 "전체 순위는 Firestore 규칙(read: true)을 게시하면 켜져요" 안내와 `📋 순위표 규칙 복사` 버튼이 뜹니다. 가상의 연습 라이벌(AI)은 채우지 않습니다.
  - **2026-12-16 13:5x KST 실서버 확인**: 이 블록은 **아직 게시되지 않은 상태**였습니다 — 비로그인·로그인 모두 `holdem_leaderboard` 읽기/쓰기가 `PERMISSION_DENIED`이고, 같은 계정으로 `holdem_rooms`는 정상이었습니다(테스트 계정은 확인 후 삭제). 그래서 서버 순위표 기록은 0건이었고, 아래 블록을 콘솔에 **한 번 게시**하면 바로 켜집니다.
    → **2026-12-17 14:4x KST 재확인: 게시되어 정상 동작합니다** (내 문서 쓰기·남의 문서 읽기·`lb=='1'` 목록 질의 모두 200).
  - **주의**: 콘솔 규칙 편집기에서 기존 내용을 지우고 통째로 바꾸지 마세요. 기존 `match /databases/{database}/documents { ... }` **안에** 이 블록만 추가하고 게시합니다(용돈 통장·공부 플래너 등 같은 프로젝트의 다른 앱 규칙을 지우면 그 앱이 깨집니다).
  - 공개 범위: `allow read: if true`이므로 닉네임·칩·꾸미기·오늘 손익이 누구나 읽는 공개 정보가 됩니다(로그인 사용자끼리 공유하던 것과 같은 범위). 홀카드·연락처·결제 정보는 들어가지 않습니다.
  - 순위표에 내 기록을 올리고 싶지 않으면 순위표에서 공개를 끌 수 있습니다(`hidden: true`).
- 규칙 게시 전에는 방 만들기/입장 시 `permission-denied`가 나며, 앱이 안내 문구와 함께 이 규칙을 복사할 수 있게 보여 줍니다.

## 전체 규칙 예시 (기존 앱 + v5 합본)

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /study_planners/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /holdem_users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /holdem_rooms/{roomId} {
      allow read, write: if request.auth != null;
      match /hands/{userId} {
        allow read: if request.auth != null && request.auth.uid == userId;
        allow write: if request.auth != null;
      }
    }
    match /baccarat_users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /baccarat_rooms/{roomId} {
      allow read, create, update, delete: if request.auth != null;
    }
    match /holdem_leaderboard/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```
