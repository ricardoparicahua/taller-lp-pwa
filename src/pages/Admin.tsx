import { useState } from 'react';
import { Cpu, Database, KeyRound, Pencil, Plus, RotateCcw, Save, ShieldCheck, Smartphone, UserCog } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, Input, Modal, SectionTitle, Select, Stat } from '../components/UI';
import { uid } from '../lib/id';
import { nowISO } from '../lib/dates';
import { crearCodigoRecuperacion } from '../lib/recovery';
import type { User } from '../types';

const COLORES = ['#b45309', '#0ea5e9', '#16a34a', '#8b5cf6', '#ec4899', '#f97316', '#14b8a6', '#eab308', '#ef4444', '#6366f1'];

export function Admin() {
  const { db, usuario, update, mostrarToast, adapter, theme, reiniciarDatos, nubeActiva, sincronizado, ultimaSincronizacion } = useApp();
  const [editando, setEditando] = useState<User | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({ nombre: '', email: '', pin: '', rol: 'operario' as User['rol'], etiqueta_color: COLORES[1], tema_preferido: 'light' as User['tema_preferido'], activo: true });
  const [usuarioDestino, setUsuarioDestino] = useState(db.users.find((u) => u.activo && u.id !== usuario?.id)?.id ?? db.users[0]?.id ?? '');
  const [codigoRapido, setCodigoRapido] = useState<{ codigo: string; nombre: string } | null>(null);

  function abrir(u?: User) {
    setEditando(u ?? null);
    setForm(u ? { nombre: u.nombre, email: u.email, pin: u.pin, rol: u.rol, etiqueta_color: u.etiqueta_color, tema_preferido: u.tema_preferido, activo: u.activo } : { nombre: '', email: '', pin: '', rol: 'operario', etiqueta_color: COLORES[(db.users.length + 1) % COLORES.length], tema_preferido: 'light', activo: true });
    setAbierto(true);
  }

  function guardar() {
    if (!form.nombre.trim() || !form.pin.trim()) { mostrarToast('Nombre y PIN son obligatorios', 'error'); return; }
    if (!editando && db.users.length >= 10) { mostrarToast('Máximo 10 usuarios (1 administrador + 9 operarios)', 'error'); return; }
    update((draft) => {
      if (editando) {
        const u = draft.users.find((x) => x.id === editando.id);
        if (u) Object.assign(u, form);
      } else {
        draft.users.push({ ...form, id: uid('u'), created_at: nowISO() });
      }
    });
    mostrarToast(editando ? 'Usuario actualizado' : 'Usuario creado'); setAbierto(false);
  }

  if (usuario?.rol !== 'admin') {
    return (
      <Card>
        <div className="flex items-center gap-2"><ShieldCheck size={22} className="text-wood-600" /><h1 className="text-xl font-extrabold">Panel de administración</h1></div>
        <p className="mt-2 text-sm text-slate-500">Esta sección es privada del administrador del taller.</p>
      </Card>
    );
  }

  const registros = Object.values(db).filter(Array.isArray).reduce((a, arr) => a + (arr as unknown[]).length, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Administración</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Usuarios, privacidad por rol y estado del sistema.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Card><Stat label="Usuarios" value={`${db.users.filter((u) => u.activo).length}/10`} tono="blue" /></Card>
        <Card><Stat label="Registros" value={String(registros)} /></Card>
        <Card><Stat label="Almacenamiento" value={adapter.kind === 'local' ? 'Local' : adapter.kind} tono="green" /></Card>
        <Card><Stat label="Tema actual" value={theme === 'dark' ? 'Oscuro' : 'Claro'} tono="amber" /></Card>
      </div>

      <Card>
        <SectionTitle title="Equipo del taller" subtitle="1 administrador + 9 operarios · etiqueta de color única" action={<Button size="sm" onClick={() => abrir()} disabled={db.users.length >= 10}><Plus size={15} /> Nuevo usuario</Button>} />
        <div className="space-y-2">
          {db.users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <span className="flex h-11 w-11 items-center justify-center rounded-full font-extrabold text-white" style={{ background: u.etiqueta_color }}>{u.nombre[0]}</span>
              <div className="min-w-[150px] flex-1">
                <p className="font-bold">{u.nombre}</p>
                <p className="text-[11px] text-slate-500">{u.email} · PIN {u.pin}</p>
              </div>
              <Badge color={u.rol === 'admin' ? 'wood' : 'blue'}>{u.rol}</Badge>
              <Badge color={u.activo ? 'green' : 'red'}>{u.activo ? 'Activo' : 'Inactivo'}</Badge>
              <Button size="sm" variant="secondary" onClick={() => abrir(u)}><Pencil size={14} /> Editar</Button>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <SectionTitle title="Arquitectura de datos" action={<Database size={19} className="text-wood-600" />} />
          <p className="text-sm text-slate-600 dark:text-slate-300">{adapter.descripcion}</p>
          <p className="mt-2 text-xs text-slate-500">Los datos se guardan primero en este dispositivo (IndexedDB + copia localStorage) y se sincronizan con Supabase en cuanto hay conexión. Las fotos de boletas se suben al bucket público <b>recibos</b>.</p>
          <p className="mt-2 text-xs font-bold text-wood-700 dark:text-wood-300">
            {nubeActiva ? `Supabase activo · ${sincronizado}${ultimaSincronizacion ? ` · ${ultimaSincronizacion.slice(11, 19)} UTC` : ''}` : 'Supabase configurado · esperando inicio de sesión'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2"><Badge color="green"><Cpu size={12} /> Offline-first</Badge><Badge color="blue"><Smartphone size={12} /> PWA instalable</Badge><Badge color="amber">{nubeActiva ? 'Supabase conectado' : 'Cuenta local'}</Badge></div>
        </Card>
        <Card>
          <SectionTitle title="Acceso y roles" action={<UserCog size={19} className="text-wood-600" />} />
          <p className="text-sm text-slate-600 dark:text-slate-300">Cierra sesión desde el menú superior y entra con usuario o correo y contraseña. Cada operario ve solo sus ventas, ganancias y deudas.</p>
          <Button variant="secondary" className="mt-3" onClick={async () => { if (confirm('¿Restaurar todos los datos de prueba?')) await reiniciarDatos(); }}><RotateCcw size={16} /> Restaurar datos de prueba</Button>
        </Card>
        <Card>
          <SectionTitle title="Recuperación rápida sin internet" subtitle="Código de 6 dígitos válido 30 minutos" action={<KeyRound size={19} className="text-wood-600" />} />
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <Select label="Usuario" value={usuarioDestino} onChange={(e) => { setUsuarioDestino(e.target.value); setCodigoRapido(null); }}>
              {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </Select>
            <Button onClick={() => {
              const usuarioElegido = db.users.find((u) => u.id === usuarioDestino);
              if (!usuarioElegido) return;
              const solicitud = crearCodigoRecuperacion(usuarioElegido.id, 'admin');
              setCodigoRapido({ codigo: solicitud.codigo, nombre: usuarioElegido.nombre });
              mostrarToast('Código rápido generado');
            }}><KeyRound size={15} /> Generar código</Button>
          </div>
          {codigoRapido && (
            <div className="mt-3 rounded-xl border border-wood-300 bg-wood-50 p-3 text-center dark:border-wood-800 dark:bg-wood-900/20">
              <p className="text-xs font-bold text-wood-700 dark:text-wood-300">Código para {codigoRapido.nombre}</p>
              <p className="tabular mt-1 text-3xl font-extrabold tracking-[.3em] text-wood-800 dark:text-wood-100">{codigoRapido.codigo}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Dicta este código al operario: él lo introduce en «¿Olvidaste tu contraseña?» aunque no haya internet.</p>
            </div>
          )}
        </Card>
      </div>

      <Modal open={abierto} onClose={() => setAbierto(false)} title={editando ? 'Editar usuario' : 'Nuevo usuario'}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="sm:col-span-2" />
          <Input label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="PIN" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
          <Select label="Rol" value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value as User['rol'] })}><option value="operario">Operario</option><option value="admin">Administrador</option></Select>
          <Select label="Tema preferido" value={form.tema_preferido} onChange={(e) => setForm({ ...form, tema_preferido: e.target.value as User['tema_preferido'] })}><option value="light">Claro</option><option value="dark">Oscuro</option></Select>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} className="h-5 w-5" /> Cuenta activa</label>
          <div>
            <span className="label">Color de etiqueta</span>
            <div className="flex flex-wrap gap-1.5">
              {COLORES.map((c) => (
                <button key={c} onClick={() => setForm({ ...form, etiqueta_color: c })} className={`h-9 w-9 rounded-full border-2 ${form.etiqueta_color === c ? 'border-slate-900 dark:border-white' : 'border-transparent'}`} style={{ background: c }} aria-label={`Color ${c}`} />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setAbierto(false)}>Cancelar</Button><Button onClick={guardar}><Save size={16} /> Guardar</Button></div>
      </Modal>
    </div>
  );
}
