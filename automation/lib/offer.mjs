/* The approval issue — everything the owner needs to decide, on one screen.
 *
 * This is the whole human interface of the channel, and there are three
 * shapes of it: the daily post, a breaking story the watch caught, and a
 * correction. All three lived inside workflow YAML — about a hundred and
 * fifty lines of JavaScript across three files — which is why none of them
 * could be run on a laptop, and why the one thing they exist to do, show the
 * owner exactly what they are approving, was checked by counting markdown
 * image tags in a test that string-evaluated them out of the workflow.
 *
 * Pure: an edition in, text out. `read` is injected so it needs no disk.
 *
 * Two rules all three keep. Every slide that would be posted is shown,
 * because the owner is approving what they can see and a slide nobody looked
 * at is a slide nobody checked. And every doubt the pipeline had is stated —
 * one newsroom behind a story, newsrooms with a common owner, a missing
 * photograph, a shortened headline — because the pipeline's confidence is not
 * evidence and the owner is the one deciding.
 */

import { EVERY, GAP_MINUTES } from './timing.mjs';
import { footageLine } from './footage.mjs';
import { posts as allPosts } from './edition.mjs';
import { doubtsAbout } from './doubts.mjs';
import { dateWords, dayOfRoundup } from './roundup.mjs';

const MB = n => `${((n || 0) / 1048576).toFixed(1)} MB`;

/* Everything the run was unsure about, in the owner's words rather than the
   pipeline's — now in lib/doubts.mjs, because the app on the phone has to
   state exactly the same doubts and was computing its own shorter list.
   Re-exported under the name the issue has always called it. */
export { doubtsAbout as warningsFor } from './doubts.mjs';

function checkBlock(warnings, most = Infinity) {
  if (!warnings.length) return '';
  const shown = warnings.slice(0, most);
  return `\n### ⚠️ Check\n${shown.map(w => `- ${w}`).join('\n')}`
    + (warnings.length > shown.length
      ? `\n- …and ${warnings.length - shown.length} more. The app lists every one, beside the story it is about.` : '');
}

function captionBlock(text, heading = '**Caption**') {
  return [heading, '```', (text || '').trim() || '(no caption)', '```'].join('\n');
}

