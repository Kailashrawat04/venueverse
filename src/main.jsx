import React from "react";
import { preload } from "react-dom";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import App from "./App.jsx";
import "./styles.css";
if (!new URLSearchParams(location.search).has("stadium"))
  preload("/art/orbit.webp", { as: "image" });
createRoot(document.getElementById("root")).render(<App />);
