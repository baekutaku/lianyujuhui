import "server-only";

export async function loadPvBySlug(
  db: any,
  rawSlug: string,
  publicOnly: boolean
) {
  let decoded = rawSlug;

  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {
    // Preserve the original slug.
  }

  const candidates = Array.from(
    new Set([
      rawSlug,
      decoded,
      encodeURIComponent(decoded),
    ])
  );

  for (const slug of candidates) {
    let query = db
      .from("extra_pv_items")
      .select("*")
      .eq("slug", slug);

    if (publicOnly) {
      query = query.eq("is_published", true);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      console.error("[PV slug lookup]", error);
      throw new Error("PV lookup failed");
    }

    if (data) return data;
  }

  return null;
}