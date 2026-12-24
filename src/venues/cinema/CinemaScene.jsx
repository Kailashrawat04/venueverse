import React, { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw, Sun, Moon, Eye, Rotate3D } from "lucide-react";
import { art, money } from "../../data/catalog.js";
import { poseFor, clamp, flight, mix } from "./space.js";
import { cameraFor, createRenderer, makeScene, pickSeat } from "./render.js";
import "./cinema.css";

import { concertScene, pickBlock } from "../stage/arena.js";
import { concertPose, designById } from "../stage/designs.js";
import { paintBeams } from "../stage/beams.js";
const images = new Map();
export function filmImage(id) {
  if (!images.has(id)) {
    const image = new Image();
    image.src = art(id);
    images.set(id, image);
  }
  return images.get(id);
}

export function CinemaCanvas({
  seat,
  eventId,
  mode = "view",
  small = false,
  stage,
  beams = true,
  reclined = false,
  lit = true,
  chosen,
  blocked,
  point,
  onSeat,
  controls,
}) {
  const canvas = useRef(),
    overlay = useRef(),
    engine = useRef(),
    settings = useRef();
  settings.current = { seat, chosen, blocked, point, onSeat, reclined };
  const showLights = Boolean(stage && mode !== "map" && beams);
  const model = mode === "model",
    map = mode === "map";
  useEffect(() => {
    const el = canvas.current;
    const renderer = createRenderer(el, small);
    const image = filmImage(eventId),
      motion = matchMedia("(prefers-reduced-motion: reduce)");
    const pointers = new Map();
    let scene,
      frame = 0,
      pose,
      animation = null,
      hover = null,
      camera,
      grab = null,
      pinch = 0;
    let aspect = 1,
      extension = 0;
    const aim = () =>
      stage
        ? concertPose(settings.current.seat, mode, aspect)
        : poseFor(
            settings.current.seat,
            mode,
            aspect,
            settings.current.reclined ? 1 : 0,
          );
    let lightingFrame = 0,
      lastBeamUpdate = -100;
    const layer = overlay.current;
    function illuminate(time, force = false) {
      if (!layer || layer.hidden || !camera || !scene?.rig) return;
      if (force || time - lastBeamUpdate > 48) {
        const width = Math.min(960, el.clientWidth),
          height = Math.max(1, Math.round(width / aspect));
        if (layer.width !== width || layer.height !== height) {
          layer.width = width;
          layer.height = height;
        }
        paintBeams(
          layer,
          camera,
          scene.rig,
          small || motion.matches ? 0 : time * 0.001,
        );
        lastBeamUpdate = time;
      }
      if (!small && !motion.matches && !lightingFrame)
        lightingFrame = requestAnimationFrame((now) => {
          lightingFrame = 0;
          illuminate(now);
        });
    }
    function queue() {
      if (!frame && scene) frame = requestAnimationFrame(draw);
    }
    function draw(time) {
      frame = 0;
      if (!pose || !scene || !el.clientWidth || !el.clientHeight) return;
      if (animation) {
        const t = clamp((time - animation.start) / animation.duration, 0, 1);
        pose = flight(animation.from, animation.to, t, animation.lift);
        extension = mix(
          animation.amount,
          animation.target,
          t * t * (3 - 2 * t),
        );
        if (t >= 1) animation = null;
      }
      const moving = !!(animation || grab);
      const max = small
        ? moving
          ? 378
          : 690
        : moving
          ? model
            ? 800
            : 640
          : 1760;
      const scale = Math.min(
        max / el.clientWidth,
        small ? 1.8 : moving ? 1 : Math.max(1.5, devicePixelRatio),
      );
      const w = Math.round(el.clientWidth * scale),
        h = Math.round(el.clientHeight * scale);
      camera = cameraFor(pose, aspect);
      const { seat, chosen, blocked } = settings.current;
      const parts = scene(
        camera,
        seat,
        extension,
        chosen,
        blocked,
        hover,
        moving || small,
      );
      renderer.draw(parts, camera, w, h);
      if (layer) illuminate(time, true);
      if (animation) queue();
    }
    function glide(to, ms, lift = 0) {
      const target = settings.current.reclined ? 1 : 0;
      if (!pose || motion.matches || !ms) {
        pose = to;
        extension = target;
        animation = null;
      } else
        animation = {
          from: pose,
          to,
          duration: ms,
          start: performance.now(),
          lift,
          amount: extension,
          target,
        };
      queue();
    }
    function start() {
      if (!el.clientWidth || !el.clientHeight || !image.naturalWidth || scene)
        return;
      aspect = el.clientWidth / el.clientHeight;
      scene = stage ? concertScene(image, stage, mode) : makeScene(image, mode);
      const end = aim();
      extension = +settings.current.reclined;
      pose = small
        ? end
        : stage
          ? {
              ...end,
              heading: end.heading + (model ? -0.42 : map ? -0.16 : 0),
              angle: end.angle * (model ? 1.13 : 1.06),
            }
          : model
            ? { ...end, heading: 3.35, distance: 3.72 }
            : map
              ? { ...end, heading: -0.16, tilt: 0.92, distance: 34 }
              : {
                  x: 0,
                  y: 6.35,
                  z: 19.65,
                  heading: 0,
                  tilt: 0.16,
                  distance: 0,
                  angle: end.angle * 1.08,
                };
      glide(end, small ? 0 : model ? 720 : map ? 690 : 1150);
    }
    const size = new ResizeObserver(() => {
      if (!scene) {
        start();
        return;
      }
      if (!el.clientHeight || !el.clientWidth) return;
      const next = el.clientWidth / el.clientHeight;
      if (Math.abs(next - aspect) > 0.005) {
        const old = aim().angle;
        aspect = next;
        const ratio = aim().angle / old;
        pose = { ...pose, angle: pose.angle * ratio };
        if (animation) {
          animation.from = {
            ...animation.from,
            angle: animation.from.angle * ratio,
          };
          animation.to = { ...animation.to, angle: animation.to.angle * ratio };
        }
      }
      queue();
    });
    size.observe(el);
    if (image.complete) start();
    else image.addEventListener("load", start);
    const zoom = (factor) => {
      if (!pose) return;
      const value = aim().angle,
        base = animation?.to || pose;
      glide(
        {
          ...base,
          angle: clamp(
            base.angle * factor,
            value * (stage ? 0.3 : 0.47),
            Math.min(143, value * 1.33),
          ),
        },
        165,
      );
    };
    function focus() {
      if (!scene) return;
      const target = aim();
      if (map) {
        queue();
        return;
      }
      if (model) {
        glide(
          {
            ...target,
            heading: pose.heading,
            tilt: pose.tilt,
            angle: pose.angle,
          },
          650,
        );
        return;
      }
      const length = Math.hypot(
        target.x - pose.x,
        target.y - pose.y,
        target.z - pose.z,
      );
      glide(
        target,
        small ? 240 : Math.min(1280, 500 + length * 53),
        stage ? Math.min(16, length * 0.33) : Math.min(0.78, length * 0.068),
      );
    }
    function reset() {
      if (scene) glide(aim(), 470);
    }
    function key(e) {
      if (!pose) return;
      const delta = {
        ArrowLeft: [0.14, 0],
        ArrowRight: [-0.14, 0],
        ArrowUp: [0, -0.1],
        ArrowDown: [0, 0.1],
      }[e.key];
      if (delta) {
        const base = animation?.to || pose;
        e.preventDefault();
        glide(
          {
            ...base,
            heading: base.heading + delta[0],
            tilt: clamp(
              base.tilt + delta[1],
              map ? 0.38 : model ? -0.14 : -1.15,
              map ? 1.46 : 0.95,
            ),
          },
          170,
        );
      } else if (e.key === "+" || e.key === "=") zoom(0.83);
      else if (e.key === "-") zoom(1.2);
      else if (e.key === "Home") {
        e.preventDefault();
        reset();
      }
    }
    function pointAt(e) {
      if (!camera) return;
      const box = el.getBoundingClientRect();
      const found = (stage ? pickBlock : pickSeat)(
        camera,
        (2 * (e.clientX - box.left)) / box.width - 1,
        1 - (2 * (e.clientY - box.top)) / box.height,
      );
      if (found !== hover) {
        hover = found;
        settings.current.point?.(found);
        queue();
      }
      return found;
    }
    const pinchDistance = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    function down(e) {
      if (!pose || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        pinch = pinchDistance();
        if (grab) grab.dragged = true;
        return;
      }
      grab = { x: e.clientX, y: e.clientY, pose, dragged: false };
    }
    function move(e) {
      if (!grab) {
        if (map && e.pointerType === "mouse") pointAt(e);
        return;
      }
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const d = pinchDistance();
        if (d && pinch) zoom(pinch / d);
        pinch = d;
        return;
      }
      if (pinch) return;
      const x = e.clientX - grab.x,
        y = e.clientY - grab.y;
      if (Math.hypot(x, y) < 4 && !grab.dragged) return;
      grab.dragged = true;
      const turn = ((map || model ? -1 : 1) * 3.7) / el.clientWidth;
      const tilt = clamp(
        grab.pose.tilt - (y * (map || model ? -1 : 1) * 1.36) / el.clientHeight,
        model ? -0.14 : map ? 0.37 : -1.15,
        map ? 1.47 : model ? 1.05 : 1.03,
      );
      pose = { ...grab.pose, heading: grab.pose.heading + x * turn, tilt };
      extension = settings.current.reclined ? 1 : 0;
      animation = null;
      queue();
    }
    function up(e) {
      pointers.delete(e.pointerId);
      if (pointers.size) return;
      if (grab && !grab.dragged && map && e.type === "pointerup") {
        const picked = pointAt(e);
        if (picked && (stage || !settings.current.blocked.has(picked.id)))
          settings.current.onSeat?.(picked);
      }
      grab = null;
      pinch = 0;
      queue();
      if (map && e.pointerType !== "mouse") leave();
    }
    function leave() {
      if (map && !grab) {
        hover = null;
        settings.current.point?.(null);
        queue();
      }
    }
    const handlers = {
      pointerdown: down,
      pointermove: move,
      pointerup: up,
      pointercancel: up,
      pointerleave: leave,
      keydown: key,
    };
    if (!small)
      for (const [key, fn] of Object.entries(handlers))
        el.addEventListener(key, fn);
    engine.current = { zoom, focus, queue, reset };
    if (controls) controls.current = engine.current;
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (lightingFrame) cancelAnimationFrame(lightingFrame);
      size.disconnect();
      image.removeEventListener("load", start);
      for (const [key, fn] of Object.entries(handlers))
        el.removeEventListener(key, fn);
      renderer.dispose();
      engine.current = null;
      if (controls) controls.current = null;
    };
  }, [mode, eventId, small, stage]);
  const last = useRef({ id: seat.id, reclined, mode });
  useEffect(() => {
    if (
      last.current.mode === mode &&
      (last.current.id !== seat.id || last.current.reclined !== reclined)
    )
      engine.current?.focus();
    last.current = { id: seat.id, reclined, mode };
  }, [seat.id, reclined, mode]);
  useEffect(() => {
    if (map) engine.current?.queue();
  }, [chosen, blocked, map]);
  useEffect(() => {
    if (showLights) engine.current?.queue();
  }, [showLights]);
  return (
    <>
      {" "}
      <canvas
        ref={canvas}
        className={"cinemaCanvas " + (lit ? "" : "lightsOut")}
        aria-label={
          stage
            ? model
              ? designById(stage).name + " stage model"
              : map
                ? "Concert seating blocks"
                : "Stage view from " + seat.id
            : model
              ? seat.band + " seat model"
              : map
                ? "3D cinema seating"
                : "Screen view from " + seat.id
        }
        tabIndex={small ? undefined : 0}
      />
      {stage && !map && (
        <canvas
          aria-hidden
          ref={overlay}
          className="stageHaze"
          hidden={!showLights}
        />
      )}
    </>
  );
}
export function CameraTools({ controls, lit, toggle }) {
  return (
    <div className="cameraTools">
      {toggle && (
        <button
          aria-label={lit ? "Dim house lights" : "Raise house lights"}
          title={lit ? "Dim house lights" : "Raise house lights"}
          onClick={toggle}
        >
          {lit ? <Moon /> : <Sun />}
        </button>
      )}
      <button
        title="Zoom out"
        aria-label="Zoom out"
        onClick={() => controls.current?.zoom(1.21)}
      >
        <Minus />
      </button>
      <button
        title="Zoom in"
        aria-label="Zoom in"
        onClick={() => controls.current?.zoom(0.826)}
      >
        <Plus />
      </button>
      <button
        title="Reset camera"
        aria-label="Reset camera"
        onClick={() => controls.current?.reset()}
      >
        <RotateCcw />
      </button>
    </div>
  );
}
export function TheatreMap({
  eventId,
  blocked,
  chosen,
  onSeat,
  setFocus,
  active,
  open,
}) {
  const controls = useRef(),
    [hover, point] = useState(null);
  useEffect(() => {
    setFocus(hover);
    return () => setFocus(null);
  }, [hover]);
  return (
    <div className="tour cinemaMap">
      <CinemaCanvas
        seat={active}
        mode="map"
        {...{ eventId, blocked, chosen, onSeat, point, controls }}
      />
      <CameraTools controls={controls} />
      <div className="mapControls">
        <span>
          {hover ? (
            hover.id +
            " · " +
            (blocked.has(hover.id)
              ? "Unavailable"
              : hover.band + " · " + money(hover.price))
          ) : (
            <>
              <Rotate3D size={18} />
              Drag to orbit
            </>
          )}
        </span>
        <button onClick={open}>
          <Eye size={16} />
          View from {active.id}
        </button>
      </div>
    </div>
  );
}