function storyLine(s) {
  return `- ${s.tier ? `\`${s.tier}\` ` : ''}**${s.display || s.headline}**\n  _${s.source}_ · `
    + `${s.corroboration} independent newsroom${s.corroboration > 1 ? 's' : ''}`
    + (s.ownerCount ? `, ${s.ownerCount} owner${s.ownerCount > 1 ? 's' : ''} recorded` : '')
    + (s.unknownOwners ? ` (${s.unknownOwners} not in the register)` : '')
    + (s.countries?.length ? ` (${s.countries.join('/')})` : '')
    + (s.truncated ? ' · shortened to fit' : '')
    // Why the ranking put this one first. Stated so the order can be
    // disagreed with: a reason nobody can see is a reason nobody can argue.
    + (s.shareReasons?.length ? `\n  _${s.sharePick ? 'chosen because people pass this on' : 'reach'}: ${s.shareReasons.join('; ')}_` : '')
    // And which of the channel's own subjects it is on (lib/beat.mjs) — said
    // here, to the owner, and nowhere a reader sees.
    + (s.beat?.length ? `\n  _${s.beatPick ? 'given a place because it is ' : ''}on our beat: ${s.beat.join(' · ')}_` : '')
    // And whether India is talking about it (lib/trends.mjs).
    + (s.trending?.length ? `\n  _${s.trendPick ? 'given a place because it is ' : ''}trending: ${s.trending.map(t => `${t.name} on ${t.on}`).join(' · ')}_` : '')
    // The second edition of a day can come round to a story the first one
    // already posted. Said beside the story, where it is decided.
    + (s.followsUp ? `\n  ⚠️ _You already posted this story today: “${s.followsUp}”_` : '')
    // The clips going round that a newsroom set into its report
    // (lib/footage.mjs). To look at; nothing is made from them.
    + (s.footage?.length ? s.footage.map(f => `\n  🎥 _${footageLine(f)}_ — ${f.url}`).join('') : '')
    + (s.link ? `\n  ${s.link}` : '');
}

/* How each newsroom told it — the wordings side by side, with who owns each.
 *
 * The card carries one outlet's sentence, and until this block existed the
 * owner approved it without seeing any of the others. A wording is only
 * "the" wording until it is next to somebody else's: one says the army
 * killed twelve, another says the army says it did. Reading down this list
 * is the check, and it takes about as long as reading the headline twice.
 *
 * Open by default when there is something to look at, closed when the
 * outlets simply agree. */
const FUNDING = {
  conglomerate: 'part of a conglomerate', commercial: 'a media company',
  trust: 'trust-owned', cooperative: 'a newsroom cooperative',
  state: 'state-funded', reader: 'reader-funded', unknown: 'owner not on record',
};

// A headline is somebody else's text going into a markdown link. Square
// brackets in it end the link early; a bracket in the address does too.
const mdText = t => String(t || '').replace(/([\[\]])/g, '\\$1');
const mdUrl = u => String(u || '').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');

/* `detail` is how much of it to print, because the issue has a size:
 *   full     every outlet's wording, linked to its article
 *   compact  the first few, unlinked — an aggregator's addresses run to
 *            hundreds of characters each
 *   notes    only what differs
 * The app shows all of it either way; the issue is the one with a limit. */
function framingBlock(story, detail = 'full') {
  const all = story.framing?.versions || [];
  if (all.length < 2) return '';
  const versions = detail === 'full' ? all.slice(0, 6)
    : detail === 'compact' ? all.slice(0, 4) : [];
  const notes = story.framing?.notes || [];
  const owners = new Set(all.map(v => v.owner).filter(Boolean)).size;
  const countries = new Set(all.map(v => v.country).filter(Boolean)).size;

  const row = v => {
    const who = v.owner
      ? `${v.owner} · ${FUNDING[v.funding] || v.funding}${v.country ? ` · ${v.country}` : ''}`
      : v.republisher ? 'carries other outlets’ copy — not counted' : FUNDING.unknown;
    const flags = [
      v.used ? '**on the card**' : '',
      v.claim ? 'attributes it' : '',
      v.loaded?.length ? `loaded: ${v.loaded.map(w => `“${w}”`).join(', ')}` : '',
    ].filter(Boolean).join(' · ');
    const said = detail === 'full' && /^https?:\/\//i.test(v.link || '')
      ? `[${mdText(v.title)}](${mdUrl(v.link)})` : mdText(v.title);
    return `- **${v.source}** — _${who}_\n  ${said}` + (flags ? `\n  ${flags}` : '');
  };

  return [
    `<details${notes.length ? ' open' : ''}>`,
    `<summary><b>How it was told</b> — ${all.length} outlets`
      + (owners ? `, ${owners} owner${owners === 1 ? '' : 's'}` : '')
      + (countries ? `, ${countries} countr${countries === 1 ? 'y' : 'ies'}` : '')
      + (notes.length ? ` · <b>${notes.length} to check</b>` : '')
      + '</summary>',
    '',
    ...notes.map(n => `> ⚠️ ${n}`),
    notes.length ? '' : null,
    versions.map(row).join('\n'),
    all.length > versions.length
      ? `\n_${versions.length ? `and ${all.length - versions.length} more` : `${all.length} wordings`}`
        + ' — all of them are in the app._' : null,
    '',
    '</details>',
    // A blank line each side, kept inside this one string so the joiner
    // below cannot drop it: without one, GitHub reads the caption that
    // follows as part of this HTML block and prints its asterisks.
  ].filter(x => x != null).join('\n').replace(/^/, '\n') + '\n';
}

function refusedBlock(refusals) {
  const rules = Object.entries(refusals?.byRule || {});
  if (!rules.length) return '';
  // A run reads several hundred articles and publishes a dozen. If one of
  // those rules is wrong it is eating real news, and this is the only place
  // anyone would ever see it.
  return [
    '<details>',
    `<summary><b>Refused</b> — ${refusals.refused} of ${refusals.read} read`
      + `, ${refusals.published} published.`
      + ' Check these for anything that should have run.</summary>',
    '',
    ...rules.map(([rule, b]) => [
      `**${b.count} · ${rule}**`,
      ...(b.samples || []).map(s => `- ${s.title}${s.source ? ` _(${s.source})_` : ''}`),
      '',
    ].join('\n')),
    '</details>',
  ].join('\n');
}

const join = lines => lines.filter(x => x !== '' && x != null).join('\n');

/* ── The daily post ───────────────────────────────────────────── */
/* GitHub takes 65,536 characters in an issue body and refuses one more. A
   dozen posts, each with half a dozen outlets' wordings and their addresses,
   can pass that on a heavy day — and a refused issue is a morning with
   nothing to approve. So the comparison is printed at the fullest size that
   fits, and it is the first thing to give: the cards, the captions and the
   list of things to check are never what is cut. */
const BODY_ROOM = 60000;

/* And past that — an edition is thirty stories now, and is added to every
   hour — a BRIEF issue: for each post its first card, its headline, who
   carried it and the command to post it. The other cards, the captions, the
   outlets' wordings and the full list of things to check are in the app,
   which is where an edition this size is read. An issue that says less is
   better than no issue: a refused one is an edition nobody can approve by
   comment, and a run marked as failed when it was not. */
function dailyIssue(edition, ctx) {
  for (const detail of ['full', 'compact', 'notes', 'brief']) {
    const issue = dailyIssueAt(edition, ctx, detail);
    if (issue.body.length <= BODY_ROOM || detail === 'brief') return issue;
  }
}

function dailyIssueAt(edition, { raw, read }, detail) {
  const brief = detail === 'brief';
  const sections = edition.sections || [];
  const reels = allPosts(edition).filter(p => p.kind === 'reel');

  /* A block per POST, not per section. A section is no longer one post: it
     is a post per story, and the owner approves posts. */
  const blocks = sections.flatMap(section =>
    (section.posts || []).filter(p => p.kind === 'carousel').map(post => {
      const reel = (section.posts || []).find(
        p => p.kind === 'reel' && p.id.startsWith(post.id.split('-')[0]));
      const slides = post.files || [];
      const story = (section.stories || []).find(
        st => (st.display || st.headline) === post.story) || {};
      // The Reel made from a clip of this story, at the owner's word
      // (lib/clip.mjs): a post of its own, approved by its own name.
      // Two, when two clips of it were asked for (india-3-clip, india-3-clip-2).
      const clips = (section.posts || []).filter(p => p.kind === 'video' && p.of === post.id);

      return join([
        // The first post offered is open; the rest are a tap away.
        `<details${section === sections[0] && post.id.endsWith('-1') ? ' open' : ''}>`,
        `<summary><b>${section.label}</b> — ${post.story || '(untitled)'}`
          + ` · ${slides.length} card${slides.length === 1 ? '' : 's'}`
          + ` · post with <code>/approve ${post.id}</code></summary>`,
        '',
        slides.length ? `![${post.id} card 1](${raw(slides[0])})` : '',
        slides.length > 1 && !brief ? [
          '',
          `<details><summary>the other ${slides.length - 1} card${slides.length > 2 ? 's' : ''}</summary>`,
          '',
          slides.slice(1).map((p, i) => `![${post.id} card ${i + 2}](${raw(p)})`).join('\n'),
          '',
          '</details>',
        ].join('\n') : '',
        '',
        reel && post.id.endsWith('-1')
          ? `🎬 **Reel** — ${reel.seconds ?? '?'}s`
            + (reel.bytes ? `, ${MB(reel.bytes)}` : '')
            + `, ${reel.footage || 'this story, moving'}`
            + `, with a voice reading it · [download](${raw(reel.files[0])})`
            + '\n\nInstagram takes no description on a reel, so `reel` always posts the'
            + ' cards with it.\n'
          : '',
        clips.length
          ? clips.map(clip => `🎬 **Reel from the clip going round** — ${clip.seconds ?? '?'}s`
            + (clip.clip?.by ? `, video by @${clip.clip.by}` : '')
            + ` · [watch it](${raw(clip.files[0])}) · post with <code>/approve ${clip.id}</code>`).join('\n\n')
            + `\n\n${clips.length > 1 ? 'Each is' : 'It is'} a post of its own: approving the cards, the desk or \`all\` does not post it.\n`
          : '',
        storyLine(story),
        '',
        brief ? '' : framingBlock(story, detail),
        '',
        brief ? '' : captionBlock(read(post.caption)),
        '</details>',
      ]);
    }));

  // Named by section, because approving a section approves its posts, and
  // nobody wants to type seven post ids.
  const menu = sections.map(s => {
    const n = (s.posts || []).filter(p => p.kind === 'carousel').length;
    return `- \`${s.id}\` — **${s.label}** (${n} post${n === 1 ? '' : 's'})`
      + ((s.posts || []).some(p => p.kind === 'reel') ? ' · reel available' : '');
  }).join('\n');

  return {
    // "2026-12-05" in the morning, "2026-12-05 · midday" and "· evening" later on.
    title: `Approve post — ${String(edition.id).replace(/-(midday|evening)$/, ' · $1')}`,
    labels: ['awaiting-approval'],
    body: join([
      (() => {
        const n = allPosts(edition).filter(p => p.kind === 'carousel').length;
        return `**${n} post${n === 1 ? '' : 's'} ready**, one per story.`
          + ' Nothing goes out unless you name it.';
      })(),
      '', menu, '',
      '---', '',
      brief ? '_This edition is too long to print in full here. The other cards of each post, the captions,'
        + ' how each outlet told each story and everything to check are in the app._\n' : '',
      blocks.join('\n\n'),
      checkBlock(doubtsAbout(edition), brief ? 25 : Infinity),
      refusedBlock(edition.refusals) ? `\n${refusedBlock(edition.refusals)}` : '',
      '',
      '---',
      (() => {
        const first = sections.find(s => (s.posts || []).some(p => p.kind === 'carousel'));
        const lead = first && first.posts.find(p => p.kind === 'carousel');
        const eg = lead ? lead.id : 'india-1';
        const hasTop = sections.some(s => s.id === 'top');
        return [
          `**To post, comment** \`/approve ${eg}\` for one story,`
            + ` or \`/approve ${first ? first.id : 'india'}\` for everything under ${first ? first.label : 'INDIA'}.`,
          '`/approve all` posts everything. A bare `/approve` posts '
            + (hasTop ? 'Top stories only.' : `the first one only (\`${eg}\`).`),
          /* When. Said here because this is where the words are typed. */
          `A post goes out **${EVERY}**. Several approved together go out ${GAP_MINUTES} minutes apart.`,
          reels.length
            ? `Add \`reel\` to post the reel as well — \`/approve ${first ? first.id : 'india'} reel\`.`
              + ' A reel never goes out on its own, because Instagram accepts no description on one.'
            : '',
          /* One post can be changed before it is posted (lib/revise.mjs).
             One line for all of them: a link a post would not fit in a
             body that is already cut down to fit. */
          `**To change one first**, comment \`/more ${eg}\` (one more card, from the article),`
            + ` \`/picture ${eg}\` (another newsroom’s picture, or none) or \`/nopicture ${eg}\`.`
            + ' It is drawn again and this list is rewritten; nothing is posted by that.',
        ].filter(Boolean).join('\n');
      })(),
      'Anything else, or no reply, and nothing is posted. Close this issue to discard it.',
    ]),
  };
}

