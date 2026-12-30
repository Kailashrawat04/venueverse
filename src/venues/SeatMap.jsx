import { StageChoices, StageViewer } from "./stage/Stage.jsx";
import { designById } from "./stage/designs.js";
import { TheatreMap } from "./cinema/CinemaScene.jsx";
import React, { useState, lazy, Suspense } from "react";
import { Info, Box, Check, ChevronLeft, Grid2X2 } from "lucide-react";
import { Modal } from "../components/Picker.jsx";
import { money } from "../data/catalog.js";
import { sections, rows, bands, cinemaSeats } from "../data/layout.js";
const Explorer = lazy(() => import("./Explorer.jsx"));
export function SeatIcon({ status = "available", large = false }) {
  return (
    <span aria-hidden className={"chair " + status + (large ? " large" : "")}>
      <i />
      {status === "selected" && <Check strokeWidth={3.1} />}
    </span>
  );
}
function Seats({ seats, blocked, chosen, onSeat, cinema, setFocus, kind }) {
  const [tip, setTip] = useState(null);
  const R = cinema ? 9 : 6,
    C = cinema ? 16 : 12;
  return (
    <div
      className={"seatArea " + (cinema ? "" : "blockSeats")}
      onMouseLeave={() => {
        setTip(null);
        setFocus(null);
      }}
    >
      <div className="screen">
        <svg viewBox="0 0 600 74" preserveAspectRatio="none">
          <defs>
            <linearGradient id="haze" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#9980ff" stopOpacity=".35" />
              <stop offset="1" stopColor="#8d64ff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="edge">
              <stop stopColor="#7355e0" />
              <stop offset=".5" stopColor="#f0eaff" />
              <stop offset="1" stopColor="#7355e0" />
            </linearGradient>
          </defs>
          <path d="M35 23 Q300 -10 565 23 L600 74 H0Z" fill="url(#haze)" />
          <path
            d="M35 23 Q300 -10 565 23"
            stroke="url(#edge)"
            strokeLinecap="round"
            fill="none"
            strokeWidth="4"
          />
        </svg>
        <div>
          {cinema ? "Screen" : kind === "concert" ? "Stage side" : "Field side"}
        </div>
      </div>
      <div className="matrix">
        {Array.from({ length: R + 1 }, (_, r) => {
          const row = rows[r],
            label = r === R;
          return (
            <div
              key={r}
              className={
                "row " +
                (label ? "numbers" : "") +
                (cinema && (r === 3 || r === 7) ? " gapRow" : "")
              }
            >
              <span>{!label && row}</span>
              {Array.from({ length: C }, (_, c) => {
                const s = seats[r * C + c],
                  cls = cinema && (c === 4 || c === 12) ? "aisle" : "";
                if (label)
                  return (
                    <span className={cls} key={c}>
                      {c + 1}
                    </span>
                  );
                const taken = blocked.has(s.id),
                  selected = chosen.includes(s.id);
                return (
                  <button
                    key={c}
                    aria-label={
                      s.id +
                      ", " +
                      s.band +
                      ", " +
                      money(s.price) +
                      (taken ? ", unavailable" : "")
                    }
                    aria-pressed={selected}
                    className={cls}
                    disabled={taken}
                    onClick={() => onSeat(s)}
                    onMouseEnter={() => {
                      setTip(s);
                      setFocus(s);
                    }}
                    onMouseLeave={() => {
                      setTip(null);
                      setFocus(null);
                    }}
                    onFocus={(e) => {
                      if (e.target.matches(":focus-visible")) {
                        setTip(s);
                        setFocus(s);
                      }
                    }}
                    onBlur={() => {
                      setTip(null);
                      setFocus(null);
                    }}
                  >
                    <SeatIcon
                      status={
                        taken ? "taken" : selected ? "selected" : "available"
                      }
                      large={s.band === "Recliner"}
                    />
                    {tip?.id === s.id && !taken && (
                      <span
                        className={
                          "tip " +
                          (c === 0 ? "first" : c === C - 1 ? "last" : "")
                        }
                      >
                        {s.id} · {s.band} · {money(s.price)}
                      </span>
                    )}
                  </button>
                );
              })}
              <span>{!label && row}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function Bowl({ prices, kind, blocked, choose, stage }) {
  const [highlight, set] = useState(null);
  const blocks = sections(kind).map((b) => ({
    ...b,
    price: prices?.get(b.seats[0].id) ?? b.price,
  }));
  const concert = kind === "concert";
  const here = blocks.find((b) => b.number === highlight);
  const count = (b) => b.seats.filter((s) => !blocked.has(s.id)).length;
  function path(b) {
    const point = (d, r) =>
      [
        (320 + Math.sin(b.a + d) * r * 1.36).toFixed(1),
        (235 + Math.cos(b.a + d) * r).toFixed(1),
      ].join(" ");
    const outer = b.t ? 211 : 164,
      inner = outer - 41;
    return (
      "M" +
      point(-0.181, inner) +
      " L" +
      point(-0.181, outer) +
      " A" +
      outer * 1.36 +
      " " +
      outer +
      " 0 0 0 " +
      point(0.181, outer) +
      " L" +
      point(0.181, inner) +
      " A" +
      inner * 1.36 +
      " " +
      inner +
      " 0 0 1 " +
      point(-0.181, inner) +
      "Z"
    );
  }
  return (
    <div className="bowl">
      <svg viewBox="0 0 640 464" role="group" aria-label="Stadium blocks">
        <ellipse
          cx="320"
          cy="235"
          rx="151"
          ry="110"
          fill={concert ? "#26193b" : "#184732"}
          stroke={concert ? "#be76ff" : "#549661"}
          strokeWidth="2"
        />
        {concert ? (
          <g>
            <path
              fill="#7d4fc4"
              stroke="#ac82ff"
              d={designById(stage).footprint}
            />
            <text x="320" y="137">
              STAGE
            </text>
            <text x="320" y="279">
              FLOOR
            </text>
          </g>
        ) : (
          <g>
            <ellipse
              cx="320"
              cy="235"
              rx="112"
              ry="79"
              stroke="#90cc89"
              strokeDasharray="5 4"
              fill="#1f573b"
            />
            <rect
              x="306"
              y="194"
              width="28"
              height="82"
              rx="1"
              fill="#ccb67d"
            />
            <path d="M306 203h28M306 266h28" stroke="white" />
          </g>
        )}
        {blocks.map((b) => {
          const radius = b.t ? 190 : 143;
          return (
            <g
              key={b.number}
              tabIndex={0}
              role="button"
              aria-label={
                b.band +
                " " +
                b.number +
                " " +
                money(b.price) +
                ", " +
                count(b) +
                " available"
              }
              onMouseEnter={() => set(b.number)}
              onMouseLeave={() => set(null)}
              onFocus={() => set(b.number)}
              onBlur={() => set(null)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  choose(b);
                }
              }}
              onClick={() => choose(b)}
              className={b.number === highlight ? "lit" : ""}
            >
              <path
                d={path(b)}
                fill={count(b) ? (b.t ? "#32426a" : "#583d96") : "#272732"}
              />
              <text
                x={320 + Math.sin(b.a) * radius * 1.36}
                y={240 + Math.cos(b.a) * radius}
              >
                {b.number}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="bowlText">
        {here ? (
          here.band +
          " " +
          here.number +
          " · " +
          money(here.price) +
          " · " +
          count(here) +
          " available"
        ) : (
          <>
            <span>
              Lower tier from{" "}
              {money(
                Math.min(...blocks.filter((b) => !b.t).map((b) => b.price)),
              )}
            </span>
            <span>
              Upper tier from{" "}
              {money(
                Math.min(...blocks.filter((b) => b.t).map((b) => b.price)),
              )}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
export default function SeatMap({
  prices,
  kind,
  eventId,
  blocked,
  chosen,
  onSeat,
  setFocus,
  active,
  open,
  stage,
  setStage,
  expandStage,
}) {
  const [pricing, showPrices] = useState(false);
  const concert = kind === "concert";
  const [three, enable] = useState(concert ? "stage" : false),
    [block, setBlock] = useState(null);
  const cinema = kind === "cinema";
  const inSeats = cinema || block;
  const shared = { blocked, chosen, onSeat, setFocus, cinema };
  function go(block) {
    setBlock(block);
    enable(false);
    setFocus(null);
  }
  return (
    <section className={"seating panel" + (concert ? " concertSeating" : "")}>
      <div className="mapHead line">
        {block && !three ? (
          <button className="back" onClick={() => go(null)}>
            <ChevronLeft size={20} />
            Block {block.number}
          </button>
        ) : (
          <div className="mapTitle">
            <h2>
              {cinema
                ? "Select seats"
                : three === "stage"
                  ? "Stage model"
                  : "Select a block"}
            </h2>
            {cinema && (
              <button
                className="info"
                aria-label="Seat prices"
                title="Seat prices"
                onClick={() => showPrices(true)}
              >
                <Info size={16} />
              </button>
            )}
          </div>
        )}
        <div className="switch">
          {concert && (
            <button
              aria-pressed={three === "stage"}
              onClick={() => enable("stage")}
            >
              Stage
            </button>
          )}
          <button onClick={() => enable(false)} aria-pressed={!three}>
            <Grid2X2 size={16} />
            2D Map
          </button>
          <button onClick={() => enable(true)} aria-pressed={three === true}>
            <Box size={17} />
            3D View
          </button>
        </div>
      </div>
      {pricing && (
        <Modal title="Seat prices" close={() => showPrices(false)}>
          {bands.map((t) => (
            <div key={t.name} className="line priceRow">
              <div>
                <strong>{t.name}</strong>
                <p className="minor">
                  Rows {rows[t.start]}–{rows[t.end - 1]}
                </p>
              </div>
              <strong>
                {money(prices?.get(rows[t.start] + "1") ?? t.price)}
              </strong>
            </div>
          ))}
        </Modal>
      )}
      {concert && <StageChoices {...{ stage, setStage }} />}
      {three && concert ? (
        <StageViewer
          key={three}
          {...shared}
          {...{ stage, active, go }}
          mode={three === "stage" ? "model" : "map"}
          choose={() => go(null)}
          expand={expandStage}
        />
      ) : three && cinema ? (
        <TheatreMap {...shared} eventId={eventId} active={active} open={open} />
      ) : three ? (
        <Suspense fallback={<div className="loading">Opening venue…</div>}>
          <Explorer
            {...shared}
            kind={kind}
            eventId={eventId}
            go={go}
            back={() => enable(false)}
            active={active}
          />
        </Suspense>
      ) : !inSeats ? (
        <Bowl
          prices={prices}
          kind={kind}
          stage={stage}
          blocked={blocked}
          choose={go}
        />
      ) : (
        <>
          {block && (
            <div className="blockTitle">
              {block.band} ·{" "}
              {money(prices?.get(block.seats[0].id) ?? block.price)} each
            </div>
          )}
          <Seats
            kind={kind}
            {...shared}
            seats={(cinema ? cinemaSeats : block.seats).map((s) => ({
              ...s,
              price: prices?.get(s.id) ?? s.price,
            }))}
          />
        </>
      )}
      <div className="legend">
        {three === "stage" ? (
          <span>
            {designById(stage).detail} · {designById(stage).width} m main deck
          </span>
        ) : concert && three ? (
          <span>Choose a seating block to see individual seats</span>
        ) : inSeats || three ? (
          <>
            <span>
              <SeatIcon />
              Available
            </span>
            {cinema && (
              <span>
                <SeatIcon large />
                Recliner
              </span>
            )}
            <span>
              <SeatIcon status="selected" />
              Selected
            </span>
            <span>
              <SeatIcon status="taken" />
              Unavailable
            </span>
          </>
        ) : (
          <span>Choose a numbered block to see its seats</span>
        )}
      </div>
    </section>
  );
}
