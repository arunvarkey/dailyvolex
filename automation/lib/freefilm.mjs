/* Real film that anybody may use, for a Reel.
 *
 * The study of 35 big pages, 29 December 2026: what sets their furthest films apart from their ordinary ones is not how fast
 * they speak (158 words a minute, and 179) nor how often they cut (none in the first three seconds, in both), but that something
 * real is seen happening. Ours were photographs. So where a story has film that is free for everybody, it is put into its Reel:
 * NASA's and the American science agencies', which belong to nobody, and what people have given to Wikimedia Commons.
 * Never a newsroom's, a wire's or a stock library's; those are refused by where they stand.
 *
 * Pure, but for nothing: automation/films.mjs asks, automation/motion.mjs fetches.
 */
export const FREE_HOSTS = ['images-assets.nasa.gov', 'svs.gsfc.nasa.gov', 'upload.wikimedia.org', 'www.nasa.gov', 'assets.science.nasa.gov', 'www.nesdis.noaa.gov', 'www.noaa.gov', 'oceanexplorer.noaa.gov', 'www.usgs.gov', 'd9-wret.s3.us-west-2.amazonaws.com'];
export const FILM_LEAST = 2, FILM_MOST = 8, FILMS_MOST = 5;

/* "url|from|seconds|file": from where in it, for how long, and "file" where it is older than the news (it says FILE on it). */
export function filmsFrom(said) {
  return String(said || '').split(';;').map(x => x.trim()).filter(Boolean).map(x => {
    const [url, from, seconds, file] = x.split('|').map(y => y.trim());
    return { url, from: Number(from) || 0, seconds: Number(seconds), ...(/^file$/i.test(file || '') ? { file: true } : {}) };
  });
}
export function whyNotFilms(films) {
  const why = [];
  if (films.length > FILMS_MOST) why.push(`${films.length} moments; ${FILMS_MOST} at most`);
  for (const f of films) {
    const u = URL.canParse(f.url) ? new URL(f.url) : null;
    if (!u || u.protocol !== 'https:') { why.push(`“${f.url}” is not a film's address`); continue; }
    if (!FREE_HOSTS.includes(u.hostname)) why.push(`${u.hostname}: only film that is free for everybody (${FREE_HOSTS.slice(0, 3).join(', ')} …)`);
    if (!/\.(?:mp4|m4v|mov|webm|ogv)$/i.test(u.pathname)) why.push(`${u.pathname.split('/').pop()}: a film file, .mp4 or .webm`);
    if (!(f.seconds >= FILM_LEAST && f.seconds <= FILM_MOST)) why.push(`${f.seconds} seconds of it; ${FILM_LEAST} to ${FILM_MOST}`);
    if (f.from < 0) why.push('it begins before its beginning');
  }
  return why;
}
/* What it is remembered as: the film and where in it, since two moments of one are two pictures. */
export const filmKey = f => `${f.url}#t=${f.from}`;
/* Film between the photographs: a moment of today's opens it, then a photograph, then film again. One that is older never opens. */
export function filmsAmong(films, photos) {
  const now = films.filter(f => !f.file), old = films.filter(f => f.file), left = [...photos], out = [];
  const turns = [...now, ...old];
  if (!now.length && left.length) out.push(left.shift());
  while (turns.length || left.length) { if (turns.length) out.push(turns.shift()); if (left.length) out.push(left.shift()); }
  return out;
}

/* ---- where it is looked for ---- */
export const nasaQuery = (q, since) => `https://images-api.nasa.gov/search?media_type=video&page_size=40&q=${encodeURIComponent(q)}${since ? `&year_start=${String(since).slice(0, 4)}` : ''}`;
export const commonsQuery = (q, recent = true) => 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20'
  + `${recent ? '&gsrsort=create_timestamp_desc' : ''}&gsrsearch=${encodeURIComponent(`filetype:video ${q}`)}&prop=videoinfo&viprop=url%7Csize%7Cmime%7Ctimestamp%7Cextmetadata%7Cderivatives`;
export function nasaFilms(answer) {
  return (answer?.collection?.items || []).map(i => { const d = i.data?.[0] || {}; return { from: 'nasa', id: d.nasa_id, title: String(d.title || ''), on: String(d.date_created || '').slice(0, 10), about: String(d.description || '').replace(/\s+/g, ' ').slice(0, 260), list: String(i.href || '').replace(/^http:/, 'https:') }; }).filter(x => x.id && x.list);
}
/* Of the sizes of one film, one big enough to fill a phone and no bigger. */
export const nasaFile = urls => ['~large.mp4', '~medium.mp4', '~orig.mp4', '~small.mp4', '~mobile.mp4'].map(e => (urls || []).find(u => String(u).endsWith(e))).filter(Boolean).map(u => encodeURI(decodeURI(String(u).replace(/^http:/, 'https:'))))[0] || null;
export function commonsFilms(answer) {
  return Object.values(answer?.query?.pages || {}).map(p => {
    const v = p.videoinfo?.[0] || {}, m = v.extmetadata || {}, text = x => String(x?.value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const der = (v.derivatives || []).filter(d => /webm|mp4/.test(d.type || '') && d.height >= 480).sort((a, b) => a.height - b.height), pick = der.find(d => d.height >= 720) || der.at(-1);
    return { from: 'commons', id: p.title, title: String(p.title || '').replace(/^File:/, ''), on: text(m.DateTimeOriginal).slice(0, 24) || String(v.timestamp || '').slice(0, 10), put: String(v.timestamp || '').slice(0, 10), licence: text(m.LicenseShortName), by: text(m.Artist).slice(0, 60), about: text(m.ImageDescription).slice(0, 260), seconds: Math.round(v.duration || 0), size: `${v.width}×${v.height}`, file: String(pick?.src || v.url || '').split('?')[0] };
  }).filter(x => x.file);
}
