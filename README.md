# AutoTranslatePlus

디스코드 채팅을 자동으로 번역해 주는 BetterDiscord 플러그인.
[AutoTranslate (Snues)](https://github.com/Snusene/BetterDiscordPlugins)를 바탕으로 NampleS가 고쳐 만들었다.

- 번역할 **서버·채널만 골라서** 번역 (우클릭 → "자동 번역")
- **무료 AI 번역**: 앞 대화를 읽고 슬랭·밈까지 자연스럽게 옮긴다 (Gemini 무료 모델을 차례로 돌려 씀)
- 첨부 파일명·링크 미리보기·서버/채널 이름·채널 설명·유저 이름까지 번역
- **마우스를 올리면 원문**이 보인다
- 한 번 AI로 번역한 채팅은 저장해 두고, 다시 볼 때 기다림 없이 바로 보여 준다

---

## 설치 (원클릭)

1. 아래 링크를 눌러 `Install-AutoTranslatePlus.cmd` 를 받는다.

   **https://github.com/NampleS/AutoTranslatePlus/releases/latest/download/Install-AutoTranslatePlus.cmd**

2. 받은 파일을 **더블클릭**한다. "Windows의 PC 보호" 창이 뜨면 **추가 정보 → 실행**.
3. 디스코드 → **사용자 설정(톱니바퀴) → 플러그인(Plugins)** 에서 **AutoTranslatePlus** 를 켠다.

- BetterDiscord 가 먼저 깔려 있어야 한다 → https://betterdiscord.app
- 새 버전이 나오면 **알아서 자동 업데이트**된다. 다시 받을 필요 없다.

> 설치 파일이 하는 일은 단 하나: 최신 `AutoTranslatePlus.plugin.js` 를
> `%APPDATA%\BetterDiscord\plugins\` 에 내려받는 것뿐이다.

---

## 설정하는 법

### 1. 번역할 서버·채널 고르기

- **서버 전체**: 왼쪽 서버 아이콘을 **우클릭 → "자동 번역 (서버 전체)"**
- **채널 하나만**: 채널 이름을 **우클릭 → "자동 번역 (채널)"**
- 서버를 넣고 몇몇 채널만 빼고 싶으면, 그 채널을 우클릭해서 체크를 끄면 된다.
- 넣은 목록은 플러그인 설정의 **"번역할 곳"** 에서 보고 뺄 수 있다.

### 2. 번역 엔진 고르기

플러그인 설정(AutoTranslatePlus 줄의 톱니바퀴) → **번역 엔진**

| 엔진 | 특징 |
|---|---|
| Google | 키 없이 바로 됨. 빠르지만 직역 위주 |
| **무료 모델 (추천)** | Gemini 무료 키 하나로 AI 번역. 말투·슬랭을 자연스럽게 |
| Gemini / Claude / OpenAI 호환 | 직접 고른 모델 하나만 사용 (Claude·OpenAI는 유료) |

### 3. Gemini 무료 키 받기 (3분)

1. 크롬에서 **https://aistudio.google.com/apikey** 에 들어가 구글 계정으로 로그인한다.
   처음이면 이용약관 동의 창이 뜬다 → 동의.
2. **Create API key** (API 키 만들기) 단추를 누른다.
   - 프로젝트를 고르라고 하면 아무거나(기본 프로젝트) 고르면 된다.
   - 프로젝트가 하나도 없다고 나오면: 왼쪽 **Projects → Import projects** 로 프로젝트를 하나 가져온 뒤 다시 누른다.
3. 만들어진 **긴 키 글자를 복사**한다 (옆의 복사 단추).
4. 디스코드 → 플러그인 설정 → 번역 엔진 **"무료 모델"** → **"Gemini API 키"** 칸에 붙여 넣고,
   **칸 바깥을 한 번 클릭**해서 저장한다.
5. 아래 **"연결 시험"** 을 눌러 `번역 (Gemini 3.5 Flash-Lite): …` 처럼 나오면 끝.

**돈이 나가나요?** 카드(결제)를 연결하지 않으면 **나가지 않는다.** 구글은 결제를 연결하고 미리 충전해야만 유료로 바뀐다.
무료 한도를 다 쓰면 그 모델은 잠깐 쉬고 다음 무료 모델로 넘어가며, 전부 쉬는 동안은 Google 번역으로 대신한다.

> 키는 비밀번호처럼 남에게 보여 주지 말 것. 다른 사람이 쓰면 내 무료 한도가 줄어든다.
> 키가 새어 나갔다면 같은 페이지에서 그 키를 지우고 새로 만들면 된다.

### 4. 그 밖에 알아 두면 좋은 것

- **언어 필터**: 기본은 모든 언어를 번역한다. "이것만"으로 바꾸고 일본어를 넣으면 일본어만 번역한다.
- **유저 이름 번역**: 설정 → 화면 글자 → "유저 이름" 으로 끄고 켠다.
- **저장된 번역**: 좋은 AI 번역만 저장된다(Google 번역은 저장 안 함). "모두 지우기"로 비울 수 있다.
- 번역이 이상하면 마우스를 올려 원문을 보면 된다.

---

## 자동 업데이트 (서명 기반)

- 플러그인은 켜진 뒤 잠깐 있다가, 그리고 6시간마다 이 저장소의 `version.json` 을 확인한다.
- 더 높은 버전이 있으면 `AutoTranslatePlus.plugin.js` 를 내려받아,
  **제작자의 ed25519 개인키로 서명된 파일인지 검증한 뒤에만** 자기 자신을 덮어쓴다.
- 설정창 맨 아래에서 자동 업데이트를 끄거나 "지금 업데이트 확인" 을 누를 수 있다.

## 새 버전 내기 (제작자용)

```
node tools/push-plugin.mjs            # 뒷자리 +1, 서명, 내 디스코드 반영, GitHub(main) push
node tools/push-plugin.mjs --minor    # 가운데 자리 +1
node tools/push-plugin.mjs --set 2.0.0
node tools/push-plugin.mjs --local    # GitHub 안 올리고 내 PC에만
node tools/push-plugin.mjs --dry      # 미리보기만
```

개인키 `keys/autotranslateplus-sign.key` 는 제작자 PC에만 있다(`.gitignore`).

## 라이선스

MIT. 원본 AutoTranslate © 2025 Snues.
