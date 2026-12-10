import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { session, stubApi } from './apiStub';

// En pantalla ancha las vistas de administración muestran la barra lateral y columnas
// que en móvil no se dibujan. Se emula el ancho antes de importar las pantallas.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1440, height: 900, scale: 2, fontScale: 1 }),
}));

/* eslint-disable import/first -- el ancho se emula antes de que las pantallas lean el hook. */
import AcademicScreen from '../app/academic';
import AccountsScreen from '../app/accounts';
import PeopleScreen from '../app/people';
import RootLayout from '../app/_layout';
import SignInScreen from '../app/index';

const marca = { ok: true, body: { institutionName: 'SGA', logoUrl: null,
  primaryColor: '#183153', accentColor: '#25B8B0' } };

const ana = { personId: '7', documentType: 'CC', documentNumber: '1098765432',
  firstNames: 'Ana María', lastNames: 'Rojas', displayName: 'Ana María Rojas',
  email: 'ana@sga.edu.co', phone: null, category: 'ESTUDIANTE',
  status: 'ACTIVO', createdAt: '2026-01-15T10:00:00Z' };

const cuenta = { accountId: '21', personId: '8', email: 'luis@sga.edu.co', role: 'DOCENTE',
  status: 'ACTIVO', mustChangePassword: false,
  lastAccessAt: '2026-12-01T08:00:00Z', createdAt: '2026-01-10T08:00:00Z' };

const periodo = { periodId: '3', code: '2026-2', name: 'Segundo semestre 2026',
  startDate: '2026-07-20', endDate: '2026-12-10', status: 'ACTIVO' };

const curso = { courseId: '11', periodId: '3', periodCode: '2026-2',
  periodName: 'Segundo semestre 2026', periodStatus: 'ACTIVO', teacherPersonId: null,
  code: 'MAT-101', name: 'Matemáticas I', credits: 3, capacity: 30, enrolled: 0,
  status: 'CREADO' };

describe('la aplicación arranca', () => {
  it('monta la pila de navegación', async () => {
    const view = await render(<RootLayout />);

    expect(view.toJSON()).not.toBeNull();
  });
});

describe('inicio de sesión en pantalla ancha', () => {
  it('añade el panel de presentación junto al formulario', async () => {
    stubApi({ '/branding': marca } as never);

    const view = await render(<SignInScreen />);

    expect(await view.findByText('RESUMEN ACADÉMICO')).toBeTruthy();
    expect(view.getByLabelText('Correo institucional')).toBeTruthy();
  });
});

describe('personas en pantalla ancha', () => {
  it('muestra la barra lateral con los accesos del panel', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': { ok: true, body: { items: [ana], total: 1 } } } as never);

    const view = await render(<PeopleScreen />);

    expect(await view.findByLabelText('Cuentas y roles')).toBeTruthy();
    expect(view.getByText('DOCUMENTO')).toBeTruthy();
    expect(view.getByText('CC 1098765432')).toBeTruthy();
  });

  it('la barra lateral lleva a la gestión de cuentas', async () => {
    stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': { ok: true, body: { items: [ana], total: 1 } } } as never);
    const view = await render(<PeopleScreen />);
    await view.findByLabelText('Cuentas y roles');

    await fireEvent.press(view.getByLabelText('Cuentas y roles'));

    expect(global.routerSpy.push).toHaveBeenCalledWith('/accounts');
  });

  it('filtrar por categoría desde la barra lateral recarga el directorio', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': { ok: true, body: { items: [ana], total: 1 } } } as never);
    const view = await render(<PeopleScreen />);
    await view.findByLabelText('Docentes');

    await fireEvent.press(view.getByLabelText('Docentes'));

    await waitFor(() => expect(api.lastCall('category=DOCENTE')).toBeDefined());
  });

  it('con más registros que una página ofrece avanzar y retroceder', async () => {
    const api = stubApi({ '/sessions/me': session('ADMINISTRADOR'),
      '/people?': { ok: true, body: { items: [ana], total: 24 } } } as never);
    const view = await render(<PeopleScreen />);
    await view.findByText('Ana María Rojas');

    expect(view.getByText(/Página 1 de 3 · 24 registros/)).toBeTruthy();
    expect(view.getByLabelText('Página anterior').props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(view.getByLabelText('Página siguiente'));

    await waitFor(() => expect(api.lastCall('page=1')).toBeDefined());
    expect(view.getByLabelText('Página anterior').props.accessibilityState?.disabled)
      .toBeFalsy();

    await fireEvent.press(view.getByLabelText('Página anterior'));

    await waitFor(() => expect(api.lastCall('page=0')).toBeDefined());
  });
});

