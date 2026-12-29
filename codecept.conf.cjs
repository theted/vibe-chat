exports.config = {
  tests: "./tests/e2e/**/*.e2e.js",
  output: "./tests/e2e/output",
  helpers: {
    Playwright: {
      url: process.env.CODECEPT_BASE_URL || "http://localhost:3000",
      show: false,
      browser: "chromium",
      waitForNavigation: "networkidle",
      waitForTimeout: 10000,
      waitForAction: 500,
    },
  },
  plugins: {
    retryFailedStep: {
      enabled: true,
    },
    screenshotOnFail: {
      enabled: true,
    },
  },
  name: "vibe-chat",
};
