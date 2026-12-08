import { normalize } from '@sk/shared';

/**
 * Artist photos and short biographies from Wikipedia.
 *
 * - Photos: only freely licensed files (`pilicense=free`: CC BY, CC BY-SA, CC0, public domain).
 *   Wikipedia does not hold free photos of every artist; then SK shows its monogram, never a
 *   lookalike or a generated face.
 * - Text: the article's opening sentences, CC BY-SA 4.0, always shown with a link to the article.
 * - Every photo keeps its author and licence for the credit line.
 */
export const WIKIPEDIA_TEXT_LICENSE = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' };

const MUSIC_WORDS =
  /\b(singer|musician|composer|songwriter|rapper|band|lyricist|playback|music director|vocalist|qawwal|qawwali|duo|trio|group|dj|record producer|guitarist|pianist|poet|ghazal|music producer)\b/i;
const FREE_LICENSE = /^(cc[ -]?(by|0|zero)|public domain|pd\b|cc-pd)/i;
const IMAGE_HOST = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;

const compact = (s = '') => normalize(String(s).replace(/\s*\(.*?\)\s*/g, ' ')).replace(/[^\p{L}\p{N}]/gu, '');
const stripTags = (html = '') =>
  String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The search request for an artist's article (one call: article, description, intro and free image). */
export function wikipediaSearchUrl(name, { thumbSize = 480 } = {}) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    generator: 'search',
    gsrsearch: `${name} music`,
    gsrlimit: '5',
    prop: 'pageimages|description|extracts|info',
    piprop: 'thumbnail|name',
    pithumbsize: String(thumbSize),
    pilicense: 'free',
    exintro: '1',
    explaintext: '1',
    exsentences: '3',
    exlimit: '5',
    inprop: 'url',
  }).toString();
  return url;
}

/** The request for a file's author and licence. */
export function wikipediaImageInfoUrl(fileName) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    titles: `File:${fileName}`,
    prop: 'imageinfo',
    iiprop: 'extmetadata|url',
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Credit',
  }).toString();
  return url;
}

/** Picks the article that is about this artist: same name, and described as a musician. */
export function pickArtistPage(name, pages = []) {
  const want = compact(name);
  if (!want) return null;
  const candidates = pages
    .filter((p) => p && !p.missing && compact(p.title) === want)
    .filter((p) => MUSIC_WORDS.test(p.description ?? '') || MUSIC_WORDS.test((p.extract ?? '').slice(0, 400)))
    .filter((p) => !/disambiguation/i.test(p.description ?? ''));
  return candidates.sort((a, b) => (a.index ?? 99) - (b.index ?? 99))[0] ?? null;
}

/** Licence details for a photo, or null when it is not clearly free. */
export function imageCredit(imageInfoResponse) {
  const page = imageInfoResponse?.query?.pages?.[0];
  const info = page?.imageinfo?.[0];
  const meta = info?.extmetadata ?? {};
  const license = stripTags(meta.LicenseShortName?.value ?? '');
  if (!license || !FREE_LICENSE.test(license)) return null;
  return {
    license,
    licenseUrl: typeof meta.LicenseUrl?.value === 'string' && meta.LicenseUrl.value.startsWith('http') ? meta.LicenseUrl.value : null,
    author: stripTags(meta.Artist?.value ?? '').slice(0, 160) || 'Unknown author',
    filePage: typeof info?.descriptionurl === 'string' ? info.descriptionurl : null,
  };
}

/**
 * Combines the article and the photo's credit into SK's artist info.
 * The photo is dropped when its licence cannot be confirmed.
 */
export function artistInfoFromPage(page, credit) {
  if (!page) return null;
  const thumb = page.thumbnail;
  const image =
    thumb && IMAGE_HOST.test(thumb.source ?? '') && credit
      ? { url: thumb.source, width: thumb.width ?? null, height: thumb.height ?? null, ...credit }
      : null;
  return {
    title: page.title,
    description: page.description ?? null,
    extract: (page.extract ?? '').replace(/\s+/g, ' ').trim().slice(0, 900) || null,
    pageUrl: page.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    textLicense: WIKIPEDIA_TEXT_LICENSE,
    image,
  };
}
