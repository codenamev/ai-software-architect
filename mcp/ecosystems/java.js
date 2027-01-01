export default {
  language: "Java",
  packageManager: "maven",
  detect: { some: [{ path: "pom.xml" }] },
  frameworks: [
    { name: "Spring Boot", some: [{ path: "pom.xml", contains: /<groupId>\s*org\.springframework\.boot\s*</ }] },
  ],
  tests: { some: [{ path: "src/test/" }, { glob: "**/src/test/**" }] },
};
