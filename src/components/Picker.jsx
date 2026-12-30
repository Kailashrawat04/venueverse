import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

export function Picker({
  label,
  trigger,
  options,
  value,
  choose,
  style = "",
  disabled = false,
}) {
  const [open, toggle] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const click = (e) => {
      if (!ref.current?.contains(e.target)) toggle(false);
    };
    const key = (e) => {
      if (e.key === "Escape") {
        toggle(false);
        ref.current?.querySelector("button").focus();
      }
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (disabled) return <div className={"trigger " + style}>{trigger}</div>;
  return (
    <div
      className={"picker " + style + (open ? " open" : "")}
      ref={ref}
      onBlur={(e) => {
        if (e.relatedTarget && !ref.current.contains(e.relatedTarget))
          toggle(false);
      }}
    >
      <button
        className="trigger"
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {trigger}
        <ChevronDown className="chevron" size={16} />
      </button>
      {open && (
        <div className="menu">
          <p>{label}</p>
          {options.map((o) => (
            <button
              className={value === o.key ? "chosen" : ""}
              key={o.key}
              disabled={o.disabled}
              onClick={() => {
                choose(o.key);
                toggle(false);
              }}
            >
              {o.image && (
                <img
                  width="75"
                  height="52"
                  loading="lazy"
                  decoding="async"
                  src={o.image}
                  alt=""
                />
              )}
              <span>
                {o.title}
                {o.sub && <small>{o.sub}</small>}
              </span>
              {value === o.key && <Check size={17} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Modal({ title, children, close, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      aria-labelledby="dialog-heading"
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogBody">
        <div className="line">
          <h2 id="dialog-heading">{title}</h2>
          <button onClick={close} aria-label="Close" className="round">
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
