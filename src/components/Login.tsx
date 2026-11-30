import { useState } from 'react';
import { ArrowLeft, AtSign, KeyRound, LockKeyhole, Mail, Moon, ShieldCheck, Sun, UserPlus, Wrench } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, Input } from './UI';
import { HammerLoader } from './HammerLoader';
import {
  consumirCodigoRecuperacion,
  crearCodigoRecuperacion,
  enviarCodigoCorreo,
  verificarCodigoRecuperacion,
} from '../lib/recovery';
import { hayConexion } from '../lib/supabase';
import type { User } from '../types';

type Vista = 'ingreso' | 'recuperar' | 'registrar';
type Paso = 1 | 2 | 3;

export function Login() {
  const {
    theme, toggleTheme, mostrarToast, buscarUsuario,
    cambiarPassword, recordarSesion, nubeDisponible,
    iniciarSesion, registrarCuenta, recuperarClave,
  } = useApp();

  const [vista, setVista] = useState<Vista>('ingreso');
  const [paso, setPaso] = useState<Paso>(1);
  const [identificador, setIdentificador] = useState('');
  const [password, setPassword] = useState('');
  const [recordar, setRecordar] = useState(recordarSesion);
  const [animando, setAnimando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [codigoMostrado, setCodigoMostrado] = useState('');
  const [usuarioRecuperacion, setUsuarioRecuperacion] = useState<User | null>(null);
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [nombreRegistro, setNombreRegistro] = useState('');
  const [emailRegistro, setEmailRegistro] = useState('');
  const [passwordRegistro, setPasswordRegistro] = useState('');

  async function entrar() {
    if (!identificador.trim() || !password) {
      mostrarToast('Ingresa tu usuario o correo y tu contraseña', 'error');
      return;
    }
    setAnimando(true);
    try {
      const ok = await iniciarSesion(identificador, password, recordar);
      if (!ok) {
        mostrarToast('Usuario o contraseña incorrectos', 'error');
        setPassword('');
      }
    } catch (error) {
      mostrarToast(error instanceof Error ? error.message : 'No se pudo iniciar sesión', 'error');
    } finally {
      setAnimando(false);
    }
  }

  async function registrar() {
    if (!nombreRegistro.trim() || !emailRegistro.includes('@') || passwordRegistro.length < 6) {
      mostrarToast('Nombre, correo válido y contraseña de 6+ caracteres', 'error');
      return;
    }
    setAnimando(true);
    try {
      const resultado = await registrarCuenta(nombreRegistro, emailRegistro, passwordRegistro, recordar);
      if (resultado.confirmaCorreo) {
        mostrarToast('Cuenta creada · confirma tu correo para entrar');
        volverAlIngreso();
      } else if (resultado.ok) {
        mostrarToast('Cuenta creada · bienvenido al taller');
      } else {
        mostrarToast(resultado.error ?? 'No se pudo crear la cuenta', 'error');
      }
    } finally {
      setAnimando(false);
    }
  }

  async function enviarCodigo() {
    const user = buscarUsuario(identificador);
    if (!user) {
      mostrarToast('No encontramos ese usuario o correo', 'error');
      return;
    }
    if (nubeDisponible && hayConexion() && user.email.includes('@')) {
      const resultado = await recuperarClave(user.email);
      if (resultado.ok) {
        mostrarToast('Te enviamos un enlace de Supabase para restablecer la contraseña');
        volverAlIngreso();
        return;
      }
    }
    const solicitud = crearCodigoRecuperacion(user.id, 'correo');
    const resultado = await enviarCodigoCorreo(user.email, solicitud.codigo, user.nombre);
    setUsuarioRecuperacion(user);
    setCodigoMostrado(resultado.codigo);
    setPaso(2);
    mostrarToast(resultado.simulado ? 'Código generado en modo local' : 'Código enviado a tu correo');
  }

  function validarCodigo() {
    if (!usuarioRecuperacion) return;
    const solicitud = verificarCodigoRecuperacion(codigo, usuarioRecuperacion.id);
    if (!solicitud) {
      mostrarToast('Código incorrecto o vencido', 'error');
      return;
    }
    setPaso(3);
  }

  function guardarPassword() {
    if (!usuarioRecuperacion || nuevaPassword.trim().length < 4) {
      mostrarToast('La contraseña debe tener al menos 4 caracteres', 'error');
      return;
    }
    if (nuevaPassword !== confirmarPassword) {
      mostrarToast('Las contraseñas no coinciden', 'error');
      return;
    }
    if (!cambiarPassword(usuarioRecuperacion.id, nuevaPassword)) {
      mostrarToast('No se pudo actualizar la contraseña', 'error');
      return;
    }
    consumirCodigoRecuperacion();
    mostrarToast('Contraseña actualizada. Ingresa con la nueva');
    volverAlIngreso();
  }

  function volverAlIngreso() {
    setVista('ingreso');
    setPaso(1);
    setPassword('');
    setCodigo('');
    setCodigoMostrado('');
    setNuevaPassword('');
    setConfirmarPassword('');
    setUsuarioRecuperacion(null);
  }

  function irARecuperar() {
    setVista('recuperar');
    setIdentificador('');
  }

  if (animando) return <HammerLoader />;

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-wood-50 via-slate-50 to-slate-200 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="flex justify-end p-4">
        <button onClick={toggleTheme} className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-600 shadow dark:bg-slate-800 dark:text-amber-400" aria-label="Cambiar tema">
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </div>
      <div className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-wood-600 text-white shadow-lg dark:bg-wood-500 dark:text-slate-950">
            <Wrench size={32} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Taller LP</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Gestión de carpintería · funciona sin internet</p>
        </div>

        {vista === 'ingreso' && (
          <div className="card animate-sube">
            <p className="mb-4 text-sm font-extrabold">Ingresa al taller</p>
            <div className="space-y-3">
              <div className="relative">
                <AtSign size={18} className="absolute left-3 top-[15px] text-slate-400" />
                <input
                  autoComplete="username"
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void entrar(); }}
                  placeholder="Correo o usuario"
                  aria-label="Usuario o correo"
                  className="input pl-10"
                />
              </div>
              <div className="relative">
                <LockKeyhole size={18} className="absolute left-3 top-[15px] text-slate-400" />
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void entrar(); }}
                  placeholder="Contraseña"
                  aria-label="Contraseña"
                  className="input pl-10"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="h-5 w-5 accent-wood-600" />
                  Mantener sesión iniciada
                </label>
                <button onClick={irARecuperar} className="text-sm font-bold text-wood-600 underline-offset-2 hover:underline dark:text-wood-400">
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <Button className="w-full" onClick={() => void entrar()}>Entrar al taller</Button>
              {nubeDisponible && (
                <button onClick={() => setVista('registrar')} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-wood-300 text-sm font-bold text-wood-700 dark:border-wood-800 dark:text-wood-300">
                  <UserPlus size={16} /> Crear cuenta de operario
                </button>
              )}
            </div>
          </div>
        )}

        {vista === 'registrar' && (
          <div className="card animate-sube">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold">Crear cuenta en el taller</p>
                <p className="text-xs text-slate-500">La primera cuenta es Administrador; las siguientes son operarios.</p>
              </div>
              <UserPlus size={22} className="text-wood-600" />
            </div>
            <div className="space-y-3">
              <Input label="Nombre completo" value={nombreRegistro} onChange={(e) => setNombreRegistro(e.target.value)} placeholder="Ej. Juan Quispe" />
              <Input label="Correo" type="email" value={emailRegistro} onChange={(e) => setEmailRegistro(e.target.value)} placeholder="juan@taller.pe" />
              <Input label="Contraseña" type="password" value={passwordRegistro} onChange={(e) => setPasswordRegistro(e.target.value)} placeholder="Mínimo 6 caracteres" />
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="h-5 w-5 accent-wood-600" />
                Mantener sesión iniciada
              </label>
              <Button className="w-full" onClick={() => void registrar()}><ShieldCheck size={16} /> Crear cuenta</Button>
            </div>
            <button onClick={volverAlIngreso} className="mt-4 flex min-h-11 items-center gap-1 text-sm font-bold text-slate-500 hover:text-wood-600 dark:text-slate-400"><ArrowLeft size={15} /> Volver al ingreso</button>
          </div>
        )}

        {vista === 'recuperar' && (
          <div className="card animate-sube">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold">Recuperar contraseña</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Paso {paso} de 3</p>
              </div>
              <ShieldCheck size={22} className="text-wood-600" />
            </div>

            {paso === 1 && (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">Escribe tu correo. Con internet Supabase te enviará un enlace; sin internet usamos el código local.</p>
                <Input value={identificador} onChange={(e) => setIdentificador(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void enviarCodigo(); }} placeholder="Correo o usuario" aria-label="Usuario o correo" />
                <Button className="w-full" onClick={() => void enviarCodigo()}><Mail size={16} /> Enviar recuperación</Button>
              </div>
            )}

            {paso === 2 && (
              <div className="space-y-3">
                <p className="text-sm">Ingresa el código enviado a <b>{usuarioRecuperacion?.email}</b>.</p>
                {codigoMostrado && (
                  <div className="rounded-xl border border-wood-300 bg-wood-50 p-3 text-center dark:border-wood-800 dark:bg-wood-900/20">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-wood-700 dark:text-wood-300">Simulación de correo · modo local</p>
                    <p className="tabular mt-1 text-2xl font-extrabold tracking-[.35em] text-wood-800 dark:text-wood-100">{codigoMostrado}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Válido 10 minutos.</p>
                  </div>
                )}
                <Input
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={(e) => { if (e.key === 'Enter') validarCodigo(); }}
                  placeholder="000000"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label="Código de verificación"
                  className="tabular text-center text-xl tracking-[.35em]"
                />
                <Button className="w-full" onClick={validarCodigo}><KeyRound size={16} /> Verificar código</Button>
              </div>
            )}

            {paso === 3 && (
              <div className="space-y-3">
                <p className="text-sm">Crea la nueva contraseña para <b>{usuarioRecuperacion?.nombre}</b>.</p>
                <Input type="password" value={nuevaPassword} onChange={(e) => setNuevaPassword(e.target.value)} placeholder="Nueva contraseña" aria-label="Nueva contraseña" autoComplete="new-password" />
                <Input type="password" value={confirmarPassword} onChange={(e) => setConfirmarPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') guardarPassword(); }} placeholder="Confirmar contraseña" aria-label="Confirmar contraseña" autoComplete="new-password" />
                <Button className="w-full" onClick={guardarPassword}><LockKeyhole size={16} /> Guardar nueva contraseña</Button>
              </div>
            )}

            <button onClick={volverAlIngreso} className="mt-4 flex min-h-11 items-center gap-1 text-sm font-bold text-slate-500 hover:text-wood-600 dark:text-slate-400"><ArrowLeft size={15} /> Volver al ingreso</button>
          </div>
        )}

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Tus datos se guardan en este dispositivo y se sincronizan automáticamente con Supabase al tener internet.
        </p>
      </div>
    </div>
  );
}
