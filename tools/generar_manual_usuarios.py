from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml.ns import qn, nsdecls
from docx.oxml import OxmlElement
from datetime import date


def set_run_font(run, size=11, bold=False, italic=False, color=None, name='Calibri'):
    run.font.name = name
    r = run._element.rPr.rFonts
    r.set(qn('w:eastAsia'), name)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    if color:
        run.font.color.rgb = color


def style_paragraph(p, space_before=0, space_after=6, line_spacing=1.15):
    pf = p.paragraph_format
    pf.space_before = Pt(space_before)
    pf.space_after = Pt(space_after)
    pf.line_spacing = line_spacing


def add_para(doc, text='', size=11, bold=False, italic=False, color=None, align=None,
             space_before=0, space_after=6, indent=None, bullet=None, style=None):
    if bullet:
        p = doc.add_paragraph(style=bullet)
    elif style:
        p = doc.add_paragraph(style=style)
    else:
        p = doc.add_paragraph()
    if align:
        p.alignment = align
    style_paragraph(p, space_before, space_after)
    if indent is not None:
        p.paragraph_format.left_indent = Cm(indent)
    if text:
        run = p.add_run(text)
        set_run_font(run, size=size, bold=bold, italic=italic, color=color)
    return p


def add_mixed_para(doc, parts, space_before=0, space_after=6, indent=None, bullet=None):
    if bullet:
        p = doc.add_paragraph(style=bullet)
    else:
        p = doc.add_paragraph()
    style_paragraph(p, space_before, space_after)
    if indent is not None:
        p.paragraph_format.left_indent = Cm(indent)
    for part in parts:
        text = part.get('text', '')
        run = p.add_run(text)
        set_run_font(run, size=part.get('size', 11), bold=part.get('bold', False),
                     italic=part.get('italic', False), color=part.get('color'))
    return p


