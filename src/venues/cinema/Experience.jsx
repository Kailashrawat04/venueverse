import React, { useState, useRef, useEffect } from "react";
import {
  Armchair,
  Eye,
  X,
  ChevronDown,
  Maximize,
  Minimize,
  Plus,
  Rotate3D,
  Sofa,
} from "lucide-react";
import { CinemaCanvas, CameraTools } from "./CinemaScene.jsx";
import { cinemaSeats, bands, rows } from "../../data/layout.js";
import { money } from "../../data/catalog.js";

export function SeatExperience({ seat, event, seats, close, blocked, onSeat }) {
  const [target, setTarget] = useState(seat),
    [mode, switchMode] = useState("view");
  const [lit, light] = useState(true),
    [reclined, recline] = useState(false),
    [expanded, enlarge] = useState(false);
  const dialog = useRef(),
    controls = useRef();
  const selected = seats.some((s) => s.id === target.id),
    taken = blocked.has(target.id);
  const canRecline = target.band === "Recliner";
  const full = !selected && seats.length >= 8;
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    const style = document.body.style;
    const overflow = style.overflow;
    style.overflow = "hidden";
    return () => {
      el.close();
      style.overflow = overflow;
    };
  }, []);
  function pick(next) {
    if (next.band !== "Recliner") recline(false);
    setTarget(next);
  }
  function tier(band) {
    if (band.name === target.band) return;
    const sample =
      seats.find((s) => s.band === band.name) ||
      cinemaSeats
        .filter((s) => s.band === band.name && !blocked.has(s.id))
        .sort((a, b) => {
          const score = (s) =>
            Math.abs(s.r - Math.floor((band.end + band.start - 1) / 2)) * 5 +
            Math.abs(s.c - target.c);
          return score(a) - score(b);
        })[0] ||
      cinemaSeats[16 * band.start + target.c];
    pick(sample);
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Cinema tour"
      className={"experience" + (expanded ? " expanded" : "")}
      onCancel={(e) => {
        e.preventDefault();
        if (expanded) enlarge(false);
        else close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="tourInside">
        <div className="tourHeader">
          <div className="tourLocation" aria-live="polite">
            <strong>Seat {target.id}</strong>
            <span>
              {target.band} · {money(target.price)}
            </span>
          </div>
          <div className="switch modeTabs">
            <button
              onClick={() => switchMode("view")}
              aria-pressed={mode === "view"}
            >
              <Eye size={17} />
              Seat view
            </button>
            <button
              onClick={() => switchMode("model")}
              aria-pressed={mode === "model"}
            >
              <Armchair size={18} />
              Seat model
            </button>
          </div>
          <div className="windowButtons">
            <button
              onClick={() => enlarge(!expanded)}
              aria-label={expanded ? "Exit full view" : "Full view"}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </button>
            <button onClick={close} aria-label="Close tour">
              <X />
            </button>
          </div>
        </div>
        <div className={"theatreFrame " + mode} key={mode}>
          <CinemaCanvas
            seat={target}
            mode={mode}
            eventId={event.id}
            lit={lit || mode === "model"}
            reclined={reclined && canRecline}
            controls={controls}
          />
          <CameraTools
            controls={controls}
            lit={lit}
            toggle={mode === "view" ? () => light(!lit) : null}
          />
          <div className="viewportFooter">
            <span className="lookHint">
              <Rotate3D size={17} />
              {mode === "view" ? "Drag to look around" : "Drag to rotate"}
            </span>
            {canRecline && (
              <button
                className="recline"
                aria-pressed={reclined}
                onClick={() => recline(!reclined)}
              >
                <Sofa size={19} />
                {reclined ? "Sit upright" : "Recline"}
              </button>
            )}
          </div>
        </div>
        <div className="seatConsole">
          <div className="tierChoices">
            {bands.map((t) => (
              <button
                key={t.name}
                onClick={() => tier(t)}
                aria-pressed={t.name === target.band}
              >
                {t.name}
                <span>{money(t.price)}</span>
              </button>
            ))}
          </div>
          <div className="consoleBottom">
            <div className="indexPick">
              <label>
                Row {target.row}
                <ChevronDown />
                <select
                  aria-label="Preview row"
                  value={target.r}
                  onChange={(e) =>
                    pick(cinemaSeats[Number(e.target.value) * 16 + target.c])
                  }
                >
                  {Array.from(rows, (row, i) => (
                    <option key={row} value={i}>
                      Row {row} · {cinemaSeats[i * 16].band}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Seat {target.c + 1}
                <ChevronDown />
                <select
                  aria-label="Preview seat"
                  value={target.c}
                  onChange={(e) =>
                    pick(cinemaSeats[target.r * 16 + Number(e.target.value)])
                  }
                >
                  {cinemaSeats
                    .filter((s) => s.r === target.r)
                    .map((s) => (
                      <option key={s.id} value={s.c}>
                        {s.id}
                        {blocked.has(s.id) ? " · Unavailable" : ""}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {seats.length > 0 && (
              <div className="compare">
                <span>Selected</span>
                {seats.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => pick(s)}
                    aria-pressed={s.id === target.id}
                  >
                    {s.id}
                  </button>
                ))}
              </div>
            )}
            <button
              disabled={taken || full}
              className={"changeSeat " + (selected ? "remove" : "primary")}
              onClick={() => onSeat(target)}
            >
              {taken ? (
                "Unavailable"
              ) : full ? (
                "8 seats selected"
              ) : selected ? (
                <>
                  <X size={17} />
                  Remove {target.id}
                </>
              ) : (
                <>
                  <Plus size={17} />
                  Select {target.id}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
