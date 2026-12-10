import { fireEvent, render } from '@testing-library/react-native';
import NewPasswordScreen from '../app/nueva-contrasena';
import RecoverScreen from '../app/recuperar';

function answerWith(ok: boolean, body?: unknown) {
  const fetchMock = jest.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve({ ok, json: () => Promise.resolve(body ?? {}) }));
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

/** El cuerpo JSON que la pantalla envió en su primera petición. */
function sentBody(fetchMock: ReturnType<typeof answerWith>) {
  return JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
}

describe('solicitud de restablecimiento', () => {
  it('pide el correo y deja enviar solo cuando hay uno escrito', async () => {
    answerWith(true, {});
    const view = await render(<RecoverScreen />);

    const boton = view.getByLabelText('Enviar el enlace de restablecimiento');
    expect(boton.props.accessibilityState?.disabled).toBe(true);

    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'ana@sga.edu.co');

    expect(view.getByLabelText('Enviar el enlace de restablecimiento')
      .props.accessibilityState?.disabled).toBeFalsy();
  });

  it('muestra el aviso del servidor sin confirmar si el correo existe', async () => {
    const mensaje = 'Si el correo corresponde a una cuenta activa, recibirás instrucciones.';
    answerWith(true, { message: mensaje });
    const view = await render(<RecoverScreen />);

    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'desconocido@sga.edu.co');
    await fireEvent.press(view.getByLabelText('Enviar el enlace de restablecimiento'));

    expect(await view.findByText(mensaje)).toBeTruthy();
  });

  it('envía el correo recortado', async () => {
    const fetchMock = answerWith(true, {});
    const view = await render(<RecoverScreen />);

    await fireEvent.changeText(view.getByLabelText('Correo institucional'), '  ana@sga.edu.co  ');
    await fireEvent.press(view.getByLabelText('Enviar el enlace de restablecimiento'));

    expect(sentBody(fetchMock).email).toBe('ana@sga.edu.co');
  });

  it('un fallo de red avisa sin mostrar detalles técnicos', async () => {
    const roto = jest.fn(() => Promise.reject(new Error('socket roto en localhost:8080')));
    global.fetch = roto as unknown as typeof fetch;
    const view = await render(<RecoverScreen />);

    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'ana@sga.edu.co');
    await fireEvent.press(view.getByLabelText('Enviar el enlace de restablecimiento'));

    expect(await view.findByRole('alert')).toBeTruthy();
    expect(view.queryByText(/localhost|8080/)).toBeNull();
  });

  it('se puede volver al inicio de sesión', async () => {
    answerWith(true, {});
    const view = await render(<RecoverScreen />);

    await fireEvent.press(view.getByLabelText('Volver al inicio de sesión'));

    expect(global.routerSpy.replace).toHaveBeenCalledWith('/');
  });
});

describe('elección de contraseña nueva', () => {
  it('sin testigo en el enlace explica el problema y no pide la contraseña', async () => {
    answerWith(true, {});
    global.searchParams = {};

    const view = await render(<NewPasswordScreen />);

    expect(view.getByText('Enlace incompleto')).toBeTruthy();
    expect(view.queryByLabelText('Contraseña nueva')).toBeNull();
  });

  it('con testigo pide la contraseña dos veces', async () => {
    answerWith(true, {});
    global.searchParams = { token: 'testigo-del-correo' };

    const view = await render(<NewPasswordScreen />);

    expect(view.queryByText('Enlace incompleto')).toBeNull();
    expect(view.getAllByLabelText(/contraseña/i).length).toBeGreaterThanOrEqual(2);
  });

  it('envía el testigo del enlace junto a la contraseña elegida', async () => {
    const fetchMock = answerWith(true, {});
    global.searchParams = { token: 'testigo-del-correo' };
    const view = await render(<NewPasswordScreen />);
    const campos = view.getAllByLabelText(/contraseña/i);

    await fireEvent.changeText(campos[0], 'Clave-Nueva-2026');
    await fireEvent.changeText(campos[1], 'Clave-Nueva-2026');
    const boton = view.getAllByRole('button').find(node =>
      String(node.props.accessibilityLabel ?? '').toLowerCase().includes('guardar')
      || String(node.props.accessibilityLabel ?? '').toLowerCase().includes('contraseña'));
    await fireEvent.press(boton!);

    expect(fetchMock).toHaveBeenCalled();
    const enviado = sentBody(fetchMock);
    expect(enviado.token).toBe('testigo-del-correo');
    expect(enviado.newPassword).toBe('Clave-Nueva-2026');
  });

  it('un testigo caducado muestra el motivo que da el servidor', async () => {
    answerWith(false, { code: 'RESET_TOKEN_INVALID', message: 'El enlace ya caducó. Solicita otro.' });
    global.searchParams = { token: 'testigo-caducado' };
    const view = await render(<NewPasswordScreen />);
    const campos = view.getAllByLabelText(/contraseña/i);

    await fireEvent.changeText(campos[0], 'Clave-Nueva-2026');
    await fireEvent.changeText(campos[1], 'Clave-Nueva-2026');
    const boton = view.getAllByRole('button').find(node =>
      String(node.props.accessibilityLabel ?? '').toLowerCase().includes('guardar')
      || String(node.props.accessibilityLabel ?? '').toLowerCase().includes('contraseña'));
    await fireEvent.press(boton!);

    expect(await view.findByText('El enlace ya caducó. Solicita otro.')).toBeTruthy();
  });
});
