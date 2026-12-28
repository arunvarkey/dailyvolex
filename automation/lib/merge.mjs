/* Two runs that changed the same list, put together.
 *
 * automation/push-data.sh re-parents a run's output onto a main that moved
 * while it ran, and the run's copy of each file it changed wins whole. For
 * pictures that is right: nobody else draws this run's cards. For a list's
 * edition.json it is not, because more than one hand writes it: the news
 * top-up adds stories, the Moving Reels job attaches a film to a post, the
 * owner's change rewrites a post, the reader withdraws one. On 2026-12-20 the
 * 04:33 top-up pushed its copy ten seconds after the Manipur Reel was
 * attached, and the Reel was gone from the list.
 *
 * So the list is merged the way a person would: what only one side changed
 * is kept from that side; where both changed the same thing, this run's
 * change wins, as it did before. Lists of things are matched by what they
 * are, not where they sit: a section or a post by its id, a story by any
 * link it shares (a story's own link moves when its headline is switched to
 * another paper's, its versions' links do not).
 *
 *   mergeEdition(base, ours, theirs)
 *     base    the list as this run found it
 *     ours    as this run left it
 *     theirs  as it is on main now
 */

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* What an item in a list is, as keys: a post or a section by its id, a story
   by its links. Nothing for a line of words, which has no identity but
   itself. */
function keysOf(item) {
  if (!isObject(item)) return [];
  if (typeof item.id === 'string' && item.id) return [`id:${item.id}${item.kind ? `:${item.kind}` : ''}`];
  const links = [item.link, ...(item.sources || []).map(s => s?.link), ...(item.framing?.versions || []).map(v => v?.link)]
    .filter(l => typeof l === 'string' && l);
  return [...new Set(links)].map(l => `link:${l}`);
}

const keyed = list => Array.isArray(list) && list.length > 0 && list.every(i => keysOf(i).length);

/* Each item of one list with the item of the other that it is, one to one:
   the one sharing most keys, and of equals the one in the same place. Two
   stories can share a link (a repeat withdrawn beside the one it repeats),
   and neither may be taken for the other twice. */
function pairs(from, to) {
  const out = new Map(), taken = new Set();
  from.forEach((a, i) => {
    const mine = keysOf(a);
    let best = -1, score = 0;
    to.forEach((b, j) => {
      if (taken.has(j)) return;
      const n = keysOf(b).filter(k => mine.includes(k)).length;
      if (n > score || (n === score && n > 0 && j === i)) { best = j; score = n; }
    });
    if (best >= 0) { out.set(a, to[best]); taken.add(best); }
  });
  return out;
}

function mergeList(base, ours, theirs) {
  const baseOfOurs = pairs(ours, base), theirsOfOurs = pairs(ours, theirs), baseOfTheirs = pairs(theirs, base);
  const out = [];
  const placed = new Map();                                  // an item of theirs → what stands for it in out
  for (const o of ours) {
    const b = baseOfOurs.get(o), t = theirsOfOurs.get(o);
    let v = o;
    if (b !== undefined && t === undefined) {                // theirs took it out
      if (same(b, o)) continue;                              // and we never touched it
    } else if (b !== undefined) v = merge(b, o, t);
    out.push(v);
    if (t !== undefined) placed.set(t, v);
  }
  // What theirs added, after whatever came before it on their side.
  theirs.forEach((t, i) => {
    if (placed.has(t) || baseOfTheirs.has(t)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(placed.get(theirs[j]));
      if (k >= 0) { at = k + 1; break; }
    }
    out.splice(at, 0, t);
    placed.set(t, t);
  });
  // An item theirs kept that we took out stays out: we meant it.
  return out;
}

export function merge(base, ours, theirs) {
  if (same(ours, theirs)) return ours;
  if (same(base, ours)) return theirs;
  if (same(base, theirs)) return ours;
  if (isObject(ours) && isObject(theirs)) {
    const b = isObject(base) ? base : {};
    const out = {};
    for (const k of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
      const v = merge(b[k], ours[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(theirs) && keyed(ours) && keyed(theirs)
      && (base === undefined || (Array.isArray(base) && (base.length === 0 || keyed(base))))) {
    return mergeList(Array.isArray(base) ? base : [], ours, theirs);
  }
  return ours;
}

/* A number both sides gave out while neither saw the other. On 2026-12-28 at
   20:02 in India a story written by hand went on the list as science-3, and
   two minutes later the top-up, built from the list as it had been, sent its
   own science-3: a post is known by its id, so the two were taken for one,
   the cards of the first were painted over and its story stood on the list
   with no post. The run still pushing gives way, since the other is on main
   already and may be on offer: its post, and any film of it, takes the next
   number free. `ours` with that done, and what moved, for the files to
   follow (automation/push-data.sh). */
export function renumber(base, ours, theirs) {
  const moved = [];
  if (!Array.isArray(ours?.sections) || !Array.isArray(theirs?.sections)) return { list: ours, moved };
  const cards = sec => (sec?.posts || []).filter(p => p?.kind === 'carousel');
  const storyOf = (sec, p) => (sec?.stories || []).find(st => (st.display || st.headline) === p.story);
  const numberOf = (sec, id) => Number(new RegExp(`^${sec}-(\\d+)(?:-|$)`).exec(id || '')?.[1] || 0);
  const sections = ours.sections.map(sec => {
    const other = theirs.sections.find(x => x.id === sec.id), before = (base?.sections || []).find(x => x.id === sec.id);
    if (!other) return sec;
    let top = Math.max(sec.stories?.length || 0, other.stories?.length || 0,
      ...[...(sec.posts || []), ...(other.posts || [])].map(p => numberOf(sec.id, p.id)));
    let now = sec;
    for (const p of cards(sec)) {
      const q = cards(other).find(x => x.id === p.id), from = numberOf(sec.id, p.id);
      if (!q || !from || cards(before).some(x => x.id === p.id) || q.story === p.story) continue;
      const a = storyOf(sec, p), b = storyOf(other, q);
      if (a && b && keysOf(a).some(k => keysOf(b).includes(k))) continue;      // the same story, its headline changed
      const to = ++top, id = `${sec.id}-${from}`;
      const named = new RegExp(`(^|[^\\w-])((?:caption-)?)${id}(?!\\d)`, 'g');
      const as = v => typeof v === 'string' ? v.replaceAll(`/${sec.id}/${from}/`, `/${sec.id}/${to}/`).replace(named, `$1$2${sec.id}-${to}`)
        : Array.isArray(v) ? v.map(as) : isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, as(x)])) : v;
      now = { ...now,
        posts: now.posts.map(x => x.id === id || String(x.id).startsWith(`${id}-`) || x.of === id ? as(x) : x),
        stories: (now.stories || []).map(x => x === a && x.moving ? { ...x, moving: as(x.moving) } : x) };
      moved.push({ section: sec.id, from, to });
    }
    return now;
  });
  return { list: moved.length ? { ...ours, sections } : ours, moved };
}

export function mergeEdition(base, ours, theirs) {
  if (!base) return ours;
  return merge(base, renumber(base, ours, theirs).list, theirs);
}
