/**
 * Recuperación de contraseñas.
 *
 * Modo local: el código de 6 dígitos se guarda temporalmente en localStorage y
 * se muestra en pantalla como "simulación de correo". La interfaz y el flujo ya
 * están preparados para reemplazar `enviarCodigoCorreo` por EmailJS o por
 * `supabase.auth.resetPasswordForEmail` cuando se conecte la nube.
 */

export type RecoveryOrigin = 'correo' | 'admin';

export interface RecoveryRequest {
  user_id: string;
  codigo: string;
  expira: number;
  origen: RecoveryOrigin;
  creado_en: string;
}

export interface EmailResult {
  entregado: boolean;
  simulado: boolean;
  mensaje: string;
  codigo: string;
}

const STORAGE_KEY = 'taller-carpinteria-recuperacion';

/** Código numérico de 6 dígitos, siempre con ceros a la izquierda si hiciera falta. */
export function generarCodigo(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function guardarSolicitud(solicitud: RecoveryRequest): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(solicitud));
}

export function leerSolicitud(): RecoveryRequest | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const solicitud = JSON.parse(raw) as RecoveryRequest;
    if (!solicitud.codigo || !solicitud.expira) return null;
    if (solicitud.expira < Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return solicitud;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

/** Crea y guarda un código. El generado por el administrador dura más tiempo (sin internet). */
export function crearCodigoRecuperacion(userId: string, origen: RecoveryOrigin = 'correo', minutos?: number): RecoveryRequest {
  const vigencia = minutos ?? (origen === 'admin' ? 30 : 10);
  const solicitud: RecoveryRequest = {
    user_id: userId,
    codigo: generarCodigo(),
    expira: Date.now() + vigencia * 60_000,
    origen,
    creado_en: new Date().toISOString(),
  };
  guardarSolicitud(solicitud);
  return solicitud;
}

/** Valida el código write-only: nunca se devuelve al validar, solo la solicitud. */
export function verificarCodigoRecuperacion(codigo: string, userId?: string): RecoveryRequest | null {
  const solicitud = leerSolicitud();
  if (!solicitud) return null;
  if (codigo.trim() !== solicitud.codigo) return null;
  if (userId && userId !== solicitud.user_id) return null;
  return solicitud;
}

export function consumirCodigoRecuperacion(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Simulación funcional del envío de correo.
 *
 * Para producción con EmailJS:
 *   await emailjs.send(SERVICE_ID, TEMPLATE_ID, { to_email, to_name, codigo }, PUBLIC_KEY)
 * Para Supabase Auth:
 *   await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/recuperar` })
 * En ambos casos se debe mover el código al servidor y no dejarlo en localStorage.
 */
export async function enviarCodigoCorreo(email: string, codigo: string, nombre: string): Promise<EmailResult> {
  // eslint-disable-next-line no-console
  console.info(`[recuperación local] Código para ${email} (${nombre}): ${codigo}`);
  return {
    entregado: true,
    simulado: true,
    mensaje: `Modo local: el código ${codigo} se muestra aquí porque no hay servicio de correo configurado.`,
    codigo,
  };
}
