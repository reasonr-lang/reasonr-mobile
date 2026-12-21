// The runtime's and the catalog's tests: React Native in Node (jest-expo),
// the framework's packages transpiled from their sources.
module.exports = {
  preset: "jest-expo",
  setupFiles: ["<rootDir>/jest.setup.js"],
  testMatch: ["<rootDir>/packages/*/test/**/*.test.tsx"],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@reasonr/.*))",
  ],
};
