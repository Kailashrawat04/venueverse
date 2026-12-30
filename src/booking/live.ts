export const live = import.meta.env.MODE === "stack";
export type Session = {
  role: string;
  csrf: string;
  admission: string;
  assignment: string;
};
export type Outcome =
  | "HELD"
  | "PENDING"
  | "CONFIRMED"
  | "EXPIRED"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "DECLINED"
  | "RELEASED"
  | "CANCELLED";
export type Order = {
  ticket: string;
  status: Outcome;
  amount: number;
  currency: string;
  expires: number;
  key: string;
  serverTime: number;
  trace: string;
  seats: string[];
  codes?: { seat: string; code: string; used: boolean }[];
};
export type Inventory = {
  version: number;
  inventory: [string, number, string, boolean][];
  closed: boolean;
  cancelled: boolean;
  layout: number;
  serverTime: number;
};
let session: Session | undefined;
let pending: Promise<Session> | undefined;
let renewed = 0;
export const asShow = (key: string) => key.replaceAll("/", "~");
export async function account(force = false) {
  if (!force && session && Date.now() - renewed < 140000) return session;
  if (!pending)
    pending = fetch("/api/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    })
      .then(async (r) => {
        if (!r.ok) throw Error("Admissions paused. Please retry shortly.");
        const next = (await r.json()) as Session;
        session = next;
        renewed = Date.now();
        return next;
      })
      .finally(() => {
        pending = undefined;
      });
  return pending;
}
export async function api<T = Order>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
  signal?: AbortSignal,
  idempotencyKey?: string,
): Promise<T> {
  const auth = await account();
  const r = await fetch("/api/" + path, {
    method,
    body: data ? JSON.stringify(data) : undefined,
    headers: {
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      "X-CSRF": auth.csrf,
      "X-Admission": auth.admission,
    },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !result) {
    if (r.status === 401) session = undefined;
    throw Error(result?.error || "Connection interrupted. Please retry.");
  }
  if (path === "session") {
    session = result;
    renewed = Date.now();
  }
  return result;
}
export function subscribe(show: string, refresh: () => void) {
  let finished = false,
    socket: WebSocket,
    timeout: number;
  const open = async () => {
    try {
      await account();
      if (finished) return;
      socket = new WebSocket("wss://" + location.host + "/live?" + show);
      socket.onmessage = () => refresh();
      socket.onopen = () => {
        if (timeout) refresh();
      };
      socket.onclose = (e) => {
        if (!finished && e.code !== 1008)
          timeout = window.setTimeout(open, 4000);
      };
    } catch {
      if (!finished) timeout = window.setTimeout(open, 4000);
    }
  };
  open();
  return () => {
    finished = true;
    clearTimeout(timeout);
    socket?.close();
  };
}
type Seat = {
  id: string;
  row: string;
  r: number;
  c: number;
  block?: string;
  price: number;
  band: string;
};
export function recommend(
  layout: Seat[],
  unavailable: Set<string>,
  wanted: Seat[],
) {
  if (!wanted.length) return [];
  const budget = wanted.reduce((n, s) => n + s.price, 0);
  const rank = layout
    .map((s, i) => {
      const group = layout.slice(i, i + wanted.length);
      if (
        group.length !== wanted.length ||
        group.some(
          (x) =>
            unavailable.has(x.id) ||
            x.row !== s.row ||
            x.block !== s.block ||
            (!s.block &&
              Math.floor((x.c + 4) / 8) !== Math.floor((s.c + 4) / 8)),
        )
      )
        return null;
      const price = group.reduce((n, x) => n + x.price, 0);
      const distance =
        Math.abs(s.r - wanted[0].r) +
        Math.abs(s.c - wanted[0].c) +
        (s.block !== wanted[0].block ? 30 : 0);
      return {
        ids: group.map((x) => x.id),
        score:
          (price > budget ? 100 : 0) +
          distance +
          Math.abs(price - budget) / 100,
        price,
        reason:
          (group.length > 1 ? "Together · " : "") +
          (price <= budget ? "within budget" : "higher price") +
          (s.row === wanted[0].row && s.block === wanted[0].block
            ? " · same row"
            : ""),
      };
    })
    .filter((x) => x !== null);
  return rank.sort((a, b) => a.score - b.score).slice(0, 3);
}
