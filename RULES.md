# Firestore 규칙 (온라인 방·계정)

Firebase 콘솔 → **Firestore Database → 규칙**에서 기존 `service cloud.firestore { match /databases/{database}/documents { ... } }` **안에** 아래 두 블록을 추가하고 **게시**하세요. (기존 규칙은 지우지 마세요.)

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
```

## 참고

- `holdem_users/{uid}`: 본인 문서만 읽고 쓸 수 있습니다.
- `holdem_rooms/{roomId}`: 로그인한 참가자면 읽고 쓸 수 있습니다(방장이 상태를 갱신하고, 참가자는 `game.pendingAction`·`chat`·`presence`만 기록).
  - 게임 내 채팅은 **방 문서 안의 `chat` 배열(최근 40개)** 로 동기화하므로 **규칙을 바꿀 필요가 없습니다** (기존 `allow update` 로 충분).
  - 진행 중인 방에 들어온 사람은 `seats[].waitingNextHand` 로 표시되고, 다음 핸드부터 좌석에 합류합니다.
  - 새 버전은 상태 변경을 **트랜잭션(`runTransaction`)** 으로 처리합니다. 규칙은 이전과 같아도 되고, 규칙을 바꿀 필요는 없습니다.
  - `location`에는 **소수 3자리(≈110m)로 반올림한 위치**만 저장됩니다. 근처 방 목록을 쓰지 않게 하려면 방 만들 때 `📍 근처 방 공개`를 끄면 됩니다.
  - 홈 대시보드의 `온라인 로비`는 이 읽기 권한으로 `status`가 `waiting`·`playing`인 방을 목록으로 보여 줍니다(방 이름·코드·인원·블라인드). 목록을 막고 싶다면 `allow read`를 본인이 참여한 방으로 좁히면 되고, 그때는 대시보드가 "방 목록을 불러오지 못했어요" 안내로 바뀌고 코드 입장은 그대로 동작합니다.
- `holdem_rooms/{roomId}/hands/{uid}`: **읽기는 본인만**. 쓰기는 방장이 각 참가자의 패를 배분해야 해서 로그인 사용자 전체에 열려 있습니다. (친구끼리 가상 칩으로 노는 용도라 이 정도로 두었습니다. 더 엄격하게 하려면 방장 uid를 방 문서의 `hostUid`와 비교하는 조건을 추가하면 됩니다.)
- 규칙 게시 전에는 방 만들기/입장 시 `permission-denied`가 나며, 앱이 안내 문구와 함께 이 규칙을 복사할 수 있게 보여 줍니다.
