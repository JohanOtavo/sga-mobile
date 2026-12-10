import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AcademicScreen from '../app/academic';
import { session, stubApi } from './apiStub';

const periodoActivo = { periodId: '3', code: '2026-2', name: 'Segundo semestre 2026',
  startDate: '2026-07-20', endDate: '2026-12-10', status: 'ACTIVO' as const };
const periodoPlaneado = { ...periodoActivo, periodId: '4', code: '2027-1',
  name: 'Primer semestre 2027', status: 'PLANEADO' as const };

const curso = { courseId: '11', periodId: '3', periodCode: '2026-2',
  periodName: 'Segundo semestre 2026', periodStatus: 'ACTIVO' as const,
  teacherPersonId: '8', code: 'MAT-101', name: 'Matemáticas I',
  credits: 3, capacity: 30, enrolled: 2, status: 'DISPONIBLE' as const };

const matricula = { enrollmentId: '501', courseId: '11', studentPersonId: '7',
  status: 'ACTIVA' as const, enrolledAt: '2026-08-01T09:00:00Z', cancelledAt: null };

const marca = { ok: true, body: { institutionName: 'SGA', logoUrl: null,
  primaryColor: '#2172b9', accentColor: '#38a886' } };

function academicApi(extra: Record<string, unknown> = {}) {
  return stubApi({
    '/identity/branding': marca,
    '/identity/sessions/me': session('ADMINISTRADOR'),
    '/academic/periods': { ok: true, body: { items: [periodoActivo, periodoPlaneado] } },
    '/academic/courses': { ok: true, body: { items: [curso] } },
    '/academic/courses/11/enrollments': { ok: true, body: { items: [matricula] } },
    ...extra,
  } as never);
}

