// Versioned ESLint flat config. Without it, `expo lint` installs ESLint and eslint-config-expo on its
// own, without asking, and leaves pnpm-lock.yaml dirty in the middle of another task.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'dist-web/*', 'ios/*', 'android/*', '.expo/*'],
  },
]);
