"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";

type InlineOriginalTextProps = {
  text: string;
  originalText?: string | null;
  iconColor?: string;
  originalColor?: string;
  originalBackground?: string;
  originalFontSize?: number | string;
};

export default function InlineOriginalText({
  text,
  originalText,
  originalColor = "#786d79",

  originalFontSize = "0.9em",
}: InlineOriginalTextProps) {

  const [open, setOpen] = useState(false);

  const original = String(originalText || "").trim();

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = useRef<{
    x: number;
    y: number;
    time: number;
  } | null>(null);

  const lastTap = useRef<{
    x: number;
    y: number;
    time: number;
  } | null>(null);

  const pointerType = useRef("mouse");
  const lastHold = useRef(0);

  function clearPress() {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }

    start.current = null;
  }

  useEffect(() => {
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  function toggleOriginal() {
    if (original) {
      setOpen(previous => !previous);
    }
  }

  function handleDown(event: PointerEvent<HTMLSpanElement>) {

    if (!original || !event.isPrimary || event.button !== 0) {
      return;
    }

    clearPress();

    pointerType.current = event.pointerType;

    const target = event.currentTarget;

    start.current = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
    };

    timer.current = setTimeout(() => {

      lastHold.current = Date.now();
      lastTap.current = null;

      toggleOriginal();

      const selection = window.getSelection();

      if (
        selection?.anchorNode &&
        target.contains(selection.anchorNode)
      ) {
        selection.removeAllRanges();
      }

      clearPress();

    }, 500);
  }

  function handleMove(event: PointerEvent<HTMLSpanElement>) {

    if (!start.current) return;

    const moved = Math.hypot(
      event.clientX - start.current.x,
      event.clientY - start.current.y
    );

    if (moved > 10) {
      clearPress();
      lastTap.current = null;
    }
  }

  function handleUp(event: PointerEvent<HTMLSpanElement>) {

    const pressed = start.current;

    clearPress();

    if (!pressed || event.pointerType === "mouse") {
      return;
    }

    const now = Date.now();

    if (now - pressed.time > 350) {
      lastTap.current = null;
      return;
    }

    const previous = lastTap.current;

    if (
      previous &&
      now - previous.time < 300 &&
      Math.hypot(
        event.clientX - previous.x,
        event.clientY - previous.y
      ) < 24
    ) {
      lastTap.current = null;
      toggleOriginal();
    } else {
      lastTap.current = {
        x: event.clientX,
        y: event.clientY,
        time: now,
      };
    }
  }

  function cancelGesture() {
    clearPress();
    lastTap.current = null;
  }

  return (
    <span style={{ whiteSpace: "pre-wrap" }}>

      {original ? (
        <span
          role="button"
          tabIndex={0}
          aria-expanded={open}
          title={open
            ? "더블클릭하거나 길게 눌러 원문 닫기"
            : "더블클릭하거나 길게 눌러 원문 보기"
          }

          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={cancelGesture}
          onPointerLeave={cancelGesture}

          onDoubleClick={(event) => {

            if (pointerType.current !== "mouse") {
              return;
            }

            if (Date.now() - lastHold.current < 500) {
              return;
            }

            event.preventDefault();

            const selection = window.getSelection();

            if (
              selection?.anchorNode &&
              event.currentTarget.contains(selection.anchorNode)
            ) {
              selection.removeAllRanges();
            }

            toggleOriginal();
          }}

          onContextMenu={(event) => {
            if (pointerType.current !== "mouse") {
              event.preventDefault();
            }
          }}

          onKeyDown={(event) => {
            if (
              event.key === "Enter" ||
              event.key === " "
            ) {
              event.preventDefault();

              if (!event.repeat) {
                toggleOriginal();
              }
            }
          }}

          style={{
            cursor: "inherit",
            WebkitTouchCallout: "none",
            touchAction: "pan-y",
          }}
        >
          {text}
        </span>
      ) : (
        <span>{text}</span>
      )}

      {open && original ? (
        <span
          style={{
            display: "block",
            marginTop: 7,
            paddingTop: 7,
            borderTop: "1px solid rgba(160,145,175,0.22)",
            background: "transparent",
            color: originalColor,
            fontSize: originalFontSize,
            lineHeight: 1.5,
            whiteSpace: "pre-wrap",
            userSelect: "text",
          }}
        >
          {original}
        </span>
      ) : null}

    </span>
  );
}