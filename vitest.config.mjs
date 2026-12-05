export default {
  test: {
    include: ["__tests__/**/*.unit.spec.mjs"],
    reporters: ["default", ["vitest-sonar-reporter", { outputFile: "reports/vitest-sonar.xml" }]],
    coverage: {
      include: ["AppModel.mjs", "HyprlandSnapshot.mjs"],
      reporter: ["text", "lcov"],
    },
  },
}
