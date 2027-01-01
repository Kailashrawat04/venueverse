import { config, ControlPanel, passkey } from "./Security";
import { Sales } from "./Sales";
import { ShowSearch } from "./ShowSearch";
import React, { useEffect, useState } from "react";
import { Modal } from "./Picker.jsx";
import {
  api,
  account,
  asShow,
  useIdentity,
  Session,
  Inventory,
} from "../booking/live";
import { clock, fromKey, getEvent, showDate, money } from "../data/catalog.js";
import { allSeats } from "../data/layout.js";
import { ShieldCheck, CalendarRange, Radio, Accessibility } from "lucide-react";
type Props = {
  showKey: string;
  inventory?: Inventory;
  refresh: () => void;
  switchShow: (s: unknown) => void;
  pick: (id: string) => void;
};
const err = (e: unknown) =>
  e instanceof Error ? e.message : "Service unavailable";
export function LiveTools({
  showKey,
  inventory,
  refresh,
  switchShow,
  pick,
}: Props) {
  const [dialog, open] = useState(""),
    [feedback, set] = useState("");
  const user = useIdentity(),
    [pin, enter] = useState(""),
    [seat, edit] = useState(""),
    [time, at] = useState("12:00"),
    [prices, setPrices] = useState<Record<string, number>>({});
  const [preview, optimistic] = useState<{ seat: string; state: string }>();
  const [numbers, report] = useState<Record<string, number>>();
  const show = asShow(showKey),
    available = inventory?.inventory.filter((row) => row[2] === "FREE") || [];
  const s = fromKey(showKey);
  const bands = Array.from(
    new Map<string, number>(
      allSeats(getEvent(s.id)!.kind).map(
        (item: { band: string; price: number }) =>
          [item.band, item.price] as const,
      ),
    ),
  );
  const [staffPassword, setStaffPassword] = useState("");
  const [dev, local] = useState(false);
  const role = user?.role;
  useEffect(() => {
    account()
      .then(() => config())
      .then((c) => local(c.local))
      .catch((e) => set(err(e)));
  }, [show]);
  async function run(fn: () => Promise<void>) {
    try {
      set("Working…");
      await fn();
    } catch (e) {
      set(
        navigator.onLine
          ? err(e)
          : "Offline. Admission needs a server response.",
      );
    }
  }
  function launch(name: string) {
    set("");
    open(name);
    edit("");
    report(undefined);
  }
  function signin(role: string) {
    run(async () => {
      await api<Session>("session", { role, pin, show });
      enter("");
      set("");
      sessionStorage.removeItem("vv:last");
      refresh();
    });
  }
  function manage(action: string) {
    if (
      action === "cancelShow" &&
      !confirm("Cancel this show and refund all sales? This cannot be undone.")
    )
      return;
    if (preview) return;
    run(async () => {
      if (action === "block" || action === "unblock") {
        optimistic({ seat, state: action === "block" ? "BLOCKED" : "FREE" });
      }
      try {
        const output = await api<Record<string, number>>("operator", {
          show,
          action,
          seat,
          plan: "REFUND_ALL",
        });
        if (action === "report") report(output);
        set(action === "report" ? "Live totals" : "Inventory updated");
        await refresh();
      } finally {
        optimistic(undefined);
      }
    });
  }
  const seatState =
    preview?.seat === seat
      ? preview.state
      : inventory?.inventory.find((r) => r[0] === seat)?.[2];
  const staff = (
    <>
      {role === "guest" ? (
        <>
          <p>
            Sign in with the passkey approved by your venue and your individual
            password.
          </p>
          <label>
            Staff password
            <input
              type="password"
              autoComplete="current-password"
              value={staffPassword}
              onChange={(e) => setStaffPassword(e.target.value)}
            />
          </label>
          <button
            disabled={!staffPassword}
            className="primary"
            onClick={() =>
              run(async () => {
                await passkey("staff", staffPassword);
                setStaffPassword("");
                set("");
                refresh();
              })
            }
          >
            Verify staff passkey
          </button>
          {dev && (
            <>
              <p>
                Staff access is separate from customer accounts. Use the PIN
                generated for this installation.
              </p>
              <label>
                Local staff PIN
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => enter(e.target.value)}
                />
              </label>
              <button className="primary" onClick={() => signin("operator")}>
                Operator sign in
              </button>
              <button className="outline" onClick={() => signin("scanner")}>
                Gate sign in for this show
              </button>
            </>
          )}
        </>
      ) : role === "operator" ? (
        <>
          <ControlPanel />
          <label>
            Seat ID
            <input
              value={seat}
              placeholder="A7"
              disabled={!!preview}
              onChange={(e) => edit(e.target.value.toUpperCase())}
            />
          </label>
          <p aria-live="polite" className="operatorState">
            {seat
              ? seat +
                " · " +
                (seatState || "Unknown seat") +
                (preview ? " · Saving…" : "")
              : "Enter a seat to see its status"}
          </p>
          <div className="line">
            <button
              className="outline"
              disabled={!!preview}
              onClick={() => manage("block")}
            >
              Block seat
            </button>
            <button
              className="outline"
              disabled={!!preview}
              onClick={() => manage("unblock")}
            >
              Unblock
            </button>
            <button
              className="outline"
              disabled={!!preview}
              onClick={() => manage("report")}
            >
              Report
            </button>
          </div>
          {numbers && (
            <div className="stats">
              {Object.entries(numbers).map(([k, v]) => (
                <span key={k}>
                  {k.replace("_", " ")}{" "}
                  <b>{k === "revenue" ? money(v / 100) : v}</b>
                </span>
              ))}
            </div>
          )}
          <Sales />
          <details>
            <summary>Schedule another show</summary>
            <label>
              New start time (IST)
              <input
                value={time}
                type="time"
                onChange={(e) => at(e.target.value)}
              />
            </label>
            {bands.map(([label, defaultPrice]) => (
              <label key={label}>
                {label} (₹)
                <input
                  type="number"
                  min="1"
                  max="100000"
                  value={prices[label] ?? defaultPrice}
                  onChange={(e) =>
                    setPrices({ ...prices, [label]: +e.target.value })
                  }
                />
              </label>
            ))}
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  const next = show.slice(0, -5) + time;
                  await api("shows", {
                    show: next,
                    prices: Object.fromEntries(
                      bands.map(([band, value]) => [
                        band,
                        Math.round((prices[band] ?? value) * 100),
                      ]),
                    ),
                  });
                  switchShow({ ...s, time });
                  open("");
                })
              }
            >
              Create and open
            </button>
          </details>
          <button className="warn" onClick={() => manage("cancelShow")}>
            Cancel show and refund all
          </button>
        </>
      ) : role === "scanner" ? (
        <>
          <label>
            Ticket code
            <input
              value={seat}
              placeholder="Scan or paste a code"
              onChange={(e) => edit(e.target.value.trim())}
            />
          </label>
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                if (!navigator.onLine) throw Error("Offline");
                const result = await api<{ admitted: string }>("scans", {
                  show,
                  code: seat,
                });
                set("Admitted · " + result.admitted);
                edit("");
              })
            }
          >
            Verify admission
          </button>
        </>
      ) : null}
      {role && role !== "buyer" && role !== "guest" && (
        <button
          className="outline"
          onClick={() =>
            run(async () => {
              await api("session", undefined, "DELETE");
            })
          }
        >
          Sign out of staff account
        </button>
      )}
    </>
  );
  return (
    <>
      <div className="wrap livebar">
        <span>
          <Radio size={15} />
          {!inventory
            ? "Checking availability"
            : inventory.closed
              ? "Show closed"
              : inventory.cancelled
                ? "Cancelled"
                : available.length
                  ? available.length + " available · IST"
                  : "Sold out"}
        </span>
        <button onClick={() => launch("access")} aria-label="Accessible seats">
          <Accessibility size={16} />
          <span>Accessible</span>
        </button>
        <button onClick={() => launch("shows")}>
          <CalendarRange size={16} />
          Shows
        </button>
        {role !== "buyer" && (
          <button onClick={() => launch("staff")}>
            <ShieldCheck size={16} />
            {role === "guest" ? "Staff" : role || "Staff"}
          </button>
        )}
      </div>
      {dialog && (
        <Modal
          title={
            dialog === "staff"
              ? "Venue staff"
              : dialog === "shows"
                ? "Active shows"
                : "Accessible places"
          }
          close={() => {
            enter("");
            open("");
          }}
        >
          <div className="vvform">
            <p>
              {s.city} · {showDate(s.day)} ·{" "}
              {dialog === "shows"
                ? getEvent(s.id)?.kind
                : clock(s.time) + " IST"}
            </p>
            {dialog === "staff" ? (
              staff
            ) : dialog === "shows" ? (
              <ShowSearch
                city={s.city}
                day={s.day}
                kind={getEvent(s.id)!.kind}
                choose={(next) => {
                  switchShow(next);
                  open("");
                }}
              />
            ) : (
              <>
                <p>
                  Step-free places in this demo layout. Choose a seat to toggle
                  it in your selection.
                </p>
                {inventory && !available.some((r) => r[3]) && (
                  <p role="status">
                    No step-free places are available. Please try another show.
                  </p>
                )}
                {available
                  .filter((r) => r[3])
                  .map((r) => (
                    <button
                      className="outline"
                      key={r[0]}
                      onClick={() => {
                        pick(r[0]);
                        open("");
                      }}
                    >
                      {r[0]} · {money(r[1] / 100)}
                    </button>
                  ))}
              </>
            )}
            <p role="status">{feedback}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
