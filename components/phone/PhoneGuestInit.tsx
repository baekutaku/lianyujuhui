"use client";

import { useEffect, useRef, useState } from "react";

const initHref =
  "/phone-items/me/init?redirectTo=%2Fphone-items%2Fme";

const attemptKey =
  "phone-profile-init-attempt";

export default function PhoneGuestInit() {
  const started = useRef(false);
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    if (started.current) return;

    started.current = true;

    try {
      const last = Number(
        sessionStorage.getItem(attemptKey) ?? 0
      );

      if (Date.now() - last < 15000) {
        setRetry(true);
        return;
      }

      sessionStorage.setItem(
        attemptKey,
        String(Date.now())
      );
    } catch {
      setRetry(true);
      return;
    }

    window.location.replace(initHref);
  }, []);

  return (
    <main className="phone-page">
      <div
        className="phone-content"
        style={{ padding: 24 }}
      >
        <p role="status">
          {retry
            ? "프로필 초기화가 완료되지 않았습니다."
            : "프로필 준비 중..."}
        </p>

        {retry ? (
          <a href={initHref}>
            프로필 다시 열기
          </a>
        ) : null}
      </div>
    </main>
  );
}
