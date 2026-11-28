import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import raw from "../../data/work.json";
import { CaseStudy, CaseStudySummary } from "../contract";
import { fakeStrapi, toWire, type Wire } from "./fake-strapi";
import { fixture } from "./fixture";

/** Both adapters read the fixture; the real work.json is checked separately. */
async function load({ cms = true } = {}) {
  vi.resetModules();
  vi.doMock("../../data/work.json", () => ({ default: fixture }));
  if (cms) {
    vi.stubEnv("STRAPI_URL", "https://cms.test");
    vi.stubEnv("STRAPI_API_TOKEN", "t");
  }
  const local = (await import("../source.local")).localCaseStudySource;
  const strapi = (await import("../source.strapi")).strapiCaseStudySource;
  return { local, strapi };
}

const wire = (): Wire[] => fixture.map(toWire);

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.doUnmock("../../data/work.json");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("local adapter", () => {
  it.each(raw.map((e) => [e.slug, e] as const))(
    "work.json entry %s satisfies the contract",
    (_slug, entry) => {
      expect(() => CaseStudy.parse(entry)).not.toThrow();
    },
  );

  it("serves the real work.json through all three methods", async () => {
    vi.resetModules();
    vi.doUnmock("../../data/work.json");
    const { localCaseStudySource: local } = await import("../source.local");
    expect((await local.slugs()).sort()).toEqual(raw.map((e) => e.slug).sort());
    for (const e of raw) expect((await local.bySlug(e.slug))?.slug).toBe(e.slug);
    expect((await local.list()).length).toBe(raw.length);
  });

  it("works with no back end and no Strapi env", async () => {
    vi.stubEnv("STRAPI_URL", undefined);
    vi.stubEnv("STRAPI_API_TOKEN", undefined);
    vi.stubEnv("CONTENT_SOURCE", "local");
    vi.stubGlobal("fetch", () => {
      throw new Error("local source must not touch the network");
    });
    const { local } = await load({ cms: false });
    const list = await local.list();
    expect(list.length).toBe(fixture.length);
    for (const s of list) expect(() => CaseStudySummary.parse(s)).not.toThrow();
    expect(await local.bySlug("does-not-exist")).toBeNull();
  });
});

describe("strapi adapter", () => {
  it("maps a wire entry to a contract-valid CaseStudy", async () => {
    vi.stubGlobal("fetch", fakeStrapi(wire()));
    const { strapi } = await load();
    const found = await strapi.bySlug("charlie");
    expect(found).toEqual(fixture[2]);
    expect(await strapi.bySlug("nope")).toBeNull();
  });

  it("names the entry and field when an entry breaks the contract", async () => {
    const bad = wire();
    bad[0]!.liveUrl = "not a url";
    vi.stubGlobal("fetch", fakeStrapi(bad));
    const { strapi } = await load();
    await expect(strapi.bySlug(bad[0]!.slug)).rejects.toThrow(
      new RegExp(`"${bad[0]!.slug}".*liveUrl`),
    );
  });

  it("drops a cover with no alt text instead of throwing", async () => {
    const rows = wire();
    const c = rows.find((r) => r.slug === "charlie")!;
    c.cover = { ...c.cover!, alternativeText: "" };
    vi.stubGlobal("fetch", fakeStrapi(rows));
    const { strapi } = await load();
    expect((await strapi.bySlug("charlie"))?.cover).toBeNull();
  });

  it("absolutises Strapi's /uploads/ cover URLs against STRAPI_URL", async () => {
    const rows = wire();
    const c = rows.find((r) => r.slug === "charlie")!;
    c.cover = { ...c.cover!, url: "/uploads/c.png" };
    vi.stubGlobal("fetch", fakeStrapi(rows));
    const { strapi } = await load();
    expect((await strapi.bySlug("charlie"))?.cover?.url).toBe("https://cms.test/uploads/c.png");
  });

  it("rejects a wire shape it does not recognise, saying so", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ data: "nope" }));
    const { strapi } = await load();
    await expect(strapi.list()).rejects.toThrow(/wire-shape change/);
  });

  it("names the field when a required value is missing", async () => {
    const rows = wire();
    delete (rows[0] as Partial<Wire>).title;
    vi.stubGlobal("fetch", fakeStrapi(rows));
    const { strapi } = await load();
    await expect(strapi.bySlug(rows[0]!.slug)).rejects.toThrow(/title/);
  });

  it("pages through to the end in slugs()", async () => {
    const many: Wire[] = Array.from({ length: 250 }, (_, i) => ({
      ...wire()[0]!,
      slug: `s-${String(i).padStart(3, "0")}`,
      year: 2000 + (i % 7),
    }));
    vi.stubGlobal("fetch", fakeStrapi(many));
    const { strapi } = await load();
    const slugs = await strapi.slugs();
    expect(new Set(slugs).size).toBe(250);
  });

  it("always asks for published content", async () => {
    const calls: URL[] = [];
    vi.stubGlobal("fetch", fakeStrapi(wire(), calls));
    const { strapi } = await load();
    await strapi.list();
    expect(calls[0]!.searchParams.get("status")).toBe("published");
  });

  it("names the fix when Strapi config is missing", async () => {
    vi.resetModules();
    vi.stubEnv("STRAPI_URL", undefined);
    vi.stubEnv("STRAPI_API_TOKEN", undefined);
    const { strapiCaseStudySource } = await import("../source.strapi");
    await expect(strapiCaseStudySource.slugs()).rejects.toThrow(/STRAPI_URL/);
  });
});

describe("local vs Strapi parity", () => {
  const queries = [
    undefined,
    { featuredOnly: true },
    { limit: 1 },
    { discipline: "ecommerce" as const },
    { discipline: "agent-system" as const },
    { discipline: "ecommerce" as const, featuredOnly: true },
  ];

  it.each(queries.map((q) => [JSON.stringify(q) ?? "default", q] as const))(
    "list(%s) is identical",
    async (_name, q) => {
      vi.stubGlobal("fetch", fakeStrapi(wire()));
      const { local, strapi } = await load();
      expect(await strapi.list(q)).toEqual(await local.list(q));
    },
  );

  it("the fixture really discriminates the filters", async () => {
    vi.stubGlobal("fetch", fakeStrapi(wire()));
    const { strapi } = await load();
    expect((await strapi.list({ featuredOnly: true })).map((c) => c.slug)).toEqual(["bravo"]);
    expect((await strapi.list({ discipline: "agent-system" })).map((c) => c.slug)).toEqual(["alpha"]);
    expect((await strapi.list()).map((c) => c.slug)).toEqual(["alpha", "bravo", "charlie"]);
    expect((await strapi.list({ limit: 1 })).length).toBe(1);
  });

  it("bySlug and slugs are identical", async () => {
    vi.stubGlobal("fetch", fakeStrapi(wire()));
    const { local, strapi } = await load();
    for (const slug of await local.slugs()) {
      expect(await strapi.bySlug(slug)).toEqual(await local.bySlug(slug));
    }
    expect((await strapi.slugs()).sort()).toEqual((await local.slugs()).sort());
  });
});
