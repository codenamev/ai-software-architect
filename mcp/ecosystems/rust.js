export default {
  language: "Rust",
  packageManager: "cargo",
  detect: { some: [{ path: "Cargo.toml" }] },
  // Unit tests usually sit inside the source file they cover. The pattern takes
  // #[test], #[cfg(test)] and async forms such as #[tokio::test].
  tests: {
    some: [
      { path: "tests/" },
      { glob: "**/*.rs", contains: /^\s*#\[(\w+::)*(test\b|cfg\(test\))/m },
    ],
  },
};
