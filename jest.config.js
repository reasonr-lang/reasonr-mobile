// The runtime's and the catalog's tests: React Native in Node (jest-expo),
// the framework's packages transpiled from their sources.
module.exports = {
  preset: "jest-expo",
  setupFiles: ["<rootDir>/jest.setup.js"],
  testMatch: ["<rootDir>/packages/*/test/**/*.test.tsx"],
  // A suite's first test transpiles React Native: 7 s alone, 12–18 s when a
  // release's commit stage builds every repository at once.
  testTimeout: 30000,
  // The packages' sources, each counted whether a test imports it or not
  // (plan 0061, C3: coverage/coverage-summary.json is the badge's number).
  collectCoverageFrom: ["<rootDir>/packages/*/src/**/*.{ts,tsx}"],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@reasonr/.*))",
  ],
};
