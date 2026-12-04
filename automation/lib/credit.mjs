/* Which photographs still carry a credit, and why only those.
 *
 * The owner decided this channel names no newsroom anywhere a reader can
 * see. That took the credit off the pictures — and very nearly took it off
 * the wrong ones too, because two completely different things were being
 * called "the photo credit":
 *
 *   · an OUTLET's own photograph, used without a licence. Its credit reads
 *     "Photo: Reuters". That is a newsroom's name on a published card, which
 *     is the thing being removed. It was also the only mitigation for using
 *     the picture at all — the owner knows that, has been told it on every
 *     run, and decided anyway. That decision is theirs to make.
 *
 *   · a LIBRARY photograph from Wikimedia Commons, used under Creative
 *     Commons. Its credit reads "File photo: Gage Skidmore / CC BY 2.0".
 *     That is a photographer and a licence, not a news agency — and CC BY
 *     requires the attribution. Dropping it does not make the channel
 *     quieter about newsrooms; it turns the one picture the project uses
 *     lawfully into one it does not.
 *
 * So the rule is an allowlist, not a denylist: a credit is shown when the
 * licence it is given under requires it, and in no other case. A photograph
 * whose provenance is not recorded gets no credit, because the safe default
 * for "I do not know where this came from" is not to put a name on it.
 *
 * One function, imported by the card composer and by the description written
 * for blind readers, because those are the two places a credit reaches a
 * reader and they must not be able to disagree.
 */

/* Sources whose licence is an attribution licence. Commons images are CC-BY,
   CC0 or public domain; creditFor() in lib/imagery.mjs writes the line. */
const MUST_ATTRIBUTE = new Set(['library', 'commons']);

/* The credit to print, or null for none. */
export function creditToShow(photo) {
  if (!photo?.credit) return null;
  return MUST_ATTRIBUTE.has(String(photo.from || '')) ? photo.credit : null;
}
