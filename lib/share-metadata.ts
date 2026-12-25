import {
  getImageDerivativeObject,
  resolveImageDerivativeUrl
} from "@/lib/media/image-derivative-server";

import "server-only";
import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";

const SITE = "https://lianyujuhui.com";
const NAME = "연모고 동창회 / Baiqi Archive";
const DESCRIPTION = "Love and Producer Baiqi archive · KR / CN";
const FALLBACK = SITE + "/profile/baiqi.png";

type Row = Record<string, unknown>;

type Kind =
  | "card"
  | "story"
  | "event"
  | "pv"
  | "message"
  | "call"
  | "moment"
  | "article";

type Params = {
  slug?: string;
  characterKey?: string;
  publisherSlug?: string;
  articleSlug?: string;
};

function client(home = false) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      },
      global: {
        fetch: (input, init) => home
          ? fetch(input, {
              ...init,
              cache: "force-cache",
              next: {
                revalidate: 300,
                tags: ["home-public-v1"]
              }
            })
          : fetch(input, {
              ...init,
              cache: "no-store"
            })
      }
    }
  );
}

const db = client();
const homeDb = client(true);

const obj = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? value as Row
    : {};

const arr = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

const str = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

const decode = (value = "") => {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
};

function image(value: unknown): string {
  const s = str(value);

  if (
    !s ||
    (!/^https:\/\//i.test(s) && !/^\/(?!\/)/.test(s))
  ) return "";

  try {
    const u = new URL(s, SITE);

    return u.protocol === "https:" &&
      !u.username &&
      !u.password
        ? u.href
        : "";
  } catch {
    return "";
  }
}

async function result(
  q: PromiseLike<{ data: unknown; error: unknown }>
): Promise<Row[]> {
  const { data, error } = await q;

  if (error) {
    throw new Error("Share metadata query failed");
  }

  return arr(data).map(obj);
}

async function homeImage() {
  try {
    const rows = await result(
      homeDb
        .from("home_hero_images")
        .select("image_url")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1)
    );

    return image(rows[0]?.image_url) || FALLBACK;
  } catch {
    return FALLBACK;
  }
}

function youtube(value: unknown) {
  try {
    const u = new URL(str(value));
    const h = u.hostname.toLowerCase();

    let id = "";

    if (h === "youtu.be") {
      id = u.pathname.split("/")[1] || "";
    }

    if ([
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "www.youtube-nocookie.com"
    ].includes(h)) {
      id =
        u.searchParams.get("v") ||
        (
          /^\/(embed|shorts|live)\//.test(u.pathname)
            ? u.pathname.split("/")[2]
            : ""
        ) || "";
    }

    return /^[\w-]{11}$/.test(id)
      ? "https://img.youtube.com/vi/" + id + "/hqdefault.jpg"
      : "";
  } catch {
    return "";
  }
}

function make(
  title: string,
  description: string,
  cover: string,
  pagePath?: string
): Metadata {
  return {
    metadataBase: new URL(SITE),
    title,
    description,

    openGraph: {
      type: "website",
      siteName: NAME,
      title,
      description,
      ...(pagePath ? { url: SITE + pagePath } : {}),
      images: [
        {
          url: cover,
          alt: title
        }
      ]
    },

    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [cover]
    }
  };
}

export async function getHomeShareMetadata(): Promise<Metadata> {
  return make(NAME, DESCRIPTION, await homeImage());
}

async function unavailable(): Promise<Metadata> {
  return {
    ...await getHomeShareMetadata(),
    robots: {
      index: false,
      follow: false
    }
  };
}

async function archiveImage(
  kind: "story" | "event",
  id: unknown
) {
  if (!str(id)) return "";

  const rows = await result(
    db
      .from("media_assets")
      .select("media_type,usage_type,url,youtube_video_id,thumbnail_url")
      .eq("parent_type", kind)
      .eq("parent_id", str(id))
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true })
  );

  const pictures = rows.filter(
    r => r.media_type === "image"
  );

  return (
    image(
      pictures.find(r => r.usage_type === "cover")?.url
    ) ||
    image(
      pictures.find(r => r.usage_type === "banner")?.url
    ) ||
    pictures.map(r => image(r.url)).find(Boolean) ||
    rows
      .filter(r => r.media_type === "youtube")
      .map(r =>
        image(r.thumbnail_url) ||
        (
          /^[\w-]{11}$/.test(str(r.youtube_video_id))
            ? "https://img.youtube.com/vi/" +
                str(r.youtube_video_id) +
                "/hqdefault.jpg"
            : ""
        )
      )
      .find(Boolean) ||
    ""
  );
}

