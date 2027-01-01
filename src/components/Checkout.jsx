import { api } from "../booking/live";
import { Pagination, Skeleton } from "./ShowSearch";
import { CinemaCanvas } from "../venues/cinema/CinemaScene.jsx";
import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  X,
  Maximize,
  Eye,
  Ticket,
  Clock3,
  Download,
  MapPin,
  Armchair,
} from "lucide-react";
import {
  fromKey,
  getEvent,
  money,
  showDate,
  venue,
  clock,
  art,
  future,
} from "../data/catalog.js";
import { total, allSeats } from "../data/layout.js";
import View from "../venues/View.jsx";
import { Modal } from "./Picker.jsx";

export function Summary({
  stage,
  event,
  seats,
  focus,
  onSeat,
  open,
  review,
  busy,
  clear,
}) {
  const groups = seats.reduce((groups, seat) => {
    (groups[seat.band] ??= []).push(seat);
    return groups;
  }, {});
  return (
    <aside className="summary panel">
      <button
        className="preview"
        onClick={open}
        aria-label={"Expand seat view from " + focus.id}
      >
        {event.kind !== "cricket" ? (
          <>
            <CinemaCanvas
              seat={focus}
              eventId={event.id}
              stage={event.kind === "concert" ? stage : undefined}
              small
            />
            <span className="tourTag">3D tour</span>
          </>
        ) : (
          <View seat={focus} event={event} />
        )}
        <span className="expand">
          <Maximize size={17} />
        </span>
        <span className="viewLabel">
          <Eye size={18} />
          View from {focus.id}
        </span>
      </button>
      <div className="details">
        <div className="line">
          <h2>
            Your seats
            {seats.length > 0 && <span className="count">{seats.length}</span>}
          </h2>
          {seats.length > 0 && (
            <button className="clear" onClick={clear}>
              Clear all
            </button>
          )}
        </div>
        {seats.length > 0 ? (
          <div className="seatGroups">
            {Object.entries(groups).map(([name, group]) => (
              <div key={name}>
                <div className="chips">
                  {group.map((s) => (
                    <button
                      key={s.id}
                      aria-label={"Remove " + s.id}
                      onClick={() => onSeat(s)}
                    >
                      {s.id}
                      <X size={14} />
                    </button>
                  ))}
                </div>
                <div className="line minor">
                  <span>
                    {name} × {group.length}
                  </span>
                  <span>{money(total(group))}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="emptyText">Choose up to 8 seats to see your total.</p>
        )}
        <div className="line total">
          <strong>Total</strong>
          <b>{money(total(seats))}</b>
        </div>
        <button
          className="primary"
          onClick={review}
          disabled={!seats.length || busy}
        >
          {busy ? "Checking seats…" : "Continue"}
        </button>
      </div>
    </aside>
  );
}

export function PreviewDialog({ event, seat, seats, close }) {
  const [target, set] = useState(seat);
  return (
    <Modal title={"View from " + target.id} wide close={close}>
      <View interactive event={event} seat={target} />
      <div className="line previewFooter">
        <div className="chips">
          {(seats.includes(seat) ? seats : [seat, ...seats]).map((s) => (
            <button
              key={s.id}
              aria-pressed={target.id === s.id}
              onClick={() => set(s)}
            >
              {s.id}
            </button>
          ))}
        </div>
        <span className="minor">Drag to look around</span>
      </div>
    </Modal>
  );
}
export function TicketDetails({ order }) {
  const show = fromKey(order.key),
    event = getEvent(show.id),
    seats = allSeats(event.kind).filter((s) => order.seats.includes(s.id));
  return (
    <>
      <div
        className="stub"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#100e19 0%,#14121a88 63%,#100e1922),url(" +
            art(event.id) +
            ")",
        }}
      >
        <h2>{event.title}</h2>
        <p>
          {showDate(show.day)} · {clock(show.time)} IST
        </p>
      </div>
      <div className="orderRows">
        <p>
          <MapPin />
          {venue(show)}, {show.city}
        </p>
        <p>
          <Armchair />
          {order.seats.join(", ")}
        </p>
        <div className="line">
          <strong>
            {seats.length} {seats.length === 1 ? "ticket" : "tickets"}
          </strong>
          <strong>
            {money(order.amount != null ? order.amount / 100 : total(seats))}
          </strong>
        </div>
      </div>
    </>
  );
}
export function Review({
  order,
  confirm,
  close,
  busy,
  error,
  mode,
  chooseMode,
  locked,
}) {
  const [now, tick] = useState(Date.now());
  const left = Math.max(
    0,
    Math.ceil(
      (order.expires -
        now +
        (order.received ? order.received - order.serverTime : 0)) /
        1000,
    ),
  );
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return (
    <Modal title="Review booking" close={close}>
      <TicketDetails order={order} />
      <div className="hold">
        <Clock3 size={17} />
        {left
          ? "Seats held for " +
            Math.floor(left / 60) +
            ":" +
            String(left % 60).padStart(2, "0")
          : "Seat hold expired"}
      </div>
      {!order.hostedPayment && (
        <p className="minor notice">
          Demo booking only. No payment will be taken.
        </p>
      )}
      {order.hostedPayment ? (
        <p>
          Pay on Stripe before the hold expires. Late payments are refunded.
        </p>
      ) : (
        order.trace && (
          <label className="minor">
            Test payment
            <select
              className="vvselect"
              value={mode}
              disabled={locked || busy}
              onChange={(e) => chooseMode(e.target.value)}
            >
              <option value="success">Approve</option>
              <option value="decline">Decline</option>
              <option value="slow">Delay 12 seconds</option>
              <option value="late">Approve after expiry</option>
            </select>
            <small>Cancellation closes 30 minutes before showtime.</small>
          </label>
        )
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={busy}
        onClick={left ? confirm : close}
      >
        {!left ? "Back to seats" : busy ? "Confirming…" : "Confirm booking"}
      </button>
    </Modal>
  );
}
export function TicketDialog({
  order: initial,
  close,
  success,
  cancel,
  busy,
  error,
  reissue,
}) {
  const [order, refresh] = useState(initial),
    [stale, unavailable] = useState(false);
  useEffect(() => {
    refresh(initial);
    unavailable(false);
    if (!initial.codes) return;
    let alive = true;
    async function renew() {
      try {
        const fresh = await api("bookings/" + initial.ticket);
        if (!alive) return;
        if (fresh.status !== "CONFIRMED") {
          unavailable(true);
          return;
        }
        refresh(fresh);
        unavailable(false);
      } catch {
        if (alive) unavailable(true);
      }
    }
    renew();
    const interval = setInterval(renew, 12000);
    const visible = () => {
      if (document.visibilityState === "visible") {
        unavailable(true);
        renew();
      }
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [initial]);
  useEffect(() => {
    if (initial.review) set(false);
  }, [initial]);
  const [qr, update] = useState(""),
    [ask, set] = useState(false);
  const [page, choose] = useState(0);
  const pass = order.codes?.[page];
  const ref = "VV-" + order.ticket.slice(0, 8).toUpperCase();
  useEffect(() => {
    let active = true;
    update("");
    QRCode.toDataURL(
      pass?.code ||
        "VenueVerse demo | " +
          order.ticket +
          " | " +
          order.key +
          " | " +
          order.seats.join(", "),
      { width: 230, margin: 2 },
    ).then((data) => {
      if (active) update(data);
    });
    return () => {
      active = false;
    };
  }, [order, page]);
  return (
    <Modal title={success ? "Booking confirmed" : "Your ticket"} close={close}>
      <div id="printTicket">
        <div className="ticketTop">
          <img src="/mark.svg" alt="" />
          VenueVerse{" "}
          <span>{order.hostedPayment ? "LIVE TICKET" : "DEMO TICKET"}</span>
        </div>
        <TicketDetails order={order} />
        {pass && (
          <div className="passes">
            {order.codes.map((item, i) => (
              <button
                key={item.seat}
                aria-pressed={i === page}
                onClick={() => choose(i)}
              >
                {item.seat} {item.used ? "· Used" : ""}
              </button>
            ))}
          </div>
        )}
        <div className="tear">
          <div>
            <strong>{ref}</strong>
            <p className="minor">
              {pass
                ? pass.used
                  ? "Already admitted"
                  : stale
                    ? "Refresh unavailable"
                    : "Live code · refreshes automatically"
                : "Not valid for entry"}
            </p>
          </div>
          {qr && !stale && !pass?.used ? (
            <img alt="Booking QR code" width="105" height="105" src={qr} />
          ) : (
            <div className="qrSpace" aria-label="Creating QR code" />
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {order.review === "PENDING" && (
        <p className="notice" role="status">
          Refund awaiting venue approval. Your ticket remains active until
          approved.
        </p>
      )}
      {order.review === "DECLINED" && (
        <p className="notice">Refund declined. Contact the venue for help.</p>
      )}
      {pass && !pass.used && !stale && (
        <>
          <p className="codeValue">
            Seat {pass.seat} · <span data-testid="pass">{pass.code}</span>
          </p>
          <button
            disabled={busy || order.codes.some((p) => p.used)}
            className="cancelLink"
            onClick={() => {
              if (window.confirm("Replace all QR codes for this booking?"))
                reissue();
            }}
          >
            Reissue codes
          </button>
        </>
      )}
      {ask ? (
        <>
          <p className="notice">
            Request cancellation of all seats? Large refunds need venue
            approval.
          </p>
          <div className="line">
            <button onClick={() => set(false)}>Keep ticket</button>
            <button className="warn" disabled={busy} onClick={cancel}>
              Yes, cancel booking
            </button>
          </div>
        </>
      ) : (
        <>
          {!pass && (
            <button
              className="primary"
              disabled={!qr}
              onClick={() => window.print()}
            >
              <Download size={17} />
              Print or save ticket
            </button>
          )}
          {!order.review && future(fromKey(order.key)) && (
            <button onClick={() => set(true)} className="cancelLink">
              Cancel booking
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
export function Tickets({ orders, pick, close, error, pageInfo, go }) {
  return (
    <Modal title="My tickets" close={close}>
      {error ? (
        <p role="alert">{error}</p>
      ) : !orders ? (
        <Skeleton label="Loading tickets" />
      ) : !orders.length ? (
        <div className="noTickets">
          <Ticket />
          <h3>No tickets yet</h3>
          <p className="minor">
            Your bookings from this browser will appear here.
          </p>
          <button className="primary" onClick={close}>
            Explore seats
          </button>
        </div>
      ) : (
        <div className="orders">
          {orders.map((o) => {
            const show = fromKey(o.key);
            return (
              <button onClick={() => pick(o)} key={o.ticket}>
                <img
                  width="75"
                  height="52"
                  loading="lazy"
                  decoding="async"
                  src={art(show.id)}
                  alt=""
                />
                <span>
                  <b>{getEvent(show.id).title}</b>
                  <small>
                    {showDate(show.day)} · {clock(show.time)} · {show.city}
                  </small>
                  <small>
                    {o.seats.join(", ")}{" "}
                    {o.status && " · " + o.status.replace("_", " ")}
                  </small>
                </span>
                <Ticket size={20} />
              </button>
            );
          })}
        </div>
      )}
      {orders && (pageInfo.page > 1 || pageInfo.more) && (
        <Pagination {...pageInfo} go={go} />
      )}
    </Modal>
  );
}
