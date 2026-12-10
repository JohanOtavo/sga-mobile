import { fireEvent, render, waitFor } from '@testing-library/react-native';
import StudentScreen from '../app/student';
import TeacherScreen from '../app/teacher';
import { session, stubApi } from './apiStub';

const marca = { ok: true, body: { institutionName: 'SGA', logoUrl: null,
  primaryColor: '#183153', accentColor: '#25B8B0' } };

const cursoDelEstudiante = {
  enrollmentId: '501', courseId: '11', courseCode: 'MAT-101', courseName: 'Matemáticas I',
  credits: 3, periodCode: '2026-2', periodName: 'Segundo semestre 2026', periodStatus: 'ACTIVO',
  status: 'ACTIVA', weightedContribution: '2.4', finalGrade: null, approved: null, complete: false,
  grades: [
    { cutId: '1', number: 1, weight: 40, description: 'Primer corte', value: '4.0', status: 'REGISTRADA' },
    { cutId: '2', number: 2, weight: 60, description: 'Segundo corte', value: null, status: 'PENDIENTE' },
  ],
};

describe('portal del estudiante', () => {
  it('muestra cada curso con sus cortes y el acumulado', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true,
        body: { items: [cursoDelEstudiante], periodAverage: '4.0' } } } as never);

    const view = await render(<StudentScreen />);

    expect(await view.findByText('Matemáticas I')).toBeTruthy();
    expect(view.getByLabelText('Corte 1: 4.0')).toBeTruthy();
    expect(view.getByLabelText('Acumulado 2.4')).toBeTruthy();
  });

  it('un corte sin nota aparece pendiente, no como cero', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true,
        body: { items: [cursoDelEstudiante], periodAverage: null } } } as never);

    const view = await render(<StudentScreen />);

    expect(await view.findByLabelText('Corte 2: pendiente')).toBeTruthy();
    expect(view.getByText('PENDIENTE')).toBeTruthy();
  });

  it('el promedio del período solo aparece cuando el servicio lo entrega', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true,
        body: { items: [cursoDelEstudiante], periodAverage: null } } } as never);

    const view = await render(<StudentScreen />);
    await view.findByText('Matemáticas I');

    expect(view.queryByText('PROMEDIO DEL PERÍODO')).toBeNull();
  });

  it('un curso finalizado muestra la nota final y si aprobó', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true, body: { periodAverage: '3.8', items: [{
        ...cursoDelEstudiante, status: 'FINALIZADA', finalGrade: '3.8',
        approved: true, complete: true }] } } } as never);

    const view = await render(<StudentScreen />);

    expect(await view.findByLabelText('Nota final 3.8')).toBeTruthy();
    expect(view.getByText(/Aprobado · período cerrado/)).toBeTruthy();
  });

  it('sin matrículas lo dice en lugar de una pantalla vacía', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true, body: { items: [], periodAverage: null } } } as never);

    const view = await render(<StudentScreen />);

    expect(await view.findByText(/Aún no tienes matrículas académicas/)).toBeTruthy();
  });

  it('un administrador es enviado a la administración académica', async () => {
    stubApi({ '/identity/branding': marca,
      '/identity/sessions/me': session('ADMINISTRADOR') } as never);

    await render(<StudentScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/academic'));
  });

  it('sin sesión devuelve al inicio', async () => {
    stubApi({ '/identity/branding': marca,
      '/identity/sessions/me': { ok: false, status: 401, body: {} } } as never);

    await render(<StudentScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('muestra el motivo cuando el servicio rechaza las calificaciones', async () => {
    stubApi({ '/identity/branding': marca, '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: false, status: 503,
        body: { message: 'El servicio académico no responde.' } } } as never);

    const view = await render(<StudentScreen />);

    expect(await view.findByText('El servicio académico no responde.')).toBeTruthy();
  });

  it('cerrar sesión borra la sesión y vuelve al inicio', async () => {
    const api = stubApi({ '/identity/branding': marca,
      '/identity/sessions/me': session('ESTUDIANTE'),
      '/academic/student/grades': { ok: true, body: { items: [], periodAverage: null } },
      '/identity/sessions/current': { ok: true, body: {} } } as never);
    const view = await render(<StudentScreen />);
    await view.findByText(/Aún no tienes matrículas/);

    await fireEvent.press(view.getByLabelText('Cerrar sesión'));

    await waitFor(() => expect(api.lastCall('/identity/sessions/current', 'DELETE')).toBeDefined());
    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });
});

const cursoDocente = { courseId: '11', code: 'MAT-101', name: 'Matemáticas I',
  periodName: 'Segundo semestre 2026', periodStatus: 'ACTIVO', credits: 3, enrolled: 2 };

const libro = { ok: true, body: {
  cuts: [{ cutId: '1', number: 1, weight: 40, description: 'Primer corte' },
    { cutId: '2', number: 2, weight: 60, description: 'Segundo corte' }],
  students: [{ enrollmentId: '501', studentPersonId: '7', studentName: 'Ana María Rojas',
    grades: [{ cutId: '1', value: '4.0', status: 'REGISTRADA' },
      { cutId: '2', value: null, status: 'PENDIENTE' }] }] } };

function teacherApi(extra: Record<string, unknown> = {}) {
  return stubApi({
    '/identity/branding': marca,
    '/identity/sessions/me': session('DOCENTE', '8'),
    '/academic/teacher/courses': { ok: true, body: { items: [cursoDocente] } },
    '/academic/teacher/courses/11/gradebook': libro,
    ...extra,
  } as never);
}

describe('aula docente', () => {
  it('abre el primer curso con su lista y sus cortes', async () => {
    teacherApi();

    const view = await render(<TeacherScreen />);

    expect(await view.findByText('Ana María Rojas')).toBeTruthy();
    expect(view.getByLabelText('Nota de Ana María Rojas, corte 1, Primer corte').props.value)
      .toBe('4.0');
    expect(view.getByLabelText('Nota de Ana María Rojas, corte 2, Segundo corte').props.value)
      .toBe('');
  });

  it('guarda solo las notas escritas y deja las vacías como pendientes', async () => {
    const api = teacherApi({ 'PATCH /academic/teacher/courses/11/grades': libro });
    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Guardar calificaciones del curso'));

    const guardado = await waitFor(() => {
      const call = api.lastCall('/academic/teacher/courses/11/grades', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(guardado.init.body))).toEqual({
      items: [{ enrollmentId: '501', cutId: '1', value: 4 }] });
  });

  it('acepta la coma decimal que se escribe en el teclado', async () => {
    const api = teacherApi({ 'PATCH /academic/teacher/courses/11/grades': libro });
    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.changeText(
      view.getByLabelText('Nota de Ana María Rojas, corte 2, Segundo corte'), '3,5');
    await fireEvent.press(view.getByLabelText('Guardar calificaciones del curso'));

    const guardado = await waitFor(() => {
      const call = api.lastCall('/academic/teacher/courses/11/grades', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(guardado.init.body)).items)
      .toContainEqual({ enrollmentId: '501', cutId: '2', value: 3.5 });
  });

  it('un período cerrado deja el libro en solo lectura', async () => {
    teacherApi({ '/academic/teacher/courses': { ok: true,
      body: { items: [{ ...cursoDocente, periodStatus: 'CERRADO' }] } } });

    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    expect(view.getByText(/solo lectura/i)).toBeTruthy();
    expect(view.getByLabelText('Guardar calificaciones del curso')
      .props.accessibilityState?.disabled).toBe(true);
    expect(view.getByLabelText('Nota de Ana María Rojas, corte 1, Primer corte')
      .props.editable).toBe(false);
  });

  it('sin cortes configurados avisa en lugar de mostrar una tabla vacía', async () => {
    teacherApi({ '/academic/teacher/courses/11/gradebook': { ok: true,
      body: { cuts: [], students: [] } } });

    const view = await render(<TeacherScreen />);

    expect(await view.findByText(/aún no ha configurado los porcentajes/i)).toBeTruthy();
  });

  it('sin cursos asignados lo dice', async () => {
    teacherApi({ '/academic/teacher/courses': { ok: true, body: { items: [] } } });

    const view = await render(<TeacherScreen />);

    expect(await view.findByText(/Aún no tienes cursos asignados/)).toBeTruthy();
  });

  it('un estudiante es enviado a su portal', async () => {
    stubApi({ '/identity/branding': marca,
      '/identity/sessions/me': session('ESTUDIANTE') } as never);

    await render(<TeacherScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/student'));
  });

  it('muestra el motivo cuando el guardado falla', async () => {
    teacherApi({ 'PATCH /academic/teacher/courses/11/grades': { ok: false, status: 422,
      body: { message: 'Una nota está fuera del rango permitido.' } } });
    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Guardar calificaciones del curso'));

    expect(await view.findByText('Una nota está fuera del rango permitido.')).toBeTruthy();
  });

  it('confirma el guardado y menciona la auditoría', async () => {
    teacherApi({ 'PATCH /academic/teacher/courses/11/grades': libro });
    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Guardar calificaciones del curso'));

    expect(await view.findByText('Calificaciones guardadas y auditadas.')).toBeTruthy();
  });

  it('cerrar sesión borra la sesión y vuelve al inicio', async () => {
    const api = teacherApi({ '/identity/sessions/current': { ok: true, body: {} } });
    const view = await render(<TeacherScreen />);
    await view.findByText('Ana María Rojas');

    await fireEvent.press(view.getByLabelText('Cerrar sesión'));

    await waitFor(() => expect(api.lastCall('/identity/sessions/current', 'DELETE')).toBeDefined());
    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });
});
