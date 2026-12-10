/**
 * Un fallo de red trae texto del motor de la plataforma ("socket cerrado en localhost:8080"),
 * que no dice nada al usuario y revela detalles internos. Los mensajes del sobre {code,message}
 * de la API, en cambio, están escritos para leerse. Este tipo distingue unos de otros.
 */
export class ServerMessage extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServerMessage';
  }
}

/** Texto apto para mostrar: el del servidor cuando lo hay, y uno genérico en cualquier otro caso. */
export function userMessage(cause: unknown, fallback = 'No se pudo conectar con el servidor.'): string {
  return cause instanceof ServerMessage && cause.message.trim().length > 0 ? cause.message : fallback;
}
