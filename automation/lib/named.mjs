/* Whether an opening line names a place or somebody in it.
 *
 * Counted on the 81 photographed Reels of ours whose numbers could be read on 31 December 2026 (the owner, the night before: "Everyday you should
 * analyse why we are limited"): of those that named one, 43 in 100 had gone by the third second and 7 of 26 were shown to more than 250 people; of
 * those that named none, 50 in 100, and 6 of 55. It held in every desk: India 45 against 53, the world 44 against 50, sport 42 against 47, science 35
 * against 46. "They dug in Tamil Nadu, and found stairs going down" (34 left; 1,373 views); "Five minutes were enough to change their minds" (83; 39).
 * Few of each, so learnt.mjs says every day whether it still holds. A month, a weekday or a feast is no name; the first word is one only where it is a
 * country, or where the story's own reports (`said`) write it with a capital in the middle of a sentence and never without: "Karnataka ran so dry…"
 * was refused the hour the rule was made. Pure. */
import { countriesIn } from './countries.mjs';
const NO_NAME = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|New|Year|Eve|Day|I)$/;
const inReports = (w, said) => /^\p{Lu}\p{L}{2,}$/u.test(w) && new RegExp(`[\\p{Ll},] ${w}\\b`, 'u').test(said) && !new RegExp(`\\b${w.toLowerCase()}\\b`).test(said);
export const namesOne = (line, said = '') => {
  const words = String(line || '').trim().split(/\s+/).map(w => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/['’]s$/, ''));
  return words.some((w, i) => i > 0 && /^\p{Lu}/u.test(w) && !NO_NAME.test(w)) || countriesIn(String(line || '')).size > 0 || inReports(words[0] || '', String(said || ''));
};
export const UNNAMED = 'it names no place and nobody (50 in 100 leave those by the third second, 43 the ones that do)';
