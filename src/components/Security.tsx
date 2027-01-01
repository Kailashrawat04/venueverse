import React, { useEffect, useState, useRef } from "react";
import { api } from "../booking/live";
import { KeyRound, Monitor, ShieldCheck, ChevronLeft } from "lucide-react";
type Config = {
  local: boolean;
  site: string;
  locked: boolean;
  hostedPayment: boolean;
};
type Devices = {
  verified: boolean;
  avatar: string;
  sessions: {
    id: string;
    issued: string;
    label: string;
    current: boolean;
    privilege: string;
  }[];
  keys: { id: string; created: string }[];
};
const security = "security/";
export const config = () => api<Config>(security + "config");
const when = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const err = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";
export async function passkey(
  flow: "add" | "login" | "staff",
  password?: string,
) {
  const register = flow === "add";
  const pk = window.PublicKeyCredential;
  if (!pk?.parseCreationOptionsFromJSON || !pk.parseRequestOptionsFromJSON)
    throw Error("Use a recent browser with passkey support over HTTPS.");
  const data = await api<{ publicKey: any }>(security + flow + "-start", {});
  const credential = register
    ? await navigator.credentials.create({
        publicKey: pk.parseCreationOptionsFromJSON(data.publicKey),
      })
    : await navigator.credentials.get({
        publicKey: pk.parseRequestOptionsFromJSON(data.publicKey),
      });
  if (!(credential instanceof PublicKeyCredential))
    throw Error("Device verification cancelled.");
  return api(security + flow + "-finish", {
    credential: credential.toJSON(),
    password,
  });
}
export function Challenge({ revision }: { revision: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, set] = useState("");
  useEffect(() => {
    let active = true,
      widget: string | undefined;
    const widgetApi = () => (window as any).turnstile;
    config()
      .then(({ site }) => {
        if (!active || !site) return;
        const render = () => {
          if (active && ref.current)
            widget = widgetApi().render(ref.current, {
              sitekey: site,
              action: "account",
              size: "flexible",
              theme: "dark",
            });
        };
        if (widgetApi()) render();
        else {
          let script = document.getElementById(
            "vv-turnstile",
          ) as HTMLScriptElement | null;
          if (!script) {
            script = document.createElement("script");
            script.id = "vv-turnstile";
            script.src =
              "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            document.head.append(script);
          }
          script.addEventListener("load", render, { once: true });
          script.addEventListener(
            "error",
            () => {
              if (active) set("Security check unavailable. Refresh to retry.");
            },
            { once: true },
          );
        }
      })
      .catch((e) => set(err(e)));
    return () => {
      active = false;
      if (widget) widgetApi()?.remove(widget);
    };
  }, [revision]);
  return (
    <div className="vvChallenge" ref={ref}>
      {error || null}
    </div>
  );
}
export function Recovery({
  initial,
  back,
}: {
  initial: string;
  back: () => void;
}) {
  const [email, edit] = useState(initial),
    [sent, step] = useState(false),
    [status, set] = useState(""),
    [busy, wait] = useState(false),
    [rev, reload] = useState(0),
    [done, finish] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    set("");
    const data = new FormData(e.currentTarget);
    try {
      if (!sent) {
        await api(
          "security/forgot",
          { email },
          "POST",
          undefined,
          undefined,
          String(data.get("cf-turnstile-response") || ""),
        );
        step(true);
      } else {
        await api("security/reset", {
          email,
          code: String(data.get("code")).trim(),
          newPassword: data.get("newPassword"),
        });
        finish(true);
      }
    } catch (e) {
      set(err(e));
      reload((x) => x + 1);
    } finally {
      wait(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="vvform accountForm">
      {done ? (
        <p role="status">
          Password reset. All sessions and old passkeys have been revoked.
        </p>
      ) : (
        <>
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              readOnly={sent}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          {sent ? (
            <>
              <p>
                If that address has an account, a single-use code is on its way.
                It expires in 10 minutes.
              </p>
              <label>
                Reset code
                <input name="code" autoComplete="one-time-code" required />
              </label>
              <label>
                New password
                <input
                  required
                  minLength={15}
                  type="password"
                  autoComplete="new-password"
                  name="newPassword"
                  placeholder="At least 15 characters"
                />
              </label>
            </>
          ) : (
            <Challenge revision={rev} />
          )}
          {status && <p role="alert">{status}</p>}
          <button className="primary" disabled={busy}>
            {sent ? "Save password" : "Send reset code"}
          </button>
        </>
      )}
      <button type="button" className="outline" onClick={back}>
        Back to sign in
      </button>
    </form>
  );
}
export function SecurityPanel({ back }: { back: () => void }) {
  const [dev, local] = useState(false);
  useEffect(() => {
    config()
      .then((c) => local(c.local))
      .catch(() => {});
  }, []);
  const [data, load] = useState<Devices>(),
    [busy, wait] = useState(false),
    [msg, set] = useState(""),
    [code, edit] = useState(""),
    [pw, password] = useState("");
  async function refresh() {
    load(await api<Devices>("security/devices"));
  }
  useEffect(() => {
    refresh().catch((e) => set(err(e)));
  }, []);
  async function run(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    wait(true);
    set("");
    try {
      await action();
      password("");
      await refresh();
      set(message);
    } catch (e) {
      set(err(e));
    } finally {
      wait(false);
    }
  }
  const revoke = (device: string) =>
    run(() => api("security/revoke", { device }), "Signed out.");
  return (
    <div className="vvform accountForm securityPanel" aria-busy={busy}>
      <button className="backLink" onClick={back}>
        <ChevronLeft size={16} /> My account
      </button>
      {msg && (
        <p role="status" className="securityNote">
          {msg}
        </p>
      )}
      {data && (
        <>
          <section>
            <h3>
              <ShieldCheck size={18} />
              {data.verified ? "Email verified" : "Verify email"}
            </h3>
            {!data.verified && (
              <>
                <p>
                  Get a single-use code to enable passkeys. The code expires in
                  10 minutes.
                </p>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => api("security/verify-send", {}),
                      dev
                        ? "Code sent. In the local demo run npm run inbox."
                        : "Code sent. Check your email.",
                    )
                  }
                >
                  Send verification code
                </button>
                <div className="line">
                  <input
                    value={code}
                    onChange={(e) => edit(e.target.value)}
                    placeholder="Email code"
                    aria-label="Email code"
                    autoComplete="one-time-code"
                  />
                  <button
                    className="primary"
                    disabled={busy || !code.trim()}
                    onClick={() =>
                      run(
                        () => api("security/verify", { code: code.trim() }),
                        "Email verified.",
                      )
                    }
                  >
                    Verify
                  </button>
                </div>
              </>
            )}
            <div className="profilePhoto">
              {data.avatar && (
                <img
                  width={44}
                  height={44}
                  alt="Profile"
                  src={"data:image/jpeg;base64," + data.avatar}
                />
              )}
              <label>
                Profile photo · JPEG or PNG, 40 KiB max
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (
                      file.size > 40960 ||
                      !["image/png", "image/jpeg"].includes(file.type)
                    ) {
                      set("Choose a JPEG or PNG up to 40 KiB.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () =>
                      run(
                        () =>
                          api("security/avatar", {
                            image: String(reader.result).split(",")[1],
                          }),
                        "Profile photo updated.",
                      );
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
          </section>
          {data.verified && (
            <section>
              <h3>
                <KeyRound size={18} />
                Passkeys
              </h3>
              <p>Use your current password to add or remove a passkey.</p>
              <input
                aria-label="Current password"
                type="password"
                autoComplete="current-password"
                value={pw}
                onChange={(e) => password(e.target.value)}
                placeholder="Current password"
              />
              {data.keys.map((k) => (
                <div className="securityItem" key={k.id}>
                  <small>
                    Added {when(k.created)} · {k.id}
                  </small>
                  <button
                    disabled={!pw || busy}
                    onClick={() =>
                      run(
                        () =>
                          api("security/remove", {
                            password: pw,
                            device: k.id,
                          }),
                        "Passkey removed.",
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                className="outline"
                disabled={busy || !pw}
                onClick={() => run(() => passkey("add", pw), "Passkey added.")}
              >
                Add passkey
              </button>
            </section>
          )}
          <section>
            <h3>
              <Monitor size={18} />
              Signed-in devices
            </h3>
            {data.sessions.map((s) => (
              <div className="securityItem" key={s.id}>
                <div>
                  <strong>{s.label}</strong>
                  <small>
                    {s.privilege} · {when(s.issued)}
                  </small>
                </div>
                {s.current ? (
                  <small>This device</small>
                ) : (
                  <button disabled={busy} onClick={() => revoke(s.id)}>
                    Sign out
                  </button>
                )}
              </div>
            ))}
            {data.sessions.length > 1 && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => revoke("others")}
              >
                Sign out other devices
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
type Review = { id: string; show_id: string; amount: number; seats: string };
export function ControlPanel() {
  const [locked, lock] = useState<boolean>(),
    [rows, list] = useState<Review[]>([]),
    [error, set] = useState(""),
    [busy, wait] = useState(false);
  async function update(data?: { id: string; decision: string }) {
    wait(true);
    try {
      set("");
      const c = await config();
      lock(c.locked);
      list(
        c.locked
          ? []
          : (await api<{ items: Review[] }>("refunds", data || {})).items,
      );
    } catch (e) {
      set(err(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    update();
  }, []);
  return (
    <div className="securityPanel">
      <section>
        <h3>
          <ShieldCheck size={17} />
          Venue protection
        </h3>
        <button
          className={locked ? "primary" : "outline"}
          disabled={locked === undefined || busy}
          onClick={async () => {
            if (
              !confirm(
                locked
                  ? "Resume reservations and admission?"
                  : "Pause reservations, payments, admission and order changes?",
              )
            )
              return;
            try {
              await api("security/lockdown", { enabled: !locked });
              await update();
            } catch (e) {
              set(err(e));
            }
          }}
        >
          {locked ? "End lockdown" : "Pause venue operations"}
        </button>
        {!locked && (
          <>
            <button
              className="backLink"
              disabled={busy}
              onClick={() => update()}
            >
              Refresh refund requests ({rows.length})
            </button>
            {rows.map((r) => (
              <div key={r.id}>
                <p>
                  {r.show_id} · {r.seats} · ₹
                  {(r.amount / 100).toLocaleString("en-IN")}
                </p>
                <small>{r.id}</small>
                <div className="line">
                  {["APPROVED", "DECLINED"].map((d) => (
                    <button
                      disabled={busy}
                      className="outline"
                      key={d}
                      onClick={() => {
                        if (confirm("Record " + d + " for this refund?"))
                          update({ id: r.id, decision: d });
                      }}
                    >
                      {d === "APPROVED" ? "Approve" : "Decline"}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
