import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AdminMobileNav } from '../components/AdminMobileNav';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EntranceView } from '../components/EntranceView';
import { ServerMessage, userMessage } from '../lib/errors';

describe('diálogo de confirmación', () => {
  const base = { title: 'Dar de baja', message: 'La persona perderá el acceso.',
    onCancel: jest.fn(), onConfirm: jest.fn() };

  it('oculto no muestra el título ni los botones', async () => {
    const view = await render(<ConfirmDialog {...base} visible={false} />);

    expect(view.queryByText('Dar de baja')).toBeNull();
    expect(view.queryByLabelText('Cancelar')).toBeNull();
  });

  it('visible muestra el título, el mensaje y las dos salidas', async () => {
    const view = await render(<ConfirmDialog {...base} visible />);

    expect(view.getByText('Dar de baja')).toBeTruthy();
    expect(view.getByText('La persona perderá el acceso.')).toBeTruthy();
    expect(view.getByLabelText('Cancelar')).toBeTruthy();
    expect(view.getByLabelText('Confirmar')).toBeTruthy();
  });

  it('cancelar y confirmar avisan a quien lo abrió', async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    const view = await render(
      <ConfirmDialog {...base} visible onCancel={onCancel} onConfirm={onConfirm} />);

    await fireEvent.press(view.getByLabelText('Cancelar'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await fireEvent.press(view.getByLabelText('Confirmar'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('una acción destructiva usa la etiqueta que se le pasa', async () => {
    const view = await render(
      <ConfirmDialog {...base} visible destructive confirmLabel="Dar de baja ahora" />);

    expect(view.getByLabelText('Dar de baja ahora')).toBeTruthy();
    expect(view.queryByLabelText('Confirmar')).toBeNull();
  });
});

describe('navegación del administrador', () => {
  it('ofrece los cuatro módulos', async () => {
    const view = await render(<AdminMobileNav active="people" />);

    for (const etiqueta of ['Personas', 'Cuentas', 'Oferta académica', 'Matrículas']) {
      expect(view.getByText(etiqueta)).toBeTruthy();
    }
  });

  it('marca como seleccionado solo el módulo activo', async () => {
    const view = await render(<AdminMobileNav active="accounts" />);

    const seleccionados = view.getAllByRole('button')
      .filter(node => node.props.accessibilityState?.selected === true);

    expect(seleccionados).toHaveLength(1);
  });

  it('cada módulo navega a su ruta', async () => {
    const view = await render(<AdminMobileNav active="people" />);

    await fireEvent.press(view.getByText('Matrículas'));

    expect(global.routerSpy.push).toHaveBeenCalledWith('/academic?section=enrollments');
  });
});

describe('vista con entrada animada', () => {
  it('muestra su contenido', async () => {
    const view = await render(<EntranceView><Text>Contenido visible</Text></EntranceView>);

    expect(view.getByText('Contenido visible')).toBeTruthy();
  });
});

describe('mensajes de error que ve el usuario', () => {
  it('el mensaje del servidor se muestra tal cual', () => {
    expect(userMessage(new ServerMessage('El enlace ya caducó.')))
      .toBe('El enlace ya caducó.');
  });

  it('un fallo de red se traduce a un aviso genérico', () => {
    expect(userMessage(new Error('socket cerrado en localhost:8080')))
      .toBe('No se pudo conectar con el servidor.');
  });

  it('un mensaje de servidor vacío cae en el aviso genérico', () => {
    expect(userMessage(new ServerMessage('   '))).toBe('No se pudo conectar con el servidor.');
  });

  it('lo que no es un error tampoco se muestra', () => {
    expect(userMessage({ message: 'detalle interno' })).toBe('No se pudo conectar con el servidor.');
    expect(userMessage(undefined)).toBe('No se pudo conectar con el servidor.');
  });

  it('cada pantalla puede dar su propio aviso de reserva', () => {
    expect(userMessage(new Error('x'), 'No se pudo crear la cuenta.'))
      .toBe('No se pudo crear la cuenta.');
  });
});
