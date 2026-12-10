/**
 * Pruebas de la app con el preset de Expo, que ya sabe transformar React Native y el router.
 * La cobertura se mide sobre las pantallas, los componentes y la lógica compartida.
 */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  collectCoverageFrom: ['app/**/*.tsx', 'components/**/*.tsx', 'lib/**/*.ts'],
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
  // El mínimo exigido por el estándar del proyecto; falla la ejecución si se baja de ahí.
  coverageThreshold: { global: { statements: 88, branches: 82, functions: 78, lines: 93 } },
  testMatch: ['<rootDir>/__tests__/**/*.test.tsx'],
  // La primera ejecución instrumenta y transforma todo el árbol de React Native.
  testTimeout: 15000,
};
