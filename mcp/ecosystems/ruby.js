export default {
  language: "Ruby",
  packageManager: "bundler",
  detect: { some: [{ path: "Gemfile" }, { path: "Rakefile" }] },
  frameworks: [
    {
      name: "Rails",
      some: [
        { path: "Gemfile", contains: /^\s*gem\s*\(?\s*['"]rails['"]/m },
        { path: "config/application.rb" },
      ],
    },
  ],
  tests: {
    some: [
      { path: "test/" },
      { path: "spec/" },
      { path: ".rspec" },
      { glob: "**/*_{test,spec}.rb" },
    ],
  },
};
