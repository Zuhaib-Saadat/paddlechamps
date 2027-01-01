// A line between two phones. Anything that delivers messages in order will do: a WebRTC data channel, a web socket, or the simulated bad line below.
export interface Link {
  send(m: unknown): void;
  onMessage: (m: unknown) => void;
  close(): void;
}

/** Two ends in one program, for tests. Messages take `delay` seconds, more or less `jitter`, but never overtake each other. */
export function loop(o: {
  delay: number;
  jitter?: number;
  /** Part of the packets that get lost. They are sent again, and everything behind them waits. */
  loss?: number;
  random?: () => number;
}): {
  a: Link;
  b: Link;
  tick(t: number): void;
  /** The line breaks: whatever is on its way is lost, and whatever is said until it is mended. */
  cut(): void;
  mend(): void;
} {
  const { delay, jitter = 0, loss = 0, random = Math.random } = o,
    ways: { due: number; m: string; to: Link }[][] = [[], []];
  let now = 0,
    open = true,
    broken = false;
  const end = (i: number): Link => ({
    onMessage: () => {},
    send(m) {
      if (!open || broken) return;
      const q = ways[i]!,
        due = now + delay + (random() * 2 - 1) * jitter + (loss && random() < loss ? 2 * delay + 0.2 : 0);
      q.push({ due: Math.max(due, q[q.length - 1]?.due ?? 0), m: JSON.stringify(m), to: i ? a : b });
    },
    close() {
      open = false;
    },
  });
  const a = end(0),
    b = end(1);
  return {
    a,
    b,
    cut() {
      broken = true;
      for (const q of ways) q.length = 0;
    },
    mend() {
      broken = false;
    },
    tick(t) {
      now = t;
      for (const q of ways)
        while (q.length && q[0]!.due <= t) {
          const x = q.shift()!;
          x.to.onMessage(JSON.parse(x.m));
        }
    },
  };
}
