import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  Move3d,
  Grid2X2,
  RotateCcw,
  ArrowLeft,
  Plus,
  Minus,
  Maximize,
  Minimize,
  Check,
  MapPin,
  Download,
  Info,
  Eye,
  ChevronRight,
  X,
} from "lucide-react";
import { sections } from "../../data/layout.js";
import { money } from "../../data/catalog.js";
import { STEP } from "./grounds.js";
import {
  profiles,
  venueSeat,
  concertTitle,
  focalPoint,
} from "../halls/profiles.js";
import { designs } from "../stage/designs.js";
import "../halls/halls.css";
import "./tour.css";
function CinemaGrid({
  places,
  blocked,
  chosen,
  holding,
  pick,
  light,
  large = false,
}) {
  return (
    <div className={"vvCinemaGrid" + (large ? " vvLarge" : " matrix")}>
      <div className="vvScreen">SCREEN</div>
      {Array.from("ABCDEFGHI", (row) => (
        <div className="vvCRow" key={row}>
          <span>{row}</span>
          {places
            .filter((s) => s.row === row)
            .map((s) => (
              <button
                key={s.id}
                disabled={blocked.has(s.id) || holding}
                aria-label={s.id + ", " + s.stand + ", " + money(s.price)}
                aria-pressed={chosen.includes(s.id)}
                title={s.id + " · " + s.stand + " · " + money(s.price)}
                onPointerEnter={() => light(s.id)}
                onPointerLeave={() => light("")}
                onFocus={() => light(s.id)}
                onBlur={() => light("")}
                onClick={() => pick(s)}
              >
                {s.c + 1}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
function MapView({ ground: g, blocks, pick, state, highlight, light }) {
  const point = (a, r) => [Math.sin(a) * r, Math.cos(a) * r * g.depth];
  const sector = (b) => {
    const a = b.b * STEP - STEP * 0.48,
      d = b.b * STEP + STEP * 0.48;
    const inner = b.t ? 111 : 75,
      outer = b.t ? 144 : 109;
    return [
      ...Array.from({ length: 8 }, (_, i) =>
        point(a + ((d - a) * i) / 7, inner),
      ),
      ...Array.from({ length: 8 }, (_, i) =>
        point(d - ((d - a) * i) / 7, outer),
      ),
    ]
      .map((p) => p.join(","))
      .join(" ");
  };
  return (
    <div className="cMap">
      <svg viewBox="-156 -160 312 320" aria-label="Demo section plan">
        {g.kind === "concert" ? (
          <>
            <path
              d="M-72 -52H72V-20H10V32H23V44H-23V32H-10V-20H-72Z"
              fill="#785fc8"
            />
            <text y="-32" textAnchor="middle" fill="white" fontSize="10">
              STAGE
            </text>
          </>
        ) : (
          <>
            <ellipse rx="72" ry={72 * g.depth} fill="#245648" />
            <ellipse
              rx="66"
              ry={66 * g.depth}
              fill="none"
              stroke="#99ce97"
              strokeWidth=".6"
            />
            <circle
              r="32"
              fill="none"
              strokeDasharray="2 3"
              stroke="#99ce97"
              strokeWidth=".65"
            />
            <rect x="-5" y="-16" width="10" height="32" fill="#baa976" />
          </>
        )}
        {blocks.map((b) => {
          const [x, y] = point(b.b * STEP, b.t ? 127 : 92);
          return (
            <g
              key={b.number}
              className={
                highlight === b.number || state?.number === b.number
                  ? "focus"
                  : ""
              }
              role="button"
              tabIndex="0"
              aria-label={
                "Block " + b.number + ", " + b.title + ", " + money(b.price)
              }
              onFocus={() => light(b.number)}
              onBlur={() => light("")}
              onPointerEnter={() => light(b.number)}
              onPointerLeave={() => light("")}
              onClick={() => pick(b)}
              onKeyDown={(e) => {
                if (["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  pick(b);
                }
              }}
            >
              <polygon
                points={sector(b)}
                fill={b.free ? (b.t ? "#443667" : "#36637e") : "#242532"}
              />
              <text
                x={x}
                y={y + 3}
                textAnchor="middle"
                fontSize="9"
                fontWeight="bold"
                fill="#f3f6ff"
              >
                {b.number}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
function Controls({ command, wide, expand }) {
  return (
    <div className="cButtons">
      {[
        ["in", "Zoom in", Plus],
        ["out", "Zoom out", Minus],
        ["reset", "Reset view", RotateCcw],
        [
          "wide",
          wide ? "Exit expanded view" : "Expand view",
          wide ? Minimize : Maximize,
        ],
      ].map(([k, title, Icon]) => (
        <button
          type="button"
          key={k}
          aria-label={title}
          title={title}
          onClick={() => (k === "wide" ? expand(!wide) : command(k))}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
export function StadiumTour({
  ground: g,
  layout,
  blocked,
  chosen,
  onSeat,
  review,
  busy,
  chooseCity,
  standalone = false,
  holding = false,
  stage = "arena",
  setStage,
  studio,
  title = "Beyond Orbit",
}) {
  const kind = g.kind || "cricket",
    cinema = kind === "cinema",
    concert = kind === "concert";
  const [mode, setMode] = useState("bowl"),
    [blockId, setBlock] = useState(""),
    [focus, setFocus] = useState("");
  const [tip, tooltip] = useState(null),
    [highlight, light] = useState(""),
    [wide, expand] = useState(false),
    [info, details] = useState(false),
    [plan, mapMode] = useState(false);
  const [error, fail] = useState(false),
    [ready, setReady] = useState(false),
    [saving, save] = useState(false),
    [exportError, warn] = useState(false);
  const canvas = useRef(null),
    engine = useRef(null),
    ops = useRef(null),
    area = useRef(null);
  const places = useMemo(() => layout.map((s) => venueSeat(g, s)), [g, layout]);
  const byID = useMemo(() => new Map(places.map((s) => [s.id, s])), [places]);
  const blocks = useMemo(
    () =>
      (cinema ? [] : sections(kind)).map((k) => {
        const seats = k.seats.map((s) => byID.get(s.id));
        return {
          ...k,
          seats,
          price: seats[0].price,
          free: seats.filter((s) => !blocked.has(s.id)).length,
          title: concert ? concertTitle(g, k.b, k.t) : g.stands[k.b],
        };
      }),
    [g, byID, blocked],
  );
  const block = blocks.find((b) => b.number === blockId),
    place = byID.get(focus),
    preview =
      blocks.find((b) => b.number === (tip?.item?.number || highlight)) ||
      block;
  const selected = chosen.map((id) => byID.get(id)).filter(Boolean);
  const sum = selected.reduce((n, s) => n + s.price, 0);
  const isMap = plan || error;
  function pick(item) {
    if (!item || busy || holding) return;
    light("");
    tooltip(null);
    details(false);
    if (item.number) {
      setBlock(item.number);
      setFocus("");
      setMode("block");
      mapMode(false);
    } else {
      if (blocked.has(item.id)) return;
      setBlock(item.block);
      setFocus(item.id);
      setMode("eye");
      mapMode(false);
      if (!chosen.includes(item.id) && chosen.length < 8) onSeat(item);
    }
  }
  function back() {
    tooltip(null);
    light("");
    details(false);
    if (mode === "eye" && !cinema) {
      setMode("block");
      setFocus("");
    } else {
      setFocus("");
      setMode("bowl");
      setBlock("");
      setFocus("");
    }
  }
  function command(key) {
    engine.current?.command(key);
  }
  ops.current = { pick, back };
  useEffect(() => {
    let live = true;
    import("./renderer.js")
      .then(({ launch }) => {
        if (!live) return;
        const instance = launch(
          canvas.current,
          g,
          places,
          {
            hover: tooltip,
            pick: (item) => ops.current.pick(item),
            lost: () => fail(true),
          },
          stage,
          title,
        );
        engine.current = instance;
        setReady(true);
      })
      .catch((e) => {
        if (live) {
          console.warn("3D preview unavailable", e.message);
          fail(true);
        }
      });
    return () => {
      live = false;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [g]);
  useEffect(() => {
    if (ready)
      engine.current?.update({
        mode,
        block,
        place,
        blocked,
        chosen,
        blocks,
        highlight,
      });
  }, [ready, mode, block, place, blocked, chosen, blocks, highlight]);
  useEffect(() => {
    if (!wide) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const exit = (e) => {
      if (e.key === "Escape") expand(false);
    };
    document.addEventListener("keydown", exit);
    return () => {
      document.removeEventListener("keydown", exit);
      document.body.style.overflow = prev;
    };
  }, [wide]);
  async function exportFile() {
    save(true);
    warn(false);
    try {
      await engine.current.exportModel();
    } catch (e) {
      warn(true);
      console.warn("GLB export failed", e.message);
    } finally {
      save(false);
    }
  }
  const current = byID.get(tip?.item?.id || highlight) || place;
  const status =
    mode === "bowl"
      ? cinema
        ? "Auditorium"
        : concert
          ? "Concert overview"
          : "Stadium overview"
      : mode === "block"
        ? "Block " + block.number
        : place.id + " · Seat view";
  return (
    <div
      ref={area}
      className={"cTour" + (wide ? " expanded" : "")}
      style={{ "--venue": g.accent }}
    >
      <div className="cTabs" role="group" aria-label={kind + " venues"}>
        {Object.values(profiles[kind]).map((v) => (
          <button
            key={v.city}
            disabled={busy || holding || saving}
            aria-pressed={g === v}
            onClick={() => {
              if (g !== v) chooseCity(v.city);
            }}
          >
            <MapPin size={15} />
            <span>{v.city}</span>
            <small>{v.name}</small>
          </button>
        ))}
      </div>
      {concert && (
        <div className="vvRig" role="group" aria-label="Concert stage">
          <span>Stage</span>
          {designs.map((d) => (
            <button
              key={d.id}
              disabled={holding || busy || saving}
              aria-pressed={stage === d.id}
              onClick={() => setStage(d.id)}
            >
              {d.name}
            </button>
          ))}
          <small>{designs.find((d) => d.id === stage)?.detail}</small>
          {studio && (
            <button className="vvStudio" onClick={studio}>
              Stage studio
            </button>
          )}
        </div>
      )}
      <div className="cMain">
        <section className="cStage" aria-label={"3D " + kind + " venue"}>
          <canvas
            aria-label={g.name + " interactive 3D venue"}
            ref={canvas}
            tabIndex="0"
            className="cWorld"
            onKeyDown={(e) => {
              const op = {
                ArrowRight: "right",
                ArrowLeft: "left",
                ArrowUp: "up",
                ArrowDown: "down",
                "+": "in",
                "-": "out",
                0: "reset",
              }[e.key];
              if (op) {
                e.preventDefault();
                command(op);
              }
            }}
          />
          {isMap && cinema ? (
            <div className="cMap vvFullGrid">
              <CinemaGrid
                {...{ places, blocked, chosen, holding, pick, light }}
                large
              />
            </div>
          ) : isMap ? (
            <MapView
              {...{ ground: g, blocks, pick, state: block, highlight, light }}
            />
          ) : !ready ? (
            <div className="worldLoading" role="status">
              Building {g.short}…
            </div>
          ) : null}
          <div className="cOver">
            {mode !== "bowl" && !isMap && (
              <button
                className="cBack"
                aria-label={
                  mode === "eye"
                    ? "Back to seats"
                    : concert
                      ? "Back to venue"
                      : "Back to stadium"
                }
                onClick={back}
              >
                <ArrowLeft size={17} />
              </button>
            )}
            <div>
              <small>
                {g.city.toUpperCase()} ·{" "}
                {isMap ? (cinema ? "SEATS" : "SECTIONS") : status.toUpperCase()}
              </small>
              <h2>{g.name}</h2>
            </div>
          </div>
          <div className="cSwitch">
            <button
              disabled={error}
              aria-pressed={!isMap}
              onClick={() => mapMode(false)}
            >
              <Move3d size={15} />
              3D
            </button>
            <button
              aria-pressed={isMap}
              onClick={() => {
                mapMode(true);
                tooltip(null);
              }}
            >
              <Grid2X2 size={14} />
              Map
            </button>
          </div>
          {!isMap && ready && <Controls {...{ wide, expand, command }} />}
          {wide && isMap && (
            <button className="cExit" onClick={() => expand(false)}>
              Exit expanded view
            </button>
          )}
          {tip && !isMap && (
            <div
              role="tooltip"
              style={{ left: tip.x, top: tip.y }}
              className="cTip"
            >
              <strong>
                {tip.item.number
                  ? "Block " + tip.item.number + " · " + tip.item.title
                  : tip.item.id}
              </strong>
              <span>
                {blocked.has(tip.item.id)
                  ? "Unavailable"
                  : money(tip.item.price)}
                {tip.item.number ? " · " + tip.item.free + " open" : ""}
              </span>
            </div>
          )}
          <div className="cHelp">
            {error
              ? "WebGL unavailable · Use the section map"
              : isMap
                ? cinema
                  ? "Choose a seat"
                  : "Choose a numbered block"
                : mode === "bowl"
                  ? cinema
                    ? "Select a chair · Drag to orbit"
                    : concert
                      ? "Drag to orbit · Select a block"
                      : "Drag to orbit · Select a stand"
                  : mode === "block"
                    ? "Choose a mint seat to see the view"
                    : "Drag to look around · Use + to zoom"}
          </div>
        </section>
        <aside className="cControl">
          <div className="cMeta">
            <div>
              <small>
                {mode === "bowl"
                  ? cinema
                    ? "01  /  AUDITORIUM"
                    : "01  /  STAND"
                  : mode === "block"
                    ? "02  /  SEATS"
                    : "03  /  VIEW"}
              </small>
              <h2>
                {mode === "bowl"
                  ? cinema
                    ? "Choose a seat"
                    : "Select a block"
                  : mode === "block"
                    ? "Choose a seat"
                    : place.id}
              </h2>
            </div>
            {mode === "bowl" ? (
              <button
                className="cIcon"
                aria-label="About this model"
                onClick={() => details(!info)}
              >
                <Info size={18} />
              </button>
            ) : (
              <button className="cText" onClick={back}>
                <ArrowLeft size={14} />
                {mode === "block" ? "Blocks" : "Seats"}
              </button>
            )}
          </div>
          {cinema ? (
            <div className="vvCinemaPanel">
              <div className="vvRowInfo">
                {current ? (
                  <>
                    {current.id} · {current.stand} · {money(current.price)} ·{" "}
                    {Math.hypot(current.x, current.z).toFixed(1)} m to screen
                  </>
                ) : (
                  "Pick a seat to see its view and price."
                )}
              </div>
              <CinemaGrid
                {...{ places, blocked, chosen, holding, pick, light }}
              />
              <p className="cLegend">
                <i />
                Open <i />
                Selected <i />
                Unavailable
              </p>
              {place ? (
                <button
                  className="cToggle"
                  disabled={
                    holding ||
                    busy ||
                    blocked.has(place.id) ||
                    (!chosen.includes(place.id) && chosen.length >= 8)
                  }
                  onClick={() => onSeat(place)}
                >
                  {blocked.has(place.id)
                    ? "Unavailable"
                    : chosen.includes(place.id)
                      ? "Selected · Remove"
                      : chosen.length >= 8
                        ? "8 seats selected"
                        : "Add this seat"}
                </button>
              ) : (
                <div className="vvPrice">
                  {[0, 48, 112].map((i) => (
                    <span key={i}>
                      {places[i].band} {money(places[i].price)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : mode === "bowl" ? (
            <>
              <div className="cHint">
                {preview ? (
                  <>
                    {preview.title} · {preview.free} free ·{" "}
                    {money(preview.price)}
                  </>
                ) : (
                  "Point to a section for its price and availability."
                )}
              </div>
              {["Lower", "Upper"].map((label, t) => (
                <div className="cLevels" key={label}>
                  <div>
                    {label} tier{" "}
                    <span>
                      From{" "}
                      {money(
                        Math.min(
                          ...blocks
                            .filter((b) => b.t === t)
                            .map((b) => b.price),
                        ),
                      )}
                    </span>
                  </div>
                  <div className="cNumbers">
                    {blocks
                      .filter((b) => b.t === t)
                      .map((b) => (
                        <button
                          key={b.number}
                          className={preview?.number === b.number ? "on" : ""}
                          disabled={!b.free || holding}
                          aria-label={
                            "Section " +
                            b.number +
                            " " +
                            b.title +
                            " " +
                            money(b.price)
                          }
                          onPointerEnter={() => light(b.number)}
                          onPointerLeave={() => light("")}
                          onFocus={() => light(b.number)}
                          onBlur={() => light("")}
                          onClick={() => pick(b)}
                        >
                          {b.number}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </>
          ) : mode === "block" ? (
            <>
              <p className="cHint">
                {block.number} · {block.title} · {money(block.price)}
              </p>
              <div className="cMatrix">
                {Array.from("FEDCBA", (row) => (
                  <div key={row}>
                    <span>{row}</span>
                    {block.seats
                      .filter((s) => s.row === row)
                      .map((s) => (
                        <button
                          key={s.id}
                          disabled={blocked.has(s.id) || holding}
                          aria-label={"View seat " + s.id}
                          aria-pressed={chosen.includes(s.id)}
                          onClick={() => pick(s)}
                        >
                          {s.c + 1}
                        </button>
                      ))}
                  </div>
                ))}
                <span>{concert ? "STAGE SIDE" : "FIELD SIDE"}</span>
              </div>
              <p className="cLegend">
                <i />
                Open <i />
                Selected <i />
                Unavailable
              </p>
            </>
          ) : (
            <>
              <p className="cHint">
                {place.stand}
                {!concert && <> · {place.t ? "Upper" : "Lower"} tier</>}
              </p>
              <div className="cStats">
                {[
                  ["Row", place.row],
                  ["Seat", place.c + 1],
                  [
                    concert ? "To stage" : "To pitch centre",
                    Math.round(
                      Math.hypot(place.x, place.z - focalPoint(g)[2]),
                    ) + " m",
                  ],
                  ["Eye height", (place.y + 1.22).toFixed(1) + " m"],
                  ["Ticket", money(place.price)],
                ].map(([k, value]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              {blocked.has(focus) ? (
                <p role="alert">That seat is unavailable. Choose another.</p>
              ) : (
                <button
                  className="cToggle"
                  disabled={
                    busy ||
                    holding ||
                    (!chosen.includes(focus) && chosen.length >= 8)
                  }
                  onClick={() => onSeat(place)}
                >
                  {chosen.includes(focus) ? (
                    <>
                      <Check size={16} />
                      Selected · Remove
                    </>
                  ) : chosen.length >= 8 ? (
                    "8 seats selected"
                  ) : (
                    "Add this seat"
                  )}
                </button>
              )}
            </>
          )}
          <div className="cFoot">
            {chosen.length > 0 && (
              <div className="cChosen">
                {selected.map((s) => (
                  <div key={s.id}>
                    <button disabled={holding} onClick={() => pick(s)}>
                      {s.id}
                    </button>
                    <button
                      disabled={busy || holding}
                      aria-label={"Remove " + s.id}
                      onClick={() => onSeat(s)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="cSum">
              <span>{chosen.length}/8 seats</span>
              <strong>{money(sum)}</strong>
            </div>
            <button
              className="primary"
              disabled={!chosen.length || busy}
              onClick={() => {
                expand(false);
                review();
              }}
            >
              {holding
                ? "Release demo hold"
                : busy
                  ? "Checking…"
                  : standalone
                    ? "Hold in demo"
                    : cinema
                      ? "Continue"
                      : "Hold seats"}
              <ChevronRight size={17} />
            </button>
          </div>
        </aside>
      </div>
      <div className="cNote">
        <span>
          <Eye size={15} />
          Approximate views · Sample seat IDs
        </span>
        <button onClick={() => details(!info)}>Model details</button>
        <button disabled={!ready || saving || error} onClick={exportFile}>
          <Download size={14} />
          {saving ? "Exporting…" : "Export GLB"}
        </button>
      </div>
      {exportError && (
        <p role="alert">
          Couldn’t export this model. Try a desktop WebGL browser.
        </p>
      )}
      {info && (
        <div className="cExplain">
          <button aria-label="Close details" onClick={() => details(false)}>
            <X size={17} />
          </button>
          <b>
            {g.name} · {g.area}
          </b>
          <p>{g.signature}</p>
          {g.kind ? (
            <p>
              {cinema
                ? "144 seats · Estimated screen " +
                  g.screen +
                  " × " +
                  g.screenH +
                  " m."
                : "1,584 seats · The stage and production are fictional."}{" "}
              These are independent studies. Row locations, sightlines,
              finishes, IDs and prices are illustrative. Verify your actual
              ticket with the venue.
            </p>
          ) : (
            <p>
              Modelled in metres with a 20.12 m pitch and estimated {g.square} m
              square and {g.straight} m straight boundaries. Stand dimensions,
              roof spans, row positions, skyline and lighting are
              approximations. The 2,304 selectable seats and prices are demo
              data. Check the official seat map before buying real tickets.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
