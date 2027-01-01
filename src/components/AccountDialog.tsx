import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  UserRound,
} from "lucide-react";
import { api, useIdentity, Order } from "../booking/live";
import { Modal } from "./Picker.jsx";
import "./account.css";
import { Challenge, SecurityPanel, Recovery, passkey } from "./Security";

type Props = {
  close: () => void;
  intent: "review" | "tickets" | "account";
  resume: () => void;
  restore: (order: Order) => void;
};
type Screen =
  | "signup"
  | "login"
  | "profile"
  | "password"
  | "security"
  | "reset";

function Password({
  name,
  label,
  creating = false,
}: {
  name: string;
  label: string;
  creating?: boolean;
}) {
  const [visible, toggle] = useState(false);
  return (
    <div className="passField">
      <label htmlFor={name}>{label}</label>
      <div>
        <input
          id={name}
          name={name}
          required
          type={visible ? "text" : "password"}
          autoComplete={creating ? "new-password" : "current-password"}
          aria-describedby={creating ? "password-guide" : undefined}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          aria-pressed={visible}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

export function AccountDialog({ close, intent, resume, restore }: Props) {
  const user = useIdentity();
  const [mode, setMode] = useState<Screen>(
    user && user.role !== "guest" ? "profile" : "login",
  );
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const [email, edit] = useState("");
  const creating = mode === "signup",
    changing = mode === "password",
    profile = mode === "profile";
  const staff = user?.role === "operator" || user?.role === "scanner";
  const [rev, bump] = useState(0);
  const [held, setHeld] = useState<Order>();
  useEffect(() => {
    if (!profile || user?.role !== "buyer") return;
    const cancel = new AbortController();
    api<{ items: Order[] }>("cart", undefined, "GET", cancel.signal)
      .then((data) => setHeld(data.items[0]))
      .catch(() => {
        if (!cancel.signal.aborted) report("Couldn’t check your active hold.");
      });
    return () => cancel.abort();
  }, [profile, user?.role]);
  async function resumeHold() {
    wait(true);
    try {
      const result = await api<{ items: Order[] }>("cart");
      const current = result.items[0];
      if (current && current.ticket === held?.ticket) restore(current);
      else {
        setHeld(current);
        report(
          current
            ? "Your active hold has changed. Review the new seats."
            : "This hold is no longer active.",
        );
      }
    } catch {
      report("Unable to resume the hold. Try again.");
    } finally {
      wait(false);
    }
  }
  const title = {
    security: "Account security",
    reset: "Recover account",
    signup: "Create account",
    login: "Sign in",
    profile: staff ? "Staff account" : "My account",
    password: "Change password",
  }[mode];
  function move(next: Screen) {
    report("");
    setMode(next);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") ?? "");
    const next = changing ? String(data.get("newPassword")) : password;
    if (creating || changing) {
      const length = Array.from(next.normalize("NFC")).length;
      if (length < 15 || length > 128)
        return report("Use 15 to 128 characters.");
      if (next !== data.get("confirm"))
        return report("Passwords don’t match. Try again.");
    }
    wait(true);
    report("");
    try {
      if (profile) await api("session", undefined, "DELETE");
      else if (changing)
        await api("auth/password", { password, newPassword: next });
      else {
        await api(
          "auth/" + mode,
          { email: email.trim(), password },
          "POST",
          undefined,
          undefined,
          String(data.get("cf-turnstile-response") || ""),
        );
        resume();
      }
    } catch (e) {
      bump((n) => n + 1);
      report(
        e instanceof Error
          ? e.message
          : "Couldn’t reach VenueVerse. Please try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close();
      }}
    >
      {mode === "security" ? (
        <SecurityPanel back={() => move("profile")} />
      ) : mode === "reset" ? (
        <Recovery initial={email} back={() => move("login")} />
      ) : (
        <form
          key={mode}
          className="vvform accountForm"
          onSubmit={submit}
          method="post"
          aria-busy={busy}
        >
          {profile ? (
            <>
              <div className="accountIdentity">
                <span>
                  <UserRound size={21} />
                </span>
                <div>
                  <small>{staff ? "Venue staff" : "Customer account"}</small>
                  <strong>{staff ? user?.role : user?.email}</strong>
                </div>
              </div>
              {staff ? (
                <p>
                  Sign out of staff access to book seats with a customer
                  account.
                </p>
              ) : (
                <>
                  <p>
                    Your tickets stay in My tickets when you sign out. You can
                    sign back in on another device.
                  </p>
                  <button
                    type="button"
                    className="accountAction"
                    onClick={() => move("security")}
                  >
                    <KeyRound size={17} />
                    Security & devices
                    <ArrowRight size={17} />
                  </button>
                  {held && (
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={resumeHold}
                    >
                      Resume hold · {held.seats.join(", ")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="accountAction"
                    disabled={busy}
                    onClick={() => move("password")}
                  >
                    <KeyRound size={17} />
                    Change password
                    <ArrowRight size={17} />
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <p>
                {changing
                  ? "Changing your password signs you out on every device."
                  : creating
                    ? "Keep tickets for cinema, concerts and cricket in one place."
                    : intent === "review"
                      ? "Sign in to hold your selected seats. They’re still available to others until the hold starts."
                      : intent === "tickets"
                        ? "Sign in to view your bookings and ticket codes."
                        : "Access your tickets and book seats across venues."}
              </p>
              {changing ? (
                <input
                  type="hidden"
                  name="email"
                  autoComplete="username"
                  value={user?.email || ""}
                />
              ) : (
                <div>
                  <label htmlFor="vvEmail">Email address</label>
                  <input
                    id="vvEmail"
                    type="email"
                    name="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => edit(e.target.value)}
                    maxLength={254}
                    required
                    placeholder="you@example.com"
                  />
                </div>
              )}
              <Password
                name="password"
                label={changing ? "Current password" : "Password"}
                creating={creating}
              />
              {changing && (
                <Password name="newPassword" label="New password" creating />
              )}
              {(creating || changing) && (
                <>
                  <small id="password-guide">
                    Use 15–128 characters. A few unrelated words work well.
                  </small>
                  <Password name="confirm" label="Confirm password" creating />
                </>
              )}
            </>
          )}
          {(mode === "login" || creating) && <Challenge revision={rev} />}
          {mode === "login" && (
            <button
              className="backLink"
              type="button"
              onClick={() => move("reset")}
            >
              Forgot password?
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className={profile ? "outline signOut" : "primary"}
          >
            {profile && <LogOut size={17} />}
            {busy
              ? "Please wait…"
              : profile
                ? "Sign out"
                : changing
                  ? "Save new password"
                  : title}
            {!profile && !busy && <ArrowRight size={17} />}
          </button>
          {mode === "login" && (
            <button
              className="outline"
              type="button"
              disabled={busy}
              onClick={async () => {
                wait(true);
                report("");
                try {
                  await passkey("login");
                  resume();
                } catch (e) {
                  report(e instanceof Error ? e.message : "Unable to sign in.");
                } finally {
                  wait(false);
                }
              }}
            >
              Sign in with a passkey
            </button>
          )}
          {!profile && (
            <div className="accountSwitch">
              {changing
                ? ""
                : creating
                  ? "Already registered?"
                  : "New to VenueVerse?"}{" "}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  move(changing ? "profile" : creating ? "login" : "signup")
                }
              >
                {changing
                  ? "Back to my account"
                  : creating
                    ? "Sign in"
                    : "Create account"}
              </button>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}
