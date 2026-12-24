import { screen, ceiling, halfWidth } from "./space.js";
// Procedural materials are generated once. Only the projection changes with the film.
function surface(w, h, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  const rect = (x, y, a, b, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, a, b);
  };
  const gradient = (x, y, u, v, ...colors) => {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  };
  function bloom(x, y, w, h, color) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    rect(-1, -1, 2, 2, g);
    c.restore();
  }
  function ribbon(x, y, w, h, color, blur = 8) {
    c.shadowColor = color;
    c.shadowBlur = blur;
    rect(x, y, w, h, color);
    c.shadowBlur = 0;
  }
  let seed = 4328;
  const rnd = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  function grain(opacity) {
    const data = c.getImageData(0, 0, w, h),
      p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      const a = (rnd() - 0.5) * opacity;
      p[i] += a;
      p[i + 1] += a;
      p[i + 2] += a;
    }
    c.putImageData(data, 0, 0);
  }
  function speaker(x, y) {
    rect(x - 21, y - 34, 42, 68, "#070610");
    rect(
      x - 18,
      y - 30,
      36,
      60,
      gradient(x - 18, y, x + 18, y, "#261e2e", "#0d0c15", "#110e19"),
    );
    for (const d of [-16, 10]) {
      c.beginPath();
      c.arc(x, y + d, d > 0 ? 13 : 7, 0, Math.PI * 2);
      c.fillStyle = "#070610";
      c.fill();
      c.strokeStyle = "#453241";
      c.stroke();
      bloom(x, y + d, 8, 8, "#302833");
    }
  }
  paint({ c, w, h, rect, gradient, bloom, ribbon, rnd, grain, speaker });
  return canvas;
}
function front(image) {
  return surface(
    2436,
    1122,
    ({ w, h, c, rect, gradient, bloom, ribbon, grain }) => {
      const sw = (screen.width * w) / (halfWidth * 2),
        sh = (screen.height * h) / ceiling,
        x = (w - sw) / 2,
        y = h - (screen.bottom * h) / ceiling - sh;
      rect(
        0,
        0,
        w,
        h,
        gradient(0, 0, 0, h, "#110e1c", "#30172a", "#201525", "#0b0713"),
      );
      for (let i = 0; i < w; i += 14)
        rect(
          i,
          0,
          14,
          h,
          gradient(i, 0, i + 14, 0, "#0504108c", "#c594b216", "#0504108c"),
        );
      for (let offset of [0, w]) {
        const sign = offset ? -1 : 1;
        for (let i = 0; i < 5; i++) {
          let xx = offset + sign * (63 + i * 48);
          bloom(xx, h * 0.51, 66, 490, "#ff945352");
          ribbon(
            xx,
            138,
            4,
            802,
            gradient(xx, 138, xx, 940, "#ffe29e", "#af7444", "#ffbd78"),
            20,
          );
        }
        rect(offset + sign * 21, 851, sign * 57, 259, "#100b19");
        rect(offset + sign * 25, 858, sign * 48, 252, "#27172a");
        ribbon(offset + sign * 23, 817, sign * 54, 24, "#17574c", 20);
        c.fillStyle = "#d3fff0";
        c.textAlign = "center";
        c.font = "bold 17px sans-serif";
        c.fillText("EXIT", offset + sign * 50, 836);
      }
      for (const blur of [188, 88, 45])
        ribbon(x - 12, y - 12, sw + 24, sh + 24, "#bf94ff99", blur);
      rect(x - 13, y - 13, sw + 26, sh + 26, "#090610");
      rect(x - 9, y - 9, sw + 18, sh + 18, "#241c2d");
      rect(0, h - 110, w, 110, "#0f0b19");
      ribbon(0, h - 112, w, 5, "#d697ff", 25);
      grain(11);
      const k = Math.max(sw / image.width, sh / image.height);
      c.save();
      c.beginPath();
      c.rect(x, y, sw, sh);
      c.clip();
      c.drawImage(
        image,
        w / 2 - (image.width * k) / 2,
        y + sh / 2 - (image.height * k) / 2,
        image.width * k,
        image.height * k,
      );
      c.restore();
    },
  );
}
function wall(rear = false) {
  return surface(
    2048,
    960,
    ({ w, h, c, rect, gradient, bloom, ribbon, grain, speaker }) => {
      rect(0, 0, w, h, gradient(0, 0, 0, h, "#080610", "#28172d", "#090613"));
      for (let i = 0; i < 8; i++) {
        const x = i * 256;
        rect(
          x + 3,
          0,
          250,
          h,
          gradient(x, 0, x + 256, 0, "#171326", "#090a18", "#271729"),
        );
        rect(x + 6, 0, 3, h, "#c88f6745");
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          c.moveTo(x + 10, 84 + j * 24);
          c.lineTo(x + 128, 178 + j * 24);
          c.lineTo(x + 246, 84 + j * 24);
          c.lineWidth = 2;
          c.strokeStyle = "#b9806150";
          c.stroke();
        }
        for (let j = 0; j < 20; j++) rect(x + 9 + j * 12, 0, 2, h, "#00000033");
        bloom(x + 12, 356, 94, 370, "#ff9a4d55");
        ribbon(x + 12, 214, 4, 284, "#ffca88", 26);
        rect(x + 8, 316, 12, 45, "#362332");
        ribbon(x + 10, 323, 8, 32, "#ffcc88", 11);
        speaker(x + 127, 320);
      }
      ribbon(0, 27, w, 4, "#b27bef", 18);
      if (rear) {
        rect(670, 234, 708, 217, "#17111f");
        rect(685, 249, 678, 181, "#080813");
        rect(845, 283, 358, 94, "#282238");
        rect(851, 289, 346, 82, "#05030a");
        bloom(w / 2, 330, 150, 110, "#8475eb88");
        bloom(w / 2, 330, 39, 39, "#eee6ff");
        bloom(w / 2, 330, 13, 13, "#ffffff");
        for (let x of [200, w - 322]) {
          rect(x, 442, 122, 289, "#120b17");
          rect(x + 8, 450, 106, 272, "#352338");
          ribbon(x + 34, 408, 54, 25, "#2e735a", 20);
          c.font = "bold 17px sans-serif";
          c.fillStyle = "#e2fff1";
          c.fillText("EXIT", x + 42, 426);
        }
      }
      grain(9);
    },
  );
}
function roof() {
  return surface(1536, 1536, ({ w, h, c, rect, bloom, ribbon, rnd, grain }) => {
    rect(0, 0, w, h, "#0b0817");
    bloom(w / 2, h / 2, 910, 990, "#312041");
    for (let i = 0; i < 9; i++) {
      const u = 36 + i * 72;
      c.shadowBlur = 28;
      c.shadowColor = "#ab6aff";
      c.lineWidth = 6;
      c.strokeStyle = i < 4 ? "#a875e9" : "#8547ad";
      c.strokeRect(u, u, w - 2 * u, h - 2 * u);
      c.shadowBlur = 0;
    }
    for (let i = 0; i < 940; i++) {
      const x = rnd() * w,
        y = rnd() * h;
      if (i % 8 === 0) bloom(x, y, 7, 7, "#9596ff77");
      rect(x, y, 1 + rnd() * 2, 2, "#e2d8ffac");
    }
    grain(6);
  });
}
let common;
const fronts = new WeakMap();
export function finishes(image) {
  if (!common)
    common = {
      side: wall(),
      rear: wall(true),
      roof: roof(),
      carpet: surface(1024, 128, ({ w, h, rect, gradient, grain, ribbon }) => {
        rect(0, 0, w, h, gradient(0, 0, 0, h, "#392238", "#190f20", "#302038"));
        for (let i = 0; i < 130; i += 4) rect(0, i, w, 1, "#1508123b");
        for (let x of [30, 285, 739, 994]) {
          rect(x - 23, 0, 46, h, "#57334655");
          for (const k of [x - 23, x + 23]) rect(k, 0, 1, h, "#b47565");
          ribbon(x - 15, 4, 30, 4, "#ffbb66", 17);
        }
        grain(12);
      }),
    };
  if (!fronts.has(image)) fronts.set(image, front(image));
  return { ...common, front: fronts.get(image) };
}
