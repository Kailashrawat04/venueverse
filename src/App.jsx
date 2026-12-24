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
import { keyOf, getEvent, defaultShow, money } from "./data/catalog.js";
import { allSeats, unavailable, total } from "./data/layout.js";
import { request, release } from "./booking/client.js";

export default function App() {
  const [stage, setStage] = useState("arena");
  const [show, change] = useState(() => defaultShow("orbit"));
  const key = keyOf(show),
    event = getEvent(show.id),
    kind = event.kind;
  const layout = useMemo(() => allSeats(kind), [kind]);
  const [reserved, setReserved] = useState([]),
    [ids, select] = useState(["F8", "F9"]);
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
        ...layout.filter((s) => unavailable(key, s)).map((s) => s.id),
      ]),
    [reserved, key, layout],
  );
  const seats = ids
    .map((id) => layout.find((s) => s.id === id))
    .filter(Boolean);
  const active =
    seats.at(-1) ??
    layout.find((s) => s.id === (kind === "cinema" ? "F8" : "101-D6"));
  async function refresh() {
    try {
      await released.current;
      const data = await request("state", { key });
      if (key === current.current) {
        setReserved(data);
        select((list) => list.filter((id) => !data.includes(id)));
      }
    } catch (e) {
      if (key === current.current) notify(e.message);
    }
  }
  useEffect(() => {
    if (dialog || busy) return;
    refresh();
    const id = setInterval(refresh, 20000);
    return () => clearInterval(id);
  }, [key, dialog, busy]);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(""), 4100);
      return () => clearTimeout(id);
    }
  }, [message]);
  function switchShow(next) {
    if (keyOf(next) === key || busy) return;
    change(next);
    select([]);
    setReserved([]);
    showSeat(null);
  }
  function toggle(s) {
    if (blocked.has(s.id) || busy) return;
    if (ids.includes(s.id)) select(ids.filter((i) => i !== s.id));
    else if (ids.length >= 8) notify("You can book up to 8 seats at a time.");
    else select([...ids, s.id]);
  }
  function close() {
    if (busy && dialog !== "tickets") return;
    if (dialog === "review" && order)
      released.current = release(order.ticket).catch(() =>
        notify("Your hold will expire automatically."),
      );
    showDialog("");
    report("");
  }
  async function review() {
    if (busy || !ids.length) return;
    wait(true);
    report("");
    try {
      await released.current;
      const hold = await request("hold", { key, seats: ids });
      setOrder(hold);
      showDialog("review");
    } catch (e) {
      notify(e.message);
    } finally {
      wait(false);
    }
  }
  async function confirm() {
    wait(true);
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
      await request("cancel", { ticket: order.ticket });
      showDialog("");
      notify("Booking cancelled and seats released.");
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  async function onTickets() {
    if (busy) return;
    showDialog("tickets");
    setOrders(null);
    report("");
    try {
      setOrders(await request("tickets"));
    } catch (e) {
      report(e.message);
    }
  }
  const modalProps = { close, order, busy, error };
  return (
    <>
      <ShowHeader {...{ show, switchShow, onTickets }} />
      <main className="wrap grid">
        <SeatMap
          key={key}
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
      <footer className="wrap">
        <span>VenueVerse · Demo bookings</span>
        <a href="/venueverse-source.zip" download>
          <Code2 size={16} />
          Download project
        </a>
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
      {dialog === "review" && <Review {...modalProps} confirm={confirm} />}
      {(dialog === "success" || dialog === "ticket") && (
        <TicketDialog
          {...modalProps}
          cancel={cancel}
          success={dialog === "success"}
        />
      )}
      {dialog === "tickets" && (
        <Tickets
          {...modalProps}
          orders={orders}
          pick={(o) => {
            setOrder(o);
            showDialog("ticket");
          }}
        />
      )}
    </>
  );
}
