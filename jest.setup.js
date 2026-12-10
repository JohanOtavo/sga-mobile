// Las aserciones de @testing-library/react-native 14 ya vienen registradas.

// La navegación se sustituye por espías: cada prueba comprueba a dónde se habría navegado
// sin montar el árbol de rutas completo.
global.routerSpy = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
global.searchParams = {};

jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    useRouter: () => global.routerSpy,
    useLocalSearchParams: () => global.searchParams,
    Link: ({ children }) => children,
    Stack: View,
  };
});

jest.mock('expo-status-bar', () => {
  const { View } = require('react-native');
  return { StatusBar: View };
});

jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  return { LinearGradient: View };
});

beforeEach(() => {
  global.routerSpy.replace.mockClear();
  global.routerSpy.push.mockClear();
  global.routerSpy.back.mockClear();
  global.searchParams = {};
});

afterEach(() => {
  jest.restoreAllMocks();
});
