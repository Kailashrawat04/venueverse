import React, { useEffect, useState } from "react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  SearchX,
} from "lucide-react";
import { api } from "../booking/live";
import { art, clock, fromKey, getEvent, venue } from "../data/catalog.js";

type Show = {
  title?: string;
  id: string;
  kind: string;
  free: number;
  status: string;
};
type Results = { search?: string; items: Show[]; hasMore: boolean };
type Browse = {
  city: string;
  day: string;
  kind: string;
  choose: (show: unknown) => void;
};

export function Pagination({
  page,
  more,
  go,
}: {
  page: number;
  more: boolean;
  go: (page: number) => void;
}) {
  return (
    <nav className="pager" aria-label="Results pages">
      <button disabled={page === 1} onClick={() => go(page - 1)}>
        <ChevronLeft size={15} /> Previous
      </button>
      <span>Page {page}</span>
      <button disabled={!more} onClick={() => go(page + 1)}>
        Next <ChevronRight size={15} />
      </button>
    </nav>
  );
}

export function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" className="vvSkeleton" aria-label={label}>
      <i />
      <i />
      <i />
    </div>
  );
}

export function ShowSearch({ city, day, kind, choose }: Browse) {
  const [q, query] = useState(""),
    [status, filter] = useState("All"),
    [page, go] = useState(1);
  const [data, load] = useState<Results>(),
    [error, fail] = useState(""),
    [retry, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(undefined);
    fail("");
    const timer = setTimeout(
      () => {
        const params = new URLSearchParams({
          city,
          day,
          kind,
          q: q.trim(),
          status,
          page: String(page),
          size: "4",
        });
        api<Results>("shows?" + params, undefined, "GET", controller.signal)
          .then((next) => {
            if (!controller.signal.aborted) load(next);
          })
          .catch(() => {
            if (!controller.signal.aborted)
              fail(
                "Couldn’t load showtimes. Check your connection and try again.",
              );
          });
      },
      q.trim() ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city, day, kind, q, status, page, retry]);
  function reset() {
    query("");
    filter("All");
    go(1);
  }
  return (
    <>
      <div className="showFilters">
        <div>
          <Search size={17} />
          <input
            type="search"
            aria-label="Search shows"
            placeholder="Search titles or times"
            maxLength={80}
            value={q}
            onChange={(e) => {
              query(e.target.value);
              go(1);
            }}
          />
        </div>
        <select
          aria-label="Availability"
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            go(1);
          }}
        >
          {["All", "Available", "Sold out", "Cancelled"].map((s) => (
            <option key={s} value={s}>
              {s === "All" ? "All shows" : s}
            </option>
          ))}
        </select>
      </div>
      {data?.search === "literal" && q.trim() && (
        <small>
          Showing exact text matches while spelling suggestions are offline.
        </small>
      )}
      <div className="showResults" aria-live="polite">
        {error ? (
          <div className="emptyShows">
            <p role="alert">{error}</p>
            <button className="outline" onClick={() => reload(retry + 1)}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <Skeleton label="Loading shows" />
        ) : !data.items.length ? (
          <div className="emptyShows">
            <SearchX size={28} />
            <b>No matching shows</b>
            {q || status !== "All" || page > 1 ? (
              <>
                <p>Try another title or change availability.</p>
                <button onClick={reset} className="outline">
                  Clear filters
                </button>
              </>
            ) : (
              <p>Choose another date or venue to open more showtimes.</p>
            )}
          </div>
        ) : (
          data.items.map((row) => {
            const next = fromKey(row.id.replaceAll("~", "/"));
            return (
              <button
                key={row.id}
                className="showCard"
                onClick={() => choose(next)}
                disabled={row.status === "Cancelled"}
              >
                <img
                  src={art(next.id)}
                  width="74"
                  height="68"
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
                <span>
                  <strong>{row.title || getEvent(next.id)?.title}</strong>
                  <small>{venue(next)}</small>
                  <span>
                    {clock(next.time)} ·{" "}
                    <em>
                      {row.status === "Available"
                        ? row.free + " available"
                        : row.status}
                    </em>
                  </span>
                </span>
                <ArrowUpRight size={17} />
              </button>
            );
          })
        )}
      </div>
      {data && (page > 1 || data.hasMore) && (
        <Pagination page={page} more={data.hasMore} go={go} />
      )}
      <p>
        Only shows already opened for this city, date and category appear here.
        Choose a venue or time on the main screen to explore more.
      </p>
    </>
  );
}
