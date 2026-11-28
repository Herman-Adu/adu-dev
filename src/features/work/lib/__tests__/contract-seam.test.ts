import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import raw from "../../data/work.json";
import { CaseStudy, CaseStudySummary } from "../contract";
import { fakeStrapi, toWire, type Wire } from "./fake-strapi";

async function load(source: "local" | "strapi") {
  vi.resetModules();
  vi.stubEnv("CONTENT_SOURCE", source);
  if (source === "strapi") {
    vi.stubEnv("STRAPI_URL", "https://cms.test");
    vi.stubEnv("STRAPI_API_TOKEN", "t");
  }
  const local = (await import("../source.local")).localCaseStudySource;
  const strapi = (await import("../source.strapi")).strapiCaseStudySource;
  return { local, strapi };
}

const wire = (): Wire[] => CaseStudy.array().parse(raw).map(toWire);

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("local adapter", () => {
  it("parses every entry in work.json against the contract", () => {
    expect(() => CaseStudy.array().parse(raw)).not.toThrow();
  });

  it("works with no back end and no Strapi env", async () => {
    vi.stubGlobal("fetch", () => {
      throw new Error("local source must not touch the network");
    });
    const { local } = await load("local");
    const list = await local.list();
    expect(list.length).toBe(raw.length);
    for (const s of list) expect(() => CaseStudySummary.parse(s)).not.toThrow();
    expect(await local.bySlug("does-not-exist")).toBeNull();
  });
});

describe("strapi adapter", () => {
  it("maps a wire entry to a contract-valid CaseStudy", async () => {
    vi.stubGlobal("fetch", fakeStrapi(wire()));
    const { strapi } = await load("strapi");
    const slug = CaseStudy.array().parse(raw)[0]!.slug;
    expect(await strapi.bySlug(slug)).not.toBeNull();
    expect(await strapi.bySlug("nope")).toBeNull();
  });

  it("names the entry and field when an entry breaks the contract", async () => {
    const bad = wire();
    bad[0]!.liveUrl = "not a url";
    vi.stubGlobal("fetch", fakeStrapi(bad));
    const { strapi } = await load("strapi");
    await expect(strapi.bySlug(bad[0]!.slug)).rejects.toThrow(
      new RegExp(`"${bad[0]!.slug}".*liveUrl`),
    );
  });

  it("drops a cover with no alt text instead of throwing", async () => {
    const rows = wire();
    rows[0]!.cover = { url: "/uploads/a.png", alternativeText: "", width: 10, height: 10 };
    vi.stubGlobal("fetch", fakeStrapi(rows));
    const { strapi } = await load("strapi");
    expect((await strapi.bySlug(rows[0]!.slug))?.cover).toBeNull();
  });

  it("always asks for published content", async () => {
    const calls: URL[] = [];
    vi.stubGlobal("fetch", fakeStrapi(wire(), calls));
    const { strapi } = await load("strapi");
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
  ];

  it.each(queries.map((q) => [JSON.stringify(q) ?? "default", q] as const))(
    "list(%s) is identical",
    async (_name, q) => {
      vi.stubGlobal("fetch", fakeStrapi(wire()));
      const { local, strapi } = await load("strapi");
      expect(await strapi.list(q)).toEqual(await local.list(q));
    },
  );

  it("bySlug and slugs are identical", async () => {
    vi.stubGlobal("fetch", fakeStrapi(wire()));
    const { local, strapi } = await load("strapi");
    for (const slug of await local.slugs()) {
      expect(await strapi.bySlug(slug)).toEqual(await local.bySlug(slug));
    }
    expect([...(await strapi.slugs())].sort()).toEqual([...(await local.slugs())].sort());
  });
});
