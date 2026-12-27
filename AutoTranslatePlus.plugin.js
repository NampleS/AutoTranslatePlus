/**
 * @name AutoTranslatePlus
 * @author NampleS (based on AutoTranslate by Snues)
 * @description 채팅 자동 번역 개선판. 번역할 서버·채널을 골라 추가(우클릭 메뉴), 번역 엔진 선택(Google·Gemini·Claude·OpenAI 호환), LLM 맥락 의역, 첨부 파일명·임베드·서버/채널 이름까지 번역. 마우스를 올리면 원문.
 * @version 1.2.3
 * @source https://github.com/NampleS/AutoTranslatePlus
 * @website https://github.com/NampleS/AutoTranslatePlus
 */

// 원본: AutoTranslate by Snues (MIT) — https://github.com/Snusene/BetterDiscordPlugins

/* 자동 업데이트: GitHub의 version.json을 보고, 제작자 서명(ed25519)이 맞는 파일만 받아 덮어쓴다. */
const UPDATE_PUBLIC_KEY = "MCowBQYDK2VwAyEAZm9aLTP1oHiGjTSzefjbfw/JfI9FUIUQwmYGwqVnIeI=";
const UPDATE_REPO = "NampleS/AutoTranslatePlus";
const UPDATE_RAW_BASE = `https://raw.githubusercontent.com/${UPDATE_REPO}/main`;

const { React } = BdApi;
const h = React.createElement;

const PLUGIN = "AutoTranslatePlus";
const TYPES = new Set([0, 19, 20, 21, 23]);

/* ------------------------------------------------------------------ */
/*  원본에서 가져온 필터 (그대로 유지)                                     */
/* ------------------------------------------------------------------ */

const ASCII_RE = /^[\x20-\x7E]+$/;
const SKIP_RE =
  /^(wdym|wym|wyd|wyll|wyp|omw|otw|omfg|uwu|owo|idgaf|dgaf|idek|ime|istg|iykyk|hmu|ama|til|kys|sus|soz|urw|ynk|zoomer|gigachad|nepo|eta|vid|hru|ezpz|lmaoo|lmaooo|sussy|sumthn|ggez|lul|lulw|imk|iono|icymi|og|smol|ngmi|copium|hopium|mald|wojak|omegalul|monkaw|kekw|rekt|fanum|wonk|bussin|sadge|baes|imba|defo|presh|yote|yike|finna|wat|probly|okies|okayy|ahaha|yaas|mwah|kbai|kbye|wildin|simpin|grindin|daammn|ymd|brainrot|lol|lmao|rofl|smh|ngl|tbh|btw|fyi|pog|bruh)[!?.,]*$/i;
const CONS_RE = /^[bcdfghjklmnpqrstvwxz]{2,6}[!?.,]*$/i;
const HASH_RE = /^[A-Fa-f0-9]{12,}$/;
const RULE_RE = /^[\s\-=*_~`>|[\]()]+$/;
const DICE_RE = /^\d+d\d+(\s*[,+\-=].*)?$/i;
const CJK_RE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

const NOISE_RE =
  /https?:\/\/\S+|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+|\b\d{1,3}(?:\.\d{1,3}){3}\b|\+\d[\d\s().-]{6,}\d|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*|```[\s\S]*?```|`[^`]+`|\|\||<a?:[a-zA-Z0-9_]+:\d+>|<@!?&?\d+>|<#\d+>|<t:-?\d+(?::[tTdDfFR])?>|<\/[^\s>][^>]*:\d+>|<[^>\n]*>|</gi;

const MARK_L = "[ZZZATMK";
const MARK_R = "]";
const MARK_RE = /[\[【［]?\s*Z+ATMK(\d+)\s*[\]】］]?/gi;

function mask(text, offset = 0) {
  const tokens = [];
  return {
    masked: text.replace(
      NOISE_RE,
      (m) => MARK_L + (tokens.push(m) - 1 + offset) + MARK_R,
    ),
    tokens,
    offset,
  };
}

// 개선: 번역기가 표시를 빠뜨려도 링크·이모지·멘션이 사라지지 않게 끝에 붙인다.
function unmask(text, tokens, offset = 0) {
  const used = new Set();
  let out = text.replace(MARK_RE, (_, i) => {
    const k = +i - offset;
    if (tokens[k] === undefined) return "";
    used.add(k);
    return tokens[k];
  });
  const lost = tokens.filter((_, k) => !used.has(k));
  if (lost.length) out = out.replace(/\s+$/, "") + " " + lost.join(" ");
  return out;
}

function junk(text) {
  if (SKIP_RE.test(text) || CONS_RE.test(text)) return true;
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    if (/(.)\1{3,}/.test(text)) return true;
    if (ASCII_RE.test(text) && text.replace(/(.)\1+/g, "$1").length < 3)
      return true;
  }
  const letters = text.match(/\p{L}/gu);
  if (!letters || (letters.length < 2 && !CJK_RE.test(text))) return true;
  if (HASH_RE.test(text) || RULE_RE.test(text) || DICE_RE.test(text))
    return true;
  if (text.length >= 8 && letters.length / text.length < 0.4) return true;
  return words.length >= 3 && words.every((w) => w === words[0]);
}

function shouldSkip(raw, translated) {
  const rawLower = raw.toLowerCase();
  const rawWords = rawLower.match(/\p{L}+/gu);
  if (!rawWords?.length) return false;
  const transLower = translated.toLowerCase();
  const transWords = new Set(transLower.match(/\p{L}+/gu) || []);
  const rawSet = new Set(rawWords);
  if (
    rawWords.every((w) =>
      w.length >= 3 ? transLower.includes(w) : transWords.has(w),
    )
  )
    return true;
  if (
    [...transWords].every((w) =>
      w.length >= 3 ? rawLower.includes(w) : rawSet.has(w),
    )
  )
    return true;
  const removed = [...rawSet].filter((w) => !transWords.has(w));
  return (
    removed.length > 0 &&
    removed.every((w) => SKIP_RE.test(w) || CONS_RE.test(w))
  );
}

/* ------------------------------------------------------------------ */
/*  개선: 글자 모양(문자 체계)으로 미리 걸러서 요청 자체를 줄인다            */
/* ------------------------------------------------------------------ */

const SCRIPT_RE = {
  ko: /\p{Script=Hangul}/u,
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  zh: /\p{Script=Han}/u,
  th: /\p{Script=Thai}/u,
  el: /\p{Script=Greek}/u,
  he: /\p{Script=Hebrew}/u,
  iw: /\p{Script=Hebrew}/u,
  yi: /\p{Script=Hebrew}/u,
  ka: /\p{Script=Georgian}/u,
  hy: /\p{Script=Armenian}/u,
  km: /\p{Script=Khmer}/u,
  lo: /\p{Script=Lao}/u,
  my: /\p{Script=Myanmar}/u,
  si: /\p{Script=Sinhala}/u,
  am: /\p{Script=Ethiopic}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  kn: /\p{Script=Kannada}/u,
  ml: /\p{Script=Malayalam}/u,
  gu: /\p{Script=Gujarati}/u,
  pa: /\p{Script=Gurmukhi}/u,
  bn: /\p{Script=Bengali}/u,
  ru: /\p{Script=Cyrillic}/u,
  uk: /\p{Script=Cyrillic}/u,
  be: /\p{Script=Cyrillic}/u,
  bg: /\p{Script=Cyrillic}/u,
  sr: /\p{Script=Cyrillic}/u,
  mk: /\p{Script=Cyrillic}/u,
  kk: /\p{Script=Cyrillic}/u,
  ky: /\p{Script=Cyrillic}/u,
  mn: /\p{Script=Cyrillic}/u,
  tg: /\p{Script=Cyrillic}/u,
  ar: /\p{Script=Arabic}/u,
  fa: /\p{Script=Arabic}/u,
  ur: /\p{Script=Arabic}/u,
  ps: /\p{Script=Arabic}/u,
  hi: /\p{Script=Devanagari}/u,
  mr: /\p{Script=Devanagari}/u,
  ne: /\p{Script=Devanagari}/u,
};
// 그 언어만 쓰는 글자라서 "이 글자가 대부분이면 그 언어"라고 볼 수 있는 것
const UNIQUE = new Set([
  "ko", "ja", "zh", "th", "el", "he", "iw", "ka", "hy", "km", "lo", "my",
  "si", "am", "ta", "te", "kn", "ml", "gu", "pa",
]);
const KANA_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

const base = (code) => String(code || "").toLowerCase().split(/[-_]/)[0];

function scriptShare(text, lang) {
  const re = SCRIPT_RE[lang];
  const letters = text.match(/\p{L}/gu);
  if (!re || !letters) return 0;
  if (lang === "ja" && !KANA_RE.test(text)) return 0;
  if (lang === "zh" && KANA_RE.test(text)) return 0;
  let n = 0;
  for (const ch of letters) if (re.test(ch)) n++;
  return n / letters.length;
}

// 번역이 안 된 채로 돌아왔는가: 원문 그대로이거나, 원래 언어로 말만 바꿔 쓴 것(실제로 있었음)
// 예: 일본어 문장을 보냈는데 일본어 문장이 옴. "Minecraft"처럼 짧은 라틴 글자 이름은 정상으로 본다.
const lettersOnly = (s) => (String(s).normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]/gu) || []).join("");
function untranslated(orig, text, src, target) {
  const t = base(target);
  if (base(src) === t || scriptShare(orig, t) >= 0.3 || scriptShare(text, t) >= 0.3) return false;
  for (const l of [...UNIQUE, "ru", "ar", "hi"])
    if (base(l) !== t && scriptShare(orig, l) >= 0.5 && scriptShare(text, l) >= 0.5) return true;
  if (lettersOnly(orig) !== lettersOnly(text)) return false;
  return src && src !== "auto" ? orig.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= 4 : false;
}

/* ------------------------------------------------------------------ */
/*  기타 도우미                                                          */
/* ------------------------------------------------------------------ */

function osLocale() {
  return navigator.language.split("-")[0];
}

