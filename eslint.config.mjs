import coreWebVitals from "eslint-config-next/core-web-vitals";

/**
 * Flat config. eslint-config-next 16 ships flat arrays directly, so no
 * FlatCompat shim is needed.
 *
 * Not yet a blocking CI gate: `forge-scene.tsx` carries 9 pre-existing
 * react-hooks/refs errors from scene 02. Fix those, then add
 * `npm run lint` to .github/workflows/ci.yml.
 */
const config = [
  {
    // `cms/` is the Strapi content model and `factory/` is the installed
    // factory spine (pinned in factory.lock.json). Neither is part of this app:
    // the first is checked by the Strapi project it is copied into, the second
    // by the template it comes from.
    ignores: [".next/**", "node_modules/**", "next-env.d.ts", "cms/**", "factory/**"],
  },
  ...coreWebVitals,
];

export default config;
