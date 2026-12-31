export default {
  language: "JavaScript",
  packageManager: "npm",
  detect: { some: [{ path: "package.json" }] },
  variants: [
    { name: "TypeScript", some: [{ package: "typescript" }, { path: "tsconfig.json" }] },
  ],
  frameworks: [
    { name: "Next.js", some: [{ package: "next" }], supersedes: ["React"] },
    { name: "React", some: [{ package: "react" }] },
    { name: "Vue", some: [{ package: "vue" }] },
    { name: "Angular", some: [{ package: "angular" }, { package: "@angular/core" }] },
    { name: "Express", some: [{ package: "express" }] },
  ],
  tests: {
    some: [
      { path: "test/" },
      { path: "tests/" },
      { glob: "**/__tests__/**" },
      { glob: "**/*.{test,spec}.{js,jsx,ts,tsx,cjs,mjs,cts,mts}" },
      { glob: "{jest,vitest,playwright,cypress}.config.*" },
      { glob: "karma.conf.*" },
    ],
  },
};
