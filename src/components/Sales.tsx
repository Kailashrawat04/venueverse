import React, { useState } from "react";
import { ChartNoAxesCombined, RefreshCw } from "lucide-react";
import { api } from "../booking/live";
import { getEvent } from "../data/catalog.js";

type Row = {
  sale_day: string;
  event_id: string;
  city: string;
  paid_count: number;
  refund_count: number;
  gross_paise: number;
  refund_paise: number;
  net_paise: number;
};
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const cash = (n: number) => rupees.format(n / 100);
export function Sales() {
  const [rows, show] = useState<Row[]>();
  const [pending, wait] = useState(false);
  const [error, fail] = useState(false);
  const [city, choose] = useState("");
  async function load() {
    wait(true);
    fail(false);
    try {
      const data = await api<{ items: Row[] }>("sales");
      show(data.items);
      if (!data.items.some((row) => row.city === city)) choose("");
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const selected = (rows || []).filter((row) => !city || row.city === city);
  const sum = (
    field: "gross_paise" | "refund_paise" | "net_paise" | "paid_count",
  ) => selected.reduce((total, item) => total + item[field], 0);
  return (
    <section className="vvSales">
      <button
        type="button"
        className="outline"
        onClick={load}
        disabled={pending}
      >
        {rows ? <RefreshCw size={16} /> : <ChartNoAxesCombined size={16} />}
        {pending ? "Loading sales…" : rows ? "Refresh sales" : "Sales report"}
      </button>
      {error && <p role="alert">Couldn’t refresh sales. Please retry.</p>}
      {rows && (
        <>
          <h3>Last 30 days · IST</h3>
          {rows.length === 0 ? (
            <p>No settled payments or refunds yet.</p>
          ) : (
            <>
              <select
                value={city}
                onChange={(e) => choose(e.target.value)}
                aria-label="Sales city"
              >
                <option value="">All cities</option>
                {Array.from(new Set(rows.map((row) => row.city)))
                  .sort()
                  .map((name) => (
                    <option key={name}>{name}</option>
                  ))}
              </select>
              <div className="stats">
                <span>
                  Payments<b>{sum("paid_count")}</b>
                </span>
                <span>
                  Gross<b>{cash(sum("gross_paise"))}</b>
                </span>
                <span>
                  Refunds<b>{cash(sum("refund_paise"))}</b>
                </span>
                <span>
                  Net sales<b>{cash(sum("net_paise"))}</b>
                </span>
              </div>
              <div
                className="dailySales"
                tabIndex={0}
                aria-label="Net sales by day and event"
              >
                {selected.map((row) => (
                  <div key={[row.sale_day, row.city, row.event_id].join("-")}>
                    <span>
                      {getEvent(row.event_id)?.title || row.event_id}
                      <small>
                        {row.sale_day} · {row.city} · {row.refund_count}{" "}
                        {row.refund_count === 1 ? "refund" : "refunds"}
                      </small>
                    </span>
                    <b>{cash(row.net_paise)}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
