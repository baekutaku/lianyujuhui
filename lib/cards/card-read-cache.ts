import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/server";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const cardFetch: typeof fetch = (input, init) => {
  const request = input instanceof Request ? input : null;

  const method = (
    init?.method ?? request?.method ?? "GET"
  ).toUpperCase();

  const target = new URL(
    request ? request.url : String(input)
  );

  const table = target.pathname.split("/").pop();
  const p = target.searchParams;
  const published = p.get("is_published") === "eq.true";

  const allowed =
    ((table === "cards" || table === "illustrations") && published) ||
    table === "characters" ||
    (table === "media_assets" && p.get("parent_type") === "eq.card") ||
    (table === "card_images" && p.has("card_id")) ||
    (table === "item_tags" && p.get("item_type") === "eq.card") ||
    (table === "tags" && p.has("id"));

  if (
    method === "GET" &&
    target.origin === new URL(url).origin &&
    target.pathname.startsWith("/rest/v1/") &&
    target.search.length < 7500 &&
    allowed
  ) {
    return fetch(input, {
      ...init,
      cache: "force-cache",
      next: {
        revalidate: 300,
        tags: ["cards-public-v1"],
      },
    });
  }

  return fetch(input, {
    ...init,
    cache: "no-store",
  });
};

const publicCards = createClient(url, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
  global: {
    fetch: cardFetch,
  },
});

export function getCardReadClient(admin: boolean) {
  return admin ? supabase : publicCards;
}
