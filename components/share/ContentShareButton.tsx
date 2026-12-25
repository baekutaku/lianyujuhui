"use client";

import { createPortal } from "react-dom";

import {
  useState,
  useEffect,
  useRef,
  type CSSProperties,
} from "react";

type Props = {
  title?: string | null;
  version?: string;
};

const iconStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 28,
  height: 28,
  padding: 0,
  border: 0,
  borderRadius: 7,
  background: "transparent",
  color: "#8b8492",
  cursor: "pointer",
};

const menuButtonStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 9,
  width: "100%",
  padding: "9px 11px",
  border: 0,
  borderRadius: 7,
  background: "transparent",
  color: "#6e6577",
  fontFamily: "inherit",
  fontSize: 12,
  textAlign: "left",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

export default function ContentShareButton({
  title,
  version,
}: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nativeShare, setNativeShare] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [menuPosition, setMenuPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;

    function closeOutside(event: PointerEvent) {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node) &&
        !menuRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    function closeOnMove() {
      setOpen(false);
    }

    window.addEventListener("resize", closeOnMove);
    window.addEventListener("scroll", closeOnMove, true);

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      window.removeEventListener("resize", closeOnMove);
      window.removeEventListener("scroll", closeOnMove, true);

      document.removeEventListener(
        "pointerdown",
        closeOutside
      );
      document.removeEventListener(
        "keydown",
        closeOnEscape
      );
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;

    const timer = window.setTimeout(
      () => setCopied(false),
      1800
    );

    return () => window.clearTimeout(timer);
  }, [copied]);

  function getShareUrl() {
    const url = new URL(
      window.location.pathname,
      window.location.origin
    );

    if (version) {
      url.searchParams.set("v", version);
    }

    return url.toString();
  }

  async function copyLink() {
    const url = getShareUrl();

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("링크를 복사하세요.", url);
    }

    setOpen(false);
  }

  function shareToX() {
    const url = new URL(
      "https://twitter.com/intent/tweet"
    );

    url.searchParams.set("url", getShareUrl());

    window.open(
      url.toString(),
      "_blank",
      "noopener,noreferrer"
    );

    setOpen(false);
  }

  async function shareToDevice() {
    setOpen(false);

    try {
      await navigator.share({
        title: title || document.title,
        url: getShareUrl(),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "AbortError"
      ) {
        return;
      }

      await copyLink();
    }
  }

  return (
    <div
      ref={rootRef}
      style={{
        position: "relative",
        display: "inline-flex",
        alignSelf: "center",
        flex: "0 0 auto",
        marginInlineStart: "auto",
      }}
    >
      <button
        type="button"
        aria-label={copied ? "링크 복사 완료" : "공유"}
        title={copied ? "복사 완료" : "공유"}
        aria-expanded={open}
        style={iconStyle}
        onClick={(event) => {
          if (open) {
            setOpen(false);
            return;
          }

          const native =
            typeof navigator.share === "function";

          setNativeShare(native);

          const rect =
            event.currentTarget.getBoundingClientRect();

          const menuWidth = 154;
          const expectedHeight = native ? 125 : 90;

          const left = Math.max(
            8,
            Math.min(
              rect.right - menuWidth,
              window.innerWidth - menuWidth - 8
            )
          );

          const below =
            window.innerHeight - rect.bottom - 13;

          const above = rect.top - 13;

          if (
            below >= expectedHeight ||
            below >= above
          ) {
            setMenuPosition({
              left,
              top: rect.bottom + 5,
              maxHeight: Math.max(0, below),
            });
          } else {
            setMenuPosition({
              left,
              bottom:
                window.innerHeight - rect.top + 5,
              maxHeight: Math.max(0, above),
            });
          }

          setOpen(true);
        }}
      >
        <span
          className="material-symbols-rounded"
          aria-hidden="true"
          style={{
            fontSize: 17,
            color: copied ? "#73a28d" : undefined,
          }}
        >
          {copied ? "check" : "share"}
        </span>
      </button>

      {open && menuPosition ? createPortal(
        <div
          ref={menuRef}
          style={{
            position: "fixed",
            ...menuPosition,
            zIndex: 9999,
            width: 154,
            maxWidth: "calc(100vw - 16px)",
            boxSizing: "border-box",
            overflowY: "auto",
            padding: 5,
            background: "#fcfcff",
            border: "1px solid rgba(139,132,146,.15)",
            borderRadius: 12,
            boxShadow: "0 6px 24px rgba(62,51,74,.10)",
          }}
        >
          <button
            type="button"
            style={menuButtonStyle}
            onClick={copyLink}
          >
            <span
              className="material-symbols-rounded"
              style={{ fontSize: 16 }}
              aria-hidden="true"
            >
              link
            </span>
            링크 복사
          </button>

          <button
            type="button"
            style={menuButtonStyle}
            onClick={shareToX}
          >
            <span aria-hidden="true" style={{ width: 16 }}>
              𝕏
            </span>
            X에 공유
          </button>

          {nativeShare ? (
            <button
              type="button"
              style={menuButtonStyle}
              onClick={shareToDevice}
            >
              <span
                className="material-symbols-rounded"
                style={{ fontSize: 16 }}
                aria-hidden="true"
              >
                ios_share
              </span>
              다른 앱에 공유
            </button>
          ) : null}
        </div>,
        document.body
      ) : null}

      <span
        role="status"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clipPath: "inset(50%)",
        }}
      >
        {copied ? "링크 복사 완료" : ""}
      </span>
    </div>
  );
}