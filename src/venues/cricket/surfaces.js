import * as T from "three";
export function random(seed = 44) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function texture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function grass(g) {
  return texture(2048, 2048, (c, w, h) => {
    const rand = random(448);
    c.fillStyle = "#448547";
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(-0.24);
    for (let i = -17; i <= 17; i++) {
      c.fillStyle = i % 2 ? "#8dbf6140" : "#34734880";
      c.fillRect(i * 96, -1510, 96, 3020);
      c.fillStyle = "#335d3c27";
      c.fillRect(-1510, i * 96, 3020, 48);
    }
    c.restore();
    const gradient = c.createRadialGradient(
      w / 2,
      h / 2,
      150,
      w / 2,
      h / 2,
      980,
    );
    gradient.addColorStop(0, "#dfee8a20");
    gradient.addColorStop(0.72, "#52b63d09");
    gradient.addColorStop(1, "#04182784");
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(w / 180, h / 180);
    c.strokeStyle = "#fffce6";
    c.lineWidth = 0.11;
    c.beginPath();
    c.ellipse(0, 0, g.square, g.straight, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 10.06, 27.43, 0, Math.PI);
    c.arc(0, -10.06, 27.43, Math.PI, 2 * Math.PI);
    c.closePath();
    c.setLineDash([0.72, 1.72]);
    c.lineWidth = 0.185;
    c.stroke();
    c.setLineDash([]);
    for (let i = -3; i <= 3; i++) {
      c.fillStyle = [
        "#778449",
        "#929152",
        "#879254",
        "#d7b77b",
        "#8e9b58",
        "#919453",
        "#808a4f",
      ][i + 3];
      c.fillRect(i * 3.05 - 1.525, -12.8, 3.05, 25.6);
    }
    for (let i = 0; i < 6400; i++) {
      c.fillStyle = rand() > 0.45 ? "#74552924" : "#efe8ae30";
      c.fillRect(
        rand() * 3.05 - 1.52,
        rand() * 25.6 - 12.8,
        0.04 + rand() * 0.16,
        0.03 + rand() * 0.18,
      );
    }
    for (let s of [-1, 1]) {
      c.fillStyle = "#fffdf3";
      c.fillRect(-1.32, s * 10.06 - 0.045, 2.64, 0.09);
      c.fillRect(-2.27, s * 8.84 - 0.045, 4.54, 0.09);
      for (let x of [-1.32, 1.32])
        c.fillRect(x - 0.04, s * 8.84, 0.08, s * 3.5);
    }
    c.restore();
    const pixels = c.getImageData(0, 0, w, h);
    const p = pixels.data;
    for (let i = 0; i < p.length; i += 4) {
      const noise = (rand() - 0.5) * 19;
      p[i] += noise;
      p[i + 1] += noise;
      p[i + 2] += noise * 0.76;
    }
    c.putImageData(pixels, 0, 0);
  });
}
export function sky() {
  return texture(1024, 512, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    for (const [p, color] of [
      [0, "#060a20"],
      [0.29, "#142547"],
      [0.4, "#29466f"],
      [0.48, "#85637c"],
      [0.507, "#e59976"],
      [0.56, "#383650"],
      [1, "#171c31"],
    ])
      grad.addColorStop(p, color);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    const rand = random();
    for (let n = 0; n < 580; n++) {
      c.fillStyle = "rgba(210,232,255," + rand() * 0.57 + ")";
      c.fillRect(rand() * w, rand() * 205, 0.9, 0.9);
    }
  });
}
export function sign(
  text,
  color = "#16254c",
  ink = "#f1f6ff",
  w = 1024,
  h = 96,
) {
  return texture(w, h, (c, w, h) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font =
      "800 " +
      Math.min(Math.floor(h * 0.66), Math.floor((w * 1.4) / text.length)) +
      "px Arial, sans-serif";
    c.fillText(text, w / 2, h * 0.54, w * 0.88);
    c.fillStyle = "#ffffff2c";
    c.fillRect(0, 0, w, h * 0.055);
  });
}
export function glow() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let [n, col] of [
      [0, "#f0fbffff"],
      [0.13, "#aee3ff94"],
      [0.31, "#8ccfff45"],
      [0.64, "#83c5ff13"],
      [1, "#99caff00"],
    ])
      g.addColorStop(n, col);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
export function facade(seed) {
  return texture(128, 256, (c, w, h) => {
    let r = random(seed);
    c.fillStyle = "#162038";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 12; x++) {
        c.fillStyle =
          r() > 0.72 ? (r() > 0.66 ? "#f5bc75" : "#8babc9") : "#263348";
        c.fillRect(10 * x + 6, 8 * y + 3, 6, 3);
      }
  });
}
export function seatFabric() {
  return texture(128, 128, (c, w, h) => {
    c.fillStyle = "#1d2330";
    c.fillRect(0, 0, w, h);
    const grad = c.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "#4e5262");
    grad.addColorStop(0.17, "#f7faff");
    grad.addColorStop(0.52, "#8b8d97");
    grad.addColorStop(0.64, "#343849");
    grad.addColorStop(0.79, "#dadbe8");
    grad.addColorStop(1, "#7d8190");
    c.beginPath();
    c.roundRect(5, 5, 118, 118, 16);
    c.fillStyle = grad;
    c.fill();
    c.fillStyle = "#ffffff83";
    c.fillRect(13, 96, 102, 4);
  });
}
