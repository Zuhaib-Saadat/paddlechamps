// Does the key for the relay work? The workflow asks this before it publishes, see docs/ONLINE.md. The answer goes into a log that
// anybody can read, so it says yes, or why not, and nothing about the key itself.
import { Passes } from './pass.ts';

const id = process.env.TURN_KEY_ID?.trim() ?? '',
  token = process.env.TURN_KEY_API_TOKEN?.trim() ?? '',
  LIKE_AN_ID = /^[0-9a-f]{32}$/i;
const note = (kind: 'notice' | 'warning', text: string) => console.log(`::${kind} title=Relay::${text}`);
if (!id || !token) note('notice', 'No TURN_KEY_ID and TURN_KEY_API_TOKEN: phones that cannot reach each other play by way of the server.');
else {
  const { ice, why } = await new Passes({ id, token }, () => Promise.resolve(true)).get('check', 0);
  if (ice.length) note('notice', 'The key works: phones that cannot reach each other use the relay.');
  else if (why === '401' || why === '403' || why === '404')
    note(
      'warning',
      `Cloudflare does not accept the key for the relay (${why}). ${LIKE_AN_ID.test(token) && !LIKE_AN_ID.test(id) ? 'The two secrets look swapped.' : !LIKE_AN_ID.test(id) ? 'TURN_KEY_ID does not look like the Turn Token ID.' : LIKE_AN_ID.test(token) ? 'TURN_KEY_API_TOKEN looks like an id, not like the API token.' : 'Both have the right shape. The API token has to be the one shown when this very TURN key was made, not one from the profile page.'}`,
    );
  else note('warning', `No pass for the relay (${why}).`);
}
