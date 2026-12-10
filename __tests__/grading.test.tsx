import { fireEvent, render, waitFor } from '@testing-library/react-native';
import GradingScreen from '../app/grading';
import { session, stubApi } from './apiStub';

const curso = { courseId: '11', code: 'MAT-101', name: 'Matemáticas I',
  periodName: 'Segundo semestre 2026' };
const otroCurso = { courseId: '12', code: 'FIS-201', name: 'Física II',
  periodName: 'Segundo semestre 2026' };

const cortesVigentes = { ok: true, body: { canEdit: true, gradeCount: 0, items: [
  { cutId: '1', number: 1, weight: 40, description: 'Primer corte' },
  { cutId: '2', number: 2, weight: 60, description: 'Segundo corte' }] } };

function gradingApi(extra: Record<string, unknown> = {}) {
  return stubApi({
    '/identity/sessions/me': session('ADMINISTRADOR'),
    '/academic/courses': { ok: true, body: { items: [curso, otroCurso] } },
    '/academic/courses/11/cuts': cortesVigentes,
    '/academic/courses/12/cuts': { ok: true, body: { canEdit: true, gradeCount: 0, items: [] } },
    ...extra,
  } as never);
}

describe('pantalla de cortes y ponderaciones', () => {
  it('carga los cortes del curso que llega en la ruta', async () => {
    gradingApi();
    global.searchParams = { courseId: '11' };

    const view = await render(<GradingScreen />);

    expect(await view.findByLabelText('Porcentaje del corte 1')).toBeTruthy();
    expect(view.getByLabelText('Porcentaje del corte 1').props.value).toBe('40');
    expect(view.getByLabelText('Descripción del corte 2').props.value).toBe('Segundo corte');
  });

  it('un curso sin cortes recibe una propuesta que ya suma cien', async () => {
    gradingApi();
    global.searchParams = { courseId: '12' };

    const view = await render(<GradingScreen />);

    expect(await view.findByLabelText('Total 100 por ciento')).toBeTruthy();
  });

  it('un curso ajeno en la ruta no se abre: cae en el primero de la lista', async () => {
    const api = gradingApi();
    global.searchParams = { courseId: '999' };

    await render(<GradingScreen />);

    await waitFor(() => expect(api.lastCall('/academic/courses/11/cuts')).toBeDefined());
    expect(api.lastCall('/academic/courses/999/cuts')).toBeUndefined();
  });

  it('sin sesión devuelve al inicio', async () => {
    stubApi({ '/identity/sessions/me': { ok: false, status: 401, body: {} } });

    await render(<GradingScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/'));
  });

  it('un docente es enviado a su propio panel', async () => {
    stubApi({ '/identity/sessions/me': session('DOCENTE') } as never);

    await render(<GradingScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/teacher'));
  });

  it('un estudiante es enviado a su panel', async () => {
    stubApi({ '/identity/sessions/me': session('ESTUDIANTE') } as never);

    await render(<GradingScreen />);

    await waitFor(() => expect(global.routerSpy.replace).toHaveBeenCalledWith('/student'));
  });

  it('sin cursos invita a crear uno antes de configurar cortes', async () => {
    stubApi({ '/identity/sessions/me': session('ADMINISTRADOR'),
      '/academic/courses': { ok: true, body: { items: [] } } } as never);

    const view = await render(<GradingScreen />);

    expect(await view.findByText(/Crea un curso antes de configurar/i)).toBeTruthy();
  });

  it('no deja guardar mientras las ponderaciones no sumen cien', async () => {
    gradingApi();
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.changeText(view.getByLabelText('Porcentaje del corte 1'), '10');

    expect(view.getByLabelText('Total 70 por ciento')).toBeTruthy();
    expect(view.getByLabelText('Guardar ponderaciones').props.accessibilityState?.disabled)
      .toBe(true);
  });

  it('guarda las ponderaciones cuando suman exactamente cien', async () => {
    const api = gradingApi();
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.changeText(view.getByLabelText('Porcentaje del corte 1'), '30');
    await fireEvent.changeText(view.getByLabelText('Porcentaje del corte 2'), '70');
    await fireEvent.press(view.getByLabelText('Guardar ponderaciones'));

    const guardado = await waitFor(() => {
      const call = api.lastCall('/academic/courses/11/cuts', 'PATCH');
      expect(call).toBeDefined();
      return call!;
    });
    expect(JSON.parse(String(guardado.init.body))).toEqual({ items: [
      { weight: 30, description: 'Primer corte' },
      { weight: 70, description: 'Segundo corte' }] });
  });

  it('el aviso de guardado sigue visible después de recargar los cortes', async () => {
    gradingApi({ 'PATCH /academic/courses/11/cuts': { ok: true, body: {} } });
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.press(view.getByLabelText('Guardar ponderaciones'));

    expect(await view.findByText('Ponderaciones guardadas correctamente.')).toBeTruthy();
  });

  it('añadir un corte crea una fila nueva', async () => {
    gradingApi();
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.press(view.getByLabelText('Añadir corte de evaluación'));

    expect(view.getByLabelText('Porcentaje del corte 3')).toBeTruthy();
  });

  it('con notas ya registradas la estructura queda bloqueada', async () => {
    gradingApi({ '/academic/courses/11/cuts': { ok: true, body: { canEdit: false,
      gradeCount: 12, items: [{ cutId: '1', number: 1, weight: 100, description: 'Único corte' }] } } });
    global.searchParams = { courseId: '11' };

    const view = await render(<GradingScreen />);

    expect((await view.findByLabelText('Guardar ponderaciones'))
      .props.accessibilityState?.disabled).toBe(true);
    expect(view.getByLabelText('Añadir corte de evaluación')
      .props.accessibilityState?.disabled).toBe(true);
  });

  it('cambiar de curso carga sus propios cortes', async () => {
    const api = gradingApi();
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.press(view.getByLabelText('FIS-201, Física II'));

    await waitFor(() => expect(api.lastCall('/academic/courses/12/cuts')).toBeDefined());
  });

  it('muestra el motivo cuando el servicio rechaza los cortes', async () => {
    gradingApi({ '/academic/courses/11/cuts': { ok: false, status: 409,
      body: { message: 'El período ya está cerrado.' } } });
    global.searchParams = { courseId: '11' };

    const view = await render(<GradingScreen />);

    expect(await view.findByText('El período ya está cerrado.')).toBeTruthy();
  });

  it('se puede volver a la lista de cursos', async () => {
    gradingApi();
    global.searchParams = { courseId: '11' };
    const view = await render(<GradingScreen />);
    await view.findByLabelText('Porcentaje del corte 1');

    await fireEvent.press(view.getByLabelText('Volver a cursos'));

    expect(global.routerSpy.replace).toHaveBeenCalledWith('/academic?section=courses');
  });
});
