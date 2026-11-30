# Taller LP · PWA de gestión de carpintería

Sistema integral de carpintería (fases 1 a 5) construido con **React + TypeScript + Vite + Tailwind + Lucide + vite-plugin-pwa**. Funciona sin internet, guarda los datos en el dispositivo y se sincroniza automáticamente con **Supabase** (Auth, Postgres, Realtime y Storage) al tener conexión.

## Puesta en marcha

```bash
npm install
npm run dev        # http://localhost:5173
```

Otros comandos:

```bash
npm run typecheck  # solo TypeScript
npm run build      # compilación de producción + service worker
npm run preview    # servir la versión compilada
```

Requiere Node 20 o superior. Para instalarse como app en el celular: abrir la URL en Chrome/Edge → menú → **Instalar aplicación**. El service worker precarga la app para uso offline.

## Acceso

La pantalla de ingreso no muestra la lista de cuentas: escribe tu **usuario o correo** y tu **contraseña** (el PIN de prueba). La casilla **Mantener sesión iniciada** guarda la sesión en localStorage; si la desmarcas, la sesión solo dura en la pestaña actual. Al abrir la app aparece durante ~1.8 s el splash de **Taller LP**: escudo centrado con zoom suave, destello dorado, martillazo y «Cargando Taller LP...». Después, el ingreso muestra el martillo que clava un clavo con «Cargando datos del taller...».

| Usuario | Correo | Contraseña |
|---|---|---|
| Don Raúl — Dueño | `admin@taller.pe` | `1234` |
| Juan Quispe | `juan@taller.pe` | `1111` |
| Carlos Mendoza | `carlos@taller.pe` | `2222` |
| Luis Huamán | `luis@taller.pe` | `3333` |
| María Flores | `maria@taller.pe` | `4444` |
| Pedro Rojas | `pedro@taller.pe` | `5555` |
| Ana Castro | `ana@taller.pe` | `6666` |
| Kenny Vargas | `kenny@taller.pe` | `7777` |
| Rosa Salazar | `rosa@taller.pe` | `8888` |
| Diego Torres (inactivo) | `diego@taller.pe` | `9999` |

### Recuperar contraseña

El enlace «¿Olvidaste tu contraseña?» inicia un flujo de 3 pasos: usuario/correo → código de 6 dígitos → nueva contraseña. En modo local el correo se **simula**: el código se muestra en pantalla y también se registra en consola (`src/lib/recovery.ts` tiene los puntos de conexión para EmailJS o `supabase.auth.resetPasswordForEmail`). El código caduca en 10 minutos y se consumen al usarlo.

Sin internet, el administrador puede entrar en **Administración → Recuperación rápida sin internet**, elegir al operario y generar un código válido durante 30 minutos para dictárselo. Ambos códigos se validan en el mismo formulario.

El tema claro/oscuro se cambia con un toque en el ícono del sol/luna de la barra superior y se recuerda al recargar. Cada operario ve solo sus ventas, ganancias y deudas; el administrador ve todo y accede a Administración y Backups.

## Qué incluye

- **Fase 1:** banner de eventos y novedades con rotación automática cada 5 s, pausa al tocar o mantener presionado, swipe táctil y puntos indicadores; el banner de compras y las tarjetas de seguimiento del Inicio reflejan la etapa real de cada pedido (camino, carga, retorno o descarga) con su camión SVG animado; muro con comentarios, notificaciones, accesos rápidos, sello de fecha/hora en cada operación y asistente por voz con confirmación previa.
- **Fase 2:** catálogo libre (costo, precio de lista y precio piso), recetas de muebles, pedidos con estados, compras parciales con saldo pendiente, boletas con foto comprimida e incidentes que se publican en el muro.
- **Fase 3:** convertidor universal (mm, cm, m, pulgadas, fracciones, pies), optimizador de cortes 2D con kerf, mapa SVG en vivo y unidad (mm/cm/m/pulgadas) recordada entre visitas, calculadora de madera sólida con `N = floor((D_total + Kerf) / (E_tabla + Kerf))`, unidad configurable (mm/cm/pulgadas/pies), consejero inteligente de corte que sugiere ajustes de grosor y asistente que descuenta el inventario personal y genera el pedido del faltante. Los campos numéricos permiten vaciarlos y no dejan ceros pegados al escribir.
- **Fase 4:** herramientas compartidas con salidas a obra/préstamo externo, reporte de fallas que crea pedido de repuesto y alerta en el muro, e inventario personal con «¿Dónde lo guardé?» y captura por voz.
- **Fase 5:** ventas compartidas con etiqueta de dueño por ítem, descuento proporcional, alerta de precio piso con aceptación explícita, abonos, deudas filtradas por dueño, liquidación `Saldada` / `A medio saldo`, caja chica y respaldos JSON / XLSX (11 hojas) / ZIP de fotos.

