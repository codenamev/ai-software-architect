export default {
  language: "Go",
  packageManager: "go mod",
  detect: { some: [{ path: "go.mod" }] },
  tests: { some: [{ glob: "**/*_test.go" }] },
};
