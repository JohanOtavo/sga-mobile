import { fireEvent, render, waitFor, type RenderResult } from '@testing-library/react-native';
import SignInScreen from '../app/index';

/** Respuestas encoladas en el orden en que la pantalla las pide. */
function answerWith(...responses: { ok: boolean; body?: unknown }[]) {
  const fetchMock = jest.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve({
      ok: response.ok,
      json: () => Promise.resolve(response.body ?? {}),
    }));
  }
  fetchMock.mockImplementation(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }));
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function failWith(message: string) {
  global.fetch = jest.fn(() => Promise.reject(new Error(message))) as unknown as typeof fetch;
}

async function signInWith(view: RenderResult, email: string, password: string) {
  await fireEvent.changeText(view.getByLabelText('Correo institucional'), email);
  await fireEvent.changeText(view.getByLabelText('Contraseña'), password);
  await fireEvent.press(view.getByLabelText('Ingresar al sistema'));
}

describe('pantalla de inicio de sesión', () => {
  it('muestra el formulario con el correo y la contraseña accesibles', async () => {
    answerWith({ ok: false });
    const view = await render(<SignInScreen />);

    expect(view.getByLabelText('Correo institucional')).toBeTruthy();
    expect(view.getByLabelText('Contraseña')).toBeTruthy();
    expect(view.getByLabelText('Ingresar al sistema')).toBeTruthy();
  });

  it('lleva al administrador a la gestión de cuentas', async () => {
    answerWith({ ok: false }, { ok: true, body: { csrfToken: 'testigo' } },
      { ok: true, body: { role: 'ADMINISTRADOR', personId: '1' } });
    const view = await render(<SignInScreen />);

    await signInWith(view, 'admin@sga.edu.co', 'Clave-Valida-1');

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/accounts'));
  });

  it('lleva al docente a su panel', async () => {
    answerWith({ ok: false }, { ok: true, body: {} }, { ok: true, body: { role: 'DOCENTE' } });
    const view = await render(<SignInScreen />);

    await signInWith(view, 'docente@sga.edu.co', 'Clave-Valida-1');

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/teacher'));
  });

  it('lleva al estudiante a su panel', async () => {
    answerWith({ ok: false }, { ok: true, body: {} }, { ok: true, body: { role: 'ESTUDIANTE' } });
    const view = await render(<SignInScreen />);

    await signInWith(view, 'alumno@sga.edu.co', 'Clave-Valida-1');

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/student'));
  });

  it('muestra el mensaje del servidor cuando las credenciales no sirven', async () => {
    answerWith({ ok: false }, { ok: false, body: { message: 'Correo o contraseña incorrectos.' } });
    const view = await render(<SignInScreen />);

    await signInWith(view, 'admin@sga.edu.co', 'equivocada');

    expect(await view.findByText('Correo o contraseña incorrectos.')).toBeTruthy();
    expect(global.routerSpy.replace).not.toHaveBeenCalled();
  });

  it('avisa sin filtrar detalles técnicos cuando el servidor no responde', async () => {
    failWith('socket cerrado en localhost:8080');
    const view = await render(<SignInScreen />);

    await signInWith(view, 'admin@sga.edu.co', 'Clave-Valida-1');

    expect(await view.findByRole('alert')).toBeTruthy();
    expect(view.queryByText(/localhost|8080/)).toBeNull();
  });

  it('avisa si la sesión inició pero no se pudo leer el perfil', async () => {
    answerWith({ ok: false }, { ok: true, body: {} }, { ok: false, body: {} });
    const view = await render(<SignInScreen />);

    await signInWith(view, 'admin@sga.edu.co', 'Clave-Valida-1');

    expect(await view.findByText(/no se pudo identificar el perfil/i)).toBeTruthy();
    expect(global.routerSpy.replace).not.toHaveBeenCalled();
  });

  it('envía el correo sin espacios alrededor y con las credenciales del navegador', async () => {
    const fetchMock = answerWith({ ok: false }, { ok: true, body: {} },
      { ok: true, body: { role: 'ADMINISTRADOR' } });
    const view = await render(<SignInScreen />);

    await signInWith(view, '  admin@sga.edu.co  ', 'Clave-Valida-1');

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalled());
    const sessionCall = fetchMock.mock.calls.find(call => String(call[0]).endsWith('/sessions'));
    expect(JSON.parse(sessionCall![1].body).email).toBe('admin@sga.edu.co');
    expect(sessionCall![1].credentials).toBe('include');
  });

  it('un enlace de restablecimiento en la raíz redirige a elegir contraseña nueva', async () => {
    answerWith({ ok: false });
    global.searchParams = { reset: 'testigo-del-correo' };

    await render(<SignInScreen />);

    await waitFor(() => expect(global.routerSpy.replace)
      .toHaveBeenCalledWith('/nueva-contrasena?token=testigo-del-correo'));
  });

  it('aplica la identidad visual que entrega el servidor', async () => {
    answerWith({ ok: true, body: { institutionName: 'Colegio San José', logoUrl: null,
      primaryColor: '#101010', accentColor: '#20c0b0' } });

    const view = await render(<SignInScreen />);

    expect(await view.findByText('Colegio San José')).toBeTruthy();
  });

  it('si la identidad visual no carga, la pantalla sigue usable con el nombre por defecto', async () => {
    failWith('sin red');

    const view = await render(<SignInScreen />);

    expect(await view.findByText('SGA')).toBeTruthy();
  });

  it('el enlace de contraseña olvidada lleva a la pantalla de recuperación', async () => {
    answerWith({ ok: false });
    const view = await render(<SignInScreen />);

    await fireEvent.press(view.getByLabelText('Restablecer la contraseña'));

    expect(global.routerSpy.push).toHaveBeenCalledWith('/recuperar');
  });

  it('el botón de ingresar está deshabilitado mientras falten datos', async () => {
    answerWith({ ok: false });
    const view = await render(<SignInScreen />);

    expect(view.getByLabelText('Ingresar al sistema').props.accessibilityState?.disabled).toBe(true);

    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'admin@sga.edu.co');
    await fireEvent.changeText(view.getByLabelText('Contraseña'), 'Clave-Valida-1');

    expect(view.getByLabelText('Ingresar al sistema').props.accessibilityState?.disabled).toBeFalsy();
  });
});
