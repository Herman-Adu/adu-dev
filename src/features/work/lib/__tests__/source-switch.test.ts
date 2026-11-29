import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * `lib/index.ts` is the only file that knows which adapter is active. The
 * contract-seam tests import the adapters directly, so a wrong selection
 * here would pass all of them.
 */
async function load(env: Record<string, string>) {
  vi.resetModules();
  // index.ts re-exports a React component; keep this a Node test.
  vi.doMock("../../components/proof-wall", () => ({ ProofWall: () => null }));
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const index = await import("../index");
  const local = (await import("../source.local")).localCaseStudySource;
  const strapi = (await import("../source.strapi")).strapiCaseStudySource;
  return { index, local, strapi };
}

afterEach(() => {
  vi.doUnmock("../../components/proof-wall");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CONTENT_SOURCE switch", () => {
  it("selects the local adapter with no Strapi env and fetch throwing", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("fetch must not be called");
    });
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("STRAPI_URL", "");
    vi.stubEnv("STRAPI_API_TOKEN", "");
    vi.stubEnv("STRAPI_URL", undefined as unknown as string);
    vi.stubEnv("STRAPI_API_TOKEN", undefined as unknown as string);

    const { index, local, strapi } = await load({ CONTENT_SOURCE: "local" });

    expect(index.caseStudies).toBe(local);
    expect(index.caseStudies).not.toBe(strapi);
    await expect(index.caseStudies.slugs()).resolves.toEqual(expect.any(Array));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("defaults to the local adapter when CONTENT_SOURCE is unset", async () => {
    vi.stubEnv("CONTENT_SOURCE", undefined as unknown as string);
    const { index, local } = await load({});
    expect(index.caseStudies).toBe(local);
  });

  it("selects the Strapi adapter when CONTENT_SOURCE=strapi", async () => {
    const { index, local, strapi } = await load({
      CONTENT_SOURCE: "strapi",
      STRAPI_URL: "https://cms.test",
      STRAPI_API_TOKEN: "t",
    });

    expect(index.caseStudies).toBe(strapi);
    expect(index.caseStudies).not.toBe(local);
  });
});