/* ── A breaking story the watch caught ────────────────────────── */
/* An offer whose story has been taken back (lib/edition.mjs, withdraw).
 *
 * It has no post left, so there is nothing to show and nothing an approval
 * could name. It still has to be an issue that says so — and that carries
 * the edition's address at this commit, which is how an offer is known to
 * be up to date. On 2026-12-08 a breaking story was withdrawn and the
 * rewriting of offers stopped dead on it ("reading 'files'"), leaving the
 * evening's offer showing three stories that had been taken back too. */
function withdrawnIssue(edition, s, { raw }) {
  return {
    title: `Withdrawn — ${String(s?.display || s?.headline || 'story').slice(0, 60)}`,
    body: join([
      `**${s?.display || s?.headline || 'This story'}** has been taken off offer${s?.withdrawn ? `: ${s.withdrawn}` : ''}.`,
      '',
      'There is nothing here to approve, and nothing was posted. Close this issue.',
      '',
      `<sub>[the edition as it stands](${raw(`data/editions/${edition.id}/edition.json`)})</sub>`,
    ]),
  };
}

function breakingIssue(edition, { raw, read }) {
  const section = edition.sections[0];
  const carousel = section.posts.find(p => p.kind === 'carousel');
  const s = section.stories[0];
  if (!carousel) return withdrawnIssue(edition, s, { raw });
  // How old the story is matters more here than anywhere else: the watch runs
  // every fifteen minutes and a "breaking" card about something from this
  // morning is not breaking.
  const age = s.published
    ? `${Math.round((Date.now() - Date.parse(s.published)) / 60000)} minutes old`
    : 'age unknown';

  return {
    title: `Breaking — ${String(s.display || s.headline || 'story').slice(0, 60)}`,
    labels: ['awaiting-approval', 'breaking'],
    body: join([
      '**Breaking — caught by the watch, not the daily run.**', '',
      carousel.files.map((p, i) => `![slide ${i + 1}](${raw(p)})`).join('\n'), '',
      `**${s.display || s.headline}**`,
      `_${s.source}_ · ${s.corroboration} independent newsroom`
        + `${s.corroboration > 1 ? 's' : ''} · ${age}`,
      s.link ? `\n${s.link}` : '',
      '',
      captionBlock(read(carousel.caption), '### Caption'),
      checkBlock(doubtsAbout(edition)),
      '',
      '---',
      '**Comment `/approve` to post this to Instagram.**'
        + ' Anything else, or no reply, and it is never posted.',
      // A breaking story is the one thing that never waits for a better hour.
      'It goes out the moment it is approved, whatever the time is in India.',
      'Close this issue to discard it — the watch stays quiet until you do.',
    ]),
  };
}

