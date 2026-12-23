"use client";

import { useRef, useState } from "react";
import styles from "./MessageImageBubble.module.css";

export default function MessageImageBubble({
  url,
  caption,
}: {
  url: string;
  caption?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function showImage() {
    const element = dialog.current;

    if (!element || element.open) return;

    element.showModal();
    setOpen(true);
  }

  return (
    <div className={styles.bubble}>
      <div className={styles.preview}>

        <img
          src={url}
          alt={caption || "메시지 사진"}
          className={styles.thumbnail}
          loading="lazy"
          decoding="async"
        />

        <button
          type="button"
          className={styles.zoom}
          onClick={showImage}
          aria-label="사진 확대"
          title="사진 확대"
        >
          <span
            className="material-symbols-rounded"
            aria-hidden="true"
          >
            zoom_in
          </span>
        </button>

      </div>

      {caption ? (
        <div className={styles.caption}>
          {caption}
        </div>
      ) : null}

      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label="메시지 사진 확대"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            dialog.current?.close();
          }
        }}
      >
        <button
          type="button"
          className={styles.close}
          onClick={() => dialog.current?.close()}
          aria-label="사진 닫기"
        >
          <span
            className="material-symbols-rounded"
            aria-hidden="true"
          >
            close
          </span>
        </button>

        {open ? (
          <img
            src={url}
            alt={caption || "메시지 사진"}
            className={styles.full}
          />
        ) : null}

      </dialog>
    </div>
  );
}
