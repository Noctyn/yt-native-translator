export const RE_SCRIPT = [
  ['ja', /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ['ko', /\p{Script=Hangul}/gu],
  ['th', /\p{Script=Thai}/gu],
  ['el', /\p{Script=Greek}/gu],
  ['hi', /\p{Script=Devanagari}/gu],
  ['he', /\p{Script=Hebrew}/gu],
  ['arab', /\p{Script=Arabic}/gu],
  ['cyr', /\p{Script=Cyrillic}/gu],
];
export const RE_HAN = /\p{Script=Han}/gu;
export const RE_VI = /[ăơưđạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/giu;

const STOP_RAW = {
  en: 'i a am to of in on me he she we they do did be at by as or an if up no go all can will from like good nice here there one out get see now how why the and is are was were you this that with for have has not but just my so it its im dont thats very really love great song music thanks thank amazing best who what when',
  es: 'que de la el los las y en es un una por con para muy pero como esta está qué mi te se lo del al más gracias canción esto eres soy tu',
  fr: 'le la les des du est et une un que qui pour pas dans avec très je tu il elle nous vous sur mais merci chanson cest suis cette ce',
  de: 'der die das und ist nicht ich du ein eine mit für auf den dem zu es wie aber auch sehr danke lied einfach sind war',
  it: 'il lo la gli le di che è e un una per con non sono molto anche come questa grazie canzone bellissima ma mi ti',
  pt: 'o a os as de que e é um uma para com não muito mas como essa obrigado música você ele ela está são',
  id: 'yang dan di ini itu untuk dengan tidak saya aku kamu dari ada lagu banget sekali juga ya aja nya',
  tr: 've bir bu çok için ama ben sen de da ne güzel şarkı mı değil bence harika',
  pl: 'i w nie to jest się na z że jak ale bardzo dla piosenka dzięki super',
  nl: 'de het een en is van dat niet ik je met voor maar ook zo heel mooi lied dit',
};

const STOP = {};
for (const k of Object.keys(STOP_RAW)) STOP[k] = new Set(STOP_RAW[k].split(' '));

export function cleanText(text) {
  return String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/[@#][\w.\-_]{2,40}/g, ' ');
}

export function latinLang(s) {
  const words = s.toLowerCase().match(/\p{L}+/gu) || [];
  if (!words.length) return '';
  const vi = (s.match(RE_VI) || []).length;
  if (vi >= 2 || (vi >= 1 && words.length <= 3)) return 'vi';
  const score = {};
  for (const w of words) for (const k in STOP) if (STOP[k].has(w)) score[k] = (score[k] || 0) + 1;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return '';
  const top = ranked[0][1];
  const second = ranked[1] ? ranked[1][1] : 0;
  return top > second && (top >= 2 || words.length <= 3) ? ranked[0][0] : '';
}

export function detectLang(text) {
  const s = cleanText(text);
  const letters = (s.match(/\p{L}/gu) || []).length;
  if (!letters) return 'none';
  for (const [name, re] of RE_SCRIPT) {
    if ((s.match(re) || []).length / letters > 0.08) {
      if (name !== 'cyr') return name;
      return /[іїєґ]/i.test(s) ? 'uk' : /[ыэъё]/i.test(s) ? 'ru' : 'cyr';
    }
  }
  if ((s.match(RE_HAN) || []).length / letters > 0.3) return 'zh';
  return latinLang(s) || 'latin';
}

const FAMILY = { bg: 'cyr', sr: 'cyr', be: 'cyr', fa: 'arab', ur: 'arab', ar: 'arab', iw: 'he' };
export function familyOf(lang) {
  const p = String(lang || '').toLowerCase().split('-')[0];
  return FAMILY[p] || p;
}

// 'none' = 没有可翻译的文字（纯表情/链接/@提及）；'latin' = 拉丁字母但语种不确定 → 交给接口判断
export function isSameLang(text, lang) {
  const d = detectLang(text);
  if (d === 'none') return true;
  const f = familyOf(lang);
  return d === f || (d === 'cyr' && f === 'ru');
}