def shade_cell(cell, hex_color):
    shading = OxmlElement('w:shd')
    shading.set(qn('w:fill'), hex_color)
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=80, bottom=80, start=120, end=120):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for name, val in [('top', top), ('bottom', bottom), ('left', start), ('right', end)]:
        node = OxmlElement(f'w:{name}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)


def add_table(doc, headers, rows, col_widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = 'Light List Accent 1'
    table.autofit = True
    hdr_cells = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr_cells[i].text = ''
        p = hdr_cells[i].paragraphs[0]
        run = p.add_run(h)
        set_run_font(run, size=10.5, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shade_cell(hdr_cells[i], '7C3A10')
        set_cell_margins(hdr_cells[i])
    for r_idx, row in enumerate(rows):
        row_cells = table.add_row().cells
        bg = 'FFF7ED' if r_idx % 2 == 0 else 'FFFFFF'
        for i, val in enumerate(row):
            row_cells[i].text = ''
            p = row_cells[i].paragraphs[0]
            run = p.add_run(str(val))
            set_run_font(run, size=10.5)
            shade_cell(row_cells[i], bg)
            set_cell_margins(row_cells[i])
    if col_widths:
        for row in table.rows:
            for idx, width in enumerate(col_widths):
                row.cells[idx].width = width
    doc.add_paragraph()  # spacing
    return table


def add_callout(doc, title, body, color='FEF3C7', border='D97706'):
    table = doc.add_table(rows=1, cols=1)
    cell = table.rows[0].cells[0]
    shade_cell(cell, color)
    set_cell_margins(cell, top=120, bottom=120, start=160, end=160)
    cell.text = ''
    p = cell.paragraphs[0]
    run = p.add_run(title)
    set_run_font(run, size=10.5, bold=True, color=RGBColor(0x78, 0x35, 0x0F))
    for line in body.split('\n'):
        p2 = cell.add_paragraph()
        style_paragraph(p2, space_before=2, space_after=2)
        run2 = p2.add_run(line)
        set_run_font(run2, size=10.5, color=RGBColor(0x44, 0x44, 0x44))
    # border
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    borders = OxmlElement('w:tcBorders')
    for edge in ['top', 'left', 'bottom', 'right']:
        b = OxmlElement(f'w:{edge}')
        b.set(qn('w:val'), 'single')
        b.set(qn('w:sz'), '12')
        b.set(qn('w:space'), '0')
        b.set(qn('w:color'), border)
        borders.append(b)
    tcPr.append(borders)
    doc.add_paragraph()


def add_code_block(doc, code):
    table = doc.add_table(rows=1, cols=1)
    cell = table.rows[0].cells[0]
    shade_cell(cell, '1E293B')
    set_cell_margins(cell, top=120, bottom=120, start=160, end=160)
    cell.text = ''
    for i, line in enumerate(code.strip('\n').split('\n')):
        p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
        style_paragraph(p, space_before=0, space_after=0, line_spacing=1.2)
        run = p.add_run(line if line else ' ')
        set_run_font(run, size=9.5, color=RGBColor(0xE2, 0xE8, 0xF0), name='Consolas')
    doc.add_paragraph()


doc = Document()
section = doc.sections[0]
section.page_width = Cm(21)
section.page_height = Cm(29.7)
section.left_margin = Cm(2.5)
section.right_margin = Cm(2.5)
section.top_margin = Cm(2.5)
section.bottom_margin = Cm(2.5)

# Styles
normal = doc.styles['Normal']
normal.font.name = 'Calibri'
normal._element.rPr.rFonts.set(qn('w:eastAsia'), 'Calibri')
normal.font.size = Pt(11)
normal.paragraph_format.space_after = Pt(6)
normal.paragraph_format.line_spacing = 1.15

# Cover
add_para(doc, 'TALLER LP', size=12, bold=True, color=RGBColor(0xB4, 0x53, 0x09),
         align=WD_ALIGN_PARAGRAPH.CENTER, space_before=30, space_after=0)
add_para(doc, 'Manual de Administración, Acceso y Gestión de Usuarios', size=28, bold=True,
         color=RGBColor(0x1E, 0x29, 0x3B), align=WD_ALIGN_PARAGRAPH.CENTER, space_before=6, space_after=6)
add_para(doc, 'Guía detallada para ingresar como administrador, crear cuentas reales en Supabase, '
         'gestionar operarios, recuperar contraseñas y verificar la sincronización entre dispositivos.',
         size=12, color=RGBColor(0x47, 0x55, 0x69), align=WD_ALIGN_PARAGRAPH.CENTER, space_after=18)

add_table(doc, ['Dato', 'Detalle'], [
    ['Aplicación', 'Taller LP — PWA de gestión de carpintería'],
    ['Versión del manual', 'v2 — Integración Supabase, estados logísticos y permisos'],
    ['Fecha', date.today().strftime('%d/%m/%Y')],
    ['Plataformas', 'PC, tablet y celular (navegador web / PWA instalable)'],
    ['Repositorio', 'https://github.com/ricardoparicahua/taller-lp-pwa.git'],
    ['Archivo SQL requerido', 'supabase-setup.sql (raíz del proyecto)'],
])

add_callout(doc, 'IMPORTANTE: dos modos de uso',
            '• Modo NUBE / SUPABASE (recomendado): cuentas reales con correo y contraseña. Los datos se sincronizan entre celular, tablet y PC.\n'
            '• Modo LOCAL / OFFLINE (pruebas): usuarios guardados solo en el dispositivo con PIN. No son cuentas reales de Supabase y no se comparten entre dispositivos.\n'
            'No mezcles ambos modos para operación real. Para trabajo en equipo, usa siempre cuentas Supabase.',
            color='FEF3C7', border='D97706')

doc.add_page_break()

# TOC hint
add_para(doc, 'Contenido', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_after=12)
toc = [
    '1. Requisitos previos',
    '2. Configuración inicial de Supabase (solo una vez)',
    '3. Cómo entrar como administrador',
    '4. Cómo agregar nuevos usuarios / operarios',
    '5. Cómo promover un usuario a administrador',
    '6. Recuperación de contraseña',
    '7. Verificar que la nube está funcionando',
    '8. Permisos por rol y reglas importantes',
    '9. Despliegue en Vercel',
    '10. Solución de problemas frecuentes',
]
for item in toc:
    add_para(doc, item, size=11, space_after=2, indent=0.2)
doc.add_page_break()

# 1
add_para(doc, '1. Requisitos previos', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=0, space_after=10)
add_table(doc, ['Requisito', 'Detalle'], [
    ['Proyecto Supabase', 'Proyecto activo con URL y clave publicable (anon/publishable).'],
    ['SQL ejecutado', 'Ejecutar supabase-setup.sql en Supabase SQL Editor antes del primer uso real.'],
    ['Variables de entorno', 'VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY configuradas en .env local y en Vercel.'],
    ['Internet inicial', 'Necesario para registro/login Supabase y primera sincronización. Luego funciona offline.'],
    ['Correo válido', 'Cada cuenta real necesita un correo para registro y recuperación de contraseña.'],
])

# 2
add_para(doc, '2. Configuración inicial de Supabase (solo una vez)', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
steps = [
    'Entra a tu proyecto en Supabase (https://supabase.com/dashboard).',
    'Ve a SQL Editor > New query.',
    'Abre el archivo supabase-setup.sql del proyecto y copia TODO su contenido, desde el primer comentario hasta el último.',
    'Pégalo en el editor SQL de Supabase.',
    'Haz clic en Run (o presiona Ctrl+Enter).',
    'Verifica que el resultado sea: “Success. No rows returned.”',
]
for i, s in enumerate(steps, 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True, 'color': RGBColor(0xB4, 0x53, 0x09)}, {'text': s}], space_after=3)

add_para(doc, 'Qué crea el script SQL', size=13, bold=True, color=RGBColor(0x33, 0x41, 0x55), space_before=8, space_after=6)
add_table(doc, ['Elemento', 'Propósito'], [
    ['profiles', 'Cuentas reales del taller: nombre, correo, rol admin/operario, color, tema, estado activo.'],
    ['materials / products / quotes', 'Catálogo, recetas/productos y cotizaciones.'],
    ['purchase_orders / purchase_order_items', 'Pedidos de compra, ítems, estados logísticos, comprador, boleta y recepción.'],
    ['inventory', 'Inventario personal por operario.'],
    ['sales', 'Ventas.'],
    ['announcements', 'Avisos/muro del taller.'],
    ['sync_state', 'Snapshot offline-first para sincronizar el estado completo entre dispositivos.'],
    ['RLS (políticas)', 'Seguridad: solo usuarios autenticados; bloqueo de edición por comprador aceptado.'],
    ['Realtime', 'Publica cambios de sync_state, purchase_order_items e inventory.'],
    ['Bucket recibos', 'Almacenamiento público para fotos/boletas de compra.'],
])

add_callout(doc, 'Nota sobre el script',
            'El script es idempotente: puede ejecutarse varias veces sin duplicar tablas, políticas, trigger, bucket ni suscripciones Realtime. '
            'Si una ejecución anterior falló a mitad, vuelve a ejecutar el script completo corregido.',
            color='ECFEFF', border='0891B2')

# 3
add_para(doc, '3. Cómo entrar como administrador', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)

add_para(doc, '3.1. Administrador real con Supabase (recomendado)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_after=6)
add_callout(doc, 'Regla clave',
            'La PRIMERA cuenta que se registre en Supabase después de ejecutar el SQL queda con rol ADMIN. '
            'Todas las cuentas siguientes quedan con rol OPERARIO.',
            color='FEF3C7', border='D97706')

add_para(doc, 'Si aún no existe la cuenta admin real:', size=11, bold=True, space_after=4)
for i, s in enumerate([
    'Abre la PWA (celular, tablet o PC).',
    'En la pantalla de ingreso, pulsa “Crear cuenta de operario”.',
    'Completa: Nombre completo, Correo válido y Contraseña (mínimo 6 caracteres).',
    'Marca “Mantener sesión iniciada” si deseas.',
    'Pulsa “Crear cuenta”.',
    'Si Supabase tiene confirmación de correo activada, abre el correo y confirma la cuenta antes de ingresar.',
    'Inicia sesión con ese correo y contraseña. Si fue la primera cuenta del proyecto, tendrá rol Administrador.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)

add_para(doc, 'Si ya existe la cuenta admin real:', size=11, bold=True, space_before=8, space_after=4)
for i, s in enumerate([
    'Abre la PWA.',
    'Escribe el correo del administrador en “Correo o usuario”.',
    'Escribe la contraseña.',
    'Opcional: marca “Mantener sesión iniciada”.',
    'Pulsa “Entrar al taller”.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)

add_para(doc, '3.2. Administrador local de prueba (solo dispositivo)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_before=10, space_after=6)
add_para(doc, 'Usa estas credenciales solo para pruebas sin nube o en un solo dispositivo. No son cuentas Supabase.', size=11, space_after=6)
add_table(doc, ['Campo', 'Valor'], [
    ['Usuario / correo', 'admin@taller.pe'],
    ['Contraseña / PIN', '1234'],
    ['Alcance', 'Solo dispositivo local; no sincroniza con Supabase Auth'],
])

# 4
add_para(doc, '4. Cómo agregar nuevos usuarios / operarios', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)

add_para(doc, '4.1. Crear operario real en Supabase (recomendado)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_after=6)
add_para(doc, 'Cada operario debe crear su propia cuenta desde su dispositivo. Esto genera una cuenta real en Supabase Auth y un perfil en la tabla profiles.', size=11, space_after=6)
for i, s in enumerate([
    'El operario abre la PWA en su celular, tablet o PC.',
    'En la pantalla de ingreso toca “Crear cuenta de operario”.',
    'Ingresa Nombre completo (ejemplo: Juan Quispe).',
    'Ingresa Correo válido (ejemplo: juan@taller.pe).',
    'Ingresa Contraseña con 6 caracteres o más.',
    'Pulsa “Crear cuenta”.',
    'Si aparece el mensaje de confirmación de correo, el operario debe revisar su bandeja y confirmar.',
    'Después inicia sesión con su correo y contraseña.',
    'El administrador verá al operario en Administración > Equipo del taller cuando los perfiles se sincronicen.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)

add_callout(doc, 'Qué hace el sistema automáticamente',
            '• La primera cuenta registrada en el proyecto queda como admin.\n'
            '• Las cuentas siguientes quedan como operario.\n'
            '• El perfil se crea en public.profiles mediante el trigger on_auth_user_created.\n'
            '• El nombre se toma del formulario; si falta, usa la parte antes de @ del correo.',
            color='ECFDF5', border='059669')

add_para(doc, '4.2. Crear usuario local desde Administración (NO es cuenta Supabase)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_before=10, space_after=6)
add_callout(doc, 'Advertencia',
            'El botón “Nuevo usuario” dentro de Administración crea un usuario LOCAL en el dispositivo/base local. '
            'No crea una cuenta en Supabase Auth. Úsalo solo para pruebas locales u operación sin nube.',
            color='FEE2E2', border='DC2626')
for i, s in enumerate([
    'Inicia sesión como administrador.',
    'Ve a la sección Administración.',
    'En “Equipo del taller”, pulsa “Nuevo usuario”.',
    'Completa Nombre, Email, PIN, Rol, Tema preferido, Color de etiqueta y Cuenta activa.',
    'Pulsa “Guardar”.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)
add_table(doc, ['Regla local', 'Valor'], [
    ['Máximo de usuarios', '10 usuarios (1 administrador + 9 operarios)'],
    ['Campos obligatorios', 'Nombre y PIN'],
    ['Alcance', 'Local al dispositivo / base local'],
    ['Sincronización Supabase Auth', 'No crea cuenta real de Supabase'],
])

# 5
add_para(doc, '5. Cómo promover un usuario a administrador', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
add_para(doc, 'Opción A — Desde la app (Administración)', size=12, bold=True, space_after=4)
add_para(doc, 'En Administración > Equipo del taller > Editar usuario, cambia el rol a “Administrador” y guarda. '
         'El usuario debe cerrar sesión y volver a entrar para refrescar permisos.', size=11, space_after=8)
add_para(doc, 'Opción B — Desde Supabase SQL Editor', size=12, bold=True, space_after=4)
add_para(doc, 'Ejecuta esta consulta reemplazando el correo:', size=11, space_after=4)
add_code_block(doc, """update public.profiles
set rol = 'admin'
where email = 'correo@taller.pe';""")
add_para(doc, 'Luego el usuario debe cerrar sesión y volver a iniciar sesión.', size=11, space_after=4)

# 6
add_para(doc, '6. Recuperación de contraseña', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
add_para(doc, '6.1. Recuperación Supabase (con internet)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_after=6)
for i, s in enumerate([
    'En la pantalla de ingreso, pulsa “¿Olvidaste tu contraseña?”',
    'Escribe el correo o usuario.',
    'Si la cuenta existe y hay conexión, el sistema envía un enlace/correo de recuperación de Supabase.',
    'El usuario abre el correo y establece una nueva contraseña.',
    'Vuelve a ingresar con la nueva contraseña.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)

add_para(doc, '6.2. Recuperación rápida sin internet (código local)', size=14, bold=True, color=RGBColor(0xB4, 0x53, 0x09), space_before=10, space_after=6)
for i, s in enumerate([
    'El administrador inicia sesión y entra a Administración.',
    'Busca la tarjeta “Recuperación rápida sin internet”.',
    'Selecciona el usuario destinatario.',
    'Pulsa “Generar código”.',
    'Dicta el código de 6 dígitos al operario. El código es válido por 30 minutos.',
    'El operario, en su dispositivo, pulsa “¿Olvidaste tu contraseña?” e ingresa el código.',
    'El operario define una nueva contraseña y vuelve a entrar.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)

# 7
add_para(doc, '7. Verificar que la nube está funcionando', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
add_para(doc, 'Indicador en el encabezado', size=12, bold=True, space_after=4)
add_table(doc, ['Estado', 'Significado'], [
    ['Solo este dispositivo', 'No hay sesión Supabase activa o se está usando modo local.'],
    ['Sincronizando…', 'La app está enviando/recibiendo cambios con Supabase.'],
    ['Sincronizado', 'Los datos locales están al día con la nube.'],
    ['Sin conexión · datos guardados', 'No hay internet; los cambios se guardaron localmente y se enviarán al reconectar.'],
    ['Error de sincronización', 'Hubo un problema al sincronizar; revisar conexión, sesión o configuración Supabase.'],
])
add_para(doc, 'Dónde revisarlo', size=12, bold=True, space_after=4)
add_para(doc, '• Encabezado superior: muestra el estado de sincronización.\n'
         '• Administración > Arquitectura de datos: muestra si Supabase está activo, el estado y la última sincronización UTC.\n'
         '• Compras e Inventario: reciben actualizaciones en tiempo real cuando hay sesión y conexión.',
         size=11, space_after=4)

# 8
add_para(doc, '8. Permisos por rol y reglas importantes', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
add_table(doc, ['Rol / situación', 'Puede hacer', 'No puede hacer'], [
    ['Administrador', 'Ver administración, gestionar usuarios, ver estado del sistema, auditar según políticas.', 'Editar un pedido aceptado por otro comprador; la gestión logística queda bloqueada para quien no es el comprador.'],
    ['Operario', 'Usar el sistema, crear pedidos, ver seguimiento, confirmar recepción de sus materiales entregados.', 'Entrar a Administración; editar pedidos gestionados por otro comprador.'],
    ['Comprador aceptado', 'Aceptar pedido, reordenar ruta, cambiar estados, subir boletas, avanzar etapas finales.', 'Otro usuario no puede tomar el control mientras el pedido esté bajo su gestión.'],
    ['Solicitante', 'Confirmar recepción en su inventario cuando el material esté entregado.', 'Cambiar ruta, estados, boletas o etapas del pedido si no es el comprador.'],
])

add_callout(doc, 'Regla de bloqueo por comprador',
            'Mientras un pedido está pendiente, cualquier usuario autorizado puede pulsar “Aceptar pedido / Iniciar compra”. '
            'Desde ese momento, SOLO el comprador aceptado puede gestionar el pedido. Los demás ven “En gestión por [nombre] (Solo seguimiento)”.',
            color='FEF3C7', border='D97706')

# 9
add_para(doc, '9. Despliegue en Vercel', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
for i, s in enumerate([
    'Sube el repositorio a GitHub (rama main).',
    'En Vercel, importa el proyecto desde GitHub.',
    'Configura las variables de entorno en Vercel: VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.',
    'Verifica que exista vercel.json con el rewrite SPA a /index.html.',
    'Despliega. Al abrir la URL, la PWA debe cargar; el login Supabase funcionará si el SQL y las variables están correctos.',
], 1):
    add_mixed_para(doc, [{'text': f'{i}. ', 'bold': True}, {'text': s}], space_after=2)
add_callout(doc, 'Seguridad',
            'No pongas claves secretas de servidor (service_role) en el frontend. En Vercel y en .env solo van la URL del proyecto y la clave publicable/anon.',
            color='FEE2E2', border='DC2626')

# 10
add_para(doc, '10. Solución de problemas frecuentes', size=20, bold=True, color=RGBColor(0x1E, 0x29, 0x3B), space_before=12, space_after=10)
add_table(doc, ['Problema', 'Causa probable', 'Solución'], [
    ['No puedo iniciar sesión', 'Correo/contraseña incorrectos, cuenta no confirmada o sin internet.', 'Verifica credenciales. Si es cuenta nueva, confirma el correo. Revisa conexión.'],
    ['Creé usuario en Administración pero no entra en otro celular', 'Se creó como usuario local, no como cuenta Supabase.', 'El operario debe usar “Crear cuenta de operario” en la pantalla de login con correo y contraseña.'],
    ['No veo otros dispositivos sincronizados', 'No hay sesión Supabase, no hay internet o falta ejecutar SQL.', 'Ejecuta supabase-setup.sql, inicia sesión con cuenta real y verifica el indicador “Sincronizado”.'],
    ['Dice “Solo este dispositivo”', 'Estás en modo local o no hay sesión nube activa.', 'Cierra sesión e ingresa con una cuenta real de Supabase.'],
    ['No puedo editar un pedido', 'El pedido ya fue aceptado por otro comprador.', 'Solo el comprador aceptado puede gestionarlo. Los demás tienen seguimiento de solo lectura.'],
    ['Error 42P01 al ejecutar SQL', 'Script antiguo creaba funciones antes que tablas.', 'Usa el supabase-setup.sql corregido, donde primero se crean todas las tablas.'],
    ['No se sube la boleta', 'Sin internet o error en Storage.', 'La foto se guarda localmente como data URL y se sube cuando vuelva la conexión. Verifica bucket recibos.'],
])

add_para(doc, 'Fin del manual', size=11, italic=True, color=RGBColor(0x64, 0x74, 0x8B),
         align=WD_ALIGN_PARAGRAPH.CENTER, space_before=18)

out = r'D:\TRABAJOS UNAJ VI\CAR\Manual_Taller_LP_Admin_Usuarios.docx'
doc.save(out)
print(out)
