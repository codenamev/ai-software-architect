export default {
  language: "Python",
  packageManager: "pip",
  detect: { some: [{ path: "requirements.txt" }, { path: "pyproject.toml" }, { path: "setup.py" }] },
  frameworks: [
    { name: "Django", some: [{ path: "manage.py" }], supersedes: ["Flask"] },
    { name: "Flask", some: [{ path: "app.py", contains: /^\s*(from|import)\s+flask\b/m }] },
  ],
  tests: {
    some: [
      { path: "test/" },
      { path: "tests/" },
      { path: "pytest.ini" },
      { path: "pyproject.toml", contains: /^\[tool\.pytest\b/m },
      { glob: "**/conftest.py" },
      { glob: "**/{test_*,*_test}.py" },
    ],
  },
};
