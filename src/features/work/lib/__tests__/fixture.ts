import type { CaseStudy } from "../contract";

/**
 * Test-only entries, built so every parity case discriminates: mixed years
 * (including a tie), a non-featured entry, two disciplines, and a cover.
 * Not site content — `work.json` is never touched by tests.
 */
const base = {
  liveUrl: null,
  scope: ["Build"],
  stack: ["Next.js"],
  cover: null,
  constraint: "A constraint.",
  decision: { body: "A decision.", rejectedOption: null, cost: null },
  result: { metrics: [], note: "Not yet measured." },
  whatIWouldChange: null,
} satisfies Partial<CaseStudy>;

export const fixture: CaseStudy[] = [
  { ...base, slug: "bravo", title: "Bravo", summary: "B", year: 2025, disciplines: ["ecommerce"], featured: true },
  { ...base, slug: "alpha", title: "Alpha", summary: "A", year: 2025, disciplines: ["agent-system", "product"], featured: false },
  {
    ...base,
    slug: "charlie",
    title: "Charlie",
    summary: "C",
    year: 2023,
    disciplines: ["ecommerce"],
    featured: false,
    cover: { url: "https://cdn.test/c.png", alt: "Charlie cover", width: 800, height: 600 },
  },
];