/* ── A correction ─────────────────────────────────────────────── */
function correctionIssue(edition, { raw, read, requestedBy }) {
  const section = edition.sections[0];
  const carousel = section.posts.find(p => p.kind === 'carousel');
  const c = section.stories[0]?.corrects || {};

  const notes = [];
  if (!c.mediaId) notes.push(
    'No Instagram media id is recorded for the original post, so this correction'
    + ' **cannot be attached as a comment to it** — it will go out as a standalone post.'
    + ' Posts made before the media id was recorded will all look like this.');
  else notes.push(
    `It will also be added as a comment on the original post (\`${c.mediaId}\`),`
    + ' so whoever finds the mistake finds the correction with it.');

  return {
    title: `Correction — ${edition.id}`,
    labels: ['awaiting-approval', 'correction'],
    body: join([
      `**Correction**${requestedBy ? ` — requested on #${requestedBy}.` : '.'}`, '',
      carousel.files.map((p, i) => `![correction ${i + 1}](${raw(p)})`).join('\n'), '',
      c.title ? `**Corrects:** ${c.title}\n${c.permalink || ''}`
              : '**Corrects:** (no original identified)',
      '',
      captionBlock(read(carousel.caption), '### Caption'),
      `\n### Note\n${notes.map(n => `- ${n}`).join('\n')}`,
      '',
      '---',
      '**Comment `/approve` to post this correction.**'
        + ' Anything else, or no reply, and it is never posted.',
      'The original post is not deleted. A channel that quietly removes its mistakes is',
      'less trustworthy than one that owns them.',
    ]),
  };
}

