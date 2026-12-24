import React, {
  useRef,
  useMemo,
  useState,
  useLayoutEffect,
  Suspense,
  useEffect,
} from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useTexture } from "@react-three/drei";
import {
  Object3D,
  Color,
  DoubleSide,
  SRGBColorSpace,
  PerspectiveCamera,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RotateCcw, Plus, Minus } from "lucide-react";
import { allSeats, sections } from "../data/layout.js";
import { art, money } from "../data/catalog.js";

function Box({ at, size, color, glow = false, rot }) {
  return (
    <mesh position={at} rotation={rot}>
      <boxGeometry args={size} />
      {glow ? (
        <meshBasicMaterial color={color} />
      ) : (
        <meshStandardMaterial color={color} />
      )}
    </mesh>
  );
}
function Poster({ eventId, at, size }) {
  const tex = useTexture(art(eventId));
  tex.colorSpace = SRGBColorSpace;
  return (
    <mesh position={at}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} side={DoubleSide} />
    </mesh>
  );
}
function Stadium({ kind, eventId, go }) {
  const concert = kind === "concert";
  return (
    <>
      <group scale={[1.23, 1, 1]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[35, 100]} />
          <meshStandardMaterial color={concert ? "#292439" : "#32894e"} />
        </mesh>
        {[30, 17].map((r) => (
          <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
            <ringGeometry args={[r, r + 0.21, 100]} />
            <meshBasicMaterial color={concert ? "#73528e" : "#deebd8"} />
          </mesh>
        ))}
        {sections(kind).map((b) => (
          <group key={b.number} rotation={[0, b.a, 0]}>
            {Array.from({ length: 6 }, (_, i) => (
              <mesh
                key={i}
                position={[0, 1 + b.t * 8 + i * 0.86, 34 + 11 * b.t + i * 1.37]}
                onClick={(e) => {
                  if (e.delta < 4) {
                    e.stopPropagation();
                    go(b);
                  }
                }}
              >
                <boxGeometry
                  args={[(34 + 11 * b.t + i * 1.37) * 0.38, 1.92, 2]}
                />
                <meshStandardMaterial color={b.t ? "#36304b" : "#30273c"} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {concert ? (
        <>
          <Box at={[0, 1, -24]} size={[39, 2, 9]} color="#252232" />
          <Box at={[0, 1, -14]} size={[6, 2, 14]} color="#563489" />
          <Poster eventId={eventId} at={[0, 7, -23]} size={[23, 10]} />
          {[-1, 1].map((d) => (
            <Poster
              key={d}
              eventId={eventId}
              at={[15 * d, 6, -22]}
              size={[5, 10]}
            />
          ))}
          {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
            <mesh
              key={i}
              position={[5.4 * i, 13, -23]}
              rotation={[0, 0, -i * 0.16]}
            >
              <cylinderGeometry args={[1.7, 0.16, 24, 12]} />
              <meshBasicMaterial
                color={i % 2 ? "#ee69fa" : "#9670ff"}
                transparent
                opacity={0.29}
              />
            </mesh>
          ))}
        </>
      ) : (
        <>
          <Box at={[0, 0.03, 0]} size={[4, 0.065, 22]} color="#e8bb85" />
          {[-1, 1].map((d) => (
            <group key={d}>
              <Box at={[0, 0.1, 9 * d]} size={[4, 0.07, 0.13]} color="#fff" />
              {[-1, 0, 1].map((i) => (
                <Box
                  key={i}
                  at={[i * 0.27, 0.68, 9 * d]}
                  size={[0.1, 1.28, 0.1]}
                  color="#fafafa"
                />
              ))}
            </group>
          ))}
        </>
      )}
      {[1, 3, 5, 7].map((n) => (
        <group
          key={n}
          position={[
            Math.sin((n * Math.PI) / 4) * 68,
            0,
            Math.cos((n * Math.PI) / 4) * 55,
          ]}
          rotation={[0, (n * Math.PI) / 4, 0]}
        >
          <Box at={[0, 11, 0]} size={[0.45, 22, 0.45]} color="#999" />
          <Box at={[0, 22, 0]} size={[7, 2, 0.38]} color="#e6eaff" glow />
        </group>
      ))}
    </>
  );
}
function SeatMeshes({ seats, chosen, blocked, hover, hit, point }) {
  const refs = useRef([]);
  const shapes = useMemo(
    () => [
      [new RoundedBoxGeometry(0.86, 0.88, 0.23, 2, 0.1), 0.66, 0.35],
      [new RoundedBoxGeometry(0.86, 0.22, 0.82, 2, 0.09), 0.34, -0.04],
    ],
    [],
  );
  useLayoutEffect(() => {
    const obj = new Object3D(),
      color = new Color();
    shapes.forEach(([, dy, dz], idx) => {
      const mesh = refs.current[idx];
      seats.forEach((s, i) => {
        obj.rotation.y = s.angle;
        obj.position.set(
          s.x + dz * Math.sin(s.angle),
          s.y + dy,
          s.z + dz * Math.cos(s.angle),
        );
        obj.updateMatrix();
        mesh.setMatrixAt(i, obj.matrix);
        mesh.setColorAt(
          i,
          color.set(
            blocked.has(s.id)
              ? "#393440"
              : chosen.includes(s.id)
                ? "#a04aff"
                : hover?.id === s.id || (s.block && hover?.block === s.block)
                  ? "#c69aff"
                  : s.block
                    ? s.block[0] === "2"
                      ? "#6681cd"
                      : "#8c67d1"
                    : "#9997b2",
          ),
        );
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [seats, chosen, blocked, hover]);
  return shapes.map(([geom], idx) => (
    <instancedMesh
      key={idx}
      args={[geom, undefined, seats.length]}
      ref={(r) => (refs.current[idx] = r)}
      onPointerMove={(e) => {
        e.stopPropagation();
        point(seats[e.instanceId]);
      }}
      onPointerOut={() => point(null)}
      onClick={(e) => {
        if (e.delta < 4) {
          e.stopPropagation();
          hit(seats[e.instanceId]);
        }
      }}
    >
      <meshStandardMaterial roughness={0.72} />
    </instancedMesh>
  ));
}
const webgl = (() => {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
})();
function ProjectedMap({
  seats,
  kind,
  eventId,
  blocked,
  chosen,
  point,
  hit,
  zoom,
}) {
  const [turn, rotate] = useState(0),
    drag = useRef(null);
  const cam = new PerspectiveCamera(43, 1.48, 0.1, 350);
  const aim = 0,
    distance = 88;
  cam.position.set(
    (Math.sin(turn) * distance) / zoom,
    115 / zoom,
    aim + (distance * Math.cos(turn)) / zoom,
  );
  cam.lookAt(0, 3, aim);
  cam.updateMatrixWorld();
  const xy = (x, y, z) => {
    const p = new Vector3(x, y, z).project(cam);
    return [(1 + p.x) * 400, (1 - p.y) * 270, p.z];
  };
  const pts = seats
    .map((s) => [s, ...xy(s.x, s.y + 0.6, s.z)])
    .sort((a, b) => b[3] - a[3]);
  const polygon = (points) =>
    points
      .map((v) =>
        xy(...v)
          .slice(0, 2)
          .join(","),
      )
      .join(" ");
  const screen = [
    [-13, 13, -23],
    [13, 13, -23],
    [13, 2, -23],
    [-13, 2, -23],
  ];
  const [p1, p2, p3, p4] = screen.map((v) => xy(...v));
  return (
    <svg
      viewBox="0 0 800 540"
      width="100%"
      height="100%"
      style={{ touchAction: "none" }}
      onPointerDown={(e) => {
        drag.current = [e.clientX, turn];
      }}
      onPointerMove={(e) => {
        if (drag.current)
          rotate(drag.current[1] + (e.clientX - drag.current[0]) * 0.006);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
    >
      <defs>
        {["#958ba8", "#a468fa", "#443d51", "#7063b2"].map((color, i) => (
          <linearGradient
            id={"fabric" + i}
            key={i}
            x1="0"
            x2=".18"
            y1="0"
            y2="1"
          >
            <stop stopColor={color} />
            <stop offset=".8" stopColor={color} />
            <stop offset="1" stopColor="#1f182a" />
          </linearGradient>
        ))}
      </defs>
      <polygon
        points={polygon(
          Array.from({ length: 64 }, (_, i) => [
            42 * Math.sin((i * Math.PI) / 32),
            0,
            34 * Math.cos((i * Math.PI) / 32),
          ]),
        )}
        fill={kind === "cricket" ? "#277945" : "#372659"}
      />
      {kind === "cricket" ? (
        <polygon
          points={polygon([
            [-2, 0, -11],
            [2, 0, -11],
            [2, 0, 11],
            [-2, 0, 11],
          ])}
          fill="#d7b277"
        />
      ) : (
        <image
          width="1"
          height="1"
          preserveAspectRatio="none"
          href={art(eventId)}
          transform={
            "matrix(" +
            [
              p2[0] - p1[0],
              p2[1] - p1[1],
              p4[0] - p1[0],
              p4[1] - p1[1],
              p1[0],
              p1[1],
            ].join(" ") +
            ")"
          }
        />
      )}
      {pts.map(([s, x, y]) => {
        const size = 4.1 * zoom;
        const fabric = blocked.has(s.id)
          ? 2
          : chosen.includes(s.id)
            ? 1
            : s.block
              ? 3
              : 0;
        return (
          <g
            key={s.id}
            transform={
              "translate(" + x + " " + y + ") scale(" + size / 20 + ")"
            }
            style={{ cursor: "pointer" }}
            onMouseEnter={() => point(s)}
            onMouseLeave={() => point(null)}
            onClick={() => hit(s)}
          >
            <rect
              x="-9"
              y="-8"
              width="18"
              height="17"
              rx="4"
              fill={"url(#fabric" + fabric + ")"}
              stroke="#191122"
              strokeWidth="1"
            />
          </g>
        );
      })}
    </svg>
  );
}
export default function Explorer(props) {
  const { kind, go, blocked, chosen, onSeat, setFocus } = props;
  const [hover, point] = useState(null),
    [reset, restart] = useState(0),
    [zoom, scale] = useState(1);
  const controls = useRef();
  const seats = useMemo(() => allSeats(kind), [kind]);
  const hit = (s) => {
    if (s.block) go(sections(kind).find((b) => b.number === s.block));
    else if (!blocked.has(s.id)) onSeat(s);
  };
  useEffect(() => {
    setFocus(hover);
    return () => setFocus(null);
  }, [hover]);
  const shared = { ...props, seats, hit, hover, point };
  const tooltip = hover
    ? hover.block
      ? "Block " + hover.block + " · " + money(hover.price)
      : hover.id +
        " · " +
        (blocked.has(hover.id)
          ? "Unavailable"
          : hover.band + " · " + money(hover.price))
    : "Drag to orbit · Tap a block";
  return (
    <div className="tour" style={{ cursor: hover ? "pointer" : "grab" }}>
      {webgl ? (
        <Canvas
          key={reset}
          camera={{
            position: [0, 115, 88],
            fov: 43,
            near: 0.1,
            far: 350,
          }}
          dpr={[1, 1.6]}
          frameloop="demand"
        >
          <hemisphereLight
            intensity={1.91}
            color="#e9e2ff"
            groundColor="#725ea0"
          />
          <directionalLight position={[-4, 12, -8]} intensity={2.2} />
          <directionalLight position={[1, 8, 7]} intensity={0.81} />
          <Suspense fallback={null}>
            <Stadium {...props} />
            <SeatMeshes {...shared} />
          </Suspense>
          <OrbitControls
            ref={controls}
            makeDefault
            target={[0, 3, 0]}
            enablePan={false}
            minDistance={41}
            maxDistance={205}
            maxPolarAngle={1.47}
          />
        </Canvas>
      ) : (
        <ProjectedMap {...shared} key={reset} zoom={zoom} />
      )}
      <div className="help">{tooltip}</div>
      <div className="viewTools">
        {!webgl && (
          <>
            <button
              aria-label="Zoom out"
              onClick={() => scale(Math.max(0.65, zoom - 0.15))}
            >
              <Minus />
            </button>
            <button
              aria-label="Zoom in"
              onClick={() => scale(Math.min(1.8, zoom + 0.15))}
            >
              <Plus />
            </button>
          </>
        )}
        <button
          aria-label="Reset camera"
          onClick={() => {
            scale(1);
            restart(reset + 1);
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </div>
  );
}
