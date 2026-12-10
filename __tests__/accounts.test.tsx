import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AccountsScreen from '../app/accounts';
import { session, stubApi } from './apiStub';

const cuentaDocente = {
  accountId: '21', personId: '8', email: 'luis@sga.edu.co', role: 'DOCENTE' as const,
  status: 'ACTIVO' as const, mustChangePassword: false,
  lastAccessAt: '2026-12-01T08:00:00Z', createdAt: '2026-01-10T08:00:00Z',
};
const cuentaEstudiante = { ...cuentaDocente, accountId: '22', personId: '7',
  email: 'ana@sga.edu.co', role: 'ESTUDIANTE' as const, status: 'INACTIVO' as const };

function listOf(...items: Record<string, unknown>[]) {
  return { ok: true, body: { items, total: items.length } };
}
const marca = { ok: true, body: { institutionName: 'SGA · Grupo 6', logoUrl: null,
  primaryColor: '#183153', accentColor: '#25B8B0' } };

describe('pantalla de cuentas de acceso', () => {
  it('lista las cuentas con su rol', async () => {
    stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente, cuentaEstudiante) });

    const view = await render(<AccountsScreen />);

    expect(await view.findByText('luis@sga.edu.co')).toBeTruthy();
    expect(view.getByText('ana@sga.edu.co')).toBeTruthy();
    expect(view.getAllByText('Docente').length).toBeGreaterThan(0);
  });

  it('sin sesión devuelve al inicio', async () => {
    stubApi({ '/branding': marca, '/sessions/me': { ok: false, status: 401, body: {} } });

    await render(<AccountsScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('un estudiante no administra cuentas', async () => {
    stubApi({ '/branding': marca, '/sessions/me': session('ESTUDIANTE'),
      '/accounts?': listOf(cuentaDocente) });

    const view = await render(<AccountsScreen />);

    expect(await view.findByText(/disponible para administración/i)).toBeTruthy();
    expect(view.queryByText('luis@sga.edu.co')).toBeNull();
  });

  it('una contraseña temporal obliga a cambiarla antes de seguir', async () => {
    stubApi({ '/branding': marca,
      '/sessions/me': { ok: true, body: { role: 'ADMINISTRADOR', csrfToken: 'testigo-csrf',
        mustChangePassword: true } },
      '/accounts?': listOf(cuentaDocente) });

    const view = await render(<AccountsScreen />);

    expect(await view.findByText('Actualiza tu contraseña temporal')).toBeTruthy();
    expect(view.queryByText('luis@sga.edu.co')).toBeNull();
  });

  it('el cambio de contraseña temporal se envía al servicio', async () => {
    const api = stubApi({ '/branding': marca,
      '/sessions/me': { ok: true, body: { role: 'ADMINISTRADOR', csrfToken: 'testigo-csrf',
        mustChangePassword: true } },
      '/me/password': { ok: true, body: {} }, '/accounts?': listOf(cuentaDocente) });
    const view = await render(<AccountsScreen />);
    await view.findByText('Actualiza tu contraseña temporal');

    await fireEvent.changeText(view.getByLabelText('Contraseña temporal actual'), 'Temporal-1');
    await fireEvent.changeText(
      view.getByLabelText('Nueva contraseña (mínimo 8 caracteres)'), 'Definitiva-2026');
    await fireEvent.press(view.getByText('Guardar contraseña'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/me/password', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body))).toEqual({
      currentPassword: 'Temporal-1', newPassword: 'Definitiva-2026' });
  });

  it('crea una cuenta vinculada a una persona con contraseña temporal', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente), '/accounts': { ok: true, body: { accountId: '30' } } });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByText('+ Nueva cuenta'));
    await fireEvent.changeText(view.getByLabelText('ID de persona'), '7');
    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'nueva@sga.edu.co');
    await fireEvent.changeText(view.getByLabelText('Contraseña temporal'), 'Temporal-2026');
    await fireEvent.press(view.getByText('Crear cuenta'));

    const creacion = await waitFor(() => {
      const call = api.lastCall('/accounts', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(creacion.init.body))).toEqual({
      personId: '7', email: 'nueva@sga.edu.co', role: 'ESTUDIANTE',
      temporaryPassword: 'Temporal-2026' });
    expect(await view.findByText(/Cuenta creada/i)).toBeTruthy();
  });

  it('un correo repetido muestra el motivo del servicio', async () => {
    stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente),
      '/accounts': { ok: false, status: 409, body: { message: 'Ese correo ya tiene una cuenta.' } } });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByText('+ Nueva cuenta'));
    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'luis@sga.edu.co');
    await fireEvent.press(view.getByText('Crear cuenta'));

    expect(await view.findByText('Ese correo ya tiene una cuenta.')).toBeTruthy();
  });

  it('cambiar el rol avisa del rol destino y pide confirmación', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente), '/accounts/21/role': { ok: true, body: {} } });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByLabelText('Cambiar el rol de luis@sga.edu.co'));

    expect(view.getByText(/cambiará de Docente a Estudiante/)).toBeTruthy();
    expect(api.lastCall('/accounts/21/role', 'PATCH')).toBeUndefined();

    await fireEvent.press(view.getByLabelText('Cambiar rol'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/accounts/21/role', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body)).role).toBe('ESTUDIANTE');
  });

  it('desactivar una cuenta activa pide confirmación y envía el estado contrario', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente), '/accounts/21/status': { ok: true, body: {} } });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByLabelText('Desactivar la cuenta de luis@sga.edu.co'));
    await fireEvent.press(view.getByLabelText('Desactivar'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/accounts/21/status', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body)).status).toBe('INACTIVO');
  });

  it('el filtro por rol se traslada a la consulta', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente) });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByLabelText('Administrador'));

    await waitFor(() => expect(api.lastCall('role=ADMINISTRADOR')).toBeDefined());
  });

  it('la búsqueda por correo se traslada recortada a la consulta', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente) });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.changeText(view.getByLabelText('nombre@institucion.edu.co'), '  luis  ');

    await waitFor(() => expect(api.lastCall('email=luis')).toBeDefined());
  });

  it('guarda la identidad institucional que escribe el administrador', async () => {
    const api = stubApi({ '/branding': [marca, { ok: true, body: {
      institutionName: 'Colegio San José', logoUrl: null,
      primaryColor: '#101010', accentColor: '#20C0B0' } }],
      '/sessions/me': session('ADMINISTRADOR'), '/accounts?': listOf(cuentaDocente) });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByText('Editar marca'));
    await fireEvent.changeText(view.getByLabelText('Nombre de la institución'), 'Colegio San José');
    await fireEvent.press(view.getByText('Guardar identidad'));

    const guardado = await waitFor(() => {
      const call = api.lastCall('/branding', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(guardado.init.body)).institutionName).toBe('Colegio San José');
  });

  it('cerrar sesión borra la sesión y vuelve al inicio', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': listOf(cuentaDocente), '/sessions/current': { ok: true, body: {} } });
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByLabelText('Cerrar sesión'));

    await waitFor(() => expect(api.lastCall('/sessions/current', 'DELETE')).toBeDefined());
    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });
});
