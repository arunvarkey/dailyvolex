/* The story behind a post the owner wants a Reel of, when none on offer is it.
 *
 * On 2026-12-13 the owner sent a post on X about a Karnataka RTI activist's
 * murder and the MLA accused of it, and was told no story on offer was about
 * it: none of the 1,982 headlines read that hour was. National feeds carry
 * a state's crime story rarely. The owner's word: "make the app such that
 * when i paste the link and make video the video is made in our format".
 *
 * So the newsrooms are asked: the post's own words, searched on Google News
 * over the last three days. What comes back is weighed exactly as an hour's
 * feeds are — two independent newsrooms, the rules on talk and publicity,
 * nothing already posted (automation/shortlist.mjs, --find) — and the one
 * story whose headlines are about the post is added to the edition on offer,
 * with its cards. Then the Reel is made under its headline. Nothing written
 * here is published: a search finds newsrooms' reports, and the post goes
 * under one of their headlines or not at all.
 */

import { keyWords } from './select.mjs';

/* A word the post names someone or something by: written with a capital
   where a sentence does not start, and four letters or more. "Deepak",
   "Prabhu", "Chouhan" — not "BJP" or "MLA", which name half the news. */
const SENTENCE_END = /[.!?…:]\s*$/;

/* The words of a post, each with how much it says about what the post is
   about, in the order they were written. Links, @names and emoji are not
   words; a hashtag's words are ("#JusticeForDeepak" → Justice For Deepak). */
export function postWords(text) {
  const clean = String(text || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/@\w+/g, ' ')
    .replace(/#(\w+)/g, (_, tag) => ' ' + tag.replace(/([a-z])([A-Z])/g, '$1 $2') + ' ');
  const out = [], seen = new Set();
  const re = /[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu;
  let m, last = -1;
  while ((m = re.exec(clean))) {
    const raw = m[0].replace(/['’]s$/i, '').replace(/[.'’-]+$/, '');
    // The first word of the post, of a sentence, or of a line.
    const gap = last < 0 ? '' : clean.slice(last, m.index);
    const first = last < 0 || SENTENCE_END.test(clean.slice(0, last + 1)) || /[.!?…:]/.test(gap) || gap.includes('\n');
    last = m.index + m[0].length - 1;
    const words = [...keyWords(raw)];
    if (words.length !== 1) continue;
    const w = words[0];
    if (seen.has(w)) continue;
    seen.add(w);
    const acronym = /^[A-Z]{2,5}$/.test(raw);
    const named = !acronym && /^\p{Lu}/u.test(raw) && !first && raw.length >= 4;
    out.push({ word: w, raw, score: named ? 3 : acronym ? 2 : 1 });
  }
  return out;
}

/* The words that name what the post is about — what a matching headline
   must share at least one of. None where the post names nothing. */
export function namingWords(text) {
  return new Set(postWords(text).filter(w => w.score === 3).map(w => w.word));
}

/* What a post on X says about itself, not about the news: "Watch this
   video", "BREAKING", "viral". No headline is found by them. */
const NOISE = new Set(['watch', 'video', 'videos', 'clip', 'footage', 'viral', 'breaking', 'shocking', 'massive',
  'huge', 'must', 'see', 'look', 'just', 'now', 'today', 'live', 'exclusive', 'big', 'news', 'update', 'thread']);

/* What to ask Google News. The post's four most telling words; the words it
   names things by, alone; and each name it writes as one ("Prabhu Chouhan")
   — so that a headline spelling one name another way ("Chauhan") is still
   found by the ask without it. Nothing, for a post with too few words in a
   script the newsrooms here write in. */
export function searchTerms(text, { most = 4 } = {}) {
  const words = postWords(text).filter(w => /[a-z]/.test(w.word) && !NOISE.has(w.word)).map((w, i) => ({ ...w, i }));
  if (words.length < 2) return [];
  const inOrder = list => list.sort((a, b) => a.i - b.i).map(w => w.raw).join(' ');
  const ranked = [...words].sort((a, b) => b.score - a.score || b.raw.length - a.raw.length || a.i - b.i);
  const asks = [inOrder(ranked.slice(0, most))];
  const named = words.filter(w => w.score === 3);
  if (named.length >= 2) asks.push(inOrder(named.slice(0, most)));
  // Names written together: neighbouring words the post names by.
  let run = [];
  const runs = [];
  for (const w of [...words, { score: 0, i: Infinity }]) {
    if (w.score === 3 && (!run.length || w.i === run[run.length - 1].i + 1)) run.push(w);
    else { if (run.length >= 2) runs.push(run); run = w.score === 3 ? [w] : []; }
  }
  for (const r of runs.sort((a, b) => b.length - a.length).slice(0, 2)) asks.push(inOrder([...r]));
  return [...new Set(asks)].filter(q => q.split(' ').length >= 2).slice(0, 4);
}

/* The feeds those asks are: Google News, in India, over three days. Read by
   the same reader as every other feed (lib/rss.mjs). */
export function searchFeeds(text, { hours = 72 } = {}) {
  const days = Math.max(1, Math.round(hours / 24));
  return searchTerms(text).map((q, i) => ({
    id: `reel-search-${i + 1}`,
    name: 'Google News',
    topic: 'india',
    weight: 1.2,
    aggregator: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}+when:${days}d&hl=en-IN&gl=IN&ceid=IN:en`,
  }));
}

/* Which of the stories found is the post's: the one whose headlines share
   the most of its words — three at least, and among them a word the post
   names something by (two, where it names three things or more: a poster's
   capitals are not always names, and "Activist" alone put "BJP MLA arrested
   in Uttar Pradesh after activist complaint" under the RTI murder), so that
   the same kind of story somewhere else is not it. A post that names
   nothing needs four. */
export function storyOfPost(text, candidates = []) {
  const mine = keyWords(String(text || ''));
  const names = namingWords(text);
  let best = null;
  for (const c of candidates) {
    for (const t of [c.headline, ...(c.titles || [])].filter(Boolean)) {
      const theirs = keyWords(t);
      let shared = 0, named = 0;
      for (const w of theirs) if (mine.has(w)) { shared++; if (names.has(w)) named++; }
      const enough = names.size ? shared >= 3 && named >= (names.size >= 3 ? 2 : 1) : shared >= 4;
      if (enough && (!best || shared > best.shared)) best = { ...c, shared };
    }
  }
  return best;
}
