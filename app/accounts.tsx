import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AdminMobileNav } from '../components/AdminMobileNav';
import { EntranceView } from '../components/EntranceView';
import { ServerMessage, userMessage } from '../lib/errors';

const API = Platform.select({ web: '/api/v1/identity', default: `${process.env.EXPO_PUBLIC_API_BASE_URL ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8081/v1/identity`}` })!;
type Role = 'ADMINISTRADOR' | 'DOCENTE' | 'ESTUDIANTE';
type Account = { accountId: string; personId: string; email: string; role: Role; status: 'ACTIVO' | 'INACTIVO'; mustChangePassword: boolean; lastAccessAt: string | null; createdAt: string };
type Confirmation = { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void };
const roles: Role[] = ['ADMINISTRADOR', 'DOCENTE', 'ESTUDIANTE'];
const labels: Record<Role, string> = { ADMINISTRADOR: 'Administrador', DOCENTE: 'Docente', ESTUDIANTE: 'Estudiante' };
const csrfHeaders = (token: string) => ({ 'X-CSRF-Token': token, ...(Platform.OS === 'web' ? {} : { 'X-SGA-Native-Client': 'true' }) });

export default function AccountsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const desktop = width >= 1040;
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const [csrf, setCsrf] = useState('');
  const [role, setRole] = useState<Role | 'TODOS'>('TODOS');
  const [status, setStatus] = useState<'TODOS' | 'ACTIVO' | 'INACTIVO'>('TODOS');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showBranding, setShowBranding] = useState(false);
  const [brandName, setBrandName] = useState('SGA · Grupo 6');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#183153');
  const [accentColor, setAccentColor] = useState('#25B8B0');
  const [personId, setPersonId] = useState('');
  const [email, setEmail] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('ESTUDIANTE');
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (search.trim()) params.set('email', search.trim());
    if (role !== 'TODOS') params.set('role', role);
    if (status !== 'TODOS') params.set('status', status);
    return params.toString();
  }, [search, role, status, page]);

  async function load() {
    setLoading(true);
    try {
      const brandResponse = await fetch(`${API}/branding`);
      if (brandResponse.ok) {
        const brand = await brandResponse.json();
        setBrandName(brand.institutionName ?? 'SGA · Grupo 6'); setLogoUrl(brand.logoUrl ?? '');
        setPrimaryColor(brand.primaryColor ?? '#183153'); setAccentColor(brand.accentColor ?? '#25B8B0');
      }
      const session = await fetch(`${API}/sessions/me`, { credentials: 'include' });
      if (!session.ok) { router.replace('/'); return; }
      const current = await session.json();
      if (current.mustChangePassword) { setCsrf(current.csrfToken); setMessage('PASSWORD_CHANGE_REQUIRED'); setLoading(false); return; }
      if (current.role !== 'ADMINISTRADOR') { setMessage('Esta vista está disponible para administración.'); setLoading(false); return; }
      setCsrf(current.csrfToken);
      const response = await fetch(`${API}/accounts?${query}`, { credentials: 'include' });
      const payload = await response.json();
      if (!response.ok) throw new ServerMessage(payload.message ?? 'No se pudieron cargar las cuentas.');
      setAccounts(payload.items ?? []);
      setTotalAccounts(payload.total ?? payload.items.length);
      setMessage('');
    } catch (error) {
      setMessage(userMessage(error, 'No se pudo conectar con el servicio.'));
    } finally { setLoading(false); }
  }

  // Refresh account results when the search filters change.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [query]);

  async function patchAccount(account: Account, path: 'role' | 'status') {
    setMessage('');
    const body = path === 'role'
      ? { role: roles[(roles.indexOf(account.role) + 1) % roles.length] }
      : { status: account.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' };
    try {
      const response = await fetch(`${API}/accounts/${account.accountId}/${path}`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No fue posible guardar el cambio.');
      await load();
      setMessage('Los cambios de la cuenta se guardaron.');
    } catch (error) { setMessage(userMessage(error, 'No se pudo actualizar la cuenta.')); }
  }

  function confirmRoleChange(account: Account) {
    const nextRole = roles[(roles.indexOf(account.role) + 1) % roles.length];
    setConfirmation({
      title: 'Cambiar rol de la cuenta',
      message: `El rol de ${account.email} cambiará de ${labels[account.role]} a ${labels[nextRole]}.`,
      confirmLabel: 'Cambiar rol',
      onConfirm: () => { setConfirmation(null); void patchAccount(account, 'role'); },
    });
  }

  async function createAccount() {
    setSaving(true); setMessage('');
    try {
      const response = await fetch(`${API}/accounts`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) },
        body: JSON.stringify({ personId, email, role: newRole, temporaryPassword }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No se pudo crear la cuenta.');
      setShowCreate(false); setPersonId(''); setEmail(''); setTemporaryPassword('');
      await load();
      setMessage('Cuenta creada. La persona deberá cambiar su contraseña al ingresar.');
    } catch (error) { setMessage(userMessage(error, 'No se pudo crear la cuenta.')); }
    finally { setSaving(false); }
  }

  async function saveBranding() {
    setSaving(true); setMessage('');
    try {
      const response = await fetch(`${API}/branding`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body: JSON.stringify({ institutionName: brandName, logoUrl: logoUrl || null, primaryColor, accentColor }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No se pudo guardar la marca institucional.');
      setBrandName(payload.institutionName); setLogoUrl(payload.logoUrl ?? ''); setPrimaryColor(payload.primaryColor); setAccentColor(payload.accentColor);
      setMessage('La marca institucional quedó actualizada.');
    } catch (error) { setMessage(userMessage(error, 'No se pudo guardar la marca.')); }
    finally { setSaving(false); }
  }

  async function changeBootstrapPassword() {
    try {
      const response = await fetch(`${API}/me/password`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json', ...csrfHeaders(csrf) }, body: JSON.stringify({ currentPassword, newPassword }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ServerMessage(payload?.message ?? 'No se pudo cambiar la contraseña.');
      setMessage(''); await load();
    } catch (error) { setMessage(userMessage(error, 'No se pudo cambiar la contraseña.')); }
  }

  async function signOut() {
    try { await fetch(`${API}/sessions/current`, { method: 'DELETE', credentials: 'include', headers: csrfHeaders(csrf) }); }
    finally { router.replace('/'); }
  }

  return (
      <EntranceView style={styles.root}>
      <View style={[styles.topbar, !desktop && styles.topbarMobile]}>
        <View style={styles.brand}><View style={[styles.mark, { backgroundColor: primaryColor }]}><Text style={styles.markText}>{brandName.trim().charAt(0).toUpperCase() || 'S'}</Text></View><Text style={styles.brandTitle}>{brandName || 'SGA'}</Text><Text style={styles.brandSub}>Administración</Text></View>
        <View style={[styles.topActions, !desktop && styles.topActionsMobile]}><Text style={styles.adminPill}>ADMINISTRADORA</Text>{desktop && <Text style={styles.userName}>Laura Restrepo</Text>}<Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => void signOut()}><Text style={styles.signOut}>Cerrar sesión</Text></Pressable></View>
      </View>
      {!desktop && <AdminMobileNav active="accounts" />}
      <View style={[styles.layout, !desktop && styles.layoutMobile]}>
        {desktop && <View style={styles.sidebar}>
          <SideGroup title="PERSONAS" /><SideLink label="Estudiantes" onPress={() => router.push('/people')} /><SideLink label="Docentes" onPress={() => router.push('/people')} /><SideLink label="Cuentas y roles" active />
          <SideGroup title="OFERTA ACADÉMICA" /><SideLink label="Períodos" onPress={() => router.push('/academic?section=periods')} /><SideLink label="Cursos" onPress={() => router.push('/academic?section=courses')} />
          <SideGroup title="MATRÍCULA" /><SideLink label="Matricular" onPress={() => router.push('/academic?section=enrollments')} /><SideLink label="Listas de clase" onPress={() => router.push('/academic?section=enrollments')} />
          <SideGroup title="PANEL" /><SideLink label="Resumen" />
        </View>}
        <ScrollView style={[styles.content, !desktop && styles.contentMobile]} contentContainerStyle={[styles.contentInner, !desktop && styles.contentInnerMobile]} keyboardShouldPersistTaps="handled">
          <Text style={styles.breadcrumb}>Panel › Cuentas y roles</Text>
          <View style={[styles.headingRow, !desktop && styles.headingRowMobile]}><View style={styles.headingCopy}><Text accessibilityRole="header" style={styles.title}>Cuentas de acceso</Text><Text style={styles.subtitle}>Administra permisos y acceso institucional.</Text></View><Pressable accessibilityRole="button" style={[styles.primaryButton, !desktop && styles.primaryButtonMobile]} onPress={() => setShowCreate(!showCreate)}><Text style={styles.primaryButtonText}>{showCreate ? 'Cancelar' : '+ Nueva cuenta'}</Text></Pressable></View>
          <InfoBox title="Las contraseñas no se pueden consultar, solo restablecer." text="El sistema almacena únicamente resúmenes criptográficos; nunca el texto original (ADR-007)." />

          {message === 'PASSWORD_CHANGE_REQUIRED' ? <View style={styles.card}><Text style={styles.sectionTitle}>Actualiza tu contraseña temporal</Text><Text style={styles.help}>Este cambio es necesario para activar tu cuenta administradora.</Text><TextInput style={styles.input} accessibilityLabel="Contraseña temporal actual" placeholder="Contraseña temporal actual" secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} /><TextInput style={styles.input} accessibilityLabel="Nueva contraseña (mínimo 8 caracteres)" placeholder="Nueva contraseña (mínimo 8 caracteres)" secureTextEntry value={newPassword} onChangeText={setNewPassword} /><Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => void changeBootstrapPassword()}><Text style={styles.primaryButtonText}>Guardar contraseña</Text></Pressable></View> : null}

          {showCreate && <View style={styles.card}><Text style={styles.sectionTitle}>Crear cuenta de acceso</Text><Text style={styles.help}>La cuenta queda vinculada a una persona activa y exige cambio de contraseña en el primer ingreso.</Text><View style={[styles.createFields, !desktop && styles.createFieldsMobile]}><TextInput style={[styles.input, styles.field]} accessibilityLabel="ID de persona" placeholder="ID de persona" keyboardType="numeric" value={personId} onChangeText={setPersonId} /><TextInput style={[styles.input, styles.field]} accessibilityLabel="Correo institucional" placeholder="Correo institucional" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} /><TextInput style={[styles.input, styles.field]} accessibilityLabel="Contraseña temporal" placeholder="Contraseña temporal" secureTextEntry value={temporaryPassword} onChangeText={setTemporaryPassword} /></View><View style={styles.chipRow}>{roles.map(item => <FilterChip key={item} label={labels[item]} active={newRole === item} onPress={() => setNewRole(item)} />)}</View><Pressable accessibilityRole="button" style={[styles.primaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void createAccount()}><Text style={styles.primaryButtonText}>{saving ? 'Guardando…' : 'Crear cuenta'}</Text></Pressable></View>}

          <View style={styles.card}>
          <View style={[styles.filters, !desktop && styles.filtersMobile]}><View style={styles.searchField}><Text style={styles.filterLabel}>Buscar por correo</Text><TextInput style={styles.input} accessibilityLabel="nombre@institucion.edu.co" placeholder="nombre@institucion.edu.co" value={search} onChangeText={value => { setSearch(value); setPage(0); }} autoCapitalize="none" /></View><View style={styles.filterControl}><Text style={styles.filterLabel}>Rol</Text><View style={styles.chipRow}>{(['TODOS', ...roles] as const).map(item => <FilterChip key={item} label={item === 'TODOS' ? 'Todos' : labels[item]} active={role === item} onPress={() => { setRole(item); setPage(0); }} />)}</View></View><View style={styles.filterControl}><Text style={styles.filterLabel}>Estado</Text><View style={styles.chipRow}>{(['TODOS', 'ACTIVO', 'INACTIVO'] as const).map(item => <FilterChip key={item} label={item === 'TODOS' ? 'Todos' : item === 'ACTIVO' ? 'Activa' : 'Inactiva'} active={status === item} onPress={() => { setStatus(item); setPage(0); }} />)}</View></View></View>
          </View>
          <Text style={styles.resultCount}>{loading ? 'Cargando cuentas…' : `${totalAccounts} cuentas encontradas`}</Text>
          {message && message !== 'PASSWORD_CHANGE_REQUIRED' ? <Text accessibilityRole="alert" style={styles.notice}>{message}</Text> : null}

          {loading ? <ActivityIndicator accessibilityLabel="Cargando información" color="#286fc0" style={{ margin: 32 }} /> : <View style={styles.tableCard}>
            <Text style={styles.tableIntro}>Una cuenta por persona. El correo es el usuario de acceso (RN-02).</Text>
            {desktop && <View style={styles.tableHeader}><Text style={[styles.th, styles.colEmail]}>CORREO</Text><Text style={[styles.th, styles.colPerson]}>PERSONA</Text><Text style={[styles.th, styles.colRole]}>ROL</Text><Text style={[styles.th, styles.colAccess]}>ÚLTIMO ACCESO</Text><Text style={[styles.th, styles.colState]}>ESTADO</Text><Text style={[styles.th, styles.colActions]}>ACCIONES</Text></View>}
            {accounts.map(account => <View key={account.accountId} style={[styles.row, !desktop && styles.rowMobile]}>
              <View style={styles.colEmail}><Text style={styles.email}>{account.email}</Text><Text style={styles.mobileMeta}>Persona #{account.personId}</Text></View>
              {desktop && <Text style={styles.colPerson}>Persona #{account.personId}</Text>}
              <View style={styles.colRole}><View style={styles.rolePill}><Text style={styles.roleText}>{labels[account.role]}</Text></View>{!desktop && <Text style={styles.mobileMeta}>{account.lastAccessAt ? new Date(account.lastAccessAt).toLocaleString() : 'Nunca ingresó'}</Text>}</View>
              {desktop && <Text style={styles.colAccess}>{account.lastAccessAt ? new Date(account.lastAccessAt).toLocaleString() : 'Nunca'}</Text>}
              <View style={styles.colState}><View style={[styles.statePill, account.status === 'ACTIVO' ? styles.stateActive : styles.stateInactive]}><Text style={[styles.stateText, account.status === 'ACTIVO' ? styles.stateActiveText : styles.stateInactiveText]}>{account.status === 'ACTIVO' ? 'Activa' : 'Inactiva'}</Text></View>{account.mustChangePassword && <Text style={styles.tempText}>Cambio pendiente</Text>}</View>
              <View style={[styles.colActions, !desktop && styles.actionsMobile]}><Pressable style={styles.actionButton} accessibilityRole="button" accessibilityLabel={`Cambiar el rol de ${account.email}`} onPress={() => confirmRoleChange(account)}><Text style={styles.actionLink}>Cambiar rol</Text></Pressable><Pressable style={styles.actionButton} accessibilityRole="button" accessibilityLabel={`${account.status === 'ACTIVO' ? 'Desactivar' : 'Activar'} la cuenta de ${account.email}`} onPress={() => setConfirmation({ title: account.status === 'ACTIVO' ? 'Desactivar cuenta' : 'Activar cuenta', message: account.status === 'ACTIVO' ? `Se revocará el acceso de ${account.email}. Puedes reactivarla después.` : `Se habilitará nuevamente el acceso de ${account.email}.`, confirmLabel: account.status === 'ACTIVO' ? 'Desactivar' : 'Activar', destructive: account.status === 'ACTIVO', onConfirm: () => { setConfirmation(null); void patchAccount(account, 'status'); } })}><Text style={[styles.actionLink, account.status === 'ACTIVO' && styles.dangerLink]}>{account.status === 'ACTIVO' ? 'Desactivar' : 'Activar'}</Text></Pressable></View>
            </View>)}
            {!accounts.length && !loading && <Text style={styles.empty}>No hay cuentas para los filtros seleccionados.</Text>}
          </View>}
          {!loading && totalAccounts > pageSize && <View style={styles.pagination}><Text style={styles.paginationMeta}>Página {page + 1} de {Math.ceil(totalAccounts / pageSize)} · {totalAccounts} registros</Text><View style={styles.paginationControls}><Pressable accessibilityRole="button" accessibilityLabel="Página anterior" disabled={page === 0} onPress={() => setPage(value => Math.max(0, value - 1))} style={[styles.pageButton, page === 0 && styles.pageButtonDisabled]}><Text style={styles.pageButtonText}>‹ Anterior</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Página siguiente" disabled={(page + 1) * pageSize >= totalAccounts} onPress={() => setPage(value => value + 1)} style={[styles.pageButton, (page + 1) * pageSize >= totalAccounts && styles.pageButtonDisabled]}><Text style={styles.pageButtonText}>Siguiente ›</Text></Pressable></View></View>}
          <InfoBox title="El usuario puede restablecer su contraseña por sí mismo." text="Desde la pantalla de acceso, la opción Olvidé mi contraseña enviará un enlace al correo institucional." />
          <View style={styles.card}>
            <View style={styles.headingRow}><View><Text style={styles.sectionTitle}>Identidad institucional</Text><Text style={styles.help}>Personaliza el nombre, logotipo y tonalidades para cada institución.</Text></View><Pressable accessibilityRole="button" onPress={() => setShowBranding(!showBranding)}><Text style={styles.actionLink}>{showBranding ? 'Cerrar' : 'Editar marca'}</Text></Pressable></View>
            {showBranding && <><TextInput style={styles.input} accessibilityLabel="Nombre de la institución" placeholder="Nombre de la institución" value={brandName} onChangeText={setBrandName} /><TextInput style={styles.input} accessibilityLabel="URL segura del logotipo (opcional)" placeholder="URL segura del logotipo (opcional)" value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" /><View style={[styles.createFields, !desktop && styles.createFieldsMobile]}><TextInput style={[styles.input, styles.field]} accessibilityLabel="Color principal · #183153" placeholder="Color principal · #183153" value={primaryColor} onChangeText={setPrimaryColor} autoCapitalize="characters" /><TextInput style={[styles.input, styles.field]} accessibilityLabel="Color de acento · #25B8B0" placeholder="Color de acento · #25B8B0" value={accentColor} onChangeText={setAccentColor} autoCapitalize="characters" /><View style={[styles.colorSample, { backgroundColor: primaryColor }]} /><View style={[styles.colorSample, { backgroundColor: accentColor }]} /></View><Pressable accessibilityRole="button" style={[styles.primaryButton, saving && styles.disabled]} disabled={saving} onPress={() => void saveBranding()}><Text style={styles.primaryButtonText}>{saving ? 'Guardando…' : 'Guardar identidad'}</Text></Pressable></>}
          </View>
          <Text style={styles.footerNote}>Las cuentas se desactivan para conservar el historial asociado.</Text>
        </ScrollView>
        </View>
        <ConfirmDialog visible={confirmation !== null} title={confirmation?.title ?? ''} message={confirmation?.message ?? ''} confirmLabel={confirmation?.confirmLabel} destructive={confirmation?.destructive} onCancel={() => setConfirmation(null)} onConfirm={() => confirmation?.onConfirm()} />
      </EntranceView>
  );
}

function SideGroup({ title }: { title: string }) { return <Text style={styles.sideGroup}>{title}</Text>; }
function SideLink({ label, active = false, onPress }: { label: string; active?: boolean; onPress?: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={[styles.sideLink, active && styles.sideActive]}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.sideDot, active && styles.sideDotActive]} /><Text style={[styles.sideText, active && styles.sideTextActive]}>{label}</Text></Pressable>; }
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>; }
function InfoBox({ title, text }: { title: string; text: string }) { return <View style={styles.infoBox}><Text style={styles.infoMark}>i</Text><View style={{flex:1,minWidth:0}}><Text style={styles.infoTitle}>{title}</Text><Text style={styles.infoText}>{text}</Text></View></View>; }

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', minWidth: 0, backgroundColor: '#f3f6fb' }, topbar: { width: '100%', minHeight: 62, paddingHorizontal: 24, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e4eaf2' }, topbarMobile: { height: 'auto', minHeight: 96, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }, mark: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#2172b9', alignItems: 'center', justifyContent: 'center', elevation: 5 }, markText: { color: '#fff', fontWeight: '900', fontSize: 15 }, brandTitle: { color: '#193354', fontWeight: '900', fontSize: 16 }, brandSub: { color: '#77869c', fontSize: 12 }, topActions: { flexDirection: 'row', alignItems: 'center', gap: 16 }, topActionsMobile: { width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, adminPill: { color: '#2769b6', backgroundColor: '#eff6ff', borderColor: '#d9e9fc', overflow: 'hidden', borderWidth: 1, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 6, fontSize: 10, fontWeight: '800' }, userName: { color: '#586a82', fontSize: 11 }, signOut: { color: '#77869c', fontSize: 11 },
  layout: { flex: 1, width: '100%', minWidth: 0, flexDirection: 'row' }, layoutMobile: { width: '100%', flexDirection: 'column' }, sidebar:{width:212,paddingHorizontal:10,paddingVertical:16,backgroundColor:'#12243e',borderRightWidth:1,borderRightColor:'#0d1b30'}, sideGroup: { marginTop: 12, marginBottom: 7, paddingHorizontal: 7, color: '#8697ae', fontSize: 8, fontWeight: '800', letterSpacing: 1.2 }, sideLink: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderRadius: 9 }, sideActive: { backgroundColor: '#1c3658', borderLeftWidth: 3, borderLeftColor: '#49a8e8' }, sideDot: { width: 8, height: 8, borderWidth: 1, borderColor: '#8da1bc', borderRadius: 5 }, sideDotActive: { backgroundColor: '#56d2c1', borderColor: '#56d2c1' }, sideText: { color: '#c0cad9', fontSize: 11 }, sideTextActive: { color: '#fff', fontWeight: '800' },
  content: { flex: 1, minWidth: 0 }, contentMobile: { width: '100%' }, contentInner: { flexGrow: 1, width: '100%', minWidth: 0, paddingHorizontal: 26, paddingTop: 22, paddingBottom: 30 }, contentInnerMobile: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 24 }, breadcrumb: { marginBottom: 12, color: '#8090a6', fontSize: 10 }, headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 15 }, headingRowMobile: { alignItems: 'stretch', flexDirection: 'column', gap: 10 }, headingCopy: { flex: 1, minWidth: 0 }, title: { color: '#1c304c', fontSize: 25, fontWeight: '900', letterSpacing: -.8 }, subtitle: { marginTop: 3, color: '#77869c', fontSize: 12 }, primaryButton: { minHeight: 40, paddingHorizontal: 15, borderRadius: 9, backgroundColor: '#1e4a80', alignItems: 'center', justifyContent: 'center' }, primaryButtonMobile: { width: '100%', alignSelf: 'stretch' }, primaryButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' }, disabled: { opacity: .6 },
  infoBox: { flexDirection: 'row', gap: 11, marginBottom: 13, paddingHorizontal: 14, paddingVertical: 9, borderLeftWidth: 3, borderLeftColor: '#3488d5', borderRadius: 10, backgroundColor: '#e1edf9' }, infoMark: { color: '#1e4a80', fontWeight: '900', fontSize: 14 }, infoContent: { flex: 1, minWidth: 0 }, infoTitle: { color: '#1d3e69', fontSize: 11, fontWeight: '800' }, infoText: { marginTop: 4, color: '#405c7c', fontSize: 10, lineHeight: 16 },
  card: { marginBottom: 10, padding: 14, borderWidth: 1, borderColor: '#e1e8f1', borderRadius: 12, backgroundColor: '#fff', shadowColor: '#183457', shadowOpacity: .04, shadowRadius: 12, elevation: 2 }, sectionTitle: { color: '#203550', fontWeight: '800', fontSize: 16 }, help: { color: '#718199', fontSize: 11, marginTop: 5, marginBottom: 12, lineHeight: 17 }, createFields: { flexDirection: 'row', alignItems: 'center', gap: 9 }, createFieldsMobile: { flexDirection: 'column', alignItems: 'stretch' }, field: { flex: 1 }, colorSample: { width: 27, height: 27, borderRadius: 8, borderWidth: 1, borderColor: '#d8e0ea' }, input: { minHeight: 42, paddingHorizontal: 11, marginTop: 7, marginBottom: 7, borderWidth: 1, borderColor: '#d9e2ee', borderRadius: 8, backgroundColor: '#fff', color: '#253a57', fontSize: 11, outlineOffset: 2 } as never,
  filters: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 }, filtersMobile: { flexDirection: 'column', alignItems: 'stretch' }, searchField: { flex: 1.3 }, filterControl: { flex: 1 }, filterLabel: { color: '#334761', fontWeight: '700', fontSize: 10 }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 }, chip: { borderWidth: 1, borderColor: '#dbe4ef', borderRadius: 18, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#f9fbfd' }, chipActive: { backgroundColor: '#e9f3ff', borderColor: '#b8d4f4' }, chipText: { color: '#687b94', fontSize: 9 }, chipTextActive: { color: '#1e5d9f', fontWeight: '800' }, resultCount: { marginVertical: 11, color: '#596b82', fontSize: 11 }, notice: { marginBottom: 10, color: '#345979', fontSize: 11 },
  tableCard: { flexGrow: 1, marginBottom: 0, overflow: 'hidden', borderWidth: 1, borderColor: '#dfe7f1', borderRadius: 13, backgroundColor: '#fff', shadowColor: '#183457', shadowOpacity: .05, shadowRadius: 15, elevation: 3 }, tableIntro: { paddingHorizontal: 14, paddingVertical: 11, color: '#6f7d91', fontSize: 10 }, tableHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#f4f7fb', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#e1e8f1' }, th: { color: '#75849a', fontSize: 8, fontWeight: '800', letterSpacing: .5 }, row: { minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#e7edf4', gap: 7 }, rowMobile: { flexWrap: 'wrap', paddingHorizontal: 12, paddingVertical: 13, gap: 8 }, colEmail: { flex: 2.05, minWidth: 150 }, colPerson: { flex: 1.55, color: '#2b3d56', fontSize: 10 }, colRole: { flex: 1.05, minWidth: 78 }, colAccess: { flex: 1.25, color: '#40536d', fontSize: 9 }, colState: { flex: 1, minWidth: 80 }, colActions: { width: 166, flexGrow: 0, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }, actionsMobile: { width: '100%', flexDirection: 'row', justifyContent: 'flex-start', borderTopWidth: 1, borderTopColor: '#edf1f6', paddingTop: 8 }, actionButton: { minWidth: 72, minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 7, backgroundColor: '#f7f9fc' }, email: { color: '#21344f', fontSize: 10, fontWeight: '600' }, mobileMeta: { marginTop: 4, color: '#8290a3', fontSize: 9 }, rolePill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 16, backgroundColor: '#f0f2f4' }, roleText: { color: '#56616e', fontSize: 9, fontWeight: '700' }, statePill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 16, borderWidth: 1 }, stateActive: { backgroundColor: '#e8f6ed', borderColor: '#c9ead4' }, stateInactive: { backgroundColor: '#f0f2f4', borderColor: '#e4e7eb' }, stateText: { fontSize: 9, fontWeight: '700' }, stateActiveText: { color: '#27804a' }, stateInactiveText: { color: '#69717c' }, tempText: { marginTop: 4, color: '#a77910', fontSize: 8 }, actionLink: { color: '#2469ac', fontSize: 9, fontWeight: '700' }, dangerLink: { color: '#af5861' }, empty: { paddingVertical: 56, paddingHorizontal: 28, textAlign: 'center', color: '#8190a5', fontSize: 11 }, footerNote: { marginTop: 13, color: '#8a97a9', fontSize: 9 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingHorizontal: 2 }, paginationMeta: { color: '#718099', fontSize: 10 }, paginationControls: { flexDirection: 'row', gap: 7 }, pageButton: { minHeight: 36, minWidth: 92, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: '#dbe4ef', borderRadius: 8, backgroundColor: '#fff' }, pageButtonDisabled: { opacity: .45 }, pageButtonText: { color: '#315f98', fontSize: 10, fontWeight: '700' },
});
