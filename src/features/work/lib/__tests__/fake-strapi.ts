import type { CaseStudy } from "../contract";

const wrap = (items: readonly string[]) => items.map((value) => ({ value }));

/** Maps a contract entry onto what Strapi 5 puts on the wire. */
export function toWire(e: CaseStudy) {
  return {
    documentId: `doc-${e.slug}`,
    slug: e.slug,
    title: e.title,
    summary: e.summary,
    year: e.year,
    disciplines: wrap(e.disciplines),
    liveUrl: e.liveUrl,
    scope: wrap(e.scope),
    stack: wrap(e.stack),
    cover: e.cover
      ? {
          url: e.cover.url,
          alternativeText: e.cover.alt,
          width: e.cover.width,
          height: e.cover.height,
        }
      : null,
    constraint: e.constraint,
    decision: e.decision,
    result: e.result,
    whatIWouldChange: e.whatIWouldChange,
    featured: e.featured,
  };
}

type WireCover = {
  url: string;
  alternativeText: string;
  width: number;
  height: number;
} | null;

export type Wire = Omit<ReturnType<typeof toWire>, "cover"> & { cover: WireCover };

/**
 * A minimal Strapi (ignores `status`, which the adapter's request test asserts; throws if a list/slugs request omits the contract sort): filters on slug / featured / discipline,
 * the year:desc,slug:asc sort and page pagination — the parts the adapter uses.
 */
export function fakeStrapi(entries: Wire[], calls: URL[] = []): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url);
    const p = url.searchParams;
    let rows = [...entries];

    const slug = p.get("filters[slug][$eq]");
    if (slug) rows = rows.filter((r) => r.slug === slug);
    if (p.get("filters[featured][$eq]") === "true") rows = rows.filter((r) => r.featured);
    const d = p.get("filters[disciplines][value][$eq]");
    if (d) rows = rows.filter((r) => r.disciplines.some((x) => x.value === d));

    // Only sort when the adapter asked for exactly the order the contract
    // promises. A bySlug request is a single-row filter and may omit it.
    if (!slug) {
      if (p.get("sort[0]") !== "year:desc" || p.get("sort[1]") !== "slug:asc") {
        throw new Error("adapter must request sort year:desc then slug:asc");
      }
      rows.sort((a, b) => b.year - a.year || a.slug.localeCompare(b.slug));
    }

    const size = Number(p.get("pagination[pageSize]") ?? 25);
    const page = Number(p.get("pagination[page]") ?? 1);
    const data = rows.slice((page - 1) * size, page * size);
    return Response.json({
      data,
      meta: { pagination: { page, pageCount: Math.max(1, Math.ceil(rows.length / size)) } },
    });
  }) as typeof fetch;
}
