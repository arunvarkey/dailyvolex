#!/usr/bin/env node
/* Why we are held back, looked at every day (the owner, 30 December 2026: "Everyday you should analyse why we are
   limited because there is less engagement so make sure you learn everyday").

   From data/ledger.json alone, for the Reels of the last days: how many people Instagram shows one to, how many
   leave within three seconds, and how many of those who saw it did anything (liked, sent, saved, answered); the same
   by desk and by the hour in India; Facebook and Threads beside it; and, first, what could not be read at all.

     node automation/why.mjs [--days 7]

   learnt.mjs says which openings travelled; this says where the reach stops and what nobody is doing. Pure but for
   the reading of the ledger. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitsFor } from './lib/auto.mjs';

const DAY = 86400000, IST = 5.5 * 3600000;
const mid = a => { const s = a.filter(x => x != null && !Number.isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
const r1 = x => Math.round(x * 10) / 10;
const india = t => { const d = new Date(Date.parse(t) + IST); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() }; };
export const TRAVELS = 47;      // under 47 in 100 leaving within three seconds is what Instagram shows to more (CLAUDE.md)
export const FAR = 250;        // twice the first showing: Instagram went on showing it
export const LEAST = 5;         // a desk or an hour with fewer Reels than this says nothing

/* What the numbers of the Reels posted in the last `days` say. `posted`: the ledger's entries. */
export function held(posted = [], { days = 7, now = Date.now() } = {}) {
  const reels = posted.filter(p => p?.category === 'REEL' && p.posted && Date.parse(p.posted) > now - days * DAY && Date.parse(p.posted) <= now);
  const ig = reels.filter(p => p.insights), dark = reels.filter(p => !p.insights && Date.parse(p.posted) < now - 1.5 * DAY);   // asked about from a day after, once a day
  const views = sum(ig.map(p => p.insights.views)), per = k => (views ? r1(100 * sum(ig.map(p => p.insights[k])) / views) : null);
  const group = (key, of) => [...new Set(reels.map(of))].map(k => { const all = reels.filter(p => of(p) === k), seen = all.filter(p => p.insights);
    return { [key]: k, n: all.length, read: seen.length, left: mid(seen.map(p => p.insights.skipped)), shown: mid(seen.map(p => p.insights.views)),
      facebook: mid(all.filter(p => p.fbInsights).map(p => p.fbInsights.views)), threads: mid(all.filter(p => p.threadsInsights).map(p => p.threadsInsights.views)) }; });
  /* The big stories (deaths, war, politics, courts: what waits for a tap) beside the light ones, of the Reels people stayed with. A good
     opening alone did nothing for a light one (30 December 2026: middle 130 of 33, where the big ones had 453 of 16). */
  const stayed = ig.filter(p => p.insights.skipped < TRAVELS), big = p => waitsFor({ display: String(p.title || '').replace(/ \(reel\)$/, ''), told: [p.line || ''] }).length > 0;
  const kind = a => ({ n: a.length, shown: mid(a.map(p => p.insights.views)), far: a.filter(p => p.insights.views >= FAR).length });
  return { big: kind(stayed.filter(big)), light: kind(stayed.filter(p => !big(p))), reels: reels.length, read: ig.length, dark: dark.length, darkSince: dark.length ? dark.map(p => india(p.posted).day).sort()[0] : null,
    shown: mid(ig.map(p => p.insights.views)), left: mid(ig.map(p => p.insights.skipped)), past: ig.filter(p => p.insights.views >= 1000).length,
    likes: per('likes'), sent: per('shares'), saved: per('saved'), answered: per('comments'), comments: sum(ig.map(p => p.insights.comments)),
    desks: group('desk', p => p.section || 'other').sort((a, b) => b.n - a.n), hours: group('hour', p => india(p.posted).hour).sort((a, b) => a.hour - b.hour) };
}

/* The stories Instagram went on showing, of the last days, most seen first: each is looked up again, and what happened next is a Reel of its own.
   Four told of Cuba in four days each spread (1,200, 518, 453 and 297 views, where the middle Reel has 124; 30 December 2026). */