describe('cuentas en pantalla ancha', () => {
  it('muestra la tabla completa y la paginación', async () => {
    const api = stubApi({ '/branding': marca, '/sessions/me': session('ADMINISTRADOR'),
      '/accounts?': { ok: true, body: { items: [cuenta], total: 24 } } } as never);
    const view = await render(<AccountsScreen />);
    await view.findByText('luis@sga.edu.co');

    await fireEvent.press(view.getByLabelText('Página siguiente'));

    await waitFor(() => expect(api.lastCall('page=1')).toBeDefined());
  });
});

describe('oferta académica en pantalla ancha', () => {
  function academicApi(extra: Record<string, unknown> = {}) {
    return stubApi({
      '/identity/branding': marca,
      '/identity/sessions/me': session('ADMINISTRADOR'),
      '/academic/periods': { ok: true, body: { items: [periodo] } },
      '/academic/courses': { ok: true, body: { items: [curso] } },
      '/academic/courses/11/enrollments': { ok: true, body: { items: [] } },
      ...extra,
    } as never);
  }

  it('la barra lateral cambia de sección sin recargar la ruta', async () => {
    academicApi();
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Períodos académicos' });

    await fireEvent.press(view.getByLabelText('Cursos'));

    expect(await view.findByRole('header', { name: 'Oferta académica' })).toBeTruthy();
  });

  it('publicar un curso creado lo deja disponible para matrícula', async () => {
    const api = academicApi({ '/academic/courses/11/status': { ok: true, body: {} } });
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Períodos académicos' });
    await fireEvent.press(view.getByLabelText('Cursos'));

    await fireEvent.press(view.getByLabelText('Publicar el curso MAT-101'));
    await fireEvent.press(view.getByLabelText('Confirmar'));

    const cambio = await waitFor(() => {
      const call = api.lastCall('/academic/courses/11/status', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(cambio.init.body)).status).toBe('DISPONIBLE');
  });

  it('editar un curso precarga sus datos actuales', async () => {
    academicApi();
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Períodos académicos' });
    await fireEvent.press(view.getByLabelText('Cursos'));

    await fireEvent.press(view.getByLabelText('Editar el curso MAT-101'));

    expect(view.getByLabelText('Código del curso').props.value).toBe('MAT-101');
    expect(view.getByLabelText('Cupo').props.value).toBe('30');
  });

  it('los cortes de evaluación de un curso se abren en su propia pantalla', async () => {
    academicApi();
    const view = await render(<AcademicScreen />);
    await view.findByRole('header', { name: 'Períodos académicos' });
    await fireEvent.press(view.getByLabelText('Cursos'));

    await fireEvent.press(view.getByLabelText('Cortes de evaluación de MAT-101'));

    expect(global.routerSpy.push).toHaveBeenCalledWith('/grading?courseId=11');
  });

  it('la barra lateral también lleva a personas y cuentas', async () => {
    academicApi();
    const view = await render(<AcademicScreen />);
    await view.findByLabelText('Estudiantes y docentes');

    await fireEvent.press(view.getByLabelText('Estudiantes y docentes'));
    expect(global.routerSpy.push).toHaveBeenCalledWith('/people');

    await fireEvent.press(view.getByLabelText('Cuentas y roles'));
    expect(global.routerSpy.push).toHaveBeenCalledWith('/accounts');
  });
});
