import { groundFor } from "../venues/cricket/grounds.js";
// A show is identified by the entire combination, including date and physical screen.
export const cities = {
  Mumbai: ["Lower Parel", "Bandra", "Marine Drive"],
  Ahmedabad: ["Thaltej", "Vastrapur", "Motera"],
  Delhi: ["Saket", "Vasant Kunj", "Central Delhi"],
  Bengaluru: ["Koramangala", "Whitefield", "Cubbon Park"],
  Pune: ["Koregaon Park", "Kalyani Nagar", "Gahunje"],
  Hyderabad: ["Jubilee Hills", "Banjara Hills", "Uppal"],
  Chennai: ["Velachery", "Anna Nagar", "Chepauk"],
};
export const halls = [
  { name: "Lumière Cinemas", screen: "Screen 3", format: "IMAX", area: 0 },
  {
    name: "Lumière Cinemas",
    screen: "Screen 1",
    format: "Dolby Atmos",
    area: 0,
  },
  {
    name: "Galaxy Multiplex",
    screen: "Screen 5",
    format: "Dolby Atmos",
    area: 1,
  },
  { name: "Galaxy Multiplex", screen: "Screen 2", format: "4K Laser", area: 1 },
];
export const events = [
  {
    id: "orbit",
    kind: "cinema",
    title: "Beyond Orbit",
    rating: "UA 13+",
    info: ["Sci-Fi", "Adventure", "2h 46m", "English"],
  },
  {
    id: "tide",
    kind: "cinema",
    title: "A Golden Tide",
    rating: "U",
    info: ["Drama", "Romance", "2h 12m", "Hindi"],
  },
  {
    id: "neon",
    kind: "cinema",
    title: "Neon District",
    rating: "UA 16+",
    info: ["Action", "Thriller", "1h 58m", "English"],
  },
  {
    id: "cricket",
    kind: "cricket",
    title: "India vs Australia",
    info: ["Cricket", "International series", "3h 30m"],
    venue: "Horizon Stadium",
    format: "T20",
  },
  {
    id: "concert",
    kind: "concert",
    title: "Solara",
    info: ["Afterglow Tour", "Live concert", "2h 15m"],
    venue: "Halcyon Stadium",
    format: "Live",
  },
];
export const getEvent = (id) => events.find((e) => e.id === id);
export const art = (id) => "/art/" + id + ".webp";
export const money = (num) => "₹" + num.toLocaleString("en-IN");
export function showTimes(event, hall) {
  if (event.kind === "concert") return ["18:00", "21:00"];
  if (event.kind === "cricket") return ["15:00", "19:30"];
  return [
    ["10:15", "13:40", "17:10", "20:30"],
    ["11:00", "14:30", "18:00", "21:30"],
    ["09:45", "13:00", "16:30", "19:45"],
    ["10:45", "14:10", "17:45", "21:00"],
  ][hall];
}
export function screenName(id, hall) {
  const screens = { tide: [2, 4, 3, 6], neon: [6, 5, 4, 1] };
  return screens[id] ? "Screen " + screens[id][hall] : halls[hall].screen;
}
export function venue({ id, city, hall }) {
  const e = getEvent(id),
    s = halls[hall];
  if (e.kind === "cricket" && groundFor(city)) {
    const g = groundFor(city);
    return g.name + ", " + g.area + " · " + city;
  }
  return e.venue
    ? e.venue + ", " + cities[city][2]
    : s.name + ", " + cities[city][s.area] + " · " + screenName(id, hall);
}
export const isoDay = (offset = 0, now = Date.now()) =>
  new Date(now + 19800000 + offset * 86400000).toISOString().slice(0, 10);
export const showDate = (day, weekday = true) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const clock = (time) =>
  (+time.slice(0, 2) % 12 || 12) +
  time.slice(2) +
  (+time.slice(0, 2) < 12 ? " AM" : " PM");
export const future = ({ day, time }, now = Date.now()) =>
  Date.parse(day + "T" + time + ":00+05:30") > now;
export function defaultShow(id, city = "Mumbai", hall = 0, day = isoDay(1)) {
  const times = showTimes(getEvent(id), hall);
  const time = times.filter((t) => future({ day, time: t })).at(-1);
  return {
    id,
    city,
    hall,
    day: time ? day : isoDay(1),
    time: time ?? times.at(-1),
  };
}
export const keyOf = ({ id, city, hall, day, time }) =>
  [id, city, hall, day, time].join("/");
export function fromKey(key) {
  const [id, city, h, day, time] = key.split("/");
  return { id, city, hall: Number(h), day, time };
}
export function validKey(key) {
  if (typeof key !== "string" || key.length > 80) return false;
  const s = fromKey(key),
    e = getEvent(s.id);
  return (
    e &&
    key === keyOf(s) &&
    Object.hasOwn(cities, s.city) &&
    Number.isInteger(s.hall) &&
    halls[s.hall] &&
    (e.kind === "cinema" || s.hall === 0) &&
    showTimes(e, s.hall).includes(s.time) &&
    Array.from({ length: 7 }, (_, i) => isoDay(i)).includes(s.day) &&
    future(s)
  );
}