export async function getContentShareMetadata(
  kind: Kind,
  p: Params
): Promise<Metadata> {

  const slug = decode(
    kind === "article" ? p.articleSlug : p.slug
  );

  const character = decode(p.characterKey);
  const publisher = decode(p.publisherSlug);

  const segment = encodeURIComponent(slug);

  if (!slug) return unavailable();

  try {

    let item: Row | undefined;
    let cover = "";
    let pagePath = "";

    const labels: Record<Kind, string> = {
      card: "카드",
      story: "스토리",
      event: "이벤트",
      pv: "PV",
      message: "메시지",
      call: "통화",
      moment: "모멘트",
      article: "기사"
    };

    if (
      kind === "card" ||
      kind === "story" ||
      kind === "event"
    ) {

      const table =
        kind === "card"
          ? "cards"
          : kind === "story"
            ? "stories"
            : "events";

      const fields =
        kind === "card"
          ? "id,title,thumbnail_url,cover_image_url"
          : kind === "event"
            ? "id,title,thumbnail_url"
            : "id,title";

      let q = db
        .from(table)
        .select(fields)
        .eq("slug", slug)
        .eq("is_published", true);

      if (kind !== "card") {
        q = q.eq("visibility", "public");
      }

      item = (await result(q.limit(1)))[0];

      if (!item) return unavailable();

      cover =
        image(item.thumbnail_url) ||
        image(item.cover_image_url);

      if (kind === "card") {
        try {
          const cardImages = await result(
            db
              .from("card_images")
              .select("url,is_list_default,is_detail_before")
              .eq("card_id", str(item.id))
              .order("sort_order", { ascending: true })
          );

          cover =
            image(
              cardImages.find(r => r.is_list_default === true)?.url
            ) ||
            image(
              cardImages.find(r => r.is_detail_before === true)?.url
            ) ||
            cover ||
            image(cardImages[0]?.url);

          if (cover) {
            const derivatives = await getImageDerivativeObject([cover]);

            cover =
              image(
                resolveImageDerivativeUrl(
                  cover,
                  derivatives,
                  "display"
                )
              ) || cover;
          }
        } catch {
          // Keep the existing image when the derivative is unavailable.
        }
      } else if (!cover) {
        cover = await archiveImage(kind, item.id);
      }

      pagePath = "/" + table + "/" + segment;

    } else if (kind === "pv") {

      item = (await result(
        db
          .from("extra_pv_items")
          .select("title,videos,video_cn_url,video_kr_url,image_urls")
          .eq("slug", slug)
          .eq("is_published", true)
          .limit(1)
      ))[0];

      if (!item) return unavailable();

      const videos = arr(item.videos).map(obj);

      cover =
        videos.map(v => image(v.thumbnail_url)).find(Boolean) ||
        arr(item.image_urls).map(image).find(Boolean) ||
        videos.map(v => youtube(v.url)).find(Boolean) ||
        youtube(item.video_cn_url) ||
        youtube(item.video_kr_url);

      pagePath = "/extra/pv/" + segment;

    } else {

      const fields =
        kind === "message"
          ? "title,character_key:content_json->>characterKey,editor_entries:content_json->editorEntries,legacy_entries:content_json->entries"
          : kind === "moment"
            ? "title,character_key:content_json->>authorKey,photo:content_json->momentImageUrls->>0"
            : kind === "call"
              ? "title,character_key:content_json->>characterKey,photo:content_json->>coverImage"
              : "title,publisher_key:content_json->>sourceSlug,photo:content_json->>imageUrl";

      let q = db
        .from("phone_items")
        .select(fields)
        .eq("slug", slug)
        .eq("is_published", true);

      q = kind === "call"
        ? q.in("subtype", ["call", "video_call"])
        : q.eq("subtype", kind);

      const rows = await result(q.limit(10));

      if (kind === "article") {
        item = rows.find(
          r => str(r.publisher_key) === publisher
        );
      } else if (kind === "message") {
        item = rows.find(
          r => (
            r.character_key == null
              ? "npc"
              : str(r.character_key)
          ) === character
        );
      } else if (kind === "moment") {
        item = rows.find(
          r => (str(r.character_key) || "other") === character
        );
      } else {
        item =
          rows.length === 1 &&
          (
            !str(rows[0].character_key) ||
            str(rows[0].character_key) === character
          )
            ? rows[0]
            : undefined;
      }

      if (!item) return unavailable();

      cover = image(item.photo);

      if (kind === "message") {
        const entries = Array.isArray(item.editor_entries)
          ? arr(item.editor_entries)
          : arr(item.legacy_entries);

        cover =
          entries
            .map(obj)
            .filter(e => e.type === "image")
            .map(e => image(e.url))
            .find(Boolean) || "";
      }

      const section =
        kind === "message"
          ? "messages"
          : kind === "moment"
            ? "moments"
            : kind === "call"
              ? "calls"
              : "articles";

      pagePath =
        "/phone-items/" +
        section +
        "/" +
        encodeURIComponent(
          kind === "article" ? publisher : character
        ) +
        "/" +
        segment;
    }

    const title = str(item.title);

    if (!title) return unavailable();

    return make(
      title,
      labels[kind] + " · " + NAME,
      cover || await homeImage(),
      pagePath
    );

  } catch {
    return getHomeShareMetadata();
  }
}
