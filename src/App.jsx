import { profileFor } from "./venues/halls/profiles.js";
import { StadiumTour } from "./venues/cricket/Tour.jsx";
import { ConcertTour } from "./venues/stage/Stage.jsx";
import { SeatExperience } from "./venues/cinema/Experience.jsx";
import React, { useEffect, useState, useRef, useMemo } from "react";
import { Code2, Eye } from "lucide-react";
import ShowHeader from "./components/ShowHeader.jsx";
import SeatMap from "./venues/SeatMap.jsx";
import {
  Summary,
  Review,
  TicketDialog,
  Tickets,
  PreviewDialog,
} from "./components/Checkout.jsx";
import {
  keyOf,
  getEvent,
  defaultShow,
  money,
  fromKey,
} from "./data/catalog.js";
import { allSeats, unavailable, total } from "./data/layout.js";
import { request, release } from "./booking/client.js";

import { AccountDialog } from "./components/AccountDialog";
import {
  live,
  useIdentity,
  api,
  asShow,
  subscribe,
  recommend,
} from "./booking/live";
import { LiveTools } from "./components/LiveTools";
import { Modal } from "./components/Picker";
import "./live.css";
export default function App() {
  const user = useIdentity();
  const [hosted, setHosted] = useState(false);
  useEffect(() => {
    if (live)
      api("security/config")
        .then((r) => setHosted(r.hostedPayment))
        .catch(() => {});
  }, []);
  const [intent, setIntent] = useState("account");
  const [place, position] = useState(0);
  const leaving = useRef(false);
  const [stage, setStage] = useState("arena");
  const [show, change] = useState(() => {
    const q = new URLSearchParams(location.search);
    const route = ["stadium", "concert", "cinema"].find((k) => q.has(k));
    const city = ["Mumbai", "Delhi", "Ahmedabad"].find(
      (c) => c.toLowerCase() === q.get(route)?.toLowerCase(),
    );
    return defaultShow(
      city && route === "stadium"
        ? "cricket"
        : city && route === "concert"
          ? "concert"
          : "orbit",
      city || "Mumbai",
    );
  });
  const key = keyOf(show),
    event = getEvent(show.id),
    kind = event.kind;
  const ground = profileFor(kind, show.city, show.hall);
  const [snapshot, update] = useState(null),
    [alternatives, suggest] = useState([]);
  const prices = useMemo(
    () =>
      new Map(
        snapshot?.inventory.map(([id, paise]) => [id, paise / 100]) || [],
      ),
    [snapshot],
  );
  const layout = useMemo(
    () =>
      allSeats(kind).map((s) => ({ ...s, price: prices.get(s.id) ?? s.price })),
    [kind, prices],
  );
  const [mode, chooseMode] = useState("success");
  const serial = useRef(0);
  const conflict = useRef([]);
  const holdRetry = useRef(null);
  const ticketRequest = useRef(0);
  const [ticketPage, setPage] = useState({ page: 1, more: false });
  const attempt = useRef(null);
  const [reserved, setReserved] = useState([]),
    [ids, select] = useState(live || ground ? [] : ["F8", "F9"]);
  const [hover, showSeat] = useState(null),
    [dialog, showDialog] = useState(""),
    [busy, wait] = useState(false);
  const [order, setOrder] = useState(null),
    [orders, setOrders] = useState(null);
  const [error, report] = useState(""),
    [message, notify] = useState("");
  const released = useRef(Promise.resolve());
  const current = useRef(key);
  current.current = key;
  const blocked = useMemo(
    () =>
      new Set([
        ...reserved,
        ...(live
          ? !snapshot || snapshot.cancelled || snapshot.closed
            ? layout.map((s) => s.id)
            : []
          : layout.filter((s) => unavailable(key, s)).map((s) => s.id)),
      ]),
    [reserved, key, layout, snapshot],
  );
  const seats = ids
    .map((id) => layout.find((s) => s.id === id))
    .filter(Boolean);
  const active =
    seats.at(-1) ??
    layout.find((s) => s.id === (kind === "cinema" ? "F8" : "101-D6"));
  async function refresh() {
    const n = ++serial.current;
    try {
      await released.current;
      const snap = live ? await api("shows/" + asShow(key) + "/seats") : null;
      const data = live
        ? snap.inventory.filter((row) => row[2] !== "FREE").map((row) => row[0])
        : await request("state", { key });
      if (key !== current.current || serial.current !== n) return;
      update(snap);
      setReserved(data);
      suggest((old) =>
        old.filter((a) => a.ids.every((id) => !data.includes(id))),
      );
      if (live) {
        const lost = ids.filter((i) => data.includes(i));
        if (lost.length && !dialog && !busy) {
          const group = layout.filter((s) => lost.includes(s.id));
          conflict.current = lost;
          suggest(recommend(layout, new Set([...data, ...ids]), group));
          notify(
            lost.join(", ") +
              " just became unavailable. Your other picks are saved.",
          );
        }
      }
      select((list) => list.filter((id) => !data.includes(id)));
    } catch (e) {
      if (key === current.current) notify(e.message);
    }
  }
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (dialog || busy) return;
    refresh();
    const id = setInterval(() => latest.current(), live ? 7000 : 20000);
    const off = live ? subscribe(asShow(key), () => latest.current()) : null;
    return () => {
      clearInterval(id);
      off?.();
      serial.current++;
    };
  }, [key, dialog, busy]);
  function display(result) {
    position(0);
    if (result.status === "CONFIRMED" && result.review === "PENDING") {
      showDialog("ticket");
      setOrder({ ...result, received: Date.now() });
      return;
    }
    setOrder({ ...result, received: Date.now() });
    if (result.status === "HELD") showDialog("review");
    else if (result.status === "CONFIRMED") {
      select([]);
      showDialog("success");
      sessionStorage.removeItem("vv:last");
    } else {
      showDialog("outcome");
      if (!["PENDING", "REFUND_PENDING"].includes(result.status))
        sessionStorage.removeItem("vv:last");
    }
  }
  useEffect(() => {
    if (!live) return;
    if (sessionStorage.getItem("vv:changed")) {
      sessionStorage.removeItem("vv:changed");
      notify("Password changed. Sign in again on each device.");
      showDialog("account");
    }
    const saved = sessionStorage.getItem("vv:last");
    if (!saved) return;
    try {
      const data = JSON.parse(saved);
      attempt.current = data.attempt;
      chooseMode(data.attempt?.mode || "success");
      api("bookings/" + data.ticket)
        .then((result) => {
          change(fromKey(result.key));
          select(result.seats);
          display(result);
        })
        .catch((e) => notify(e.message));
    } catch {
      sessionStorage.removeItem("vv:last");
    }
  }, []);
  useEffect(() => {
    if (
      dialog !== "outcome" ||
      !["PENDING", "REFUND_PENDING"].includes(order?.status)
    )
      return;
    let alive = true;
    const id = setInterval(async () => {
      try {
        const fresh = await api("bookings/" + order.ticket);
        if (alive && fresh.paymentUrl && fresh.status === "PENDING")
          setOrder(fresh);
        if (alive && fresh.status !== order.status) {
          report("");
          display(fresh);
        }
      } catch (e) {
        if (alive) report(e.message);
      }
    }, 1500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [dialog, order?.status, order?.ticket]);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(""), 4100);
      return () => clearTimeout(id);
    }
  }, [message]);
  function switchShow(next) {
    if (keyOf(next) === key || busy) return;
    update(null);
    suggest([]);
    const url = new URL(location.href),
      nextKind = getEvent(next.id).kind;
    for (const name of ["stadium", "concert", "cinema"])
      url.searchParams.delete(name);
    if (profileFor(nextKind, next.city, next.hall))
      url.searchParams.set(
        nextKind === "cricket" ? "stadium" : nextKind,
        next.city,
      );
    history.replaceState(null, "", url);
    change(next);
    select([]);
    setReserved([]);
    showSeat(null);
  }
  function toggle(s) {
    if (!s || blocked.has(s.id) || busy) return;
    suggest([]);
    if (ids.includes(s.id)) select(ids.filter((i) => i !== s.id));
    else if (ids.length >= 8) notify("You can book up to 8 seats at a time.");
    else select([...ids, s.id]);
  }
  function close() {
    ticketRequest.current++;
    if (busy && dialog !== "tickets") return;
    if (live && dialog === "review" && order) {
      sessionStorage.removeItem("vv:last");
      released.current = api(
        "holds/" + order.ticket,
        undefined,
        "DELETE",
      ).catch(() => notify("The timer will release this hold."));
    } else if (dialog === "review" && order)
      released.current = release(order.ticket).catch(() =>
        notify("Your hold will expire automatically."),
      );
    showDialog("");
    report("");
  }
  function signIn(action) {
    if (busy) return;
    setIntent(action);
    showDialog("account");
  }
  function resume() {
    showDialog("");
    if (intent === "review") review(true);
    if (intent === "tickets") ticketsAt(1);
  }
  async function review(signedIn = false) {
    if (busy || !ids.length) return;
    if (live && signedIn !== true && user?.role !== "buyer")
      return signIn("review");
    wait(true);
    report("");
    try {
      await released.current;
      if (live) {
        leaving.current = false;
        while (!leaving.current) {
          const state = await api("queue", { show: asShow(key) });
          if (leaving.current) return;
          position(state.position);
          if (!state.position) break;
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
        if (leaving.current) return;
      }
      const selection = key + ":" + [...ids].sort().join(",");
      if (live && holdRetry.current?.selection !== selection)
        holdRetry.current = { selection, key: crypto.randomUUID() };
      const hold = live
        ? await api(
            "holds",
            { show: asShow(key), seats: ids },
            "POST",
            undefined,
            holdRetry.current.key,
          )
        : await request("hold", { key, seats: ids });
      if (live) {
        holdRetry.current = null;
        if (hold.status !== "HELD")
          throw Error(
            "This hold is no longer active. Select your seats again.",
          );
        sessionStorage.setItem(
          "vv:last",
          JSON.stringify({ ticket: hold.ticket }),
        );
        hold.received = Date.now();
        attempt.current = null;
        chooseMode("success");
        suggest([]);
      }
      setOrder(hold);
      showDialog("review");
    } catch (e) {
      notify(e.message);
    } finally {
      position(0);
      wait(false);
    }
  }
  async function confirm() {
    if (busy) return;
    wait(true);
    if (live) {
      attempt.current ??= {
        id: order.ticket,
        amount: order.amount,
        currency: "INR",
        mode: order.hostedPayment ? "stripe" : mode,
        retry: crypto.randomUUID(),
      };
      sessionStorage.setItem(
        "vv:last",
        JSON.stringify({ ticket: order.ticket, attempt: attempt.current }),
      );
      try {
        display(await api("checkout", attempt.current));
        report("");
      } catch (e) {
        report(e.message);
      } finally {
        wait(false);
      }
      return;
    }
    try {
      await request("confirm", { key, ticket: order.ticket });
      select([]);
      setReserved((r) => [...r, ...order.seats]);
      report("");
      showDialog("success");
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  async function cancel() {
    wait(true);
    try {
      if (live) {
        display(await api("bookings/" + order.ticket + "/cancel", {}));
        return;
      }
      await request("cancel", { ticket: order.ticket });
      showDialog("");
      notify("Booking cancelled and seats released.");
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  function onTickets() {
    if (live && user?.role !== "buyer") return signIn("tickets");
    return ticketsAt(1);
  }
  async function ticketsAt(page) {
    if (busy) return;
    const requestId = ++ticketRequest.current;
    showDialog("tickets");
    setOrders(null);
    report("");
    try {
      const result = live
        ? await api("bookings?page=" + page + "&size=6")
        : { items: await request("tickets"), hasMore: false };
      if (requestId !== ticketRequest.current) return;
      setPage({ page, more: result.hasMore });
      setOrders(result.items);
    } catch (e) {
      if (requestId === ticketRequest.current) report(e.message);
    }
  }
  async function reissue() {
    wait(true);
    try {
      setOrder(await api("bookings/" + order.ticket + "/reissue", {}));
      report("");
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  const modalProps = {
    close,
    order,
    busy,
    error,
    reissue,
    mode,
    chooseMode,
    locked: !!attempt.current,
  };
  return (
    <>
      <ShowHeader
        {...{ show, switchShow, onTickets }}
        onAccount={live ? () => signIn("account") : undefined}
        accountTitle={
          !user || user.role === "guest"
            ? "Sign in"
            : user.role === "buyer"
              ? "My account"
              : "Staff account"
        }
      />
      {live && dialog === "account" && (
        <AccountDialog
          intent={intent}
          close={close}
          resume={resume}
          restore={(held) => {
            attempt.current = null;
            chooseMode("success");
            sessionStorage.setItem(
              "vv:last",
              JSON.stringify({ ticket: held.ticket }),
            );
            change(fromKey(held.key));
            select(held.seats);
            display(held);
          }}
        />
      )}
      {live && (
        <LiveTools
          showKey={key}
          inventory={snapshot}
          refresh={refresh}
          switchShow={switchShow}
          pick={(id) => toggle(layout.find((s) => s.id === id))}
        />
      )}
      {live && alternatives.length > 0 && (
        <section className="wrap replacement">
          <strong>{conflict.current.join(", ")} unavailable</strong>
          {alternatives.map((a) => (
            <button
              className="outline"
              key={a.ids.join()}
              onClick={() => {
                select((list) => [...list, ...a.ids]);
                suggest([]);
              }}
            >
              Add {a.ids.join(", ")} · {money(a.price)}
              <small>{a.reason}</small>
            </button>
          ))}
          <button onClick={() => suggest([])}>Dismiss</button>
        </section>
      )}
      {ground ? (
        <main key={key} className="wrap cContent vvPage">
          <StadiumTour
            key={key + (kind === "concert" ? stage : "")}
            stage={stage}
            setStage={setStage}
            title={event.title}
            studio={() => showDialog("stage")}
            ground={ground}
            layout={layout}
            blocked={blocked}
            chosen={ids}
            onSeat={toggle}
            review={review}
            busy={busy}
            chooseCity={(city) => switchShow({ ...show, city })}
          />
        </main>
      ) : (
        <main key={key} className="wrap grid vvPage">
          <SeatMap
            key={key}
            prices={prices}
            {...{ stage, setStage }}
            expandStage={() => showDialog("stage")}
            kind={kind}
            eventId={show.id}
            blocked={blocked}
            chosen={ids}
            onSeat={toggle}
            active={active}
            open={() => showDialog("preview")}
            setFocus={showSeat}
          />
          <Summary
            stage={stage}
            event={event}
            focus={hover || active}
            seats={seats}
            clear={() => select([])}
            onSeat={toggle}
            open={() => showDialog("preview")}
            review={review}
            busy={busy}
          />
        </main>
      )}
      <footer className="wrap">
        <span>VenueVerse · {hosted ? "Stripe Checkout" : "Demo bookings"}</span>
        {live ? (
          <span>2.6 · Test payments</span>
        ) : (
          <a href="/venueverse-source.zip" download>
            <Code2 size={16} />
            Download project
          </a>
        )}
      </footer>
      <div className="mobileDock">
        <button className="smallView" onClick={() => showDialog("preview")}>
          <Eye size={18} />
          Seat view
        </button>
        <button
          className="primary"
          onClick={review}
          disabled={!ids.length || busy}
        >
          {ids.length ? "Continue · " + money(total(seats)) : "Select seats"}
        </button>
      </div>
      {message && !dialog && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {dialog === "preview" && kind === "cinema" && (
        <SeatExperience
          {...{ seats, event, blocked, close }}
          seat={active}
          onSeat={toggle}
        />
      )}
      {kind === "concert" && (dialog === "preview" || dialog === "stage") && (
        <ConcertTour
          {...{ stage, setStage, seats, close }}
          seat={active}
          initialMode={dialog === "stage" ? "model" : "view"}
        />
      )}
      {dialog === "preview" && kind === "cricket" && (
        <PreviewDialog
          seat={active}
          event={event}
          seats={seats}
          close={close}
        />
      )}
      {place > 0 && (
        <Modal
          title="Waiting room"
          close={() => {
            leaving.current = true;
            position(0);
            api("queue", { show: asShow(key), leave: true }).catch(() => {});
          }}
        >
          <div className="vvform">
            <p role="status">Your place in line · {place}</p>
            <p>
              We’ll check every three seconds. Seats are reserved only when the
              hold starts.
            </p>
            <button
              className="outline"
              onClick={() => {
                leaving.current = true;
                position(0);
                api("queue", { show: asShow(key), leave: true }).catch(
                  () => {},
                );
              }}
            >
              Leave queue
            </button>
          </div>
        </Modal>
      )}
      {dialog === "review" && <Review {...modalProps} confirm={confirm} />}
      {(dialog === "success" || dialog === "ticket") && (
        <TicketDialog
          {...modalProps}
          cancel={cancel}
          success={dialog === "success"}
        />
      )}
      {dialog === "outcome" && order && (
        <Modal
          title={
            {
              PENDING: "Payment pending",
              DECLINED: "Payment declined",
              REFUND_PENDING: "Refund pending",
              REFUNDED: "Refund completed",
              EXPIRED: "Hold expired",
              CANCELLED: "Show cancelled",
              RELEASED: "Seats released",
            }[order.status] || order.status
          }
          close={close}
        >
          <div className="vvform">
            <p>
              {order.seats.join(", ")} · {money(order.amount / 100)} ·{" "}
              {order.hostedPayment ? "Stripe Checkout" : "Test payment"}
            </p>
            {order.paymentUrl && order.status === "PENDING" && (
              <button
                className="primary"
                onClick={() => {
                  const target = new URL(order.paymentUrl);
                  if (target.origin === "https://checkout.stripe.com")
                    location.assign(target.href);
                }}
              >
                Continue to Stripe
              </button>
            )}
            <p>
              {order.status === "PENDING"
                ? "We’re waiting for confirmation. You can check My tickets at any time."
                : order.status === "EXPIRED"
                  ? "These seats are no longer held. A late success will be refunded."
                  : "See My tickets for the latest status."}
            </p>
            <small className="codeValue">Reference {order.ticket}</small>
            {error && <p role="alert">{error}</p>}
            <button className="primary" onClick={close}>
              Back to seats
            </button>
          </div>
        </Modal>
      )}
      {dialog === "tickets" && (
        <Tickets
          {...modalProps}
          orders={orders}
          pageInfo={ticketPage}
          go={ticketsAt}
          pick={(o) => {
            setOrder(o);
            showDialog(live && o.status !== "CONFIRMED" ? "outcome" : "ticket");
          }}
        />
      )}
    </>
  );
}
