import { fireEvent, render, waitFor } from '@testing-library/react-native';
import PeopleScreen from '../app/people';
import { session, stubApi } from './apiStub';

const ana = {
  personId: '7', documentType: 'CC', documentNumber: '1098765432',
  firstNames: 'Ana María', lastNames: 'Rojas', displayName: 'Ana María Rojas',
  email: 'ana@sga.edu.co', phone: null, category: 'ESTUDIANTE' as const,
  status: 'ACTIVO' as const, createdAt: '2026-01-15T10:00:00Z',
};
const luis = { ...ana, personId: '8', displayName: 'Luis Peña', email: 'luis@sga.edu.co',
  category: 'DOCENTE' as const, status: 'INACTIVO' as const };

function directoryOf(...items: Record<string, unknown>[]) {
  return { ok: true, body: { items, total: items.length } };
}

describe('pantalla de personas', () => {
  it('lista el directorio que entrega el servicio', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana, luis) });

    const view = await render(<PeopleScreen />);

    expect(await view.findByText('Ana María Rojas')).toBeTruthy();
    expect(view.getByText('Luis Peña')).toBeTruthy();
    expect(view.getByText('2 personas')).toBeTruthy();
  });

  it('distingue a simple vista quién está activo y quién no', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana, luis) });

    const view = await render(<PeopleScreen />);

    expect(await view.findByLabelText('Estado de Ana María Rojas: activa')).toBeTruthy();
    expect(view.getByLabelText('Estado de Luis Peña: inactiva')).toBeTruthy();
  });

  it('sin sesión devuelve al inicio sin mostrar datos', async () => {
    stubApi({ '/sessions/me': { ok: false, status: 401, body: {} } });

    await render(<PeopleScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('un docente no ve el directorio de administración', async () => {
    stubApi({ '/sessions/me': session('DOCENTE'), '/people?': directoryOf(ana) });

    const view = await render(<PeopleScreen />);

    expect(await view.findByText(/disponible para administración/i)).toBeTruthy();
    expect(view.queryByText('Ana María Rojas')).toBeNull();
  });

  it('un directorio vacío lo dice en lugar de dejar la tabla en blanco', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf() });

    const view = await render(<PeopleScreen />);

    expect(await view.findByText(/No hay personas para mostrar/i)).toBeTruthy();
  });

  it('muestra el motivo cuando el servicio rechaza la consulta', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': { ok: false, status: 503, body: { message: 'El servicio de personas no responde.' } } });

    const view = await render(<PeopleScreen />);

    expect(await view.findByText('El servicio de personas no responde.')).toBeTruthy();
  });

  it('registra una persona nueva con los datos del formulario', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': directoryOf(ana), '/people': { ok: true, body: { personId: '9' } } });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByText('+ Nueva persona'));
    await fireEvent.changeText(view.getByLabelText('Número de documento'), '1012223344');
    await fireEvent.changeText(view.getByLabelText('Nombres'), 'Carlos');
    await fireEvent.changeText(view.getByLabelText('Apellidos'), 'Mejía');
    await fireEvent.changeText(view.getByLabelText('Correo institucional'), 'carlos@sga.edu.co');
    await fireEvent.press(view.getByLabelText('Registrar la persona'));

    const creation = await waitFor(() => {
      const call = api.lastCall('/people', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(creation.init.body))).toMatchObject({
      documentType: 'CC', documentNumber: '1012223344', firstNames: 'Carlos',
      lastNames: 'Mejía', email: 'carlos@sga.edu.co', category: 'ESTUDIANTE', phone: null,
    });
  });

  it('la escritura viaja con el testigo CSRF de la sesión', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': directoryOf(ana), '/people': { ok: true, body: { personId: '9' } } });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByText('+ Nueva persona'));
    await fireEvent.changeText(view.getByLabelText('Nombres'), 'Carlos');
    await fireEvent.press(view.getByLabelText('Registrar la persona'));

    const creation = await waitFor(() => {
      const call = api.lastCall('/people', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect((creation.init.headers as Record<string, string>)['X-CSRF-Token']).toBe('testigo-csrf');
  });

  it('editar precarga los datos de la persona elegida', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana) });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Editar Ana María Rojas'));

    expect(view.getByText('Editar persona')).toBeTruthy();
    expect(view.getByLabelText('Nombres').props.value).toBe('Ana María');
    expect(view.getByLabelText('Correo institucional').props.value).toBe('ana@sga.edu.co');
  });

  it('dar de baja pide confirmación antes de revocar el acceso', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana),
      '/people/7/status': { ok: true, body: {} } });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Desactivar a Ana María Rojas'));

    expect(view.getByText('Desactivar persona')).toBeTruthy();
    expect(view.getByText(/se revocarán sus sesiones de acceso/i)).toBeTruthy();
    expect(api.lastCall('/people/7/status', 'PATCH')).toBeUndefined();

    await fireEvent.press(view.getByLabelText('Desactivar'));

    const change = await waitFor(() => {
      const call = api.lastCall('/people/7/status', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(change.init.body)).status).toBe('INACTIVO');
  });

  it('cancelar la confirmación no cambia nada', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana) });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Desactivar a Ana María Rojas'));
    await fireEvent.press(view.getByLabelText('Cancelar'));

    expect(api.lastCall('/people/7/status', 'PATCH')).toBeUndefined();
  });

  it('el filtro de categoría se traslada a la consulta', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana) });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Docente'));

    await waitFor(() => expect(api.lastCall('category=DOCENTE')).toBeDefined());
  });

  it('la búsqueda se traslada a la consulta recortada', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana) });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.changeText(view.getByLabelText('Escribe para buscar…'), '  Rojas  ');

    await waitFor(() => expect(api.lastCall('search=Rojas')).toBeDefined());
  });

  it('cerrar sesión borra la sesión en el servidor y vuelve al inicio', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'), '/people?': directoryOf(ana),
      '/sessions/current': { ok: true, body: {} } });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Cerrar sesión'));

    await waitFor(() => expect(api.lastCall('/sessions/current', 'DELETE')).toBeDefined());
    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('el aviso de creación sigue visible después de recargar el directorio', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': directoryOf(ana), '/people': { ok: true, body: { personId: '9' } } });
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByText('+ Nueva persona'));
    await fireEvent.changeText(view.getByLabelText('Nombres'), 'Carlos');
    await fireEvent.press(view.getByLabelText('Registrar la persona'));

    expect(await view.findByText(/Persona creada. Su identificador es 9/)).toBeTruthy();
  });
});