function langName(code) {
  try {
    return new Intl.DisplayNames([code], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
}

function cap(map, key, value, limit) {
  map.delete(key);
  map.set(key, value);
  while (map.size > limit) map.delete(map.keys().next().value);
}

function hash(s) {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0;
  return (x >>> 0).toString(36);
}

// 스노우플레이크(문자열 ID) 비교
const idLess = (a, b) => a.length < b.length || (a.length === b.length && a < b);

const unwanted = (msg, myId, s) =>
  !TYPES.has(msg.type ?? 0) ||
  (msg.author?.id === myId && !s.mine) ||
  (msg.author?.bot && !s.bots) ||
  !!(msg.webhookId && !msg.applicationId);

const FILE_EXT_RE = /^(.*?)(\.[A-Za-z0-9]{1,8})$/;

/* 메시지 안에서 번역할 화면 글자(첨부 파일명·임베드·투표·스레드 이름) */
const PART_SEL = [
  '[class*="embedAuthorName"]',
  '[class*="embedTitle"]',
  '[class*="embedDescription"]',
  '[class*="embedFieldName"]',
  '[class*="embedFieldValue"]',
  '[class*="embedFooterText"]',
  '[class*="embedProvider"]',
  '[class*="fileNameLink"]',
  '[class*="filenameLinkWrapper"]',
  '[class*="fileName"]',
  '[class*="filename"]',
  '[class*="metadataName"]',
  '[class*="attachmentName"]',
  '[class*="questionText"]',
  '[class*="pollQuestion"]',
  '[class*="answerText"]',
  '[class*="threadName"]',
].join(",");
const FILE_SEL =
  '[class*="fileName"],[class*="filename"],[class*="metadataName"],[class*="attachmentName"]';
// 메시지 위 보낸 사람 이름·답장 미리보기 이름
const USER_SEL = '[id^="message-username-"],[class*="username"]';
// 채널 설명(윗줄)과 설명을 펼친 창
const TOPIC_SEL = '[class*="topic"],[class*="Topic"],[role="dialog"]';
// '그 밖의 글자 전부'에서 빼는 곳: 시간·반응 수·답장 미리보기 글자(원래 메시지 번역을 같이 씀)·
// 왼쪽 서버 목록과 말풍선(다른 서버 이름)·사용자 설정 화면·화면 읽기 전용 글자
const GENERIC_SKIP_SEL = [
  "time",
  '[class*="timestamp"]',
  '[class*="reactionCount"]',
  '[class*="repliedTextContent"]',
  '[class*="repliedTextPlaceholder"]',
  '[data-list-item-id^="guildsnav___"]',
  'nav[class*="guilds"]',
  '[class*="tooltip"]',
  '[class*="standardSidebarView"]',
  '[class*="hiddenVisually"]',
  '[class*="keyboardShortcut"]',
  ".bd-addon-list,.bd-settings,.bd-modal",
].join(",");
// 건드리면 안 되는 곳: 본문(React가 따로 번역), 입력창, 코드, 이 플러그인 설정창
const EXCLUDE_SEL =
  '.at-outer,.at-reply,.at-panel,[id^="message-content-"],[contenteditable="true"],textarea,input,code,pre,[class*="markup"][role="textbox"]';

const CLAUDE_MODELS = [
  { value: "claude-opus-5-5", label: "Claude Opus 5.5 (기본 · 가장 자연스러움)" },
  { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (중간)" },
  { value: "claude-haiku-5-5", label: "Claude Haiku 5.5 (저렴 · 빠름)" },
];
const CLAUDE_FALLBACK_MODELS = /^claude-(opus-5|sonnet-5-5|fable-5)/;

/* 무료 모델 로테이션: 위에서부터 쓰고, 실패하거나 한도에 걸린 모델은 잠시 쉬게 하고 다음 모델로.
   (2026-12 공식 문서 기준. Gemini 키 하나로 위 5개, OpenRouter·Groq 키를 넣으면 아래 3개가 더해진다) */
const FREE_MODELS = [
  { id: "gm-35fl", provider: "gemini", model: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", note: "빠름 · 1순위", json: true, save: true },
  { id: "gm-g4-31", provider: "gemini", model: "gemma-4-31b-it", label: "Gemma 4 31B", note: "Gemma (무료 모델)", json: false, save: true },
  { id: "gm-g4-26", provider: "gemini", model: "gemma-4-26b-a4b-it", label: "Gemma 4 26B A4B", note: "Gemma · 가벼움", json: false, save: false },
  { id: "gm-36f", provider: "gemini", model: "gemini-3.6-flash", label: "Gemini 3.6 Flash", note: "가장 똑똑함 · 하루 한도 적음", json: true, save: true },
  { id: "gm-31fl", provider: "gemini", model: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", note: "예비", json: true, save: false },
  { id: "or-free", provider: "openrouter", model: "openrouter/free", label: "OpenRouter 무료 라우터", note: "OpenRouter 키 필요 · 모델이 그때그때 달라짐", json: false, save: false },
  { id: "gq-oss", provider: "groq", model: "openai/gpt-oss-120b", label: "Groq GPT-OSS 120B", note: "Groq 키 필요", json: false, save: true },
  { id: "gq-llama", provider: "groq", model: "llama-3.3-70b-versatile", label: "Groq Llama 3.3 70B", note: "Groq 키 필요", json: false, save: false },
];
// 번역 저장 기본값 (Google 번역은 언제나 저장 안 함)
const SAVE_ENGINE_DEFAULT = { claude: true, gemini: true, openai: false };
const SAVE_DIR = "AutoTranslatePlusCache";
const MSG_PER_CHANNEL = 5000; // 채널 하나에 남길 메시지 번역 수
const TEXT_MAX = 30000; // 이름·파일명·임베드 번역 수

const FREE_BASE = {
  openrouter: "https://openrouter.ai/api/v1",
  groq: "https://api.groq.com/openai/v1",
};

const ENGINES = [
  { label: "Google 번역", value: "google" },
  { label: "무료 모델", value: "free" },
  { label: "Gemini", value: "gemini" },
  { label: "Claude", value: "claude" },
  { label: "OpenAI 호환", value: "openai" },
];

const DEFAULTS = {
  skipLangs: [],
  invert: false,
  targetLang: null,
  dms: false,
  bots: false,
  mine: true,
  targets: [], // { id, type: "guild" | "channel", guildId, on }
  engine: "google",
  gemini: { key: "", model: "gemini-3.5-flash-lite" },
  claude: { key: "", model: "claude-opus-5-5" },
  openai: { key: "", model: "", baseUrl: "https://api.openai.com/v1" },
  free: { disabled: [], openrouterKey: "", groqKey: "", save: {} },
  saveEngine: {},
  saveTranslations: true,
  autoUpdate: true,
  style: "natural",
  customPrompt: "",
  contextCount: 8,
  fallback: true,
  translateParts: true,
  translateNames: true,
  translateUsers: true,
  translateReplies: true,
  translateAll: true,
  seen: false,
  migrated: false,
};

/* ------------------------------------------------------------------ */
/*  작은 UI 조각                                                         */
/* ------------------------------------------------------------------ */

function Pills({ options, value, onChange }) {
  return h(
    "div",
    { className: "at-pills" },
    options.map((o) =>
      h(
        "div",
        {
          key: o.label,
          className: "at-pill",
          onClick: () => onChange(o.value),
          ...(o.value === value && { "data-on": "" }),
        },
        o.label,
      ),
    ),
  );
}

// 칸을 벗어날 때만 저장 (글자 하나마다 설정 파일을 쓰지 않게)
function Field({ value, onCommit, placeholder, password, multiline }) {
  const [v, setV] = React.useState(value || "");
  React.useEffect(() => setV(value || ""), [value]);
  const props = {
    className: "at-input",
    value: v,
    placeholder,
    spellCheck: false,
    onChange: (e) => setV(e.target.value),
    onBlur: () => v !== (value || "") && onCommit(v.trim()),
  };
  if (multiline) return h("textarea", { ...props, rows: 3 });
  return h("input", { ...props, type: password ? "password" : "text" });
}

function Translated({ msg, original, extras, plugin }) {
  const id = msg.id;
  const ref = React.useRef(null);
  const subscribe = React.useCallback((cb) => plugin.sub(id, cb), [id]);
  React.useSyncExternalStore(subscribe, () => plugin.subs.get(id)?.v ?? 0);
  React.useEffect(() => {
    const node = ref.current?.closest('[id^="chat-messages-"]');
    if (!node) return;
    plugin.watch(node, msg);
    return () => plugin.unwatch(node);
  }, [msg]);
  let t = plugin.cache.get(id);
  // 저장해 둔 번역이 있으면 첫 화면부터 바로 번역문 (요청·기다림 없음)
  if (!(t && t.raw === (msg.content || ""))) t = plugin.fromSaved(msg) || t;
  const ready = t && t.raw === (msg.content || "");
  const content = ready ? plugin.render(t, extras) : [original, ...extras];
  return h("span", { ref, style: { display: "contents" } }, content);
}

// 답장 위에 뜨는 원문 미리보기: 원래 메시지와 같은 번역을 함께 쓴다 (같은 글을 두 번 번역하지 않음)
function ReplyText({ msg, original, plugin }) {
  const id = msg.id;
  const subscribe = React.useCallback((cb) => plugin.sub(id, cb), [id]);
  React.useSyncExternalStore(subscribe, () => plugin.subs.get(id)?.v ?? 0);
  const [hover, setHover] = React.useState(false);
  const raw = msg.content || "";
  let t = plugin.cache.get(id);
  if (!(t && t.raw === raw)) t = plugin.fromSaved(msg) || t;
  const ready = !!(t && t.raw === raw);
  React.useEffect(() => {
    if (!ready && plugin.considerReply(msg)) plugin.notify(id);
  }, [id, raw, ready]);
  if (!ready) return h(React.Fragment, null, original);
  return h(
    "span",
    {
      className: "at-reply",
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
    },
    hover ? original : plugin.parse(t).text,
  );
}

const CSS = `
      .at-outer {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }
      .at-trans,
      .at-orig {
        grid-area: 1 / 1;
        min-width: 0;
      }
      .at-orig { visibility: hidden; }
      [id^="chat-messages-"]:hover .at-orig { visibility: visible; }
      [id^="chat-messages-"]:hover .at-trans { visibility: hidden; }
      .at-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 6px 4px 10px;
        background: var(--background-mod-strong);
        color: var(--text-default);
        border-radius: 3px;
        font-size: 0.875rem;
        line-height: 20px;
      }
      .at-close {
        cursor: pointer;
        padding: 0 4px;
        font-size: 1rem;
        line-height: 1;
        opacity: 0.7;
      }
      .at-close:hover { opacity: 1; }
      .at-panel :is(.bd-setting-note:empty, .bd-setting-divider) { display: none; }
      .at-card {
        background: var(--background-mod-muted);
        border: 1px solid var(--border-muted);
        border-radius: 8px;
        padding: 16px;
        margin-top: 16px;
      }
      .at-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }
      .at-label { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .at-body { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
      .at-add { display: inline-flex; }
      .at-add .bd-select {
        display: inline-flex;
        padding: 4px 10px;
        background: var(--background-mod-subtle);
        border: none;
        border-radius: 3px;
        min-width: 0;
        font-size: 0.875rem;
        line-height: 20px;
        color: var(--text-muted);
        transition: background 0.15s ease, color 0.15s ease;
      }
      .at-add .bd-select-arrow { display: none; }
      .at-add .bd-select:hover { background: var(--background-mod-strong); color: var(--text-default); }
      .at-pills {
        display: inline-flex;
        flex-wrap: wrap;
        background: var(--background-mod-subtle);
        border-radius: 4px;
        padding: 2px;
      }
      .at-pill {
        padding: 5px 12px;
        color: var(--text-muted);
        border-radius: 3px;
        cursor: pointer;
        text-align: center;
        transition: background 0.2s, color 0.15s ease;
      }
      .at-pill[data-on] { background: var(--bd-brand); color: var(--white); }
      .at-pill:hover:not([data-on]) { color: var(--text-default); }
      .at-title {
        color: var(--text-muted);
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
      }
      .at-hint { font-size: 12px; line-height: 1.5; color: var(--text-muted); }
      .at-row-field { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
      .at-row-field > .at-title { text-transform: none; }
      .at-input {
        width: 100%;
        box-sizing: border-box;
        padding: 8px 10px;
        border-radius: 4px;
        border: 1px solid var(--border-muted);
        background: var(--background-mod-subtle);
        color: var(--text-default);
        font-size: 14px;
        font-family: inherit;
        resize: vertical;
      }
      .at-input:focus { outline: 2px solid var(--bd-brand); outline-offset: -1px; }
      .at-btn {
        display: inline-flex;
        align-items: center;
        padding: 6px 14px;
        border-radius: 4px;
        background: var(--bd-brand);
        color: var(--white);
        font-size: 14px;
        cursor: pointer;
        user-select: none;
      }
      .at-btn[data-busy] { opacity: 0.6; cursor: wait; }
      .at-test { display: flex; align-items: center; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
      .at-test-out { font-size: 13px; color: var(--text-default); white-space: pre-wrap; }
      .at-tgt-list {
        max-height: clamp(160px, 60vh - 360px, 320px);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--scrollbar-auto-thumb) transparent;
        margin-top: 10px;
      }
      .at-tgt {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 4px;
      }
      .at-tgt:hover { background: var(--interactive-background-hover); }
      .at-tgt-icon {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: var(--background-mod-strong);
        color: var(--text-muted);
        font-weight: 700;
      }
      .at-tgt-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .at-tgt-name {
        color: var(--text-default);
        font-size: 14px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .at-tgt-sub {
        color: var(--text-muted);
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .at-state {
        flex-shrink: 0;
        font-size: 12px;
        padding: 3px 8px;
        border-radius: 10px;
        cursor: pointer;
        user-select: none;
      }
      .at-state[data-on] { background: var(--bd-brand); color: var(--white); }
      .at-state:not([data-on]) { background: var(--background-mod-strong); color: var(--text-muted); }
      .at-empty { color: var(--text-muted); font-size: 13px; padding: 10px 4px; }
    `;

/* ------------------------------------------------------------------ */
/*  본체                                                                */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  번역 저장소: plugins\AutoTranslatePlusCache\                         */
/*   <채널ID>.json = 그 채널 메시지 번역 { 메시지ID: [원문, 번역, 원어, 모델, 번역언어] } */
/*   _text.json   = 이름·파일명·임베드 번역 { "언어|종류|원문": [번역, 원어, 모델] }  */
/*  (BD의 fs는 덧붙여 쓰기가 없어서 채널별로 작게 나눠 통째로 쓴다)            */
/* ------------------------------------------------------------------ */

class TStore {
  constructor(logger) {
    this.log = logger;
    this.shards = new Map();
    this.dirty = new Set();
    try {
      this.fs = require("fs");
      this.path = require("path");
      this.dir = this.path.join(BdApi.Plugins.folder, SAVE_DIR);
    } catch (e) {
      this.fs = null;
      this.log?.warn("저장소를 쓸 수 없어요", e);
    }
  }

  file(name) {
    return this.path.join(this.dir, name + ".json");
  }

  shard(name) {
    let s = this.shards.get(name);
    if (s) return s;
    s = {};
    if (this.fs) {
      try {
        const f = this.file(name);
        if (this.fs.existsSync(f)) s = JSON.parse(this.fs.readFileSync(f, "utf8")) || {};
      } catch (e) {
        this.log?.warn(`저장된 번역 읽기 실패: ${name}`, e);
        s = {};
      }
    }
    this.shards.set(name, s);
    return s;
  }

  getMsg(cid, mid) {
    if (!cid || !mid) return null;
    return this.shard(cid)[mid] || null;
  }

  putMsg(cid, mid, entry) {
    if (!cid || !mid) return;
    const s = this.shard(cid);
    s[mid] = entry;
    const keys = Object.keys(s);
    // 넘치면 오래된(작은 ID) 것부터 덜어 낸다
    if (keys.length > MSG_PER_CHANNEL * 1.1) {
      keys.sort((a, b) => (idLess(a, b) ? -1 : 1));
      for (const k of keys.slice(0, keys.length - MSG_PER_CHANNEL)) delete s[k];
    }
    this.touch(cid);
  }

  getText(k) {
    return this.shard("_text")[k] || null;
  }

  putText(k, entry) {
    const s = this.shard("_text");
    delete s[k];
    s[k] = entry;
    const keys = Object.keys(s);
    if (keys.length > TEXT_MAX * 1.1)
      for (const old of keys.slice(0, keys.length - TEXT_MAX)) delete s[old];
    this.touch("_text");
  }

  touch(name) {
    this.dirty.add(name);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 5000);
  }

  flush() {
    clearTimeout(this.timer);
    if (!this.fs || !this.dirty.size) return;
    try {
      if (!this.fs.existsSync(this.dir)) this.fs.mkdirSync(this.dir, { recursive: true });
    } catch (e) {
      this.log?.warn("저장 폴더를 만들지 못했어요", e);
      return;
    }
    for (const name of this.dirty) {
      const f = this.file(name);
      const data = JSON.stringify(this.shards.get(name) || {});
      try {
        this.fs.writeFileSync(f + ".tmp", data, "utf8");
        try {
          this.fs.renameSync(f + ".tmp", f);
        } catch {
          this.fs.writeFileSync(f, data, "utf8");
          try {
            this.fs.unlinkSync(f + ".tmp");
          } catch {}
        }
      } catch (e) {
        this.log?.warn(`번역 저장 실패: ${name}`, e);
      }
    }
    this.dirty.clear();
  }

  stats() {
    let files = 0, bytes = 0;
    if (this.fs) {
      try {
        if (this.fs.existsSync(this.dir))
          for (const n of this.fs.readdirSync(this.dir)) {
            if (!n.endsWith(".json")) continue;
            files++;
            bytes += this.fs.statSync(this.path.join(this.dir, n)).size;
          }
      } catch {}
    }
    return { files, bytes };
  }

  clear() {
    clearTimeout(this.timer);
    this.shards.clear();
    this.dirty.clear();
    if (!this.fs) return;
    try {
      if (this.fs.existsSync(this.dir))
        for (const n of this.fs.readdirSync(this.dir))
          if (n.endsWith(".json") || n.endsWith(".tmp")) this.fs.unlinkSync(this.path.join(this.dir, n));
    } catch (e) {
      this.log?.warn("저장된 번역 지우기 실패", e);
    }
  }
}

module.exports = class AutoTranslatePlus {
  constructor(meta) {
    this.version = "1.2.3";
    this.diag = {};
    this.api = new BdApi(meta.name);
    this.cache = new Map(); // 메시지 ID → 번역 (본문 표시용)
    this.tcache = new Map(); // 글자 → 번역 (같은 글자는 한 번만 번역)
    this.inflight = new Map(); // 지금 번역 중인 글자 → 결과를 기다리는 곳
    this.queue = [];
    this.pending = new Set();
    this.skipped = new Map();
    this.failed = new Map(); // 메시지 ID → { raw, n, until } 잠깐 실패해서 나중에 다시 해 볼 것
    this.failTimer = null;
    this.controllers = new Set();
    this.subs = new Map();
    this.active = this.paused = this.busy = false;
    this.backoff = 0;
    this.label = null;
    this.langNames = {};
    this.paDownUntil = 0;
    this.llmDownUntil = 0;
    this.targetMap = new Map();
    this.nameIndex = new Set();
    this.menuUnpatches = [];
    const saved = this.api.Data.load("settings") || {};
    this.settings = {
      ...DEFAULTS,
      ...saved,
      gemini: { ...DEFAULTS.gemini, ...saved.gemini },
      claude: { ...DEFAULTS.claude, ...saved.claude },
      openai: { ...DEFAULTS.openai, ...saved.openai },
      free: { ...DEFAULTS.free, ...saved.free },
    };
    this.userIndex = new Set();
    this.freeDown = {}; // 무료 모델 ID → 다시 써 볼 시각
    this.freeFails = {};
    this.freeLast = null;
    this.rebuildTargets();
  }

  /* ---------------- 시작·종료 ---------------- */

  start() {
    this.updateGen = (this.updateGen || 0) + 1;
    this.scheduleUpdateChecks(this.updateGen);
    const S = BdApi.Webpack.Stores;
    this.LocaleStore = S.LocaleStore;
    this.UserStore = S.UserStore;
    this.ChannelStore = S.ChannelStore;
    this.GuildStore = S.GuildStore;
    this.SortedGuildStore = S.SortedGuildStore;
    this.MessageStore = S.MessageStore;
    this.SelectedChannelStore = S.SelectedChannelStore;
    this.myId = this.UserStore.getCurrentUser()?.id;
    this.active = true;
    this.visible = new Set();
    this.observed = new WeakMap();
    this.observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const msg = this.observed.get(e.target);
        if (!msg) continue;
        if (e.isIntersecting) {
          this.visible.add(msg.id);
          if (this.consider(msg)) this.notify(msg.id);
        } else this.visible.delete(msg.id);
      }
    });
    this.migrate();
    this.openStore();
    this.targetLang = this.resolve(this.settings.targetLang);
    this.prepLang();

    this.api.DOM.addStyle(CSS);

    this.wait = new AbortController();
    BdApi.Webpack.waitForModule(
      (e) => {
        const s = e?.type?.toString();
        return (
          s?.includes("SEND_FAILED") && s.includes("contentRef") && e.compare
        );
      },
      { signal: this.wait.signal },
    ).then((MessageContent) => {
      if (!this.active || !MessageContent) return;
      const W = BdApi.Webpack;
      const Parser = W.getModule(W.Filters.byKeys("parse", "parseTopic"));
      const styles = W.getModule(
        (m) => m?.edited && m?.messageContent && m?.contents,
      );
      if (!Parser || !styles) {
        this.api.Logger.error("Parser or styles module missing");
        return;
      }
      this.edited = styles.edited;
      this.GuildIcon = W.getModule(
        (m) => {
          if (typeof m !== "function") return false;
          const s = m.toString();
          return s.includes("getGuildIconURL") && s.includes("acronym");
        },
        { searchExports: true },
      );
      this.modules = { MessageContent, Parser };
      if (this.settings.seen) this.patch();
      else this.notice();
    });

    this.onLocale = () => {
      const cur = this.settings.targetLang;
      if (cur && cur !== "_discord") return;
      const loc = this.resolve(cur);
      if (!loc || loc === this.targetLang) return;
      this.targetLang = loc;
      this.reset();
      this.prepLang();
      this.refresh();
    };
    this.LocaleStore.addChangeListener(this.onLocale);

    this.onChannels = () => {
      clearTimeout(this.nameTimer);
      this.nameTimer = setTimeout(() => this.rebuildNames(), 2000);
    };
    this.ChannelStore.addChangeListener(this.onChannels);
    this.GuildMemberStore = S.GuildMemberStore;
    this.onMembers = () => {
      clearTimeout(this.userTimer);
      this.userTimer = setTimeout(() => this.rebuildUsers(), 3000);
    };
    this.GuildMemberStore?.addChangeListener(this.onMembers);
    this.rebuildNames();

    this.patchMenus();
    this.startDom();
    this.checkOriginal();
  }

  stop() {
    clearInterval(this.diagTimer);
    this.updateGen = (this.updateGen || 0) + 1;
    clearTimeout(this.updateCheckTimer);
    this.active = false;
    this.wait?.abort();
    for (const c of this.controllers) c.abort();
    this.controllers.clear();
    this.observer?.disconnect();
    this.observer = null;
    this.observed = null;
    this.visible = null;
    this.LocaleStore?.removeChangeListener(this.onLocale);
    this.ChannelStore?.removeChangeListener(this.onChannels);
    this.GuildMemberStore?.removeChangeListener(this.onMembers);
    clearTimeout(this.pauseTimer);
    clearTimeout(this.drainTimer);
    clearTimeout(this.nameTimer);
    clearTimeout(this.userTimer);
    clearTimeout(this.saveTimer);
    this.store?.flush();
    this.pauseTimer = this.drainTimer = null;
    this.paused = this.busy = false;
    for (const u of this.menuUnpatches) {
      try {
        u();
      } catch {}
    }
    this.menuUnpatches = [];
    this.stopDom();
    this.api.Patcher.unpatchAll();
    this.api.DOM.removeStyle();
    this.reset();
    this.subs.clear();
    this.refreshPanel = null;
  }

  reset() {
    this.cache.clear();
    this.tcache.clear();
    this.inflight.clear();
    this.queue = [];
    this.backoff = 0;
    this.pending.clear();
    this.skipped.clear();
    this.failed.clear();
    clearTimeout(this.failTimer);
    this.failTimer = null;
    this.label = null;
    this.langNames = {};
    this.resetDom();
  }

  // 원본 AutoTranslate 설정을 처음 한 번 가져온다 (꺼 둔 서버 목록 → 켤 서버 목록)
  migrate() {
    if (this.settings.migrated) return;
    const patch = { migrated: true };
    let n = 0;
    try {
      const old = BdApi.Data.load("AutoTranslate", "settings");
      if (old && !this.settings.targets.length) {
        const off = new Set(old.disabledGuilds || []);
        const guilds = Object.values(this.GuildStore.getGuilds() || {});
        patch.targets = guilds
          .filter((g) => !off.has(g.id))
          .map((g) => ({ id: g.id, type: "guild", guildId: g.id, on: true }));
        n = patch.targets.length;
        for (const k of ["skipLangs", "invert", "targetLang", "dms", "bots"])
          if (old[k] !== undefined) patch[k] = old[k];
        if (old.seen) patch.seen = true;
      }
    } catch (e) {
      this.api.Logger.warn("기존 설정 가져오기 실패", e);
    }
    this.mutate(patch);
    this.rebuildTargets();
    if (n)
      BdApi.UI.showToast(
        `기존 AutoTranslate에서 켜져 있던 서버 ${n}개를 가져왔어요`,
        { type: "info" },
      );
  }

  // 원본과 같이 켜 두면 번역이 겹치므로 끌지 묻는다
  checkOriginal() {
    try {
      if (!BdApi.Plugins.isEnabled("AutoTranslate")) return;
    } catch {
      return;
    }
    BdApi.UI.showConfirmationModal(
      PLUGIN,
      "원본 AutoTranslate도 켜져 있어요. 둘 다 켜 두면 번역이 겹쳐 보입니다. 원본을 끌까요? (지우지는 않아요)",
      {
        confirmText: "원본 끄기",
        cancelText: "그대로 두기",
        onConfirm: () => BdApi.Plugins.disable("AutoTranslate"),
      },
    );
  }

  /* ---------------- 본문 메시지 ---------------- */

  // 답장 위 미리보기: 디스코드는 본문(MessageContent)과 다른 '답장 상자' 부품에 글자(content)를 넘겨 그린다.
  // 그 부품에 들어가는 content를 번역문으로 바꿔 끼운다. 번역은 원래 메시지와 같은 것을 쓴다.
  patchReplies() {
    const src = (x) => {
      try {
        if (typeof x === "function") return x.toString();
        if (typeof x?.type === "function") return x.type.toString();
        if (typeof x?.render === "function") return x.render.toString();
      } catch {}
      return "";
    };
    const isReplyBox = (x) => {
      const s = src(x);
      return (
        s.includes("isReplySpineClickable") &&
        s.includes("repliedAuthor") &&
        s.includes("referencedMessage") &&
        s.includes("content")
      );
    };
    let found = null;
    try {
      found = BdApi.Webpack.getWithKey(isReplyBox, { searchExports: true });
    } catch (e) {
      this.diag.replyError = String(e?.message || e);
    }
    const [mod, key] = found || [];
    const comp = mod?.[key];
    if (!comp) {
      this.diag.replyBox = "못 찾음";
      this.api.Logger.warn("답장 상자 부품을 못 찾았어요 — 답장 미리보기는 번역 안 함");
      return;
    }
    const kind = typeof comp === "function" ? "함수" : typeof comp.type === "function" ? "memo" : "forwardRef";
    const [obj, method] = kind === "함수" ? [mod, key] : kind === "memo" ? [comp, "type"] : [comp, "render"];
    this.diag.replyBox = `찾음 (${kind}, 키 ${key})`;
    this.diag.replyCalls = 0;
    this.diag.replyWrapped = 0;
    this.api.Patcher.before(obj, method, (_, args) => {
      this.diag.replyCalls++;
      const props = args[0];
      if (!this.settings.translateReplies || !props || props.content == null) return;
      const m = props.referencedMessage?.message;
      if (!m?.id || !m.content || unwanted(m, this.myId, this.settings)) return;
      if (!this.allowed(this.ChannelStore.getChannel(m.channel_id))) return;
      this.diag.replyWrapped++;
      const orig = props.content;
      args[0] = {
        ...props,
        content: h(
          BdApi.Components.ErrorBoundary,
          { name: PLUGIN, fallback: orig },
          h(ReplyText, { msg: m, original: orig, plugin: this }),
        ),
      };
    });
  }

  writeDiag() {
    try {
      const fs = require("fs");
      const path = require("path");
      const lines = [
        `AutoTranslatePlus v${this.version} 진단 ${new Date().toLocaleString("ko-KR")}`,
        `답장 상자 부품: ${this.diag.replyBox || "-"}${this.diag.replyError ? " / 오류 " + this.diag.replyError : ""}`,
        `답장 상자 그린 횟수: ${this.diag.replyCalls ?? "-"} / 번역 끼운 횟수: ${this.diag.replyWrapped ?? "-"}`,
        `답장 번역 요청: ${this.diag.replyRequests || 0} / 이미 있던 번역 재사용: ${this.diag.replyReused || 0}`,
        `AI가 번역하지 않고 돌려줘 다시 한 횟수: ${this.diag.echo || 0} / 잠깐 실패해 다시 기다리는 메시지: ${this.failed.size}`,
      ];
      fs.writeFileSync(path.join(BdApi.Plugins.folder, "AutoTranslatePlus.diag.txt"), lines.join("\n") + "\n", "utf8");
    } catch {}
  }

  patch() {
    const { MessageContent, Parser } = this.modules;
    this.parser = Parser;
    this.patchReplies();
    clearInterval(this.diagTimer);
    this.diagTimer = setInterval(() => this.writeDiag(), 15000);
    setTimeout(() => this.writeDiag(), 5000);

    this.api.Patcher.after(MessageContent, "type", (_, [props], ret) => {
      const msg = props?.message;
      if (!msg?.id) return;
      if (!Array.isArray(ret?.props?.children)) return;
      const kids = ret.props.children;
      const i = kids.findIndex((c) => Array.isArray(c));
      if (i < 0) return;

      // 개선: 답장 미리보기도 이미 번역된 메시지면 번역문으로 보여준다
      if (props.className?.includes("repliedTextContent")) {
        if (!this.settings.translateReplies) return;
        const orig = kids[i];
        kids[i] = h(
          BdApi.Components.ErrorBoundary,
          { key: "at-reply", name: PLUGIN, fallback: orig },
          h(ReplyText, { msg, original: orig, plugin: this }),
        );
        return;
      }

      if (unwanted(msg, this.myId, this.settings)) return;
      const orig = kids[i];
      const extras = kids.filter((_, j) => j !== i);
      ret.props.children = [
        h(
          BdApi.Components.ErrorBoundary,
          { name: PLUGIN, fallback: orig },
          h(Translated, {
            key: "at-content",
            msg,
            original: orig,
            extras,
            plugin: this,
          }),
        ),
      ];
    });
  }

  // 답장 미리보기에서 원래 메시지를 번역할 때. 원래 메시지 번역과 같은 기억·요청을 쓴다
  considerReply(msg) {
    if (!this.active || !msg?.id || unwanted(msg, this.myId, this.settings)) return false;
    const before = this.pending.has(msg.id) || !!this.cache.get(msg.id);
    const r = !!this.consider(msg, true);
    if (!before && this.pending.has(msg.id)) this.diag.replyRequests = (this.diag.replyRequests || 0) + 1;
    else this.diag.replyReused = (this.diag.replyReused || 0) + 1;
    return r;
  }

  consider(msg, force) {
    if (!force && !this.visible?.has(msg.id)) return;
    const id = msg.id;
    const raw = msg.content || "";
    const channel_id = msg.channel_id;
    const translation = this.cache.get(id);
    if (translation && translation.raw === raw) return;

    const skipEntry = this.skipped.get(id);
    if (skipEntry && skipEntry.raw === raw) return;
    if (this.pending.has(id)) return;
    const failed = this.failed.get(id);
    if (failed && failed.raw === raw && failed.until > Date.now()) return;

    const stripped = raw.replace(NOISE_RE, "").trim();

    if (translation) {
      if (stripped === translation.stripped) {
        translation.raw = raw;
        translation.parsed = null;
        return true;
      }
      this.cache.delete(id);
    }

    if (skipEntry) {
      if (stripped === skipEntry.stripped) {
        skipEntry.raw = raw;
        return;
      }
      this.skipped.delete(id);
    }

    if (this.skip(msg, stripped)) {
      cap(this.skipped, id, { raw, stripped, channel_id }, 1000);
      return;
    }

    const opts = {
      kind: "msg",
      channel_id,
      msgId: id,
      author: msg.author?.globalName || msg.author?.username || "",
      check: () => this.allowed(this.ChannelStore.getChannel(channel_id)),
    };
    // 같은 글자를 이미 번역했으면 요청 없이 바로 보여준다
    const keep = (res) => {
      if (!this.accept(id, raw, stripped, channel_id, res)) return false;
      // 좋은 AI 번역만 메시지 ID로 디스크에 남긴다 (Google·약한 모델은 남기지 않음)
      if (this.settings.saveTranslations && this.worthSaving(res))
        this.store?.putMsg(channel_id, id, [raw, res.text, res.src, res.model || "", this.targetLang]);
      return true;
    };
    const hit = this.peek(raw, opts.kind);
    if (hit !== undefined) return hit ? keep(hit) : (this.accept(id, raw, stripped, channel_id, hit), false);
    this.pending.add(id);
    const target = this.targetLang;
    this.request(raw, opts).then((res) => {
      this.pending.delete(id);
      if (!this.active || target !== this.targetLang) return;
      // 연결이 끊기는 등 잠깐 실패한 것은 "번역 안 함"으로 굳히지 않고 나중에 다시 한다
      if (res === undefined) return this.retryLater(id, raw);
      this.failed.delete(id);
      if (keep(res)) this.notify(id);
    });
  }

  // 1분 뒤부터 두 배씩(최대 30분) 늘려 가며 다시 시도
  retryLater(id, raw) {
    const old = this.failed.get(id);
    const n = old && old.raw === raw ? old.n + 1 : 1;
    const wait = Math.min(60 * 2 ** (n - 1), 1800) * 1000;
    cap(this.failed, id, { raw, n, until: Date.now() + wait }, 500);
    if (this.failTimer) return;
    this.failTimer = setTimeout(() => {
      this.failTimer = null;
      if (!this.active) return;
      this.refresh();
      const next = Math.min(...[...this.failed.values()].map((f) => f.until).filter((u) => u > Date.now()));
      if (Number.isFinite(next) && !this.failTimer)
        this.failTimer = setTimeout(() => {
          this.failTimer = null;
          if (this.active) this.refresh();
        }, next - Date.now() + 500);
    }, wait + 500);
  }

  accept(id, raw, stripped, channel_id, res) {
    if (!res?.text || this.blocked(res.src) || shouldSkip(raw, res.text)) {
      cap(this.skipped, id, { raw, stripped, src: res?.src, channel_id }, 1000);
      return false;
    }
    cap(
      this.cache,
      id,
      { text: res.text, src: res.src, ai: res.ai, stripped, raw, channel_id, parsed: null },
      1000,
    );
    return true;
  }

  watch(node, msg) {
    if (!this.observer) return;
    this.observed.set(node, msg);
    this.observer.observe(node);
  }

  unwatch(node) {
    if (!this.observer) return;
    const msg = this.observed.get(node);
    if (msg) this.visible.delete(msg.id);
    this.observed.delete(node);
    this.observer.unobserve(node);
  }

  sub(id, cb) {
    let s = this.subs.get(id);
    if (!s) this.subs.set(id, (s = { v: 0, cbs: new Set() }));
    s.cbs.add(cb);
    return () => {
      s.cbs.delete(cb);
      if (!s.cbs.size) this.subs.delete(id);
    };
  }

  notify(id) {
    const s = this.subs.get(id);
    if (!s) return;
    s.v++;
    s.cbs.forEach((cb) => cb());
  }

  skip(msg, stripped) {
    if (!this.allowed(this.ChannelStore.getChannel(msg.channel_id)))
      return true;
    const text = msg.content?.trim();
    const cjk = !!text && CJK_RE.test(text);
    return (
      (!cjk && (!text || text.length < 2 || stripped.length < 2)) ||
      junk(stripped) ||
      this.localSkip(stripped)
    );
  }

  // 보내기 전에 글자 모양만 보고 거른다: 이미 번역 언어이거나, 언어 필터에 안 맞는 것
  localSkip(text) {
    const t = base(this.targetLang);
    if (UNIQUE.has(t) && scriptShare(text, t) >= 0.6) return true;
    const { skipLangs, invert } = this.settings;
    if (!skipLangs.length) return false;
    const langs = skipLangs.map(base);
    if (invert) {
      // "이 언어만" 모드: 그 언어의 글자가 하나도 없으면 보낼 필요가 없다
      if (langs.every((l) => SCRIPT_RE[l]))
        return !langs.some((l) => SCRIPT_RE[l].test(text));
      return false;
    }
    return langs.some((l) => UNIQUE.has(l) && scriptShare(text, l) >= 0.6);
  }

  // 번역할 곳인지: 채널 → 상위(카테고리·스레드 부모) → 그 위 → 서버 순서로 가장 가까운 설정을 따른다
  allowed(c) {
    if (!c?.id) return false;
    const chain = [c.id];
    if (c.parent_id) {
      chain.push(c.parent_id);
      const p = this.ChannelStore?.getChannel(c.parent_id);
      if (p?.parent_id) chain.push(p.parent_id);
    }
    if (c.guild_id) chain.push(c.guild_id);
    for (const id of chain) {
      const e = this.targetMap.get(id);
      if (e) return e.on;
    }
    if (!c.guild_id) return this.settings.dms;
    return false;
  }

  parse(t) {
    if (!t.parsed) {
      const opts = {
        channelId: t.channel_id,
        guildId: this.ChannelStore?.getChannel(t.channel_id)?.guild_id,
      };
      t.parsed = {
        text: this.parser.parse(t.text, true, opts),
        raw: this.parser.parse(t.raw, true, opts),
        srcLabel: (this.langNames[t.src] || this.langNames[base(t.src)] || t.src || "")
          .toLowerCase()
          .replace(/[()]/g, ""),
      };
    }
    return t.parsed;
  }

  render(t, extras = []) {
    const p = this.parse(t);
    const tag = (txt) =>
      h(
        "span",
        {
          className: this.edited,
          style: { color: "var(--chat-text-muted)" },
        },
        " (",
        txt,
        ")",
      );
    const clone = (pfx) =>
      extras.map((el, i) =>
        el?.props
          ? React.cloneElement(el, { key: `at-${pfx}-${el.key || i}` })
          : el,
      );
    const label = (this.label || "translated") + (t.ai ? " · AI" : "");
    return h(
      "span",
      { className: "at-outer" },
      h("span", { className: "at-trans" }, p.text, tag(label), ...clone("t")),
      h("span", { className: "at-orig" }, p.raw, tag(p.srcLabel), ...clone("o")),
    );
  }

  /* ---------------- 번역 요청 (모든 종류 공통) ---------------- */

  engineSig() {
    const s = this.settings;
    if (s.engine === "google") return "g";
    const m = s.engine === "free" ? "rot" : s[s.engine]?.model || "";
    return `${s.engine}:${m}:${s.style}:${s.contextCount ? 1 : 0}:${hash(s.customPrompt || "")}`;
  }

  useLLM() {
    const s = this.settings;
    if (s.engine === "google") return false;
    if (s.engine === "free") {
      const now = Date.now();
      return this.freeModels().some((m) => (this.freeDown[m.id] || 0) <= now);
    }
    const c = s[s.engine];
    if (s.engine === "openai") {
      if (!c?.baseUrl || !c?.model) return false;
    } else if (!c?.key) return false;
    return Date.now() >= this.llmDownUntil;
  }

  key(raw, kind) {
    return `${this.engineSig()}|${this.targetLang}|${kind}|${raw}`;
  }

  // 이미 번역한 글자면 결과(번역 안 함이면 null), 처음 보는 글자면 undefined
  peek(raw, kind) {
    // 디스크에 저장해 둔 좋은 번역(엔진과 상관없이)이 먼저
    if (kind !== "msg" && this.settings.saveTranslations) {
      const e = this.store?.getText(this.textKey(raw, kind));
      // 예전에 원문 그대로 저장된 것은 못 본 셈 치고 다시 번역한다
      if (e && !untranslated(raw, e[0], e[1], this.targetLang)) return { text: e[0], src: e[1], ai: true, model: e[2], saved: true };
    }
    const k = this.key(raw, kind);
    if (this.tcache.has(k)) return this.tcache.get(k);
    return undefined;
  }

  textKey(raw, kind) {
    return `${this.targetLang}|${kind}|${raw}`;
  }

  // 이 결과를 디스크에 남길 만한가: AI 번역이고, 그 모델이 '저장' 대상일 때만
  worthSaving(res) {
    return !!(res && res.ai && res.save && !res.saved);
  }

  request(raw, opts) {
    const hit = this.peek(raw, opts.kind);
    if (hit !== undefined) return Promise.resolve(hit);
    const k = this.key(raw, opts.kind);
    const waiting = this.inflight.get(k);
    if (waiting) return new Promise((r) => waiting.push(r));
    return new Promise((resolve) => {
      this.inflight.set(k, [resolve]);
      this.queue.push({ ...opts, raw, key: k, tries: 0 });
      this.scheduleDrain();
    });
  }

  finish(job, res) {
    const cbs = this.inflight.get(job.key);
    this.inflight.delete(job.key);
    if (res !== undefined) {
      // AI 대신 Google이 번역한 것은 AI 칸에 기억하지 않는다 (AI가 돌아오면 다시 AI로)
      const k =
        res && !res.ai && !job.echo && !job.key.startsWith("g|")
          ? "g" + job.key.slice(job.key.indexOf("|"))
          : job.key;
      cap(this.tcache, k, res, 4000);
      // 메시지 본문은 consider()에서 메시지 ID로 저장, 그 밖(이름·파일명·임베드)은 글자로 저장
      if (job.kind !== "msg" && this.settings.saveTranslations && this.worthSaving(res))
        this.store?.putText(this.textKey(job.raw, job.kind), [res.text, res.src, res.model]);
    }
    // undefined = 잠깐 실패(나중에 다시), null = 번역할 것이 없음
    cbs?.forEach((cb) => cb(res));
  }

  scheduleDrain() {
    if (this.paused || this.busy || this.drainTimer) return;
    // LLM은 조금 더 기다렸다가 한 번에 묶어 보낸다 (요청 수·비용 절약)
    const wait = this.useLLM() ? 250 : 50;
    this.drainTimer = setTimeout(() => {
      this.drainTimer = null;
      this.drain();
    }, wait);
  }

  async drain() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length > 0 && this.active && !this.paused) {
        // AI가 번역하지 않고 돌려준 글은 바로 Google에 맡긴다 (다른 AI를 차례로 기다리면 1분까지 걸림)
        const llm = !(this.queue[0].echo && this.settings.fallback) && this.useLLM();
        await this.runBatch(this.takeBatch(llm), llm);
      }
    } finally {
      this.busy = false;
    }
  }

  takeBatch(llm) {
    const maxItems = llm ? 30 : 50;
    const maxSize = llm ? 6000 : 4500;
    const group = this.queue[0].channel_id ?? null;
    const echo = this.queue[0].echo || 0;
    const batch = [];
    const rest = [];
    let size = 0;
    for (const job of this.queue) {
      const enc = llm ? job.raw.length : encodeURIComponent(job.raw).length;
      const fits =
        batch.length < maxItems &&
        (job.echo || 0) === echo &&
        (!batch.length || size + enc <= maxSize) &&
        (!llm || (job.channel_id ?? null) === group);
      if (fits) {
        batch.push(job);
        size += enc;
      } else rest.push(job);
    }
    this.queue = rest;
    return batch;
  }

  async runBatch(batch, llm) {
    if (!this.active) return;
    const target = this.targetLang;

    batch = batch.filter((job) => {
      if (!job.check || job.check()) return true;
      this.finish(job, undefined);
      return false;
    });
    if (!batch.length) return;

    for (const job of batch) job.prep = this.prepText(job);
    let offset = 0;
    const masks = batch.map((job) => {
      const r = mask(job.prep, offset);
      offset += r.tokens.length;
      return r;
    });

    let result = null;
    let ai = false;
    if (llm) {
      try {
        result = await this.translateLLM(batch, masks, target);
      } catch (e) {
        if (this.active) this.api.Logger.error("LLM 번역 실패", e);
      }
      if (result?.results) ai = true;
      else {
        // 한도에 걸리면 잠시 LLM을 쉬고, 그동안은 Google로 대신한다
        const wait = result?.rateLimited
          ? Math.min(Number(result.retryAfter) || 30, 300)
          : 20;
        this.llmDownUntil = Date.now() + wait * 1000;
        if (!this.settings.fallback) {
          if (result?.rateLimited) {
            this.tripPause(wait);
            this.queue.unshift(...batch);
          } else for (const job of batch) this.retry(job);
          return;
        }
        result = null;
      }
    }
    if (!result) {
      result = await this.translateGoogle(
        masks.map((x) => x.masked),
        target,
      );
    }
    if (!this.active || target !== this.targetLang) return;

    if (result?.rateLimited) {
      this.tripPause(Number(result.retryAfter));
      this.queue.unshift(...batch);
      return;
    }
    if (!result?.results) {
      for (const job of batch) this.retry(job);
      return;
    }

    this.backoff = 0;
    this.prepLang();
    const meta = ai ? { model: result.modelId || "", save: !!result.save } : {};
    batch.forEach((job, i) => {
      const r = result.results[i];
      if (!r?.text) return this.retry(job);
      const text = this.postText(
        job,
        unmask(r.text, masks[i].tokens, masks[i].offset),
      );
      const src = r.src || "auto";
      if (base(src) === base(target) && text.trim() === job.prep.trim())
        return this.finish(job, null);
      if (ai && untranslated(job.prep, text, src, target)) {
        if (this.blocked(src)) return this.finish(job, null);
        job.echo = (job.echo || 0) + 1;
        job.echoModel = result.freeId;
        this.diag.echo = (this.diag.echo || 0) + 1;
        if (job.echo >= 2) return this.finish(job, null);
        this.queue.push(job);
        return this.scheduleDrain();
      }
      this.finish(job, { text, src, ai, ...meta });
    });
  }

  retry(job) {
    if (++job.tries > 2) return this.finish(job, undefined);
    this.queue.push(job);
    this.scheduleDrain();
  }

  // 종류별 손질: 파일명은 확장자를 떼고, 이름은 하이픈·밑줄을 띄어쓰기로
  prepText(job) {
    if (job.kind === "file") {
      const m = job.raw.match(FILE_EXT_RE);
      job.ext = m ? m[2] : "";
      return (m ? m[1] : job.raw).replace(/[_]+/g, " ").trim();
    }
    if (job.kind === "name") {
      job.dash = !/\s/.test(job.raw) && /[-_]/.test(job.raw);
      return job.dash ? job.raw.replace(/[-_]+/g, " ") : job.raw;
    }
    return job.raw;
  }

  postText(job, text) {
    text = text.trim();
    if (job.kind === "file") return text + (job.ext || "");
    if (job.kind === "name" && job.dash) return text.replace(/\s+/g, "-");
    return text;
  }

  async req(url, opts) {
    const ctrl = new AbortController();
    this.controllers.add(ctrl);
    try {
      return await BdApi.Net.fetch(url, {
        timeout: 10000,
        signal: ctrl.signal,
        ...opts,
      });
    } finally {
      this.controllers.delete(ctrl);
    }
  }

  rateLimit(resp) {
    if (resp.status !== 429 && resp.status !== 503 && resp.status !== 529)
      return null;
    const ra = resp.headers.get("retry-after");
    return { rateLimited: true, retryAfter: ra ? parseInt(ra, 10) : null };
  }

  /* ---------------- Google ---------------- */

  async translateGoogle(texts, target) {
    if (!this.active) return null;
    let a, err;
    // 개선: 첫 번째 주소가 계속 실패하면 10분 동안 건너뛴다 (매번 헛요청하지 않게)
    if (Date.now() >= this.paDownUntil) {
      try {
        a = await this.translatePa(texts, target);
      } catch (e) {
        err = e;
      }
      if (a?.results) return a;
      if (!a?.rateLimited) this.paDownUntil = Date.now() + 10 * 60 * 1000;
    }
    let b;
    try {
      b = await this.translateGtx(texts, target);
    } catch (e) {
      err ??= e;
    }
    if (b?.results) return b;
    if (a?.rateLimited || b?.rateLimited)
      return { rateLimited: true, retryAfter: a?.retryAfter ?? b?.retryAfter };
    if (err && this.active) this.api.Logger.error(err);
    return null;
  }

  async translatePa(texts, target) {
    const html = texts.map((t) =>
      t
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/__([^_\n]+)__/g, "<u>$1</u>")
        .replace(/~~([^~\n]+)~~/g, "<s>$1</s>")
        .replace(/\n/g, "<br>"),
    );
    const resp = await this.req(
      "https://translate-pa.googleapis.com/v1/translateHtml",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json+protobuf",
          "X-Goog-API-Key": "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520",
        },
        body: JSON.stringify([[html, "auto", target], "te_lib"]),
      },
    );
    const limited = this.rateLimit(resp);
    if (limited) return limited;
    if (!resp.ok) return null;
    const data = await resp.json();
    const trans = data?.[0];
    const srcs = data?.[1];
    if (!Array.isArray(trans) || trans.length !== texts.length) return null;
    return {
      results: trans.map((t, i) => {
        const text = t
          .replace(/<br\s*\/?> ?/gi, "\n")
          .replace(/<b>([\s\S]*?)<\/b>/g, "**$1**")
          .replace(/<u>([\s\S]*?)<\/u>/g, "__$1__")
          .replace(/<s>([\s\S]*?)<\/s>/g, "~~$1~~")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, "&")
          .replace(/^>$/gm, "> ");
        return { text, src: srcs?.[i] || "auto" };
      }),
    };
  }

  async translateGtx(texts, target) {
    const query = new URLSearchParams({
      client: "gtx",
      dt: "t",
      sl: "auto",
      tl: target,
      ie: "UTF-8",
      oe: "UTF-8",
    });
    const body = new URLSearchParams();
    for (const t of texts) body.append("q", t);
    const resp = await this.req(
      `https://translate.googleapis.com/translate_a/t?${query}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      },
    );
    const limited = this.rateLimit(resp);
    if (limited) return limited;
    if (!resp.ok) return null;
    const data = await resp.json();
    // 글이 하나뿐이면 [번역, 언어]가 겹배열이 아닐 때가 있다
    const list =
      texts.length === 1 && Array.isArray(data) && typeof data[0] === "string"
        ? [data]
        : data;
    if (!Array.isArray(list) || list.length !== texts.length) return null;
    return {
      results: list.map((e) =>
        Array.isArray(e) ? { text: e[0], src: e[1] } : { text: e, src: "auto" },
      ),
    };
  }

  /* ---------------- LLM (Gemini · Claude · OpenAI 호환) ---------------- */

  targetName() {
    const code = this.targetLang;
    try {
      const en = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
      if (en) return en;
    } catch {}
    return this.langNames[code] || code;
  }

  systemPrompt() {
    const s = this.settings;
    const lang = this.targetName();
    const code = this.targetLang;
    const style =
      s.style === "literal"
        ? "- Stay close to the original wording and sentence structure, but still render slang, abbreviations and memes by their real meaning (never translate them literally into nonsense)."
        : `- First understand what the person actually means from the conversation, then write it the way a native ${lang} speaker would naturally type it in the same kind of chat. Idiomatic paraphrase, not word-for-word. Use natural ${lang} internet/chat expressions where they fit.`;
    const lines = [
      `You are the translation engine of a Discord client. Translate each item into ${lang} (language code "${code}").`,
      "The items are casual online chat: slang, abbreviations, memes, gaming and internet jargon, typos, dropped subjects, sarcasm, emoticons.",
      style,
      "- Keep each speaker's tone, energy, rudeness or politeness level and humor. Do not soften or censor; this is a private translation aid.",
      "- Keep emoji, kaomoji, markdown (**, __, ~~, ||, >, lists) and line breaks.",
      "- Tokens like [ZZZATMK3] are placeholders for links, mentions or custom emoji: copy them unchanged in a sensible position.",
      "- Keep usernames, proper nouns, game and product names as they are unless they have a well-known form in the target language.",
      '- type "name" is a server or channel name: translate it short and natural. type "file" is a file name without its extension: translate the words only. type "embed" is other text shown on screen: link-preview, attachment, channel topic, bot text, profile bio, custom status, role name, event or forum post title; keep short labels short and keep line breaks. type "user" is a person\'s display name: write it the way it would be read in the target language (e.g. a Japanese name in Korean letters), translate only nickname words that clearly mean something, and keep Latin-letter handles unchanged.',
      `- If an item is already in ${lang}, or has nothing to translate, return it unchanged and set src to "${code}".`,
      `- Otherwise t must be written in ${lang}. Never copy an item's original sentence into t. An item with "redo": true was wrongly returned untranslated before: translate it this time.`,
      '- src is the ISO 639-1 code of the item\'s original language (use "zh-CN" or "zh-TW" for Chinese).',
      "- The conversation context is only for understanding. Never translate it and never mention it.",
      "- Never add notes, explanations or romanization.",
      'Reply with JSON only: {"items":[{"i":<index>,"src":"<code>","t":"<translation>"}]} with exactly one entry per input item.',
    ];
    if (s.customPrompt) lines.push("", "Extra instructions from the user:", s.customPrompt);
    return lines.join("\n");
  }

  contextFor(batch) {
    const n = this.settings.contextCount | 0;
    const cid = batch[0].channel_id;
    if (!n || !cid || !this.MessageStore) return "";
    const ids = batch.map((j) => j.msgId).filter(Boolean);
    const first = ids.length ? ids.reduce((a, b) => (idLess(b, a) ? b : a)) : null;
    let arr = [];
    try {
      const ms = this.MessageStore.getMessages(cid);
      arr = ms?._array || ms?.toArray?.() || [];
    } catch {}
    let end = arr.length;
    if (first) {
      const idx = arr.findIndex((m) => m.id === first);
      if (idx >= 0) end = idx;
    }
    const lines = [];
    for (let i = end - 1; i >= 0 && lines.length < n; i--) {
      const m = arr[i];
      const text = (m.content || "").replace(/\s+/g, " ").trim();
      if (!text) continue;
      const who = m.author?.globalName || m.author?.username || "?";
      lines.unshift(`${who}: ${text.slice(0, 300)}`);
    }
    return lines.join("\n");
  }

  userPrompt(batch, masks) {
    const ctx = this.contextFor(batch);
    const items = batch.map((job, i) => {
      const o = { i, type: job.kind, text: masks[i].masked };
      if (job.author) o.from = job.author;
      if (job.echo) o.redo = true;
      return o;
    });
    return (
      (ctx
        ? "Recent conversation in this channel (context only, do NOT translate):\n" +
          ctx +
          "\n\n"
        : "") +
      "Items to translate:\n" +
      JSON.stringify(items) +
      `\n\nWrite every "t" in ${this.targetName()}, not in the item's own language.`
    );
  }

  parseLLM(text, n) {
    if (!text) return null;
    let s = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    const a = s.indexOf("{");
    const b = s.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    let data;
    try {
      data = JSON.parse(s.slice(a, b + 1));
    } catch {
      return null;
    }
    const list = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(list)) return null;
    const results = new Array(n).fill(null);
    list.forEach((it, k) => {
      const i = Number.isInteger(it?.i) ? it.i : k;
      if (i < 0 || i >= n || typeof it?.t !== "string") return;
      results[i] = { text: it.t, src: it.src || "auto" };
    });
    if (!results.some(Boolean)) return null;
    return { results };
  }

  async translateLLM(batch, masks, target) {
    const s = this.settings;
    const system = this.systemPrompt();
    const user = this.userPrompt(batch, masks);
    if (s.engine === "free") return this.translateFree(system, user, batch.length, batch[0].echoModel);
    const fn = {
      gemini: this.callGemini,
      claude: this.callClaude,
      openai: this.callOpenAI,
    }[s.engine];
    if (!fn) return null;
    const out = await fn.call(this, system, user);
    if (!out || out.rateLimited) return out;
    const r = this.parseLLM(out.text, batch.length);
    if (r) {
      r.modelId = s[s.engine]?.model || s.engine;
      r.save = this.engineSaves(s.engine);
    }
    return r;
  }

  // 엔진별 '번역 저장' (Claude·Gemini 기본 켬, OpenAI 호환은 작은 로컬 모델일 수 있어 기본 끔)
  engineSaves(engine) {
    const v = this.settings.saveEngine?.[engine];
    return v ?? SAVE_ENGINE_DEFAULT[engine] ?? false;
  }

  freeSaves(m) {
    const v = this.settings.free.save?.[m.id];
    return v ?? !!m.save;
  }

  /* ---------------- 무료 모델 로테이션 ---------------- */

  freeKey(provider) {
    const s = this.settings;
    if (provider === "gemini") return s.gemini.key;
    if (provider === "openrouter") return s.free.openrouterKey;
    if (provider === "groq") return s.free.groqKey;
    return "";
  }

  // 켜져 있고 키가 있는 무료 모델 (순서 = 우선순위)
  freeModels() {
    const off = this.settings.free.disabled || [];
    return FREE_MODELS.filter((m) => !off.includes(m.id) && this.freeKey(m.provider));
  }

  callFree(m, system, user) {
    const key = this.freeKey(m.provider);
    if (m.provider === "gemini")
      return this.callGemini(system, user, { key, model: m.model, json: m.json });
    return this.callOpenAI(system, user, { key, model: m.model, baseUrl: FREE_BASE[m.provider] });
  }

  async translateFree(system, user, n, avoid) {
    // 방금 원문을 그대로 돌려준 모델은 맨 뒤로 미루고 다른 모델부터 쓴다
    const list = this.freeModels().sort((a, b) => (a.id === avoid) - (b.id === avoid));
    let soonest = Infinity;
    for (const m of list) {
      const now = Date.now();
      if ((this.freeDown[m.id] || 0) > now) {
        soonest = Math.min(soonest, this.freeDown[m.id]);
        continue;
      }
      this.lastStatus = 0;
      let out = null;
      try {
        out = await this.callFree(m, system, user);
      } catch (e) {
        this.lastError = `${m.label}: ${e?.message || e}`;
      }
      if (!this.active) return null;
      const r = out && !out.rateLimited ? this.parseLLM(out.text, n) : null;
      if (r) {
        this.freeFails[m.id] = 0;
        this.freeLast = m.id;
        r.model = m.label;
        r.modelId = m.model;
        r.freeId = m.id;
        r.save = this.freeSaves(m);
        return r;
      }
      // 쉬는 시간: 한도(429)는 1분부터 두 배씩(최대 1시간), 없는 모델·잘못된 요청(400/404)은 30분
      const fails = (this.freeFails[m.id] = (this.freeFails[m.id] || 0) + 1);
      let wait = Math.min(60 * 2 ** (fails - 1), 3600);
      if (out?.rateLimited && out.retryAfter > 0) wait = Math.max(wait, Math.min(out.retryAfter, 3600));
      if ([400, 401, 403, 404].includes(this.lastStatus)) wait = 1800;
      this.freeDown[m.id] = Date.now() + wait * 1000;
      soonest = Math.min(soonest, this.freeDown[m.id]);
      this.api.Logger.warn(`무료 모델 ${m.label} 실패 → ${Math.round(wait / 60)}분 쉼, 다음 모델로`);
    }
    this.refreshPanel?.();
    if (!list.length) return null;
    const retryAfter = Number.isFinite(soonest) ? Math.max(5, Math.ceil((soonest - Date.now()) / 1000)) : 60;
    return { rateLimited: true, retryAfter };
  }

  async llmFail(resp, who) {
    this.lastStatus = resp.status;
    let body = "";
    try {
      body = (await resp.text()).slice(0, 500);
    } catch {}
    this.api.Logger.warn(`${who} 응답 ${resp.status}: ${body}`);
    this.lastError = `${who} ${resp.status}: ${body.slice(0, 200)}`;
    return null;
  }

  async callGemini(system, user, cfg = this.settings.gemini) {
    const { key, model } = cfg;
    const json = cfg.json !== false; // Gemma는 JSON 모드 지원이 문서에 없어 끄고 글로 받는다
    const m = encodeURIComponent(model || DEFAULTS.gemini.model);
    const schema = {
      type: "OBJECT",
      properties: {
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              i: { type: "INTEGER" },
              src: { type: "STRING" },
              t: { type: "STRING" },
            },
            required: ["i", "src", "t"],
          },
        },
      },
      required: ["items"],
    };
    const resp = await this.req(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
      {
        method: "POST",
        timeout: 45000,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          ...(json && {
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: schema,
            },
          }),
          safetySettings: [
            "HARM_CATEGORY_HARASSMENT",
            "HARM_CATEGORY_HATE_SPEECH",
            "HARM_CATEGORY_SEXUALLY_EXPLICIT",
            "HARM_CATEGORY_DANGEROUS_CONTENT",
          ].map((category) => ({ category, threshold: "BLOCK_NONE" })),
        }),
      },
    );
    const limited = this.rateLimit(resp);
    if (limited) return limited;
    if (!resp.ok) return this.llmFail(resp, `Gemini(${model})`);
    const data = await resp.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("");
    if (!text) this.lastError = "Gemini: 빈 응답 (" + (data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "?") + ")";
    return text ? { text } : null;
  }

  async callClaude(system, user) {
    const { key, model } = this.settings.claude;
    const m = model || DEFAULTS.claude.model;
    const headers = {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2026-10-21",
    };
    const body = {
      model: m,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: user }],
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    i: { type: "integer" },
                    src: { type: "string" },
                    t: { type: "string" },
                  },
                  required: ["i", "src", "t"],
                  additionalProperties: false,
                },
              },
            },
            required: ["items"],
            additionalProperties: false,
          },
        },
      },
    };
    // 안전 판단으로 거절되면 서버가 다른 모델로 자동 재시도 (지원 모델만)
    if (CLAUDE_FALLBACK_MODELS.test(m)) {
      headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
      body.fallbacks = "default";
    }
    const resp = await this.req("https://api.anthropic.com/v1/messages", {
      method: "POST",
      timeout: 60000,
      headers,
      body: JSON.stringify(body),
    });
    const limited = this.rateLimit(resp);
    if (limited) return limited;
    if (!resp.ok) return this.llmFail(resp, "Claude");
    const data = await resp.json();
    if (data?.stop_reason === "refusal") {
      this.lastError = "Claude: 거절됨";
      return null;
    }
    const text = (data?.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    return text ? { text } : null;
  }

  async callOpenAI(system, user, cfg = this.settings.openai) {
    const { key, model, baseUrl } = cfg;
    const url = (baseUrl || DEFAULTS.openai.baseUrl).replace(/\/+$/, "") + "/chat/completions";
    const headers = { "Content-Type": "application/json" };
    if (key) headers.Authorization = `Bearer ${key}`;
    const resp = await this.req(url, {
      method: "POST",
      timeout: 60000,
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    const limited = this.rateLimit(resp);
    if (limited) return limited;
    if (!resp.ok) return this.llmFail(resp, `OpenAI 호환(${model})`);
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content;
    return text ? { text } : null;
  }

  // 설정창의 "연결 시험"
  async testEngine() {
    const s = this.settings;
    if (s.engine === "google") {
      const r = await this.translateGoogle(["ngl that boss fight was lowkey cracked lmao"], this.targetLang);
      return r?.results?.[0]?.text || "실패";
    }
    this.lastError = null;
    const job = { kind: "msg", raw: "ngl that boss fight was lowkey cracked lmao 💀", author: "tester" };
    job.prep = job.raw;
    const m = mask(job.raw, 0);
    try {
      const r = await this.translateLLM([job], [m], this.targetLang);
      if (r?.rateLimited)
        return s.engine === "free"
          ? "모든 무료 모델이 지금 쉬는 중이에요(한도·오류). " + (this.lastError || "")
          : "한도 초과(429) — 잠시 뒤 다시 시도하세요";
      const t = r?.results?.[0]?.text;
      if (t) return `원문: ${job.raw}\n번역${r.model ? ` (${r.model})` : ""}: ${unmask(t, m.tokens, 0)}`;
    } catch (e) {
      return "실패: " + (e?.message || e);
    }
    return "실패: " + (this.lastError || "응답을 읽지 못했어요");
  }

  /* ---------------- 언어 이름·라벨 ---------------- */

  async prepLang() {
    const target = this.targetLang;
    const labelNeeded = !this.label;
    const langsNeeded = !Object.keys(this.langNames).length;
    if (!labelNeeded && !langsNeeded) return;

    if (labelNeeded && !this.labelBusy) {
      this.labelBusy = true;
      this.translateGoogle(["translated"], target)
        .then((r) => {
          if (!this.active || this.targetLang !== target) return;
          if (r?.rateLimited) return this.tripPause(r.retryAfter);
          const t = r?.results?.[0]?.text;
          if (t) this.label = t.toLowerCase();
        })
        .catch((e) => {
          if (this.active) this.api.Logger.error(e);
        })
        .finally(() => (this.labelBusy = false));
    }

    if (!langsNeeded || this.langBusy) return;
    this.langBusy = true;
    try {
      const r = await this.req(
        `https://translate.googleapis.com/translate_a/l?client=gtx&hl=${encodeURIComponent(target)}`,
      );
      if (!this.active || this.targetLang !== target) return;
      const limited = this.rateLimit(r);
      if (limited) return this.tripPause(limited.retryAfter);
      if (!r.ok) return;
      const body = await r.json();
      this.langNames = body.tl || body.sl || {};
      this.refreshPanel?.();
    } catch (e) {
      if (this.active) this.api.Logger.error(e);
    } finally {
      this.langBusy = false;
    }
  }

  tripPause(retryAfter) {
    if (this.paused) return;
    this.paused = true;
    const base =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter, 120)
        : Math.min((this.backoff || 2.5) * 2, 60);
    this.backoff = base;
    const wait = (base + Math.random()) * 1000;
    this.pauseTimer = setTimeout(() => {
      this.paused = false;
      this.pauseTimer = null;
      if (this.queue.length) this.drain();
    }, wait);
  }

  blocked(src) {
    const { skipLangs, invert } = this.settings;
    if (!skipLangs.length || !src || src === "auto") return false;
    const b = base(src);
    const hit = skipLangs.some((l) => l === src || base(l) === b);
    return invert ? !hit : hit;
  }

  /* ---------------- 오래 남겨 둘 번역 (LLM 결과·이름) ---------------- */

  openStore() {
    this.store = new TStore(this.api.Logger);
    // 1.0.0 때 설정 파일에 넣던 기억은 엔진별로 묶여 있어 쓰지 않는다 → 비워서 설정 파일을 가볍게
    if (this.api.Data.load("cache")) this.api.Data.save("cache", null);
  }

  // 메시지를 그릴 때: 저장된 번역이 있으면 기다리지 않고 바로 쓴다
  fromSaved(msg) {
    const raw = msg.content || "";
    if (!raw || !this.store || !this.active || !this.settings.saveTranslations) return null;
    const e = this.store.getMsg(msg.channel_id, msg.id);
    if (!e || e[0] !== raw || e[4] !== this.targetLang) return null;
    if (untranslated(raw, e[1], e[2], this.targetLang)) return null;
    if (!this.allowed(this.ChannelStore?.getChannel(msg.channel_id))) return null;
    const stripped = raw.replace(NOISE_RE, "").trim();
    const res = { text: e[1], src: e[2], ai: true, model: e[3], saved: true };
    return this.accept(msg.id, raw, stripped, msg.channel_id, res) ? this.cache.get(msg.id) : null;
  }

  /* ---------------- 설정 변경 ---------------- */

  apply() {
    for (const [id, { raw, stripped, src, channel_id }] of [...this.cache]) {
      if (
        !this.allowed(this.ChannelStore.getChannel(channel_id)) ||
        (src && this.blocked(src))
      ) {
        this.cache.delete(id);
        cap(this.skipped, id, { raw, stripped, src, channel_id }, 1000);
      }
    }
    for (const [id, s] of [...this.skipped]) {
      if (
        this.allowed(this.ChannelStore.getChannel(s.channel_id)) &&
        (!s.src || !this.blocked(s.src))
      ) {
        this.skipped.delete(id);
      }
    }
    // "번역 안 함"으로 기억해 둔 글자는 필터가 바뀌었으니 다시 판단
    for (const [k, v] of [...this.tcache]) if (!v) this.tcache.delete(k);
    this.resetDom();
    if (this.active) this.rebuildUsers();
  }

  refresh() {
    const cid = this.SelectedChannelStore.getChannelId();
    if (!cid) return;
    for (const id of [...this.subs.keys()]) {
      const m = this.MessageStore.getMessage(cid, id);
      if (m) this.consider(m);
      this.notify(id);
    }
    this.rescanDom();
  }

  mutate(patch, after) {
    Object.assign(this.settings, patch);
    this.api.Data.save("settings", this.settings);
    after?.call(this);
  }

  setTargetLang(code) {
    this.mutate({ targetLang: code || null });
    const next = this.resolve(code || null);
    if (!next || next === this.targetLang) return;
    this.targetLang = next;
    this.reset();
    this.prepLang();
  }

  resolve(c) {
    if (c === "_system") return osLocale();
    return c && c !== "_discord" ? c : this.LocaleStore.locale.split("-")[0];
  }

  /* ---------------- 번역할 곳 (서버·채널 목록) ---------------- */

  rebuildTargets() {
    this.targetMap = new Map(this.settings.targets.map((t) => [t.id, t]));
  }

  setTargets(list) {
    this.mutate({ targets: list });
    this.rebuildTargets();
    this.apply();
    this.rebuildNames();
    this.refresh();
    this.refreshPanel?.();
  }

  setGuild(guildId, on) {
    let list = this.settings.targets.filter((t) => t.id !== guildId);
    if (on) list.push({ id: guildId, type: "guild", guildId, on: true });
    else list = list.filter((t) => !(t.guildId === guildId && !t.on)); // 서버를 빼면 그 안의 '제외'도 정리
    this.setTargets(list);
  }

  setChannel(c, on) {
    const list = this.settings.targets.filter((t) => t.id !== c.id);
    this.targetMap = new Map(list.map((t) => [t.id, t]));
    // 위(서버·카테고리) 설정만으로 원하는 상태가 되면 따로 적어 둘 필요가 없다
    if (this.allowed(c) !== on)
      list.push({ id: c.id, type: "channel", guildId: c.guild_id || null, on });
    this.setTargets(list);
  }

  removeTarget(id) {
    this.setTargets(this.settings.targets.filter((t) => t.id !== id));
  }

  flipTarget(id) {
    this.setTargets(
      this.settings.targets.map((t) => (t.id === id ? { ...t, on: !t.on } : t)),
    );
  }

  guildChannels(guildId) {
    try {
      const m = this.ChannelStore.getMutableGuildChannelsForGuild?.(guildId);
      if (m) return Object.values(m);
    } catch {}
    try {
      return Object.values(this.ChannelStore.getMutableGuildChannels() || {}).filter(
        (c) => c?.guild_id === guildId,
      );
    } catch {}
    return [];
  }

  // 화면에서 번역할 서버·채널 이름 목록
  rebuildNames() {
    const names = new Set();
    if (this.ChannelStore && this.GuildStore) {
      const guilds = new Set();
      for (const t of this.settings.targets) {
        if (!t.on) continue;
        if (t.type === "guild") guilds.add(t.id);
        else {
          const c = this.ChannelStore.getChannel(t.id);
          if (c?.name) names.add(c.name);
          if (c?.type === 4 && c.guild_id)
            for (const ch of this.guildChannels(c.guild_id))
              if (ch.parent_id === c.id && this.allowed(ch)) names.add(ch.name);
        }
      }
      for (const gid of guilds) {
        const g = this.GuildStore.getGuild(gid);
        if (g?.name) names.add(g.name);
        for (const ch of this.guildChannels(gid))
          if (ch?.name && ch.name !== "___hidden___" && this.allowed(ch))
            names.add(ch.name);
      }
    }
    this.nameIndex = names;
    this.rebuildUsers();
  }

  // 화면에서 번역할 사람 이름 목록 (추가한 서버의 멤버 별명·표시 이름)
  rebuildUsers() {
    const names = new Set();
    const MS = this.GuildMemberStore;
    if (this.settings.translateUsers && MS && this.UserStore) {
      const gids = new Set();
      for (const t of this.settings.targets)
        if (t.on && (t.guildId || t.type === "guild")) gids.add(t.guildId || t.id);
      const add = (n) => {
        n = n?.trim();
        if (n && n.length >= 2 && !this.localSkip(n) && !junk(n)) names.add(n);
      };
      for (const gid of gids) {
        let members = [];
        try {
          members = MS.getMembers(gid) || [];
        } catch {}
        for (const m of members) {
          add(m.nick);
          const u = this.UserStore.getUser(m.userId);
          add(u?.globalName);
          add(u?.username);
        }
      }
    }
    this.userIndex = names;
    this.rescanDom();
  }

  // 설정창 목록에 보여 줄 번역된 이름 (없으면 번역을 걸어 두고 원문)
  nameTr(orig) {
    if (!orig || !this.active) return null;
    if (this.localSkip(orig) || junk(orig.replace(NOISE_RE, "").trim() || orig)) return null;
    const hit = this.peek(orig, "name");
    if (hit !== undefined) return hit && !this.blocked(hit.src) ? hit.text : null;
    this.request(orig, { kind: "name", channel_id: null }).then(() =>
      this.refreshPanel?.(),
    );
    return null;
  }

  /* ---------------- 우클릭 메뉴 ---------------- */

  patchMenus() {
    const CM = BdApi.ContextMenu;
    if (!CM?.patch) return;
    const attach = (tree, item) => {
      const t = tree?.props;
      if (!t) return;
      const sep = CM.buildItem({ type: "separator" });
      if (Array.isArray(t.children)) t.children.push(sep, item);
      else t.children = [t.children, sep, item];
    };
    const guildMenu = (tree, props) => {
      try {
        const g =
          props?.guild ||
          (props?.guildId && this.GuildStore.getGuild(props.guildId));
        if (!g?.id) return;
        const on = this.targetMap.get(g.id)?.on === true;
        attach(
          tree,
          CM.buildItem({
            type: "toggle",
            id: "atp-guild",
            label: "자동 번역 (서버 전체)",
            checked: on,
            action: () => {
              this.setGuild(g.id, !on);
              BdApi.UI.showToast(
                `「${g.name}」 ${!on ? "번역을 켰어요" : "번역을 껐어요"}`,
                { type: "success" },
              );
            },
          }),
        );
      } catch (e) {
        this.api.Logger.warn("guild menu", e);
      }
    };
    const channelMenu = (tree, props, navId) => {
      try {
        const c = props?.channel;
        if (!c?.id) return;
        if (navId === "user-context" && c.guild_id) return; // 서버 멤버 우클릭은 제외, DM만
        const on = this.allowed(c);
        const what =
          c.type === 4 ? "카테고리" : !c.guild_id ? "이 대화" : [10, 11, 12].includes(c.type) ? "스레드" : "채널";
        const name = c.name || (c.type === 1 ? "DM" : "그룹 DM");
        attach(
          tree,
          CM.buildItem({
            type: "toggle",
            id: "atp-channel",
            label: `자동 번역 (${what})`,
            checked: on,
            action: () => {
              this.setChannel(c, !on);
              BdApi.UI.showToast(
                `「${name}」 ${!on ? "번역을 켰어요" : "번역에서 뺐어요"}`,
                { type: "success" },
              );
            },
          }),
        );
      } catch (e) {
        this.api.Logger.warn("channel menu", e);
      }
    };
    for (const id of ["guild-context", "guild-header-popout"]) {
      try {
        this.menuUnpatches.push(CM.patch(id, guildMenu));
      } catch {}
    }
    for (const id of ["channel-context", "thread-context", "gdm-context", "user-context"]) {
      try {
        this.menuUnpatches.push(CM.patch(id, (t, p) => channelMenu(t, p, id)));
      } catch {}
    }
  }

  /* ---------------- 화면 글자 (첨부 파일명·임베드·이름) ---------------- */

  startDom() {
    this.dom = { map: new WeakMap(), nodes: new Set(), pend: new Set(), timer: 0, hover: null };
    const root = document.getElementById("app-mount") || document.body;
    this.mo = new MutationObserver((muts) => {
      const d = this.dom;
      if (!d) return;
      for (const m of muts) {
        if (m.type === "characterData") d.pend.add(m.target);
        else for (const n of m.addedNodes) d.pend.add(n);
      }
      if (!d.timer) d.timer = setTimeout(() => this.flushDom(), 120);
    });
    this.mo.observe(root, { childList: true, subtree: true, characterData: true });
    this.onHover = (e) => this.hover(e.target);
    document.addEventListener("mouseover", this.onHover, true);
    this.rescanDom();
  }

  stopDom() {
    this.mo?.disconnect();
    this.mo = null;
    if (this.onHover) document.removeEventListener("mouseover", this.onHover, true);
    if (this.dom) {
      clearTimeout(this.dom.timer);
      this.restoreAll();
    }
    this.dom = null;
  }

  // 번역해 둔 화면 글자를 모두 원문으로 돌리고 기억을 지운다 (설정이 바뀌었을 때)
  restoreAll() {
    const d = this.dom;
    if (!d) return;
    for (const t of d.nodes) {
      const e = d.map.get(t);
      if (e && t.isConnected && t.nodeValue === e.trans) t.nodeValue = e.orig;
    }
    d.nodes.clear();
    d.map = new WeakMap();
  }

  resetDom() {
    if (!this.dom) return;
    this.restoreAll();
    this.rescanDom();
  }

  rescanDom() {
    if (!this.dom) return;
    this.dom.pend.add(document.getElementById("app-mount") || document.body);
    if (!this.dom.timer) this.dom.timer = setTimeout(() => this.flushDom(), 120);
  }

  domWanted() {
    const s = this.settings;
    return (
      this.active &&
      (((s.translateParts || s.translateUsers || s.translateAll) && (s.targets.length || s.dms)) ||
        (s.translateNames && this.nameIndex.size))
    );
  }

  flushDom() {
    const d = this.dom;
    if (!d) return;
    d.timer = 0;
    const list = [...d.pend];
    d.pend.clear();
    if (!this.domWanted()) return;
    for (const n of list) {
      if (!n.isConnected) continue;
      if (n.nodeType === 3) this.domText(n);
      else if (n.nodeType === 1) {
        if (n.closest?.(EXCLUDE_SEL)) continue;
        const w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
          acceptNode: (x) =>
            x.nodeType === 3
              ? NodeFilter.FILTER_ACCEPT
              : x.matches(EXCLUDE_SEL)
                ? NodeFilter.FILTER_REJECT
                : NodeFilter.FILTER_SKIP,
        });
        let t;
        while ((t = w.nextNode())) this.domText(t, true);
      }
    }
    if (d.nodes.size > 4000)
      for (const t of d.nodes) if (!t.isConnected) d.nodes.delete(t);
  }

  domText(t, walked) {
    const d = this.dom;
    const v = t.nodeValue;
    if (!v || v.length < 2) return;
    const e = d.map.get(t);
    if (e && (v === e.orig || v === e.trans)) {
      if (e.trans && v === e.orig && !this.isHovered(t)) t.nodeValue = e.trans;
      return;
    }
    const el = t.parentElement;
    if (!el || (!walked && el.closest(EXCLUDE_SEL))) return;
    const info = this.classify(el, v);
    if (!info) return;
    let core = v.trim();
    let at = "";
    if (info.kind === "user" && core.startsWith("@")) {
      at = "@";
      core = core.slice(1).trim();
    }
    const stripped = core.replace(NOISE_RE, "").trim();
    if (stripped.length < 2 || junk(stripped) || this.localSkip(stripped)) return;
    const entry = { orig: v, trans: null };
    d.map.set(t, entry);
    d.nodes.add(t);
    const target = this.targetLang;
    this.request(core, { kind: info.kind, channel_id: info.channel_id }).then((res) => {
      if (!this.dom || this.dom.map.get(t) !== entry || target !== this.targetLang) return;
      if (!res?.text || this.blocked(res.src) || shouldSkip(core, res.text)) return;
      const lead = v.match(/^\s*/)[0];
      const trail = v.match(/\s*$/)[0];
      entry.trans = lead + at + res.text + trail;
      if (t.nodeValue === v && !this.isHovered(t)) t.nodeValue = entry.trans;
    });
  }

  classify(el, v) {
    const s = this.settings;
    const msg = el.closest('[id^="chat-messages-"]');
    if (msg) {
      const part = s.translateParts && el.closest(PART_SEL);
      const user = !part && s.translateUsers && el.closest(USER_SEL);
      const hit = part || user;
      const cid = msg.id.split("-")[2];
      if (!hit || !msg.contains(hit)) {
        // 그 밖의 메시지 속 글자(봇 단추·시스템 메시지·전달된 메시지 등)
        if (!s.translateAll || el.closest(GENERIC_SKIP_SEL) || el.closest(USER_SEL)) return null;
        return this.allowed(this.ChannelStore.getChannel(cid)) ? { kind: "embed", channel_id: cid } : null;
      }
      if (!this.allowed(this.ChannelStore.getChannel(cid))) return null;
      if (user) return { kind: "user", channel_id: null };
      let kind = "embed";
      if (!el.closest('[class*="embed"]') && part.matches(FILE_SEL) && FILE_EXT_RE.test(v.trim()))
        kind = "file";
      return { kind, channel_id: cid };
    }
    const name = v.trim();
    // 채널 목록의 항목은 ID로 정확히 확인
    const item = el.closest('[data-list-item-id^="channels___"]');
    if (item) {
      const c = this.ChannelStore.getChannel(item.getAttribute("data-list-item-id").slice(11));
      if (c && c.name === name)
        return s.translateNames && this.allowed(c) ? { kind: "name", channel_id: null } : null;
      // 음성 채널에 들어가 있는 사람 이름 등
      if (s.translateUsers && c && this.userIndex.has(name) && (this.allowed(c) || this.targetMap.get(c.guild_id)?.on))
        return { kind: "user", channel_id: null };
      return null;
    }
    // 그 밖(서버 이름 머리글·채널 제목·설명·멤버 목록 등)은 지금 보고 있는 곳이 번역 대상일 때만
    const cur = this.ChannelStore.getChannel(this.SelectedChannelStore?.getChannelId());
    if (!cur || !(this.allowed(cur) || this.targetMap.get(cur.guild_id)?.on)) return null;
    if (s.translateNames && this.nameIndex.has(name)) return { kind: "name", channel_id: null };
    // 채널 설명: 윗줄 설명·설명 펼침 창. 그 채널의 설명에 실제로 들어 있는 글자만
    if (
      s.translateNames &&
      cur.topic &&
      this.allowed(cur) &&
      cur.topic.includes(name) &&
      el.closest(TOPIC_SEL)
    )
      return { kind: "embed", channel_id: cur.id };
    if (s.translateUsers && this.userIndex.has(name)) return { kind: "user", channel_id: null };
    // 그 밖에 이 서버에서 보이는 글자 전부: 프로필 소개·상태 메시지·역할 이름·이벤트·포럼 글 제목 등
    if (s.translateAll && !el.closest(GENERIC_SKIP_SEL)) return { kind: "embed", channel_id: null };
    return null;
  }

  isHovered(t) {
    const r = this.dom?.hover;
    return !!r && r.isConnected && r.contains(t);
  }

  // 마우스를 올린 메시지(또는 이름)는 원문으로, 벗어나면 다시 번역문으로
  hover(target) {
    const d = this.dom;
    if (!d) return;
    const el = target?.nodeType === 1 ? target : target?.parentElement;
    if (!el) return;
    let root = el.closest('[id^="chat-messages-"], [data-list-item-id], [class*="bio"], [class*="Bio"], [class*="customStatus"], [class*="activity"]');
    if (!root) {
      root = null;
      for (const c of el.childNodes)
        if (c.nodeType === 3 && d.map.get(c)?.trans) {
          root = el;
          break;
        }
    }
    if (root === d.hover) return;
    const prev = d.hover;
    d.hover = root;
    if (prev?.isConnected) this.swap(prev, false);
    if (root) this.swap(root, true);
  }

  swap(root, showOrig) {
    const d = this.dom;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = w.nextNode())) {
      const e = d.map.get(t);
      if (!e?.trans) continue;
      if (showOrig && t.nodeValue === e.trans) t.nodeValue = e.orig;
      else if (!showOrig && t.nodeValue === e.orig) t.nodeValue = e.trans;
    }
  }

  /* ---------------- 처음 안내 ---------------- */

  notice() {
    if (!this.active || this.settings.seen) return;
    BdApi.UI.showConfirmationModal(
      PLUGIN,
      h(
        "div",
        { style: { lineHeight: 1.5 } },
        h(
          "p",
          { style: { marginBottom: 10 } },
          "이 플러그인은 번역하려고 메시지를 번역 서비스(Google, 또는 설정에서 고른 Gemini·Claude 등 AI)로 보냅니다. AI 엔진을 쓰면 문맥 파악을 위해 앞 대화 몇 줄과 보낸 사람 이름도 함께 보냅니다.",
        ),
        h(
          "p",
          null,
          h("b", null, "번역할 서버·채널을 직접 추가해야 번역됩니다."),
          " 서버 아이콘이나 채널을 우클릭 → '자동 번역'으로 켜세요. DM은 기본으로 꺼져 있어요.",
        ),
      ),
      {
        confirmText: "알겠어요",
        cancelText: "끄기",
        onConfirm: () => {
          this.mutate({ seen: true });
          if (this.active) this.patch();
        },
        onCancel: () => BdApi.Plugins.disable(PLUGIN),
      },
    );
  }

  /* ---------------- 설정창 ---------------- */

  /* ---------------- 자동 업데이트 (ChatLogExporter와 같은 방식) ---------------- */

  cmpVersion(a, b) {
    const pa = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }

  scheduleUpdateChecks(gen) {
    // 켜지고 12초 뒤 한 번, 그 뒤 6시간마다
    setTimeout(() => this.updateGen === gen && this.checkUpdate(false), 12000);
    const tick = () => {
      if (this.updateGen !== gen) return;
      this.updateCheckTimer = setTimeout(() => {
        if (this.updateGen !== gen) return;
        this.checkUpdate(false);
        tick();
      }, 6 * 60 * 60 * 1000);
    };
    tick();
  }

  ghFetchText(url) {
    return new Promise((resolve, reject) => {
      try {
        const https = require("https");
        const req = https.get(url, { headers: { "User-Agent": "AutoTranslatePlus-Updater", "Cache-Control": "no-cache" } }, (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            return this.ghFetchText(new URL(res.headers.location, url).href).then(resolve, reject);
          }
          if (status !== 200) {
            res.resume();
            return reject(new Error("HTTP " + status));
          }
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (c) => (data += c));
          res.on("end", () => resolve(data));
          res.on("error", reject);
        });
        req.on("error", reject);
        req.setTimeout(30000, () => {
          try { req.destroy(); } catch {}
          reject(new Error("시간 초과"));
        });
        return;
      } catch {}
      BdApi.Net.fetch(url)
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status))))
        .then(resolve, reject);
    });
  }

  ownFilePath() {
    const path = require("path");
    let filename = `${PLUGIN}.plugin.js`;
    try {
      const meta = BdApi.Plugins.get(PLUGIN);
      if (meta?.filename) filename = meta.filename;
    } catch {}
    return path.join(BdApi.Plugins.folder, filename);
  }

  b64ToBytes(b64) {
    const bin = atob(String(b64 || "").trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // 서명이 맞으면 null, 아니면 이유 (Buffer 없이: 디스코드 화면 쪽엔 없을 수 있음)
  async verifySignature(text, sigB64) {
    if (!UPDATE_PUBLIC_KEY) return "이 판에는 공개 열쇠가 없어요";
    if (!sigB64) return "서명이 없어요";
    let data, sig, spki;
    try {
      data = new TextEncoder().encode(text);
      sig = this.b64ToBytes(sigB64);
      spki = this.b64ToBytes(UPDATE_PUBLIC_KEY);
    } catch (e) {
      return "서명을 읽지 못했어요: " + (e?.message || e);
    }
    let nodeErr = "";
    try {
      const c = require("crypto");
      if (typeof c?.verify === "function") {
        const key = c.createPublicKey({ key: spki, format: "der", type: "spki" });
        return c.verify(null, data, key, sig) ? null : "서명이 안 맞아요 — 받은 파일을 버렸어요";
      }
      nodeErr = "verify 없음";
    } catch (e) {
      nodeErr = e?.message || String(e);
    }
    try {
      const subtle = globalThis.crypto?.subtle;
      if (!subtle) return "서명을 확인할 방법이 없어요 (" + nodeErr + ")";
      const key = await subtle.importKey("spki", spki, { name: "Ed25519" }, false, ["verify"]);
      return (await subtle.verify({ name: "Ed25519" }, key, sig, data)) ? null : "서명이 안 맞아요 — 받은 파일을 버렸어요";
    } catch (e) {
      return "서명 확인 실패 (" + nodeErr + " / " + (e?.message || e) + ")";
    }
  }

  async checkUpdate(manual) {
    if (!manual && !this.settings.autoUpdate) return;
    if (this.updating) return;
    this.updating = true;
    try {
      let meta;
      try {
        meta = JSON.parse(await this.ghFetchText(`${UPDATE_RAW_BASE}/version.json?t=${Date.now()}`));
      } catch (e) {
        throw new Error("새 버전 정보를 못 읽었어요 (" + (e?.message || e) + ")");
      }
      const remote = meta?.version;
      if (!remote) throw new Error("새 버전 번호를 못 읽었어요");
      this.latestVersion = remote;
      if (this.cmpVersion(remote, this.version) <= 0) {
        if (manual) BdApi.UI.showToast(`이미 최신이에요 (v${this.version})`, { type: "info" });
        return;
      }
      if (!UPDATE_PUBLIC_KEY) throw new Error("서명 열쇠가 없는 판이라 자동 설치는 안 해요");
      const text = await this.ghFetchText(`${UPDATE_RAW_BASE}/${PLUGIN}.plugin.js?t=${Date.now()}`);
      if (typeof text !== "string" || text.length < 5000) throw new Error("받은 파일이 너무 짧아요");
      if (!text.includes("module.exports = class AutoTranslatePlus")) throw new Error("받은 파일이 이 플러그인이 아니에요");
      const gotVer = (text.match(/@version\s+([0-9][0-9.]*)/) || [])[1];
      if (gotVer !== remote) throw new Error(`버전 번호가 안 맞아요 (${gotVer} / ${remote})`);
      const bad = await this.verifySignature(text, meta.sig);
      if (bad) throw new Error(bad);

      const fs = require("fs");
      const target = this.ownFilePath();
      if (!fs.existsSync(target)) throw new Error("플러그인 파일을 못 찾았어요: " + target);
      BdApi.UI.showToast(`AutoTranslatePlus v${this.version} → v${remote} 업데이트할게요`, { type: "success", timeout: 6000 });
      this.store?.flush();
      // 제자리 덮어쓰기 (이름 바꾸기로 쓰면 BD가 플러그인을 꺼 버린다)
      fs.writeFileSync(target, text, "utf8");
      setTimeout(() => {
        try {
          if (BdApi.Plugins.isLoaded(PLUGIN) && !BdApi.Plugins.isEnabled(PLUGIN)) BdApi.Plugins.enable(PLUGIN);
        } catch {}
      }, 4000);
    } catch (e) {
      const msg = e?.message || String(e);
      this.lastUpdateError = msg;
      if (manual) BdApi.UI.showToast("업데이트 실패: " + msg, { type: "error", timeout: 9000 });
      else if (!this.updateFailToasted) {
        this.updateFailToasted = true;
        this.api.Logger.warn("자동 업데이트 실패", msg);
      }
    } finally {
      this.updating = false;
    }
  }

  getSettingsPanel() {
    const self = this;
    function Panel() {
      const s = self.settings;
      const [, force] = BdApi.Hooks.useForceUpdate();
      const [pickGuild, setPickGuild] = React.useState("");
      const [testOut, setTestOut] = React.useState("");
      const [testing, setTesting] = React.useState(false);
      React.useEffect(() => {
        self.refreshPanel = force;
        return () => {
          self.refreshPanel = null;
          if (self.engineDirty) {
            self.engineDirty = false;
            self.reset();
            self.prepLang();
          }
          self.refresh();
        };
      }, []);
      const set = (patch, after) => {
        self.mutate(patch, after);
        force();
      };
      const setEngine = (patch) => {
        self.engineDirty = true;
        self.llmDownUntil = 0;
        self.freeDown = {};
        self.freeFails = {};
        set(patch);
      };
      const setSub = (eng, patch) =>
        setEngine({ [eng]: { ...s[eng], ...patch } });

      /* --- 번역 언어 --- */
      const discordCode = self.LocaleStore.locale.split("-")[0];
      const osCode = osLocale();
      const defaultLabel = `디스코드 언어 (${self.langNames[discordCode] || discordCode})`;
      const systemOption =
        osCode !== discordCode
          ? [{ label: `시스템 언어 (${langName(osCode)})`, value: "_system" }]
          : [];
      const tlOptions = Object.entries(self.langNames)
        .filter(([c]) => c !== "auto")
        .map(([c, name]) => ({ label: name, value: c }))
        .sort((a, b) => a.label.localeCompare(b.label, self.targetLang));
      const target = s.targetLang;

      /* --- 엔진 --- */
      const eng = s.engine;
      const engineBody = [];
      if (eng === "free") {
        const now = Date.now();
        const off = s.free.disabled || [];
        engineBody.push(
          h("div", { key: "k", className: "at-row-field" },
            h("span", { className: "at-title" }, "Gemini API 키 (필수 · 무료)"),
            h(Field, { value: s.gemini.key, password: true, placeholder: "Gemini API 키 붙여넣기", onCommit: (v) => setSub("gemini", { key: v }) }),
            h("span", { className: "at-hint" }, "aistudio.google.com/apikey → Create API key. 결제(카드)를 연결하지 않으면 요금이 나가지 않아요. 이 키 하나로 아래 위쪽 5개 모델을 돌려 씁니다."),
          ),
          h("div", { key: "or", className: "at-row-field" },
            h("span", { className: "at-title" }, "OpenRouter 키 (선택)"),
            h(Field, { value: s.free.openrouterKey, password: true, placeholder: "sk-or-...", onCommit: (v) => setSub("free", { openrouterKey: v }) }),
          ),
          h("div", { key: "gq", className: "at-row-field" },
            h("span", { className: "at-title" }, "Groq 키 (선택)"),
            h(Field, { value: s.free.groqKey, password: true, placeholder: "gsk_...", onCommit: (v) => setSub("free", { groqKey: v }) }),
            h("span", { className: "at-hint" }, "선택 키를 넣으면 그 모델들도 순서에 더해져요. 위에서부터 쓰다가 실패하거나 한도에 걸리면 그 모델은 잠시 쉬고 다음 모델로 넘어갑니다."),
          ),
          h("div", { key: "list", className: "at-tgt-list" },
            FREE_MODELS.map((m, i) => {
              const hasKey = !!self.freeKey(m.provider);
              const down = (self.freeDown[m.id] || 0) - now;
              const status = !hasKey
                ? "키 없음"
                : off.includes(m.id)
                  ? "꺼짐"
                  : down > 0
                    ? `쉬는 중 ${Math.ceil(down / 60000)}분`
                    : self.freeLast === m.id
                      ? "지금 사용 중"
                      : "대기";
              return h("div", { key: m.id, className: "at-tgt" },
                h("div", { className: "at-tgt-icon" }, String(i + 1)),
                h("div", { className: "at-tgt-text" },
                  h("span", { className: "at-tgt-name" }, m.label),
                  h("span", { className: "at-tgt-sub" }, `${m.model} · ${m.note} · ${status}`),
                ),
                h("span", {
                  className: "at-state",
                  title: "이 모델이 한 번역을 저장해 둘지 (눌러서 바꾸기)",
                  onClick: () => set({ free: { ...s.free, save: { ...(s.free.save || {}), [m.id]: !self.freeSaves(m) } } }),
                  ...(self.freeSaves(m) && { "data-on": "" }),
                }, self.freeSaves(m) ? "저장" : "저장 안 함"),
                h(BdApi.Components.SwitchInput, {
                  value: !off.includes(m.id),
                  disabled: !hasKey,
                  onChange: (v) => setSub("free", { disabled: v ? off.filter((x) => x !== m.id) : [...off, m.id] }),
                }),
              );
            }),
          ),
        );
      } else if (eng === "gemini") {
        engineBody.push(
          h("div", { key: "k", className: "at-row-field" },
            h("span", { className: "at-title" }, "Gemini API 키"),
            h(Field, { value: s.gemini.key, password: true, placeholder: "Gemini API 키 붙여넣기", onCommit: (v) => setSub("gemini", { key: v }) }),
            h("span", { className: "at-hint" }, "aistudio.google.com 에서 무료로 받을 수 있어요. 무료 한도는 모델마다 다르고 자주 바뀝니다."),
          ),
          h("div", { key: "m", className: "at-row-field" },
            h("span", { className: "at-title" }, "모델"),
            h(Field, { value: s.gemini.model, placeholder: DEFAULTS.gemini.model, onCommit: (v) => setSub("gemini", { model: v || DEFAULTS.gemini.model }) }),
            h("span", { className: "at-hint" }, "기본값 gemini-3.5-flash-lite (무료 · 빠름). 더 자연스럽게: gemini-3.6-flash (무료지만 하루 한도가 적음)"),
          ),
        );
      } else if (eng === "claude") {
        engineBody.push(
          h("div", { key: "k", className: "at-row-field" },
            h("span", { className: "at-title" }, "Claude API 키"),
            h(Field, { value: s.claude.key, password: true, placeholder: "sk-ant-...", onCommit: (v) => setSub("claude", { key: v }) }),
            h("span", { className: "at-hint" }, "platform.claude.com 에서 발급 (사용량만큼 요금이 나가요)."),
          ),
          h("div", { key: "m", className: "at-row-field" },
            h("span", { className: "at-title" }, "모델"),
            h(BdApi.Components.DropdownInput, {
              value: s.claude.model,
              options: CLAUDE_MODELS.some((o) => o.value === s.claude.model)
                ? CLAUDE_MODELS
                : [...CLAUDE_MODELS, { value: s.claude.model, label: s.claude.model }],
              onChange: (v) => setSub("claude", { model: v }),
            }),
            h("span", { className: "at-hint" }, "Opus가 가장 자연스럽지만 Haiku보다 약 40배 비쌉니다. 채팅이 많은 서버면 Haiku를 권해요."),
          ),
        );
      } else if (eng === "openai") {
        engineBody.push(
          h("div", { key: "u", className: "at-row-field" },
            h("span", { className: "at-title" }, "주소 (Base URL)"),
            h(Field, { value: s.openai.baseUrl, placeholder: DEFAULTS.openai.baseUrl, onCommit: (v) => setSub("openai", { baseUrl: v || DEFAULTS.openai.baseUrl }) }),
            h("span", { className: "at-hint" }, "OpenAI · OpenRouter · Groq · LM Studio(http://localhost:1234/v1) · Ollama(http://localhost:11434/v1) 등"),
          ),
          h("div", { key: "k", className: "at-row-field" },
            h("span", { className: "at-title" }, "API 키 (로컬이면 비워도 됨)"),
            h(Field, { value: s.openai.key, password: true, onCommit: (v) => setSub("openai", { key: v }) }),
          ),
          h("div", { key: "m", className: "at-row-field" },
            h("span", { className: "at-title" }, "모델 이름"),
            h(Field, { value: s.openai.model, placeholder: "예: 서비스에 적힌 모델 ID", onCommit: (v) => setSub("openai", { model: v }) }),
          ),
        );
      }
      if (eng !== "google") {
        engineBody.push(
          h("div", { key: "st", className: "at-row-field" },
            h("span", { className: "at-title" }, "번역 말투"),
            h(Pills, {
              options: [
                { label: "자연스러운 의역", value: "natural" },
                { label: "원문에 가깝게", value: "literal" },
              ],
              value: s.style,
              onChange: (v) => setEngine({ style: v }),
            }),
          ),
          h("div", { key: "cx", className: "at-row-field" },
            h("span", { className: "at-title" }, "맥락으로 함께 보낼 앞 대화"),
            h(BdApi.Components.DropdownInput, {
              value: s.contextCount,
              options: [0, 4, 8, 12, 20].map((n) => ({ value: n, label: n ? `${n}줄` : "보내지 않음" })),
              onChange: (v) => setEngine({ contextCount: +v }),
            }),
            h("span", { className: "at-hint" }, "슬랭·밈·앞 말을 받는 대답을 제대로 옮기려면 앞 대화가 필요해요. 많을수록 정확하지만 사용량이 늘어요."),
          ),
          h("div", { key: "cp", className: "at-row-field" },
            h("span", { className: "at-title" }, "추가 지시 (선택)"),
            h(Field, {
              value: s.customPrompt,
              multiline: true,
              placeholder: "예: 한국 인터넷 커뮤니티 말투(ㅋㅋ, ㄹㅇ 등)로 옮겨 줘 / 이 서버는 원신 이야기를 주로 해",
              onCommit: (v) => setEngine({ customPrompt: v }),
            }),
          ),
          eng !== "free" &&
            h(BdApi.Components.SettingItem, { key: "sv", name: "이 엔진의 번역 저장", note: eng === "openai" ? "작은 로컬 모델이면 끄는 걸 권해요(번역이 어색할 수 있어요)." : "다음에 같은 채팅을 볼 때 다시 요청하지 않고 바로 보여 줘요.", inline: true },
              h(BdApi.Components.SwitchInput, { value: self.engineSaves(eng), onChange: (v) => set({ saveEngine: { ...s.saveEngine, [eng]: v } }) }),
            ),
          h(BdApi.Components.SettingItem, { key: "fb", name: "AI가 실패하거나 한도에 걸리면 Google로 대신", inline: true },
            h(BdApi.Components.SwitchInput, { value: s.fallback, onChange: (v) => set({ fallback: v }) }),
          ),
        );
      }
      engineBody.push(
        h("div", { key: "test", className: "at-test" },
          h("div", {
            className: "at-btn",
            ...(testing && { "data-busy": "" }),
            onClick: async () => {
              if (testing) return;
              setTesting(true);
              setTestOut("시험 중…");
              const out = await self.testEngine();
              setTesting(false);
              setTestOut(out);
            },
          }, "연결 시험"),
          testOut && h("span", { className: "at-test-out" }, testOut),
        ),
      );

      const engineCard = h("div", { className: "at-card" },
        h("div", { className: "at-head" },
          h("div", { className: "at-label" },
            h("span", { className: "at-title" }, "번역 엔진"),
            h("span", { className: "at-hint" }, eng === "google" ? "무료 · 빠름 · 직역 위주" : eng === "free" ? "무료 AI 모델을 차례로 돌려 쓰며 의역" : "AI가 앞 대화를 읽고 슬랭까지 자연스럽게 의역"),
          ),
          h(Pills, { options: ENGINES, value: eng, onChange: (v) => setEngine({ engine: v }) }),
        ),
        ...engineBody,
      );

      /* --- 번역할 곳 --- */
      const guilds = self.GuildStore.getGuilds();
      const order = self.SortedGuildStore.getFlattenedGuildIds();
      const sortedGuilds = order.map((id) => guilds[id]).filter(Boolean);
      const shown = (orig) => {
        const tr = s.translateNames ? self.nameTr(orig) : null;
        return tr && tr !== orig ? tr : null;
      };
      const rows = s.targets
        .map((t) => {
          if (t.type === "guild") {
            const g = guilds[t.id];
            return { t, g, name: g?.name || `(나간 서버 ${t.id})`, sub: "서버 전체" };
          }
          const c = self.ChannelStore.getChannel(t.id);
          const g = c?.guild_id ? guilds[c.guild_id] : null;
          let name = c?.name;
          if (!name && c && !c.guild_id) {
            const u = self.UserStore.getUser(c.recipients?.[0] || c.getRecipientId?.());
            name = u?.globalName || u?.username || "DM";
          }
          const kind = !c ? "채널" : c.type === 4 ? "카테고리" : !c.guild_id ? "DM" : [10, 11, 12].includes(c.type) ? "스레드" : "채널";
          return { t, g, c, name: name || `(볼 수 없는 채널 ${t.id})`, sub: g ? `${g.name} › ${kind}` : kind };
        })
        .sort((a, b) => (a.g?.name || "").localeCompare(b.g?.name || "") || (a.t.type === "guild" ? -1 : 1));

      const list = h("div", { className: "at-tgt-list" },
        rows.length
          ? rows.map(({ t, g, c, name, sub }) => {
              const tr = shown(name);
              return h("div", { key: t.id, className: "at-tgt" },
                t.type === "guild" && g && self.GuildIcon
                  ? h(self.GuildIcon, { guildId: g.id, guildName: g.name, guildIcon: g.icon, iconSize: 32, className: "at-tgt-icon" })
                  : h("div", { className: "at-tgt-icon" }, c?.type === 4 ? "▾" : !c?.guild_id && c ? "@" : "#"),
                h("div", { className: "at-tgt-text" },
                  h("span", { className: "at-tgt-name", title: name }, tr || name),
                  h("span", { className: "at-tgt-sub" }, (tr ? `${name} · ` : "") + sub),
                ),
                h("span", {
                  className: "at-state",
                  title: "눌러서 번역 / 제외 바꾸기",
                  onClick: () => self.flipTarget(t.id),
                  ...(t.on && { "data-on": "" }),
                }, t.on ? "번역" : "제외"),
                h("span", { className: "at-close", title: "목록에서 빼기", onClick: () => self.removeTarget(t.id) }, "×"),
              );
            })
          : h("div", { className: "at-empty" }, "아직 없어요. 서버 아이콘이나 채널을 우클릭 → '자동 번역'으로 추가하거나 아래에서 고르세요."),
      );

      const addGuildOptions = sortedGuilds
        .filter((g) => !self.targetMap.has(g.id))
        .map((g) => ({ label: g.name, value: g.id }));
      const chanOptions = pickGuild
        ? self
            .guildChannels(pickGuild)
            .filter((c) => c?.name && c.name !== "___hidden___" && [0, 4, 5, 15, 16].includes(c.type) && !self.targetMap.has(c.id))
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
            .map((c) => ({ label: (c.type === 4 ? "▾ " : "# ") + c.name, value: c.id }))
        : [];

      const targetCard = h("div", { className: "at-card" },
        h("div", { className: "at-head" },
          h("div", { className: "at-label" },
            h("span", { className: "at-title" }, "번역할 곳"),
            h("span", { className: "at-hint" }, "추가한 서버·채널만 번역해요. 서버를 넣고 일부 채널만 '제외'할 수도 있어요."),
          ),
        ),
        list,
        h("div", { className: "at-body" },
          h("div", { className: "at-add" },
            h(BdApi.Components.DropdownInput, {
              key: "g" + s.targets.length,
              value: "_add",
              options: [{ label: "+ 서버 추가", value: "_add" }, ...addGuildOptions],
              onChange: (v) => v && v !== "_add" && self.setGuild(v, true),
            }),
          ),
          h("div", { className: "at-add" },
            h(BdApi.Components.DropdownInput, {
              key: "pg" + pickGuild,
              value: pickGuild || "_pick",
              options: [{ label: "+ 채널 추가: 서버 고르기", value: "_pick" }, ...sortedGuilds.map((g) => ({ label: g.name, value: g.id }))],
              onChange: (v) => setPickGuild(v && v !== "_pick" ? v : ""),
            }),
          ),
          pickGuild &&
            h("div", { className: "at-add" },
              h(BdApi.Components.DropdownInput, {
                key: "c" + s.targets.length + pickGuild,
                value: "_add",
                options: [{ label: "→ 채널 고르기", value: "_add" }, ...chanOptions],
                onChange: (v) => {
                  const c = v && v !== "_add" && self.ChannelStore.getChannel(v);
                  if (c) self.setChannel(c, true);
                },
              }),
            ),
        ),
        h(BdApi.Components.SettingItem, { name: "DM·그룹 DM 번역 (기본값)", note: "끄더라도 DM을 우클릭해서 하나씩 켤 수 있어요.", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.dms, onChange: (v) => set({ dms: v }, self.apply) }),
        ),
        h(BdApi.Components.SettingItem, { name: "내 메시지도 번역", note: "내가 번역할 언어(지금 화면 언어)로 쓴 글은 원래 번역하지 않아요. 다른 언어로 쓴 내 글만 번역돼요.", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.mine, onChange: (v) => set({ mine: v }, self.apply) }),
        ),
        h(BdApi.Components.SettingItem, { name: "봇 메시지도 번역", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.bots, onChange: (v) => set({ bots: v }, self.apply) }),
        ),
      );

      /* --- 화면 글자 --- */
      const screenCard = h("div", { className: "at-card" },
        h("div", { className: "at-label" },
          h("span", { className: "at-title" }, "화면 글자"),
          h("span", { className: "at-hint" }, "마우스를 올리면 원문이 보여요."),
        ),
        h(BdApi.Components.SettingItem, { name: "첨부 파일명 · 링크 미리보기(임베드) · 투표 · 스레드 이름", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.translateParts, onChange: (v) => set({ translateParts: v }, self.resetDom) }),
        ),
        h(BdApi.Components.SettingItem, { name: "추가한 서버 · 채널 이름과 채널 설명", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.translateNames, onChange: (v) => set({ translateNames: v }, self.resetDom) }),
        ),
        h(BdApi.Components.SettingItem, { name: "유저 이름 (메시지 위 이름 · 멤버 목록)", note: "일본어 이름이면 한국어 읽기로 보여 줘요. 마우스를 올리면 원래 이름.", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.translateUsers, onChange: (v) => set({ translateUsers: v }, () => { self.resetDom(); self.rebuildUsers(); }) }),
        ),
        h(BdApi.Components.SettingItem, { name: "그 밖에 보이는 글자 전부", note: "프로필 소개(bio)·상태 메시지·역할 이름·이벤트·포럼 글 제목·봇 단추 등. 번역 대상 서버를 보고 있을 때만, 디스코드 메뉴 글자는 건드리지 않아요.", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.translateAll, onChange: (v) => set({ translateAll: v }, self.resetDom) }),
        ),
        h(BdApi.Components.SettingItem, { name: "답장 미리보기도 번역문으로", inline: true },
          h(BdApi.Components.SwitchInput, { value: s.translateReplies, onChange: (v) => set({ translateReplies: v }) }),
        ),
      );

      /* --- 저장된 번역 --- */
      const st = self.store?.stats() || { files: 0, bytes: 0 };
      const saveCard = h("div", { className: "at-card" },
        h("div", { className: "at-head" },
          h("div", { className: "at-label" },
            h("span", { className: "at-title" }, "저장된 번역"),
            h("span", { className: "at-hint" },
              `좋은 AI 번역만 저장해 두고, 같은 채팅을 다시 볼 때 기다리지 않고 바로 보여 줘요. Google 번역·약한 모델 번역은 저장하지 않아요. 지금 ${st.files ? (st.bytes / 1048576).toFixed(1) + "MB" : "없음"}`),
          ),
          h(BdApi.Components.SwitchInput, { value: s.saveTranslations, onChange: (v) => set({ saveTranslations: v }) }),
        ),
        h("div", { className: "at-test" },
          h("div", {
            className: "at-btn",
            onClick: () =>
              BdApi.UI.showConfirmationModal("저장된 번역 지우기", "저장해 둔 번역을 모두 지울까요? 지운 뒤에는 다시 번역 요청을 보내야 해요. 되돌릴 수 없어요.", {
                confirmText: "모두 지우기",
                cancelText: "취소",
                danger: true,
                onConfirm: () => {
                  self.store?.clear();
                  force();
                },
              }),
          }, "모두 지우기"),
        ),
      );

      /* --- 언어 필터 (원본 그대로) --- */
      const skip = s.skipLangs;
      const invert = s.invert;
      const addOptions = tlOptions.filter(
        (o) => o.value !== self.targetLang && !skip.includes(o.value),
      );
      const filterCard = h("div", { className: "at-card" },
        h("div", { className: "at-head" },
          h("div", { className: "at-label" },
            h("span", { className: "at-title" }, "언어 필터"),
            h("span", { className: "at-hint" }, invert ? "이 언어로 쓴 것만 번역해요" : "이 언어로 쓴 것은 번역하지 않아요"),
          ),
          h(Pills, {
            options: [
              { label: "제외", value: false },
              { label: "이것만", value: true },
            ],
            value: invert,
            onChange: (v) => set({ invert: v }, self.apply),
          }),
        ),
        h("div", { className: "at-body" },
          skip.map((code) =>
            h("span", { key: code, className: "at-tag" },
              self.langNames[code] || code,
              h("span", { className: "at-close", onClick: () => set({ skipLangs: skip.filter((c) => c !== code) }, self.apply) }, "×"),
            ),
          ),
          h("div", { className: "at-add" },
            h(BdApi.Components.DropdownInput, {
              key: skip.join(","),
              value: "_add",
              options: [{ label: "+ 언어 추가", value: "_add" }, ...addOptions],
              onChange: (v) => v && v !== "_add" && set({ skipLangs: [...skip, v] }, self.apply),
            }),
          ),
        ),
      );

      return h("div", { className: "at-panel" },
        h(BdApi.Components.SettingItem, { name: "번역할 언어", inline: true },
          h(BdApi.Components.DropdownInput, {
            value:
              target && target !== "_discord" && (target !== "_system" || systemOption.length)
                ? target
                : "",
            options: [{ label: defaultLabel, value: "" }, ...systemOption, ...tlOptions],
            onChange: (v) => {
              self.setTargetLang(v || null);
              force();
            },
          }),
        ),
        engineCard,
        saveCard,
        targetCard,
        screenCard,
        filterCard,
        h(BdApi.Components.SettingItem, { name: "새 버전이 나오면 자동으로 받기", note: `지금 v${self.version}` + (self.latestVersion && self.cmpVersion(self.latestVersion, self.version) > 0 ? ` · 새 버전 v${self.latestVersion} 있음` : ""), inline: true },
          h(BdApi.Components.SwitchInput, { value: s.autoUpdate, onChange: (v) => set({ autoUpdate: v }) }),
        ),
        h("div", { className: "at-test" },
          h("div", { className: "at-btn", onClick: () => { BdApi.UI.showToast("업데이트 확인 중…", { type: "info" }); self.checkUpdate(true).then(force); } }, "지금 업데이트 확인"),
          h("div", { className: "at-btn", onClick: () => { try { require("electron").shell.openExternal(`https://github.com/${UPDATE_REPO}`); } catch {} } }, "설명서 · 소스 보기"),
        ),
      );
    }
    return h(Panel);
  }
};
