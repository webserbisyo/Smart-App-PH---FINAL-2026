/**
 * Words a News may not carry (T151): News lands on customers' lock screens, so swear words and slurs in
 * English and Filipino are stopped before a save, a send or a test. Whole words only, so a word that only
 * contains one ("Scunthorpe", "shiitake", "leche flan") still passes. Simple tricks are caught too:
 * numbers or signs for letters ("sh1t", "$hit"), a star inside ("f*ck") and spaced letters ("f u c k").
 *
 * Words that are also food, names, places or everyday words are left out on purpose (leche, dick, cock,
 * pussy, negro, gaga, bobo, bakla, porn as in "food porn"): a shop's menu needs them more than the check does.
 */

// A word that is blocked when it stands alone (after the tricks are undone).
const BLOCKED_WORDS: ReadonlySet<string> = new Set([
  // English
  'shit',
  'shits',
  'shitty',
  'bullshit',
  'sht',
  'bitch',
  'bitches',
  'biatch',
  'btch',
  'cunt',
  'cunts',
  'asshole',
  'assholes',
  'bastard',
  'bastards',
  'whore',
  'whores',
  'slut',
  'sluts',
  'twat',
  'wanker',
  'dickhead',
  'fck',
  'fk',
  'fuk',
  'fuq',
  'fvck',
  'phuck',
  'stfu',
  'wtf',
  // Slurs
  'nigga',
  'niggas',
  'faggot',
  'faggots',
  'fag',
  'fags',
  'retard',
  'retards',
  'retarded',
  'chink',
  'chinks',
  'spic',
  'kike',
  'tranny',
  // Filipino
  'puta',
  'putang',
  'pota',
  'potang',
  'tangina',
  'tanginamo',
  'pakyu',
  'pakshet',
  'punyeta',
  'gago',
  'tarantado',
  'ulol',
  'ulul',
  'kupal',
  'hindot',
  'kantot',
  'kantutan',
  'jakol',
  'tite',
  'puke',
  'pekpek',
  'burat',
  'bilat',
  'bayag',
  'iyot',
]);

// A word that is blocked at the start of any word ("fucking", "putanginamo").
const BLOCKED_STARTS: readonly string[] = [
  'fuck',
  'motherfuck',
  'nigger',
  'putangina',
  'putanginamo',
  'tanginamo',
  'kantot',
];

/** Letters that people swap in for others to slip past a check. */
const LOOKALIKE: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
};

/** The words of a text, lower case, read twice: as written, and with the lookalike signs swapped back. */
export function newsWordsOf(text: string): string[] {
  const plain = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // A star or a dot inside a word hides a letter or splits it: "f*ck", "s.h.i.t".
    .replace(/(?<=[a-z0-9@$!|])[*.](?=[a-z0-9@$!|])/g, '');
  // Read as written too, so a "!" after a word ("shit!") stays a sign, not an "i".
  const swapped = Array.from(plain, (ch) => LOOKALIKE[ch] ?? ch).join('');
  return [...new Set([...wordsIn(plain), ...wordsIn(swapped)])];
}

function wordsIn(text: string): string[] {
  const words = text.split(/[^a-z]+/).filter(Boolean);
  // "f u c k": a run of 3 or more single letters is also read as one word.
  const out = [...words];
  let run = '';
  for (const word of [...words, '']) {
    if (word.length === 1) {
      run += word;
      continue;
    }
    if (run.length >= 3) out.push(run);
    run = '';
  }
  return out;
}

/** True when the text has a word News may not carry. */
export function hasBlockedNewsWord(text: string): boolean {
  return newsWordsOf(text).some(
    (word) => BLOCKED_WORDS.has(word) || BLOCKED_STARTS.some((start) => word.startsWith(start)),
  );
}
