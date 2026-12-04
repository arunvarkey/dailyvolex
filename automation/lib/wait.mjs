/* Waiting for a time, out loud.
 *
 * A job that prints nothing for hours looks, to whoever opens it, exactly
 * like one that has hung. This sleeps to a time and says how long is left
 * every few minutes on the way. It never sleeps longer than `maxMs`, because
 * a job has a limit of its own and an honest "ran out of time" is better
 * than being cut off by one.
 */
const nap = ms => new Promise(r => setTimeout(r, ms));

export async function sleepUntil(due, { say = console.log, maxMs = 5.6 * 3600000,
                                        now = () => Date.now(), sleep = nap } = {}) {
  const end = Math.min(new Date(due).getTime(), now() + maxMs);
  while (now() < end) {
    const left = end - now();
    say(`waiting — ${Math.ceil(left / 60000)} min to go`);
    await sleep(Math.min(left, 5 * 60000));
  }
}
