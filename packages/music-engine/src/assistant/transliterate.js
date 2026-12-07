/**
 * Devanagari → Hinglish (Latin) transliteration for search, so a Hindi voice request such as
 * "अरिजीत सिंह के गाने" can match catalogue names written in Latin script ("Arijit Singh").
 * It is a readable approximation (simplified long vowels, word-final schwa dropped), not a
 * scholarly scheme. Latin text passes through unchanged.
 */
const VOWELS = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e' };
const MATRAS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h', ळ: 'l',
};
// Nukta forms (precomposed and with U+093C).
const NUKTA = { क: 'q', ख: 'kh', ग: 'g', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f', य: 'y' };
const PRECOMPOSED = { क़: 'क़', ख़: 'ख़', ग़: 'ग़', ज़: 'ज़', ड़: 'ड़', ढ़: 'ढ़', फ़: 'फ़', य़: 'य़' };
const VIRAMA = '्';
const NUKTA_SIGN = '़';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';
const VISARGA = 'ः';
const DIGITS = '०१२३४५६७८९';
const DEVANAGARI = /[ऀ-ॿ]/u;

export const hasDevanagari = (text) => DEVANAGARI.test(String(text ?? ''));

function word(w) {
  const chars = [...w.normalize('NFC')].flatMap((c) => [...(PRECOMPOSED[c] ?? c)]);
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const c = chars[i];
    if (CONSONANTS[c]) {
      let latin = CONSONANTS[c];
      if (chars[i + 1] === NUKTA_SIGN) {
        latin = NUKTA[c] ?? latin;
        i += 1;
      }
      out += latin;
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i += 1;
      } else if (MATRAS[next]) {
        out += MATRAS[next];
        i += 1;
      } else {
        // Inherent vowel; dropped at the end of a word (schwa deletion).
        const atEnd = i + 1 >= chars.length || ((next === ANUSVARA || next === CHANDRABINDU) && i + 2 >= chars.length);
        if (!atEnd || out.length <= 1) out += 'a';
      }
    } else if (VOWELS[c]) out += VOWELS[c];
    else if (MATRAS[c]) out += MATRAS[c];
    else if (c === ANUSVARA || c === CHANDRABINDU) {
      const next = chars[i + 1];
      out += next === 'प' || next === 'ब' || next === 'भ' || next === 'म' ? 'm' : next === 'ह' ? 'ng' : 'n';
    } else if (c === VISARGA) out += 'h';
    else if (DIGITS.includes(c)) out += String(DIGITS.indexOf(c));
    else if (c === NUKTA_SIGN || c === VIRAMA || c === '‌' || c === '‍') continue;
    else out += c;
  }
  return out;
}

export function transliterate(text) {
  const s = String(text ?? '');
  if (!hasDevanagari(s)) return s;
  return s
    .split(/(\s+)/u)
    .map((part) => (hasDevanagari(part) ? word(part) : part))
    .join('')
    .replace(/।|॥/gu, '.');
}