/* ── The evening round-up ──────────────────────────────────────────
 *
 * The day's headlines, to go out as Instagram Stories: the frames, tapped
 * through, or the same headlines as a video. Each approved by its own name.
 * The owner reads and posts these from the Specials page of the app; this
 * issue is the note that says they are ready, and the place a comment can
 * approve them from. Every frame is shown, as on every other offer — the
 * owner is approving what they can see.
 */
function roundupIssue(edition, { raw, read }) {
  const section = edition.sections[0];
  const frames = section.posts.find(p => p.kind === 'carousel');
  const video = section.posts.find(p => p.kind === 'video');
  const stories = section.stories || [];
  const day = dateWords(edition.day || dayOfRoundup(edition.id));
  const posted = stories.filter(s => s.posted).length;

  return {
    title: `Tonight’s stories — ${day}`,
    labels: ['awaiting-approval'],
    body: join([
      `**Tonight’s round-up is ready** — ${day}, in ${stories.length} headlines, to go out as`
        + ' **Instagram Stories**. Nothing goes out unless you name it.',
      '',
      `### The frames · post with \`/approve ${frames.id}\``,
      '',
      `${frames.files.length} story frames, tapped through one after another.`,
      '',
      `<img src="${raw(frames.files[0])}" width="300" alt="frame 1">`,
      '',
      `<details><summary>the other ${frames.files.length - 1} frames</summary>`,
      '',
      frames.files.slice(1).map((p, i) => `<img src="${raw(p)}" width="300" alt="frame ${i + 2}">`).join('\n'),
      '',
      '</details>',
      video ? [
        '',
        `### The video · post with \`/approve ${video.id}\``,
        '',
        video.poster ? `<img src="${raw(video.poster)}" width="300" alt="the first frame of the video">` : '',
        '',
        `One story, ${Math.round(video.seconds || 30)} seconds${video.bytes ? `, ${MB(video.bytes)}` : ''}:`
          + ` the first ${video.count || 5} headlines as moving type. No photograph and no voice.`
          + ` Watch it in the app, under **Specials**, or [download it](${raw(video.files[0])}).`,
        '',
        'The frames and the video carry the same headlines. Post one or the other; both is the day twice.',
      ].join('\n') : '\n_No video was made this time; the frames are the whole of it._',
      '',
      '### What is in it',
      stories.map((s, i) => `${i + 1}. ${s.posted ? '✓ ' : ''}**${s.headline}** · ${s.category}`).join('\n'),
      '',
      posted === stories.length ? '_Every one of these you posted today._'
        : posted ? `_✓ marks the ${posted} you posted today. The rest were offered today and not posted;`
            + ' they are here because the day had more in it than went out._'
        : '_None of these has been posted today: the round-up is made from what was offered._',
      checkBlock(doubtsAbout(edition), 12),
      '',
      '---',
      `**To post, comment** \`/approve ${frames.id}\`${video ? ` or \`/approve ${video.id}\`` : ''}.`,
      'It goes to Stories the moment it is approved — a story is not in the feed, so it does not wait for a place'
        + ' in the line — and Instagram takes it down a day later. It carries no caption: a story has none.',
      'A round-up is of today. It is not put out after midnight in India, and a new one is made tomorrow evening.',
      'Anything else, or no reply, and nothing is posted. Close this issue to discard it.',
    ]),
  };
}

export function approvalIssue(edition, {
  owner, repo, sha, read = () => '', requestedBy = null,
} = {}) {
  const ctx = {
    raw: p => `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${p}`,
    read, requestedBy,
  };
  if (edition.kind === 'correction') return correctionIssue(edition, ctx);
  if (edition.kind === 'breaking')   return breakingIssue(edition, ctx);
  if (edition.kind === 'roundup')    return roundupIssue(edition, ctx);
  return dailyIssue(edition, ctx);
}

/* ── Offers that are no longer live ───────────────────────────────
 *
 * An approval issue is an offer to post one edition, pinned to the commit it
 * was built at. When a newer edition is offered the old one is out of date —
 * the same stories at an older commit, or yesterday's news — and approving it
 * would post something nobody looked at today. Three runs in one evening left
 * three open offers; eight open offers is not a choice, it is a pile.
 *
 * Deliberately narrow. Only the daily slot is exclusive: there is one daily
 * post a day, so a new daily replaces every older daily offer. A breaking
 * story replaces only a rebuild of ITSELF — two stories breaking in one
 * afternoon are two offers, and closing one because the other arrived would
 * drop a story silently, which is the failure this whole repository is built
 * to avoid. A correction replaces nothing and is replaced by nothing: it is
 * owed to a reader, not scheduled.
 */

/* The edition an open issue is offering. A built issue carries it in the
   image URLs; one opened from the app carries it as "edition: <id>". */
export function editionIdIn(body) {
  const text = String(body || '');
  const url = text.match(
    /raw\.githubusercontent\.com\/[^/\s]+\/[^/\s]+\/[0-9a-f]{40}\/data\/editions\/([A-Za-z0-9_.-]+)\//i);
  if (url) return url[1];
  const named = text.match(/\bedition:\s*([A-Za-z0-9_.-]+)/i);
  return named ? named[1] : null;
}

/* The commit and the edition an offer shows: every card in its body is
   fetched from that commit, and an approval by comment posts from it. */
export function pinIn(body) {
  const m = String(body || '').match(
    /raw\.githubusercontent\.com\/[^/\s]+\/[^/\s]+\/([0-9a-f]{40})\/data\/editions\/([A-Za-z0-9_.-]+)\//i);
  return m ? { sha: m[1].toLowerCase(), edition: m[2] } : null;
}

/* The open offers that no longer show what main holds.
 *
 * An offer is written when its edition is built, and rewritten when
 * stories are added. It was NOT rewritten when a story was withdrawn or a
 * card corrected between two builds — so for the rest of that hour, and
 * for the whole night after the last build of the day, the list on GitHub
 * went on offering what had been taken back, pinned to the commit where it
 * still stood. On 2026-12-06 three withdrawn stories sat in the open offer
 * that way; any of them could have been approved by a comment.
 *
 *   open         [{ number, body }] — the open issues awaiting approval
 *   lastChange   edition id → the commit that last changed that edition
 *
 * Returns [{ number, edition, sha }]: which to rewrite, and at what commit.
 */
export function outOfDate(open = [], lastChange = () => null) {
  const out = [];
  for (const issue of open || []) {
    const pin = issue && issue.number != null ? pinIn(issue.body) : null;
    if (!pin) continue;
    const now = String(lastChange(pin.edition) || '').toLowerCase();
    if (/^[0-9a-f]{40}$/.test(now) && now !== pin.sha) out.push({ number: Number(issue.number), edition: pin.edition, sha: now });
  }
  return out;
}

/* The breaking offers still open, and which of them are finished with.
 *
 * The watch does not look for a breaking story while one is still waiting
 * for an answer. But an offer answered from the app is answered on another
 * issue — the app opens its own — and this one stayed open: the first
 * breaking story ever approved that way left its offer open behind it, and
 * the watch would never have looked again. So before it decides it is busy:
 *
 *   posted      the record shows this edition went out — close the offer
 *   too old     three hours on, it is not breaking — close it, unposted
 *   otherwise   it is still waiting; with three of them the watch waits too
 *
 * One used to be enough, and on 2026-12-28 it was: a road accident from 11 am India lay unanswered as the United States
 * bombed Havana at 12:30, the watch never looked, and the owner had to ask. The next big story does not wait for the last.
 * (data/offered.json keeps the same one from being offered twice.)
 *
 * `open` is [{ number, body, createdAt }]. Pure.
 */
export const BREAKING_OFFER_HOURS = 3, BREAKING_AT_ONCE = 3;

export function breakingOffers(open = [], ledgerRows = [], now = Date.now()) {
  const close = [];
  let waiting = 0;
  for (const issue of open || []) {
    if (!issue || issue.number == null) continue;
    const id = editionIdIn(issue.body);
    if (id && (ledgerRows || []).some(r => r.edition === id)) {
      close.push({ number: issue.number, comment: 'Posted. Closing this offer.' });
    } else if (now - Date.parse(issue.createdAt || '') > BREAKING_OFFER_HOURS * 3600000) {
      close.push({ number: issue.number, comment: `${BREAKING_OFFER_HOURS} hours on, this is no longer breaking.`
        + ' Closing the offer. Nothing was posted from it.' });
    } else waiting++;
  }
  return { busy: waiting >= BREAKING_AT_ONCE, waiting, close };
}

/* The open offer for this very edition, if there is one.
 *
 * An edition is added to through the day. More stories in the same edition
 * are not a new offer: the issue that is open for it is rewritten — the same
 * issue, the same number, nothing closed and nobody notified that something
 * was withdrawn. The newest, if a rebuild has left more than one. Null when
 * there is none: everything in it was posted and it closed, and what was
 * added needs an issue of its own.
 */
export function openOfferFor(edition, open = []) {
  const mine = (open || []).filter(i => i && i.number != null && editionIdIn(i.body) === String(edition?.id));
  return mine.length ? Math.max(...mine.map(i => Number(i.number))) : null;
}

/* Editions are named for what they are: 2026-10-21, 2026-10-21-breaking-0915,
   2026-10-21-correction-1100. */
export function kindOfEdition(id) {
  const s = String(id || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'daily';
  /* The evening's edition is the same kind of thing as the morning's, and
     holds the same place: there is one regular offer open at a time. When
     the evening's is built the morning's is out of date — it is this
     morning's news, and the phone has moved on to showing the evening —
     and when tomorrow morning's is built, so is the evening's. */
  if (/^\d{4}-\d{2}-\d{2}-(midday|evening)$/.test(s)) return 'daily';
  // The evening round-up: one a day, and not one of the day's editions.
  if (/^\d{4}-\d{2}-\d{2}-roundup$/.test(s)) return 'roundup';
  const m = s.match(/^\d{4}-\d{2}-\d{2}-([a-z]+)-/i);
  return m ? m[1].toLowerCase() : null;
}

/* The order editions were made in, as something that sorts.
 *
 * The ids did sort that way by themselves while there were two a day — the
 * bare date, then "-evening". With a midday edition they do not: "-evening"
 * comes before "-midday" in the alphabet, and compared as text the evening's
 * offer would have left the midday's open beside it. */
const SLOT_ORDER = { '': 0, '-midday': 1, '-evening': 2 };
export function editionOrder(id) {
  const m = String(id || '').match(/^(\d{4}-\d{2}-\d{2})(-midday|-evening)?$/);
  return m ? `${m[1]}~${SLOT_ORDER[m[2] || '']}` : String(id || '');
}

/* Which of the open approval issues this edition's offer replaces.
 *
 * `open`   [{ number, body }] — the offers that were open before this one
 * `number` the issue just opened, so it never closes itself
 */
export function superseded(edition, open = [], { number = null } = {}) {
  const mine = kindOfEdition(edition?.id) || edition?.kind || null;
  if (mine !== 'daily' && mine !== 'breaking' && mine !== 'roundup') return [];

  const out = [];
  for (const issue of open || []) {
    if (!issue || issue.number == null) continue;
    if (number != null && issue.number === number) continue;
    // Never newer than this offer: a re-run that rebuilds an older edition
    // must not close the offer that replaced it.
    if (number != null && issue.number > number) continue;

    /* An issue whose edition cannot be read is left alone. Closing something
       we could not identify is how an offer nobody meant to withdraw gets
       withdrawn — and this runs unattended, every morning. */
    const id = editionIdIn(issue.body);
    if (!id) continue;
    if (editionOrder(id) > editionOrder(edition.id)) continue;

    if (mine === 'daily'    && kindOfEdition(id) !== 'daily') continue;
    // Tonight's round-up replaces last night's, if that was left open, and
    // nothing else: it is not an edition of the day and closes none of them.
    if (mine === 'roundup'  && kindOfEdition(id) !== 'roundup') continue;
    if (mine === 'breaking' && id !== String(edition.id)) continue;

    out.push({
      number: issue.number,
      edition: id,
      comment: number
        ? `Superseded by #${number}.\n\n`
          + 'A newer edition was built, so this offer is out of date —'
          + ' approving it would post what was shortlisted at an older commit.'
          + ' Nothing was posted from it.'
        : 'Superseded by a newer edition. Nothing was posted from this offer.',
    });
  }
  return out;
}
