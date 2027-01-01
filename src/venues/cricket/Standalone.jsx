import React, { useState, useMemo, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { StadiumTour } from "./Tour.jsx";
import { profiles } from "../halls/profiles.js";
import { allSeats, unavailable } from "../../data/layout.js";
import "../../styles.css";
const query = new URLSearchParams(location.search);
function App() {
  const [kind, change] = useState(
    query.has("stadium")
      ? "cricket"
      : query.has("concert")
        ? "concert"
        : "cinema",
  );
  const [city, go] = useState(
    ["Mumbai", "Delhi", "Ahmedabad"].find((name) =>
      [
        query.get("stadium"),
        query.get("concert"),
        query.get("cinema"),
      ].includes(name),
    ) || "Mumbai",
  );
  const [stage, setStage] = useState("arena");
  const ground = profiles[kind][city];
  const layout = useMemo(() => allSeats(kind), [kind]);
  const [chosen, choose] = useState([]),
    [seconds, count] = useState(0);
  const blocked = useMemo(
    () =>
      new Set(
        layout.filter((s) => unavailable(ground.city, s)).map((s) => s.id),
      ),
    [ground],
  );
  const holding = seconds > 0;
  useEffect(() => {
    if (!holding) return;
    const until = Date.now() + 300000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      count(left);
      if (!left) choose([]);
    }, 500);
    return () => clearInterval(timer);
  }, [holding]);
  return (
    <main className="offApp">
      <div className="offBar">
        <strong>
          <svg viewBox="0 0 42 32" width="33" height="29">
            <path fill="#b087ff" d="M0 1h10l10 17 10-17h11L21 32z" />
            <path fill="#6b49bb" d="M12 1h10l4 6-6 10z" />
          </svg>
          VenueVerse
        </strong>
        <span>Seat explorer</span>
        <div role="group" className="vvMode" aria-label="Venue type">
          {[
            ["cinema", "Cinema"],
            ["concert", "Concerts"],
            ["cricket", "Cricket"],
          ].map(([id, text]) => (
            <button
              key={id}
              aria-pressed={id === kind}
              disabled={holding}
              onClick={() => {
                if (id !== kind) {
                  change(id);
                  choose([]);
                }
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <small>Offline demo</small>
      </div>
      {holding && (
        <div className="holdInfo" role="status">
          Demo seats held · {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, "0")} · On this device only
        </div>
      )}
      <StadiumTour
        key={kind + ground.city + (kind === "concert" ? stage : "")}
        stage={stage}
        setStage={setStage}
        ground={ground}
        layout={layout}
        chosen={chosen}
        blocked={blocked}
        busy={false}
        standalone
        holding={holding}
        chooseCity={(name) => {
          choose([]);
          go(name);
        }}
        onSeat={(s) => {
          if (holding || blocked.has(s.id)) return;
          choose((items) =>
            items.includes(s.id)
              ? items.filter((id) => id !== s.id)
              : [...items, s.id].slice(0, 8),
          );
        }}
        review={() => {
          if (holding) choose([]);
          count(holding ? 0 : 300);
        }}
      />
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