### Tablas, cuartones y botones del asistente

- En **Catálogo de Materiales**, la categoría «Madera sólida» permite registrar `Tabla habilitada` o `Cuartón` con espesor (pulgadas/mm), ancho (pulgadas/cm), largo (pies/m) y precio por unidad o por pie tablar. Las medidas se guardan en milímetros y también aceptan texto como `15 mm`, `3/4"` o `10'`.
- El **Cotizador Rápido** muestra la «Alternativa de Compra por Cuartón»: calcula rip + resaw descontando el `kerf` en mm y propone, por ejemplo, «Necesitas 10 tablas de 15 mm x 4" x 10' — O puedes comprar 1 cuartón de 4" x 8" x 10' y cortarlo en 11 tablas... (te sobran 1 y ahorras S/ 182.68)».
- Antes de generar el pedido se elige **Comprar como Tablas** o **Comprar como Cuartón**. Compras recibe exactamente el ítem elegido y, si aplica, las instrucciones de corte en el pedido y en la cotización.
- Los botones finales son independientes: **CANCELAR** (cierra sin pedido ni cambios de inventario), **COMPARTIR COTIZACIÓN** (Web Share API, WhatsApp o «Copiar texto»; solo mueble, cantidad, precios y fecha/hora, sin costos internos) y **GENERAR PEDIDO** (descuenta stock o compra todo nuevo según la opción elegida).
- Marca e iconos: `public/logo-original.jpg` → `public/logo-clean.png` (sin la estrella de agua) → `pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png` y `favicon.png`. El manifiesto y el título usan «Taller LP». Para regenerar los assets: `python tools/make_logo_assets.py` (requiere Pillow).

### Seguimiento logístico de compras

- En **Compras → Pedidos** se pueden seleccionar varios materiales a la vez (casillas por material, «Seleccionar todo» o «Seleccionar tienda») y aplicarles el mismo cambio de estado en bloque; también existe «Avanzar un paso» individual o por selección. El campo **Tienda** agrupa los materiales comprados en el mismo lugar.
- Cada material pasa por 4 etapas con iconos recortados de `public/estados-grid.jpg` y animación CSS: **Pendiente** (quieto), **En camino a tienda** (vibración de marcha hacia la derecha), **Cargando en tienda** (balanceo de suspensión) y **Carga lista / Puertas cerradas** (bounce de confirmación, seguro puesto, foto opcional de la boleta de esa tienda e indicador «Cargado y asegurado»). «Carga lista» **no** implica retorno: el comprador puede seguir comprando en otra tienda. Las etapas finales usan el icono 5 (**En retorno**, marcha hacia la izquierda) y el 6 (**Descargando**, balanceo); al entregar se añade un ✓ verde. Para regenerar los 6 PNG transparentes: `python tools/make_estados_assets.py` (requiere Pillow).
- La barra **Etapas finales del viaje** habilita **En retorno al taller** cuando ya no quedan materiales pendientes (o al marcar «Ya inicié el regreso»), luego **Descargando en taller** y finalmente **Finalizar pedido**. Al finalizar, se guarda la fecha/hora de entrega y se notifica a cada solicitante.
- **Permisos estrictos:** mientras el pedido está sin comprar, cualquier usuario autorizado puede pulsar **«Aceptar pedido / Iniciar compra»**; queda registrado `buyerId`/`buyerName`. Desde entonces **solo ese comprador** puede reordenar la ruta, cambiar estados, avanzar etapas y adjuntar boletas; los demás ven **«En gestión por [nombre] (Solo seguimiento)»** con los controles bloqueados, incluso el Administrador. El solicitante (`requesterId`) conserva únicamente **«Confirmar recepción en mi inventario»** cuando los materiales ya están entregados; la confirmación crea los ítems en su inventario personal y evita duplicados.
- El **Inicio** muestra tarjetas de seguimiento por pedido activo con la etapa actual, conteos por estado, tiendas y quién gestiona el pedido (o si está libre para aceptar); el banner azul cambia a «Pedidos en retorno al taller» o «Descargando en el taller» según corresponda. Los estados antiguos se interpretan de forma retrocompatible (`src/lib/logistics.ts`).

