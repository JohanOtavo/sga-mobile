/** Una respuesta simulada del servicio. */
export type Reply = { ok?: boolean; status?: number; body?: unknown };

/**
 * Sustituye al servicio: cada entrada es un trozo de ruta y lo que debe contestar.
 * Las pantallas piden varias rutas en un orden que no controlamos, así que
 * responder por ruta -y no por turno- hace las pruebas estables.
 */
export function stubApi(routes: Record<string, Reply | Reply[]>) {
  const pending = new Map<string, Reply[]>();
  for (const [route, reply] of Object.entries(routes)) {
    pending.set(route, Array.isArray(reply) ? [...reply] : [reply]);
  }

  const calls: { url: string; init: RequestInit }[] = [];
  const fetchMock = jest.fn((url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const method = (init.method ?? 'GET').toUpperCase();
    const match = [...pending.keys()]
      .filter(route => {
        const [head, ...rest] = route.split(' ');
        return rest.length ? head === method && String(url).includes(rest.join(' '))
          : String(url).includes(route);
      })
      .sort((a, b) => Number(b.includes(' ')) - Number(a.includes(' ')) || b.length - a.length)[0];
    const queue = match ? pending.get(match)! : undefined;
    const reply = queue && (queue.length > 1 ? queue.shift()! : queue[0]);
    const resolved: Reply = reply ?? { ok: false, status: 404, body: { message: 'sin ruta simulada' } };
    return Promise.resolve({
      ok: resolved.ok ?? true,
      status: resolved.status ?? (resolved.ok === false ? 400 : 200),
      json: () => Promise.resolve(resolved.body ?? {}),
    });
  });

  global.fetch = fetchMock as unknown as typeof fetch;
  return {
    calls,
    /** La última petición cuya URL contiene el trozo dado, con el método indicado. */
    lastCall(route: string, method?: string) {
      return [...calls].reverse().find(call => call.url.includes(route)
        && (!method || (call.init.method ?? 'GET') === method));
    },
  };
}

/** La sesión que devuelve identity para un rol dado. */
export function session(role: 'ADMINISTRADOR' | 'DOCENTE' | 'ESTUDIANTE', personId = '1') {
  return { ok: true, body: { role, personId, csrfToken: 'testigo-csrf', email: 'quien@sga.edu.co' } };
}
