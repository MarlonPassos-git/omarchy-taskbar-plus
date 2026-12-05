import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [
    {
      name: "qt-script-coverage",
      enforce: "pre",
      transform(source, id) {
        if (!id.endsWith("/AppModel.js")) return
        // Vitest parses the module again when mapping V8 coverage to source lines.
        return { code: source.replace(/^\.pragma library(?=\r?\n|$)/, "// .pragma library") }
      },
    },
  ],
  test: {
    include: ["__tests__/**/*.unit.spec.mjs"],
    reporters: ["default", ["vitest-sonar-reporter", { outputFile: "reports/vitest-sonar.xml" }]],
    coverage: {
      include: ["AppModel.js"],
      reporter: ["text", "lcov"],
    },
  },
})
