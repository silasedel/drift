// DRIFT WORLD — leaderboard name filter. cleanName(raw) → { ok, name, reason }.
// The name is checked in a normalized form: lowercase, leetspeak mapped to letters (0→o, 1→i or l, 3→e, 4→a, 5→s, 7→t,
// @→a, $→s), every non-letter dropped (so "f_u-c k" reads "fuck") and runs of one letter folded ("fuuuck" → "fuck").
// Blocked words are matched as substrings of that form; a short allowlist (Scunthorpe, cocktail, …) is cut out first, and very
// short words ("ass", "tit") are blocked only as the whole name, so "class" and "title" stay fine.
// The same rules guard submits and the names shown on the board (anything that fails is displayed as "PLAYER").

export const NAME_MIN = 2, NAME_MAX = 12;
const CHARSET = /^[A-Za-z0-9 _-]+$/;   // must match the database check constraint (docs/LEADERBOARD_SETUP.md)
const LEET = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '|': 'l' };

const strip = (s, one) => String(s).toLowerCase().replace(/[0-9@$!|]/g, (c) => (c === '1' ? one : LEET[c] || '')).replace(/[^a-z]/g, '');
const fold = (s) => s.replace(/(.)\1+/g, '$1');

// matched against the folded form (each entry is folded the same way, so "nigger" also stands for "niger")
const BLOCK = [
  // profanity
  'fuck', 'fuk', 'fck', 'phuck', 'shit', 'shyt', 'bitch', 'biatch', 'cunt', 'bastard', 'asshole', 'arsehole', 'dumbass', 'jackass', 'smartass', 'fatass',
  'wank', 'twat', 'bollocks', 'bellend', 'prick', 'douche', 'motherf', 'stfu', 'wtf', 'bullshit',
  // sexual
  'dick', 'cock', 'penis', 'vagina', 'pussy', 'tits', 'titty', 'clit', 'cum', 'jizz', 'semen', 'sperm', 'porn', 'sex', 'horny', 'orgasm', 'dildo', 'milf',
  'blowjob', 'handjob', 'rimjob', 'anal', 'anus', 'butthole', 'slut', 'whore', 'skank', 'rape', 'rapist', 'molest', 'pedo', 'paedo', 'incest', 'fetish',
  'boner', 'nude', 'naked', 'hentai', 'deepthroat', 'fap', 'masturb', 'scrotum', 'testic', 'nutsack', 'ballsack',
  // slurs and hate
  'nigger', 'nigga', 'nigr', 'negro', 'chink', 'spic', 'kike', 'wetback', 'beaner', 'raghead', 'towelhead', 'paki', 'gyp',
  'faggot', 'fag', 'dyke', 'tranny', 'shemale', 'retard', 'spaz', 'mongoloid', 'nazi', 'hitler', 'whitepower', 'siegheil', 'jihad',
];
// matched against the unfolded form, because folding would shorten them into common syllables ("coon" → "con")
const RAW = ['coon', 'gook', 'boob', 'piss', 'kkk', 'xxx'];
// words that are fine but contain a blocked substring once normalized
const ALLOW = [
  'scunthorpe', 'penistone', 'speedo',
  'cocktail', 'cockpit', 'peacock', 'hancock', 'woodcock', 'cockatoo', 'cockroach', 'dickens', 'dickson', 'dickinson', 'cucumber', 'document', 'circum',
  'acumen', 'cumul', 'scum', 'cumbria', 'cumber', 'incumb', 'vacuum', 'sussex', 'essex', 'sextant', 'sexton', 'unisex', 'canal', 'analog', 'analy', 'banal',
  'janus', 'manus', 'spice', 'spicy', 'auspic', 'conspic', 'perspic', 'grape', 'drape', 'scrape', 'trapez', 'therapist', 'rapeseed', 'nigeria', 'montenegro',
  'pakistan', 'gypsum', 'egypt', 'raccoon', 'cocoon', 'tycoon', 'shitake', 'shiitake', 'clitheroe', 'basement', 'casement', 'torpedo', 'pedometer',
];
// blocked only as the whole name (as substrings they hit too many ordinary words: class, shoe, campus, crisis)
const EXACT = ['ass', 'arse', 'hoe', 'hoes', 'puss', 'erect', 'tit', 'isis', 'heil', 'bj'];

const FOLDED_BLOCK = [...new Set(BLOCK.map((w) => fold(strip(w, 'i'))))];
const FOLDED_ALLOW = [...new Set(ALLOW.map((w) => fold(strip(w, 'i'))))].sort((a, b) => b.length - a.length);
const RAW_ALLOW = ALLOW.slice().sort((a, b) => b.length - a.length);
const FOLDED_EXACT = new Set(EXACT.map((w) => fold(strip(w, 'i'))));

// cut allowlisted words out ("." keeps the pieces on either side from joining into a new word)
const allowCut = (s, list) => { for (const a of list) if (s.includes(a)) s = s.split(a).join('.'); return s; };

/** true when the name, in any normalized reading, contains a blocked word */
export function isBlocked(raw) {
  for (const one of ['i', 'l']) {
    const u = strip(raw, one), f = fold(u);
    if (!f) continue;
    if (FOLDED_EXACT.has(f)) return true;
    const cut = allowCut(f, FOLDED_ALLOW), rawCut = allowCut(u, RAW_ALLOW);
    for (const w of FOLDED_BLOCK) if (cut.includes(w)) return true;
    for (const w of RAW) if (rawCut.includes(w)) return true;
  }
  return false;
}

/** check a leaderboard name: { ok, name (trimmed, inner spaces collapsed), reason (empty when ok) } */
export function cleanName(raw) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < NAME_MIN) return { ok: false, name, reason: `At least ${NAME_MIN} characters.` };
  if (name.length > NAME_MAX) return { ok: false, name, reason: `At most ${NAME_MAX} characters.` };
  if (!CHARSET.test(name)) return { ok: false, name, reason: 'Letters, digits, space, _ and - only.' };
  if (!/[A-Za-z0-9]/.test(name)) return { ok: false, name, reason: 'Use at least one letter or digit.' };
  if (isBlocked(name)) return { ok: false, name, reason: 'That name is not allowed.' };
  return { ok: true, name, reason: '' };
}

/** the name to show on the board: anything that fails the check reads "PLAYER" */
export const displayName = (raw) => { const r = cleanName(raw); return r.ok ? r.name : 'PLAYER'; };

/** [chat] free text (lobby chat): every word that reads as a blocked word is masked with asterisks ("what the ****"). Words
 *  only, never across spaces, so ordinary sentences are not flagged by letters that happen to run together. */
export function maskText(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').split(/(\s+)/).map((w) => (/\S/.test(w) && isBlocked(w) ? '*'.repeat(Math.min(8, w.length)) : w)).join('');
}
