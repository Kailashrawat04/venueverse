export const designs = [
  {
    id: "arena",
    name: "Arena",
    detail: "T-shaped runway",
    width: 39,
    prim: [255, 82, 186],
    sec: [154, 107, 255],
    footprint: "M218 105H422V158H334V208H357V231H283V208H306V158H218Z",
  },
  {
    id: "halo",
    name: "Halo",
    detail: "Circular thrust",
    width: 36,
    prim: [98, 233, 255],
    sec: [72, 117, 255],
    footprint: "M226 107H414V154H333V175A36 36 0 1 1 307 175V154H226Z",
  },
  {
    id: "festival",
    name: "Festival",
    detail: "Twin catwalks",
    width: 42,
    prim: [255, 172, 65],
    sec: [255, 65, 98],
    footprint:
      "M211 105H429V158H404L388 222H363L380 158H260L277 222H252L236 158H211Z",
  },
];
export const designById = (id) =>
  designs.find((d) => d.id === id) || designs[0];
export function concertPose(seat, mode, aspect) {
  const fov = (deg) =>
    (Math.atan(Math.tan((deg * Math.PI) / 360) / aspect) * 360) / Math.PI;
  if (mode === "model")
    return {
      x: 0,
      y: 5.65,
      z: -18.6,
      heading: 0.173,
      tilt: 0.31,
      distance: 55.5,
      angle: Math.max(35, fov(51)),
    };
  if (mode === "map")
    return {
      x: 0,
      y: 6.45,
      z: 6.7,
      heading: 0,
      tilt: 1.01,
      distance: 142,
      angle: Math.max(45, fov(58)),
    };
  const { x, z } = seat,
    y = seat.y + 1.28;
  return {
    x,
    y,
    z,
    heading: Math.atan2(x, z + 22),
    tilt: Math.atan2(y - 6.65, Math.hypot(z + 22, x)),
    distance: 0,
    angle: Math.max(33, fov(68)),
  };
}

export function led(design, image, relay = false) {
  const canvas = document.createElement("canvas");
  const circle = design.id === "halo" && !relay;
  const w = (canvas.width = relay ? 420 : circle ? 1024 : 1700),
    h = (canvas.height = 900);
  const c = canvas.getContext("2d"),
    { prim, sec } = design;
  const color = (rgb, a = 1) => "rgba(" + rgb.join(",") + "," + a + ")";
  c.fillStyle = "#10091a";
  c.fillRect(0, 0, w, h);
  if (relay || design.id === "arena") {
    const k = Math.max(w / image.width, h / image.height);
    c.drawImage(
      image,
      (relay ? 0.47 : 0.67) * w - image.width * k * 0.741,
      0,
      image.width * k,
      image.height * k,
    );
    if (design.id !== "arena") {
      c.globalCompositeOperation = "color";
      c.fillStyle = color(prim, 0.84);
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "source-over";
    }
  } else {
    const g = c.createRadialGradient(
      w * 0.5,
      h * 0.48,
      0,
      w * 0.5,
      h * 0.5,
      w * 0.58,
    );
    for (const [v, col] of [
      [0, "#0e091e"],
      [0.22, "#180923"],
      [0.49, color(sec)],
      [0.7, color(prim)],
      [1, "#130a1a"],
    ])
      g.addColorStop(v, col);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.lineWidth = 2;
    for (let j = 0; j < 65; j++) {
      c.beginPath();
      c.strokeStyle = color(j % 6 === 0 ? [255, 255, 255] : prim, 0.62);
      if (circle)
        c.ellipse(
          w / 2,
          h / 2,
          140 + j * 7,
          190 + j * 4,
          j * 0.066,
          0,
          Math.PI * 2,
        );
      else
        for (let x = 0; x <= w; x += 5)
          c.lineTo(
            x,
            Math.abs(x - w * 0.5) * (0.28 + j * 0.009) +
              Math.sin(x * 0.009 + j * 0.16) * 132 +
              j * 8.2 -
              156,
          );
      c.stroke();
    }
    let seed = 320;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4500; i++) {
      const x = rnd() * w,
        y = rnd() * h;
      c.fillStyle = "rgba(255,255,255," + rnd() + ")";
      c.fillRect(x, y, 2, 2);
    }
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.shadowBlur = 28;
    c.shadowColor = "#06020b";
    c.font = "bold " + Math.round(w * 0.111) + "px sans-serif";
    c.fillText("S O L A R A", w / 2, h * 0.55, w * 0.77);
    c.font = "bold " + Math.round(w * 0.022) + "px sans-serif";
    c.fillText("A F T E R G L O W", w / 2, h * 0.64);
    c.shadowBlur = 0;
  }
  c.fillStyle = "#08031428";
  for (let j = 0; j < h; j += 4) c.fillRect(0, j, w, 1);
  return canvas;
}
