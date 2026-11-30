import { useEffect } from 'react';
import { suscribirCambios } from './sync';

/**
 * Suscripción Realtime reutilizable: Compras e Inventario la invocan para
 * recibir al instante los cambios de estados del camión, recibos e inventario.
 */
export function useRealtime(mensaje?: string) {
  useEffect(() => {
    const desconectar = suscribirCambios(() => {
      // El proveedor global aplica el snapshot; este hook solo mantiene viva
      // la suscripción de la pantalla actual (Compras / Inventario).
      if (mensaje && import.meta.env.DEV) console.debug(`[Realtime] ${mensaje}`);
    });
    return desconectar;
  }, [mensaje]);
}