export const AGAIN_DAYS = 5;
export function toFollow(posted = [], { days = AGAIN_DAYS, now = Date.now(), most = 8 } = {}) {
  return posted.filter(p => p?.category === 'REEL' && Date.parse(p.posted) > now - days * DAY && Date.parse(p.posted) <= now && (p.insights?.views || 0) >= FAR)
    .sort((a, b) => b.insights.views - a.insights.views).slice(0, most).map(p => ({ title: String(p.title || '').replace(/ \(reel\)$/, ''), views: p.insights.views, day: india(p.posted).day }));
}
export const sayFollow = list => (list.length ? ['', 'What spread, to look up again today — what happened next is a new Reel:', ...list.map(x => `  ${x.views} views, ${x.day}: ${x.title}`)] : []);

/* The same in plain words, what failed first. */
export function sayWhy(h) {
  const out = [];
  /* One or two of many are gone from Instagram, not a dead key: the red line is for when the numbers have stopped. */
  if (h.dark && h.dark * 4 >= h.dark + h.read) out.push(`🔴 Instagram has told us nothing of ${h.dark} Reel(s) posted since ${h.darkSince} (India): the key that reads the numbers is not working, or the measuring did not run.`);
  else if (h.dark) out.push(`🟠 ${h.dark} Reel(s) posted since ${h.darkSince} (India) cannot be found on Instagram: taken down, by us or by them.`);
  if (!h.read) return out.concat(`No Reel of the last days has numbers yet (${h.reels} posted).`);
  out.push(`Instagram, ${h.read} Reels read of ${h.reels}: one is shown to about ${h.shown} people, ${h.left} in 100 of them leave within three seconds (under ${TRAVELS} is what travels), and ${h.past} went past a thousand.`);
  out.push(`Of every 100 who saw one: ${h.likes} liked it, ${h.sent} sent it on, ${h.saved} saved it, ${h.answered} answered (${h.comments} comments in all).`);
  if (h.big.n >= LEAST && h.light.n >= LEAST) out.push(`Of the Reels people stayed with, a big story (deaths, war, politics, courts) was shown to ${h.big.shown} in the middle, ${h.big.far} of ${h.big.n} past ${FAR}; a light one to ${h.light.shown}, ${h.light.far} of ${h.light.n}.`);
  const many = x => x.read >= LEAST && x.left != null, desks = h.desks.filter(many).sort((a, b) => a.left - b.left), hours = h.hours.filter(many).sort((a, b) => a.left - b.left);
  if (desks.length) out.push('Who left within three seconds, by desk: ' + desks.map(d => `${d.desk} ${d.left} (${d.read})`).join(' · '));
  const other = h.desks.filter(d => d.n >= LEAST && (d.facebook != null || d.threads != null));
  if (other.length) out.push('The middle Reel\'s views elsewhere, by desk: ' + other.map(d => `${d.desk} Facebook ${d.facebook ?? '?'}, Threads ${d.threads ?? '?'}`).join(' · '));
  const clock = x => `${x.hour % 12 || 12} ${x.hour < 12 ? 'am' : 'pm'}`;
  if (hours.length > 1) out.push(`By the hour in India, fewest leaving: ${hours.slice(0, 3).map(x => `${clock(x)} ${x.left}`).join(', ')}; most: ${hours.slice(-2).reverse().map(x => `${clock(x)} ${x.left}`).join(', ')}.`);
  const why = [];
  if (h.left >= TRAVELS) why.push(`the opening: ${h.left} in 100 are gone in three seconds, so Instagram stops at its first ${h.shown} people`);
  if (h.answered != null && h.answered < 0.2) why.push(`nobody answers: ${h.comments} comments in ${h.read} Reels`);
  if (h.sent != null && h.sent < 1) why.push('few send it on: under one in a hundred');
  if (why.length) out.push('What holds us back, in order: ' + why.map((w, i) => `${i + 1}. ${w}`).join('; ') + '.');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
  const ledger = JSON.parse(readFileSync(join(process.cwd(), 'data/ledger.json'), 'utf8'));
  console.log(sayWhy(held(ledger.posted || [], { days: Number(arg('days')) || 7 })).concat(sayFollow(toFollow(ledger.posted || []))).join('\n'));
}
