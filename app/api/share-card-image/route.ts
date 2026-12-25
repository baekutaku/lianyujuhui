import sharp from "sharp";

export const runtime = "nodejs";

const ALLOWED_ORIGIN =
  "https://pub-bc2d762798304ce7babbf64eee444168.r2.dev";

const MAX_BYTES = 8 * 1024 * 1024;

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=3600",
  "Vercel-CDN-Cache-Control":
    "public, s-maxage=604800, stale-while-revalidate=86400",
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const raw = params.get("src");

  if (!raw || Array.from(params.keys()).length !== 1) {
    return new Response("Invalid source", {
      status: 400,
    });
  }

  let source: URL;

  try {
    source = new URL(raw);
  } catch {
    return new Response("Invalid URL", {
      status: 400,
    });
  }

  if (
    source.origin !== ALLOWED_ORIGIN ||
    source.username ||
    source.password ||
    source.search ||
    source.hash ||
    !/^\/(?:cards\/|\.variants\/)/.test(source.pathname) ||
    !/\.(jpg|jpeg|png|webp)$/i.test(source.pathname)
  ) {
    return new Response("Forbidden source", {
      status: 403,
    });
  }

  try {
    const response = await fetch(source.href, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok || !response.body) {
      throw new Error("Image unavailable");
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      total += value.byteLength;

      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error("Image too large");
      }

      chunks.push(Buffer.from(value));
    }

    const input = Buffer.concat(chunks);

    const image = sharp(input, {
      limitInputPixels: 32000000,
    });

    const info = await image.metadata();

    if (!info.width || !info.height) {
      throw new Error("Invalid dimensions");
    }

    const rotated = [5, 6, 7, 8].includes(
      info.orientation ?? 1
    );

    const width = rotated ? info.height : info.width;
    const height = rotated ? info.width : info.height;

    if (width >= height) {
      return new Response(null, {
        status: 307,
        headers: {
          ...CACHE_HEADERS,
          Location: source.href,
        },
      });
    }

    const result = await image
      .rotate()
      .resize(1200, 630, {
        fit: "cover",
        position: "north",
      })
      .flatten({ background: "#ffffff" })
      .jpeg({
        quality: 82,
        mozjpeg: true,
      })
      .toBuffer();

    return new Response(new Uint8Array(result), {
      headers: {
        ...CACHE_HEADERS,
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, {
      status: 307,
      headers: {
        Location: source.href,
        "Cache-Control": "no-store",
      },
    });
  }
}