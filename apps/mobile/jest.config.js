const expoPreset = require('jest-expo/jest-preset');

const moduleNameMapper = {
  '^@/(.*)$': '<rootDir>/src/$1',
  // babel-preset-expo rewrites `process.env.EXPO_PUBLIC_*` to `expo/virtual/env` (ESM), which the
  // `logic` project (plain Node) cannot load: it becomes a stub.
  '^expo/virtual/env$': '<rootDir>/test/expo-env-stub.js',
  // Workspace packages compiled to ESM import siblings with `.js`; dropping the extension lets the
  // Jest resolver find either the dist `.js` or the source `.ts`.
  '^(\\.{1,2}/.*)\\.js$': '$1',
};

// nativewind/react-native-css-interop and the workspace packages (@repo) ship untranspiled ESM.
const [expoIgnore, ...restIgnore] = expoPreset.transformIgnorePatterns;
const uiTransformIgnore = [expoIgnore.replace('))', '|nativewind|react-native-css-interop|@repo))'), ...restIgnore];

/**
 * Two projects keep pure logic apart from screens:
 * - `logic` (*.test.ts): models, viewmodels and services in plain Node, no Expo preset. A module
 *   that imports react-native or expo-router fails here (test/logic-setup.js): that is the MVVM guard.
 * - `ui` (*.test.tsx): screens and components with jest-expo + @testing-library/react-native.
 */
/** @type {import('jest').Config} */
module.exports = {
  passWithNoTests: true,
  // Global on purpose: Jest ignores testTimeout inside `projects`. The first render in a worker is
  // cold (RN + NativeWind transformed on import) and can exceed 5 s on CI.
  testTimeout: 30_000,
  projects: [
    {
      displayName: 'logic',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/src/**/*.test.ts'],
      transform: { '\\.[jt]sx?$': 'babel-jest' },
      transformIgnorePatterns: ['/node_modules/(?!(@repo)/)'],
      moduleNameMapper,
      setupFiles: ['<rootDir>/test/logic-setup.js'],
    },
    {
      displayName: 'ui',
      preset: 'jest-expo',
      testMatch: ['<rootDir>/(app|src)/**/*.test.tsx'],
      setupFiles: ['<rootDir>/test/ui-setup.js'],
      // Reanimated 4 runs worklets through react-native-worklets; its resolver picks the JS versions.
      resolver: 'react-native-worklets/jest/resolver.js',
      transformIgnorePatterns: uiTransformIgnore,
      moduleNameMapper: { ...moduleNameMapper, '\\.css$': '<rootDir>/test/css-stub.js' },
    },
  ],
};
