import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

function makeClient(live: boolean, publicDetail: boolean) {
  const archiveFetch: typeof fetch = (input, init) => {
    const request = input instanceof Request ? input : null;

    const method = (
      init?.method ?? request?.method ?? "GET"
    ).toUpperCase();

    const target = new URL(
      request ? request.url : String(input)
    );

    const table = target.pathname.split("/").pop();
    const p = target.searchParams;
    const select = p.get("select") ?? "";
    const published = p.get("is_published") === "eq.true";

    const visible =
      p.get("visibility") === "neq.private" ||
      p.get("visibility") === "eq.public";

    const isArchive = (v: string | null) =>
      v === "eq.story" || v === "eq.event";

    const allowed =
      (
        (table === "stories" || table === "events") &&
        published && visible
      ) ||
      table === "characters" ||
      (
        table === "media_assets" &&
        isArchive(p.get("parent_type")) &&
        p.has("parent_id")
      ) ||
      (
        (table === "item_tags" || table === "item_characters") &&
        isArchive(p.get("item_type")) &&
        p.has("item_id")
      ) ||
      (
        table === "tags" &&
        p.has("id")
      ) ||
      (
        publicDetail &&
        table === "translations" &&
        published &&
        isArchive(p.get("parent_type")) &&
        (p.get("parent_id") ?? "").startsWith("eq.") &&
        !p.has("or")
      );

    if (
      !live &&
      method === "GET" &&
      target.origin === new URL(url).origin &&
      target.pathname.startsWith("/rest/v1/") &&
      !!select &&
      !select.includes("*") &&
      !select.includes("access_password_hash") &&
      !select.includes("access_hint") &&
      allowed
    ) {
      return fetch(input, {
        ...init,
        cache: "force-cache",
        next: {
          revalidate: 300,
          tags: ["archive-public-v1"],
        },
      });
    }

    return fetch(input, {
      ...init,
      cache: "no-store",
    });
  };

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: archiveFetch,
    },
  });
}

const liveArchive = makeClient(true, false);
const publicArchive = makeClient(false, false);
const publicDetailArchive = makeClient(false, true);

export function getArchiveReadClient(
  live: boolean,
  detail = false
) {
  return live
    ? liveArchive
    : detail
      ? publicDetailArchive
      : publicArchive;
}
