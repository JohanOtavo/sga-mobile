/** Lo que jest.setup.js deja disponible para todas las pruebas. */
declare global {
  var routerSpy: { replace: jest.Mock; push: jest.Mock; back: jest.Mock };
  var searchParams: Record<string, string | undefined>;
}

export {};
