// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Salidas de compilación: código generado, no fuente que revisar.
    ignores: ['dist/*', 'dist-academic/*', 'web-build/*', 'coverage/*'],
  },
  {
    // Las pruebas y su preparación corren bajo Jest, que aporta sus propios globales.
    files: ['__tests__/**/*.{ts,tsx}', 'jest.setup.js', 'jest.config.js'],
    languageOptions: {
      globals: {
        jest: 'readonly', describe: 'readonly', it: 'readonly', expect: 'readonly',
        beforeEach: 'readonly', afterEach: 'readonly', beforeAll: 'readonly', afterAll: 'readonly',
        global: 'writable', require: 'readonly', module: 'writable',
      },
    },
  },
]);
