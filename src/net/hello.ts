// What a phone says when it opens a line: its secret number, name and clothes. All of it used to stand in the web address,
// and addresses are what servers on the way write down. Now it goes along as a "protocol", the only other thing a browser
// lets a page send with a WebSocket. The meeting place still understands games that put it in the address.
export const PROTOCOL = 'paddle';
const MARK = 'hello.',
  MOST = 1200;

/** The address without anything private, and the rest for the second argument of WebSocket. */
export function pack(url: string): [string, string[]] {
  const i = url.indexOf('?');
  if (i < 0) return [url, [PROTOCOL]];
  return [
    url.slice(0, i),
    [
      PROTOCOL,
      MARK +
        btoa(url.slice(i + 1))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, ''),
    ],
  ];
}
/** What the phone has said, wherever it stands. */
export function unpack(req: { url: string; headers: { get(k: string): string | null } }): URLSearchParams {
  const said = (req.headers.get('sec-websocket-protocol') ?? '')
    .split(',')
    .map(s => s.trim())
    .find(s => s.startsWith(MARK));
  if (!said || said.length > MOST) return new URL(req.url).searchParams;
  try {
    return new URLSearchParams(atob(said.slice(MARK.length).replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return new URLSearchParams();
  }
}
/** Whether the phone waits for an answer to its protocol: without it the browser closes the line again. */
export const waits = (req: { headers: { get(k: string): string | null } }) =>
  (req.headers.get('sec-websocket-protocol') ?? '').split(',').some(s => s.trim() === PROTOCOL);
