import { profileFor } from "../venues/halls/profiles.js";
import React from "react";
import {
  Clapperboard,
  UserRound,
  Music2,
  MapPin,
  Ticket,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import { Picker } from "./Picker.jsx";
import {
  getEvent,
  art,
  defaultShow,
  events,
  cities,
  halls,
  showTimes,
  showDate,
  venue,
  clock,
  isoDay,
  future,
  screenName,
} from "../data/catalog.js";
function Cricket() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 16 13 6l5 5L8 21q-1 1-2 0l-3-3q-1-1 0-2Zm12-8 5-5q1-1 2 0t0 2l-5 5" />
      <circle cx="19" cy="19" r="2.5" />
    </svg>
  );
}
const nav = [
  ["cinema", "Cinema", Clapperboard],
  ["cricket", "Cricket", Cricket],
  ["concert", "Concerts", Music2],
];
export default function ShowHeader({
  show,
  switchShow,
  onTickets,
  onAccount,
  accountTitle,
}) {
  const { id, city, hall, day, time } = show,
    event = getEvent(id),
    cinema = event.kind === "cinema";
  const times = showTimes(event, hall),
    dates = Array.from({ length: 7 }, (_, i) => isoDay(i));
  function reschedule(h = hall, d = day, film = id) {
    const next = defaultShow(film, city, h, d);
    if (
      showTimes(getEvent(film), h).includes(time) &&
      future({ ...next, time })
    )
      next.time = time;
    switchShow(next);
  }
  return (
    <>
      <header>
        <div className="wrap topbar">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            VenueVerse
          </div>
          <nav>
            {nav.map(([kind, name, Icon]) => (
              <button
                key={kind}
                aria-pressed={event.kind === kind}
                onClick={() => {
                  if (event.kind !== kind)
                    switchShow(
                      defaultShow(
                        events.find((e) => e.kind === kind).id,
                        !profileFor(kind, city) ? "Mumbai" : city,
                        0,
                        day,
                      ),
                    );
                }}
              >
                <Icon size={19} />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools">
            <Picker
              style="city"
              label="Choose city"
              trigger={
                <>
                  <MapPin size={18} />
                  {city}
                </>
              }
              value={city}
              choose={(city) => switchShow({ ...show, city })}
              options={Object.keys(cities).map((key) => ({ key, title: key }))}
            />
            <span className="divider" />
            <button onClick={onTickets} className="ticketsBtn">
              <Ticket size={20} />
              My tickets
            </button>
            {onAccount && (
              <button
                className="accountBtn"
                aria-label={accountTitle}
                title={accountTitle}
                onClick={onAccount}
              >
                <UserRound size={17} />
                <span>{accountTitle}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <section
        className={
          "hero " +
          id +
          (profileFor(event.kind, city, hall)
            ? cinema
              ? " realGround vvPicture"
              : " realGround"
            : "")
        }
      >
        <div
          className="banner"
          key={id}
          style={{ backgroundImage: "url(" + art(id) + ")" }}
        />
        <div className="wrap heroText">
          <h1>
            <Picker
              style="film"
              label="Choose movie"
              disabled={!cinema}
              trigger={<span>{event.title}</span>}
              value={id}
              choose={(v) => reschedule(hall, day, v)}
              options={events
                .filter((e) => e.kind === "cinema")
                .map((e) => ({
                  key: e.id,
                  title: e.title,
                  image: art(e.id),
                  sub: e.info[0] + " · " + e.info[2],
                }))}
            />
          </h1>
          <div className="meta">
            {event.rating && <span className="age">{event.rating}</span>}
            {event.info.map((v) => (
              <span key={v}>{v}</span>
            ))}
          </div>
          <div className="venueLine">
            <Picker
              style="venue"
              label="Choose cinema and screen"
              disabled={!cinema}
              value={hall}
              choose={(v) => reschedule(v)}
              trigger={
                <>
                  <MapPin size={17} />
                  <span>{venue(show)}</span>
                </>
              }
              options={halls.map((h, key) => ({
                key,
                title:
                  profileFor("cinema", city, key)?.name ||
                  h.name + ", " + cities[city][h.area],
                sub:
                  profileFor("cinema", city, key)?.area ||
                  screenName(id, key) + " · " + h.format,
              }))}
            />
            <span className="format">
              {cinema ? halls[hall].format : event.format}
            </span>
          </div>
          <div className="schedule">
            <Picker
              style="date"
              label="Choose date"
              value={day}
              trigger={
                <>
                  <CalendarDays size={18} />
                  {day === dates[0]
                    ? "Today, " + showDate(day, false)
                    : showDate(day)}
                </>
              }
              options={dates.map((d, i) => ({
                key: d,
                title:
                  (i < 2 ? (i ? "Tomorrow" : "Today") + " · " : "") +
                  showDate(d),
                disabled: !future({ day: d, time: times.at(-1) }),
              }))}
              choose={(d) => reschedule(hall, d)}
            />
            <span className="divider" />
            <div className="times">
              {times.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === time}
                  disabled={!future({ day, time: t })}
                  onClick={() => switchShow({ ...show, time: t })}
                >
                  {clock(t)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
