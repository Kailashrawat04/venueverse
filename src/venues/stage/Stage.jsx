import React, { useState, useEffect, useRef } from "react";
import {
  Box,
  Download,
  Eye,
  Maximize,
  Minimize,
  Rotate3D,
  X,
  Grid2X2,
  Lightbulb,
  LoaderCircle,
} from "lucide-react";
import { money } from "../../data/catalog.js";
import {
  CinemaCanvas,
  CameraTools,
  filmImage,
} from "../cinema/CinemaScene.jsx";
import { designs, designById } from "./designs.js";
import "./stage.css";
export function StageChoices({ stage, setStage }) {
  const [saving, save] = useState(false),
    [failed, fail] = useState(false);
  async function download() {
    fail(false);
    save(true);
    try {
      const { downloadModel } = await import("./export.js");
      await downloadModel(stage, filmImage("concert"));
    } catch (e) {
      fail(true);
      console.error(e);
    } finally {
      save(false);
    }
  }
  return (
    <>
      <div className="stageChoices" role="group" aria-label="Stage design">
        {designs.map((d) => (
          <button
            key={d.id}
            title={d.detail}
            onClick={() => setStage(d.id)}
            aria-pressed={stage === d.id}
          >
            <svg width={30} height={22} viewBox="180 80 280 182" aria-hidden>
              <path fill={"rgb(" + d.prim.join(",") + ")"} d={d.footprint} />
            </svg>
            {d.name}
          </button>
        ))}
        <button
          className="stageExport"
          disabled={saving}
          aria-label={
            "Download " + designById(stage).name + " stage model as GLB"
          }
          onClick={download}
          title="Download 3D model (.glb)"
        >
          {saving ? <LoaderCircle size={17} /> : <Download size={17} />}
          <span>GLB</span>
        </button>
      </div>
      {failed && (
        <p role="alert">
          The model couldn’t be exported. Please retry after the stage loads.
        </p>
      )}
    </>
  );
}
export function StageViewer({
  stage,
  mode,
  active,
  blocked,
  chosen,
  go,
  setFocus,
  choose,
  expand,
}) {
  const controls = useRef(),
    [hover, point] = useState(null),
    [beams, setBeams] = useState(true);
  const map = mode === "map",
    model = mode === "model";
  const design = designById(stage);
  useEffect(() => {
    if (!setFocus || !map) return;
    setFocus(hover?.seats[29] || null);
    return () => setFocus(null);
  }, [hover, map, setFocus]);
  return (
    <div
      className={
        "tour stageScene " + (model ? "rigMode" : map ? "mapMode" : "liveMode")
      }
      style={{ "--wash": design.sec.join(",") }}
    >
      <CinemaCanvas
        eventId="concert"
        seat={active}
        onSeat={go}
        {...{ controls, mode, chosen, blocked, stage, point, beams }}
      />
      <CameraTools controls={controls} />
      {!map && (
        <div className="stageExtras">
          <button
            title={beams ? "Turn off beams" : "Turn on beams"}
            aria-label={beams ? "Turn off beams" : "Turn on beams"}
            aria-pressed={beams}
            onClick={() => setBeams(!beams)}
          >
            <Lightbulb size={17} />
          </button>
          {expand && (
            <button
              aria-label="Expand stage"
              title="Expand stage"
              onClick={expand}
            >
              <Maximize size={17} />
            </button>
          )}
        </div>
      )}
      <div className="mapControls">
        <span>
          <Rotate3D size={17} />
          {map
            ? hover
              ? "Block " + hover.number + " · " + money(hover.price)
              : "Drag to orbit · Choose a block"
            : model
              ? "Drag to rotate"
              : "Drag to look around"}
        </span>
        {choose && model ? (
          <button onClick={choose}>
            <Grid2X2 size={16} />
            Choose block
          </button>
        ) : null}
      </div>
    </div>
  );
}
export function ConcertTour({
  seat,
  seats,
  stage,
  setStage,
  close,
  initialMode,
}) {
  const [target, pick] = useState(seat),
    [mode, switchMode] = useState(initialMode),
    [expanded, enlarge] = useState(false);
  const el = useRef();
  useEffect(() => {
    const dialog = el.current;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  const list = seats.includes(seat) ? seats : [seat, ...seats];
  const design = designById(stage);
  return (
    <dialog
      ref={el}
      aria-label="Concert tour"
      className={"experience concertTour" + (expanded ? " expanded" : "")}
      onCancel={(e) => {
        e.preventDefault();
        if (expanded) enlarge(false);
        else close();
      }}
      onClick={(e) => {
        if (e.target === el.current) close();
      }}
    >
      <div className="tourInside">
        <div className="tourHeader">
          <div className="tourLocation" aria-live="polite">
            <strong>
              {mode === "model" ? design.name + " stage" : target.id}
            </strong>
            <span>{mode === "model" ? design.detail : target.band}</span>
          </div>
          <div className="switch modeTabs">
            <button
              aria-pressed={mode === "view"}
              onClick={() => switchMode("view")}
            >
              <Eye size={17} />
              Seat view
            </button>
            <button
              aria-pressed={mode === "model"}
              onClick={() => switchMode("model")}
            >
              <Box size={17} />
              Stage model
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
        <StageViewer key={mode} stage={stage} mode={mode} active={target} />
        <div className="seatConsole">
          <StageChoices {...{ stage, setStage }} />
          {list.length > 1 && (
            <div className="compare">
              <span>Compare seats</span>
              {list.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    pick(s);
                    switchMode("view");
                  }}
                  aria-pressed={mode === "view" && target.id === s.id}
                >
                  {s.id}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