### Comandos de voz admitidos

Pronunciar o escribir en el micrófono de la navegación inferior, revisar el borrador y confirmar:

- «Pedir 5 planchas de melamina blanca y 2 cajas de tornillos»
- «Vender 3 mesas de Juan al cliente Señor Pérez, pagó 500 por Yape»
- «Guardar 4 bisagras cangrejo en la caja roja debajo del banco dos»
- «Avisar al equipo que ya llegó el camión con la madera tornillo»

Si el navegador no expone Web Speech API, el mismo cuadro permite escribir el comando manualmente.

## Persistencia, Supabase y sincronización

Por defecto se usa `LocalStorageAdapter`: **IndexedDB** como fuente principal y **localStorage** como espejo de emergencia. Todo se guarda automáticamente después de cada cambio y sobrevive al cierre del navegador. «Restaurar datos de prueba» está en el menú del usuario y en Administración.

El cliente de Supabase se inicializa en `src/lib/supabase.ts` con las variables de `src/lib/sync.ts` (`.env`, ignorado por Git):

```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_PUBLISHABLE_KEY
```

Antes de usar la nube, ejecuta **`supabase-setup.sql`** en el SQL Editor de Supabase. Crea `profiles`, `materials`, `products`, `quotes`, `purchase_orders`, `purchase_order_items`, `inventory`, `sales`, `announcements` y `sync_state`, con RLS, Realtime y el bucket público `recibos`.

- **Cuentas reales:** Registro, Login y recuperación usan Supabase Auth + `profiles`. La primera cuenta creada queda como `admin`; las siguientes son `operarios` y pueden registrarse desde celular o tablet. Si el proyecto tiene confirmación de correo activa, hay que confirmarla antes de entrar. Para promover a otro administrador: `update public.profiles set rol='admin' where email='correo@taller.pe';`.
- **Offline-first:** cada cambio se guarda localmente y se encola. Al volver la conexión se sube el snapshot (`sync_state`) y se espejan las tablas normalizadas. El indicador de nube del encabezado muestra «Solo este dispositivo», «Sincronizando…», «Sin conexión · datos guardados» o «Sincronizado».
- **Tiempo real:** Compras e Inventario mantienen un canal `supabase.channel('taller-lp-compras-inventario')`. Los cambios de estados del camión, boletas y recepciones se reflejan al instante en tablet/PC.
- **Fotos:** `PhotoInput` comprime la imagen y la sube al bucket público `recibos`; sin internet conserva el data URL en el dispositivo y viaja en el snapshot.
- **Vercel:** `vercel.json` reescribe todas las rutas a `/index.html`. Configura las dos variables `VITE_SUPABASE_*` en el proyecto de Vercel antes de compilar.

Si faltan variables o no hay red, la PWA continúa funcionando solo en el dispositivo. No poner claves secretas de servidor en el frontend.

## Estructura

```
src/
  lib/           utilidades: fechas, medidas, cortes, aserrado, voz, exportación, almacenamiento,
                 supabase.ts, sync.ts (snapshot + espejos + Storage) y useRealtime.ts
  store/         AppContext (estado global, sesión Supabase/local, tema, notificaciones, toasts)
  components/    Layout, Login, UI, PhotoInput, VoiceSheet, EstadoLogisticoVisual
  pages/         Dashboard, Catalog, Quotes, Purchases, Workshop, Sales, Admin
```

Los datos semilla realistas están en `src/lib/seed.ts` y el modelo completo en `src/types.ts`. Los tipos y firmas de las librerías generadas (`cuts.ts`, `lumber.ts`, `measures.ts`, `exports.ts`) se conservaron para facilitar extensiones futuras.