describe('pantalla de oferta académica', () => {
  it('abre en períodos y los lista', async () => {
    academicApi();

    const view = await render(<AcademicScreen />);

    expect(await view.findByText('Períodos académicos')).toBeTruthy();
    expect(view.getByText('2 períodos registrados')).toBeTruthy();
    expect(view.getByText(/2026-2/)).toBeTruthy();
  });

  it('la sección llega por la ruta', async () => {
    academicApi();
    global.searchParams = { section: 'courses' };

    const view = await render(<AcademicScreen />);

    expect(await view.findByRole('header', { name: 'Oferta académica' })).toBeTruthy();
    expect(view.getByText(/MAT-101/)).toBeTruthy();
  });

  it('una sección desconocida en la ruta cae en períodos', async () => {
    academicApi();
    global.searchParams = { section: 'inventada' };

    const view = await render(<AcademicScreen />);

    expect(await view.findByText('Períodos académicos')).toBeTruthy();
  });

  it('sin sesión devuelve al inicio', async () => {
    stubApi({ '/identity/branding': marca,
      '/identity/sessions/me': { ok: false, status: 401, body: {} } });

    await render(<AcademicScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('un docente no entra a la administración académica', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('DOCENTE') } as never);

    const view = await render(<AcademicScreen />);

    expect(await view.findByText(/disponible para administración/i)).toBeTruthy();
  });

  it('crea un período con las fechas escritas', async () => {
    const api = academicApi({ '/academic/periods': [
      { ok: true, body: { items: [periodoActivo, periodoPlaneado] } },
      { ok: true, body: { items: [periodoActivo, periodoPlaneado] } }] });
    const view = await render(<AcademicScreen />);
    await view.findByText('Períodos académicos');

    await fireEvent.press(view.getByLabelText('Nuevo período'));
    await fireEvent.changeText(view.getByLabelText('Código'), '2027-2');
    await fireEvent.changeText(view.getByLabelText('Nombre'), 'Segundo semestre 2027');
    await fireEvent.changeText(view.getByLabelText('Fecha de inicio · AAAA-MM-DD'), '2027-07-19');
    await fireEvent.changeText(view.getByLabelText('Fecha de cierre · AAAA-MM-DD'), '2027-12-09');
    await fireEvent.press(view.getByText('Guardar cambios'));

    const creacion = await waitFor(() => {
      const call = api.lastCall('/academic/periods', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(creacion.init.body))).toEqual({
      code: '2027-2', name: 'Segundo semestre 2027',
      startDate: '2027-07-19', endDate: '2027-12-09' });
  });

  it('el aviso de guardado sigue visible después de recargar', async () => {
    academicApi({ '/academic/periods': [
      { ok: true, body: { items: [periodoActivo] } },
      { ok: true, body: { items: [periodoActivo] } }] });
    const view = await render(<AcademicScreen />);
    await view.findByText('Períodos académicos');

    await fireEvent.press(view.getByLabelText('Nuevo período'));
    await fireEvent.changeText(view.getByLabelText('Código'), '2027-2');
    await fireEvent.press(view.getByText('Guardar cambios'));

    expect(await view.findByText('Cambios guardados correctamente.')).toBeTruthy();
  });

  it('cerrar un período advierte de las notas antes de confirmar', async () => {
    const api = academicApi({ '/academic/periods/3/status': { ok: true, body: {} } });
    const view = await render(<AcademicScreen />);
    await view.findByText('Períodos académicos');

    await fireEvent.press(view.getByLabelText('Cerrar el período 2026-2'));

    expect(view.getByText(/Revisa que el registro de notas y matrículas esté completo/)).toBeTruthy();
    expect(api.lastCall('/academic/periods/3/status', 'PATCH')).toBeUndefined();

    await fireEvent.press(view.getByLabelText('Continuar'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/academic/periods/3/status', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body)).status).toBe('CERRADO');
  });

  it('activar un período planeado lo pone en operación', async () => {
    const api = academicApi({ '/academic/periods/4/status': { ok: true, body: {} } });
    const view = await render(<AcademicScreen />);
    await view.findByText('Períodos académicos');

    await fireEvent.press(view.getByLabelText('Activar el período 2027-1'));
    await fireEvent.press(view.getByLabelText('Confirmar'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/academic/periods/4/status', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body)).status).toBe('ACTIVO');
  });

  it('crea un curso dentro del período activo', async () => {
    const api = academicApi();
    global.searchParams = { section: 'courses' };
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Oferta académica' });

    await fireEvent.press(view.getByLabelText('Nuevo curso'));
    await fireEvent.changeText(view.getByLabelText('Código del curso'), 'FIS-201');
    await fireEvent.changeText(view.getByLabelText('Nombre del curso'), 'Física II');
    await fireEvent.changeText(view.getByLabelText('Créditos'), '4');
    await fireEvent.changeText(view.getByLabelText('Cupo'), '25');
    await fireEvent.press(view.getByText('Guardar cambios'));

    const creacion = await waitFor(() => {
      const call = api.lastCall('/academic/courses', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(creacion.init.body))).toEqual({
      periodId: '3', teacherPersonId: null, code: 'FIS-201',
      name: 'Física II', credits: 4, capacity: 25 });
  });

  it('muestra la ocupación del curso', async () => {
    academicApi();
    global.searchParams = { section: 'courses' };

    const view = await render(<AcademicScreen />);

    expect(await view.findByText(/1 cursos · 2 matrículas activas/)).toBeTruthy();
  });

  it('matricula a un estudiante con clave de idempotencia', async () => {
    const api = academicApi({ 'POST /academic/courses/11/enrollments': { ok: true, body: { enrollmentId: '502' } } });
    global.searchParams = { section: 'enrollments' };
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Matrículas y listas de clase' });

    await fireEvent.changeText(view.getByLabelText('ID de persona estudiante'), '9');
    await fireEvent.press(view.getByText('Confirmar matrícula'));

    const alta = await waitFor(() => {
      const call = api.lastCall('/academic/courses/11/enrollments', 'POST');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(alta.init.body)).studentPersonId).toBe('9');
    expect((alta.init.headers as Record<string, string>)['Idempotency-Key'])
      .toMatch(/^sga-[a-z0-9]+-[a-z0-9]+-[a-z0-9]+$/);
  });

  it('reintentar una matrícula fallida reutiliza la misma clave de idempotencia', async () => {
    const api = academicApi({ 'POST /academic/courses/11/enrollments': [
      { ok: false, status: 503, body: { message: 'El servicio no responde.' } },
      { ok: true, body: { enrollmentId: '502' } }] });
    global.searchParams = { section: 'enrollments' };
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Matrículas y listas de clase' });

    await fireEvent.changeText(view.getByLabelText('ID de persona estudiante'), '9');
    await fireEvent.press(view.getByText('Confirmar matrícula'));
    expect(await view.findByText('El servicio no responde.')).toBeTruthy();
    const primera = api.lastCall('/academic/courses/11/enrollments', 'POST')!;

    await fireEvent.press(view.getByText('Confirmar matrícula'));

    await waitFor(() => {
      const ultima = api.lastCall('/academic/courses/11/enrollments', 'POST')!;
      expect(ultima).not.toBe(primera);
      expect((ultima.init.headers as Record<string, string>)['Idempotency-Key'])
        .toBe((primera.init.headers as Record<string, string>)['Idempotency-Key']);
    });
  });

  it('cancelar una matrícula avisa del cupo y pide confirmación', async () => {
    const api = academicApi({ '/academic/enrollments/501/cancel': { ok: true, body: {} } });
    global.searchParams = { section: 'enrollments' };
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Matrículas y listas de clase' });

    await fireEvent.press(view.getByLabelText('Cancelar matrícula de persona 7'));

    expect(view.getByText(/se liberará el cupo/)).toBeTruthy();
    expect(api.lastCall('/academic/enrollments/501/cancel', 'PATCH')).toBeUndefined();

    await fireEvent.press(view.getByLabelText('Cancelar matrícula'));

    await waitFor(() =>
      expect(api.lastCall('/academic/enrollments/501/cancel', 'PATCH')).toBeDefined());
  });

  it('muestra el motivo cuando el servicio académico rechaza la consulta', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ADMINISTRADOR'),
      '/academic/periods': { ok: false, status: 503,
        body: { message: 'El servicio académico está fuera de línea.' } },
      '/academic/courses': { ok: true, body: { items: [] } } } as never);

    const view = await render(<AcademicScreen />);

    expect(await view.findByText('El servicio académico está fuera de línea.')).toBeTruthy();
  });

  it('cerrar sesión borra la sesión y vuelve al inicio', async () => {
    const api = academicApi({ '/identity/sessions/current': { ok: true, body: {} } });
    const view = await render(<AcademicScreen />);
    await view.findByText('Períodos académicos');

    await fireEvent.press(view.getByLabelText('Cerrar sesión'));

    await waitFor(() => expect(api.lastCall('/identity/sessions/current', 'DELETE')).toBeDefined());
    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });
});
