# OptiOS — Historial de versiones

Formato mayor.menor.corrección. El código junto a la versión (ej. `· a19bc32`) es el deploy de Vercel.

## v2.30.3 (31 dic 2026)
- Laboratorio · Entregar: la revisión de adaptación ya no se agenda siempre a las 11:00. Propone la primera hora libre de ese día en la sucursal, avisa si la hora elegida ya está ocupada y lo vuelve a revisar al guardar.

## v2.30.2 (30 dic 2026)
- Garantía por cambio de graduación: si la venta ya tiene una garantía abierta, lo avisa con su folio y pide confirmar antes de crear otra.

## v2.30.1 (30 dic 2026)
- Garantía por cambio de graduación: el paso 4 es "Crear orden de laboratorio". Al crearla pregunta si se imprime ahora o después (queda en Laboratorio, en "Por enviar").

## v2.30.0 (30 dic 2026)
- Garantía por cambio de graduación: página propia de 5 pasos (venta original, nueva graduación con la anterior a la vista, motivo, confirmar, imprimir). Guarda la receta en el expediente, crea la orden de laboratorio como garantía sin costo y termina en la hoja de laboratorio lista para imprimir.
- Expedientes: cada compra con garantía vigente muestra su botón de garantía en "Últimas compras".
- Ventas · Historial: botón "Garantía" en el detalle de la venta; abre el expediente con esa venta ya elegida.
- Cambio de producto se sigue resolviendo en la ventana de garantía del expediente.

## v2.29.4 (30 dic 2026)
- Garantía por cambio de graduación: el formulario de la nueva receta se abría detrás de la ventana de garantía. Ahora aparece al frente y, al guardarla, se continúa con la garantía.

## v2.29.3 (30 dic 2026)
- Hoja del paciente: al imprimir o guardar en PDF ya no aparece la barra de menú del celular encima de la hoja.
- Hoja del paciente: íconos de línea en lugar de emojis; el mensaje de WhatsApp del resumen tampoco lleva emojis.

## v2.29.2 (30 dic 2026)
- Laboratorio: la fecha promesa toma el año correcto. Si se captura 02/01 en diciembre, se guarda como enero del año siguiente; el calendario ya no permite elegir fechas pasadas.

## v2.29.1 (30 dic 2026)
- Nueva venta: si "Finalizar venta" no se puede pulsar, ahora siempre dice por qué (falta elegir la sucursal, falta el tipo de cambio o el pago no cubre el total).

## v2.29.0 (29 dic 2026)
- Nómina y calendario de pagos: desde el 1 de enero de 2027 el sueldo diario nunca queda abajo del salario mínimo de la zona fronteriza ($462.91). Quien gana el mínimo sube solo; lo pagado en 2026 no cambia.
- Nueva venta: las existencias de armazones se actualizan al buscar o abrir el Catálogo; un traspaso recién recibido aparece sin recargar la página.

## v2.28.1 (29 dic 2026)
- Catálogo de Nueva venta: la ventana ya no queda cortada detrás del menú lateral.

## v2.28.0 (29 dic 2026)
- Nueva venta: botón "Catálogo" junto al buscador. Categorías (lentes de contacto primero, armazones al final), filtros en listas desplegables y ficha de cada producto con "Agregar a la venta".
- Lentes de contacto: ficha técnica del fabricante (material, Dk/t, agua, curva base, diámetro, rangos de esfera, cilindro y adición). Ultra muestra sus existencias.
- Micas: material e índice, guía de material por graduación y "Sugerida" según la receta del paciente.
- Existencias: la vendedora ve su sucursal; el administrador ve el desglose por sucursal y bodega.
- Inventario → Productos: los lentes sobre pedido tienen su ficha técnica editable.

## v2.27.1 (28 dic 2026)
- Nueva venta: el teléfono del cliente lleva lada (MX +52 / EE.UU. +1); los números de 10 dígitos se guardan con su lada en la venta, el expediente y la orden de laboratorio.
- Laboratorio: al elegir la lada de un teléfono que no la tenía (Llamar o WhatsApp), se guarda en la orden y en el expediente para no volver a preguntar.

## v2.27.0 (28 dic 2026)
- Sucursal por equipo: cada computadora y teléfono recuerda su sucursal en su navegador; ya no "brinca" porque la misma cuenta esté abierta en otra óptica.
- Vendedoras: cambiar la sucursal del equipo pide confirmar. Admin y gerente cambian solo lo que ven (incluye "Todas").
- Admin (y gerente en su teléfono): al vender o cobrar se elige la sucursal; lo elegido dura el día y al día siguiente vuelve a "Todas".
- "Venta en: …" visible antes de guardar en Nueva venta, abono de Ventas y entrega en Laboratorio.

## v2.26.0 (28 dic 2026)
- Cobros en efectivo: "Efectivo recibido" y el cambio calculado debajo del monto (Nueva venta, abono en Ventas y entrega en Laboratorio). Solo entra lo cobrado.
- Pago en dólares con cambio en pesos: entran a caja los dólares recibidos y el cambio en pesos se anota solo como "Cambio dado" (no toca Finanzas).

## v2.25.0 (28 dic 2026)
- Pagos → Movimientos: historial de todo (personal, óptica, ingresos y pagos fijos marcados) con buscador por concepto, total y promedio, filtros, vista por concepto y edición o borrado de cada movimiento.
- Pagos → Más: editar pagos fijos (nombre, monto de aquí en adelante y día de pago).
- Seguimiento: el estado de las llamadas no se actualizaba cuando había más de 1,000 registros (se leían solo los primeros). Ya se leen todos.
- Entregar en Laboratorio agenda sola la revisión de adaptación (30 días, editable) en la Agenda y Seguimiento.
- Revisión anual: quien no quiso o no vino a su seguimiento de 1 mes igual aparece al año. Solo sale si dice "ya no" en la llamada de la revisión anual o si su número está mal.
- Agenda: si no se puede agendar la siguiente revisión del mini test, ahora avisa.
- Examen: la graduación ya no deja de guardarse en silencio por campos vacíos; si falla, avisa y no se pierde el examen. Ya no se duplica el paciente al regresar al paso 1.

## v2.24.1 (28 dic 2026)
- Sergio puede corregir sus órdenes (lápiz en cada tarjeta): cambiar de laboratorio con motivo, nueva fecha promesa, costo si aún no está pagado, y deshacer el último paso.
- Cada corrección queda en el historial; los cambios de laboratorio solo los ve el administrador.
- Al cambiar el día que se tocó la sucursal, las tareas del Inicio se actualizan al momento.

## v2.24.0 (23 dic 2026)
- Tarea "Separe de exhibición": cuando se vende un armazón en Verly o GON, la sucursal donde está la pieza lo ve en su Inicio (número rojo en el menú) con marca, modelo, color, medidas y SKU, y marca "Listo". Sin datos de la venta.
- Verly y GON ahora descuentan también los armazones del inventario viejo (existencia por modelo).
- Requiere separar_armazon.sql en la base de la tienda en línea.

## v2.23.3 (22 dic 2026)
- Revisión anual: solo pacientes que compraron lentes graduados (micas), en OptiOS u OptikSoft. Ya no entra quien solo se examinó o compró armazón, accesorios o servicios.
- Muestra qué compró. Las pasadas solo del mes en curso (máximo 3 semanas): en enero solo salen los de enero.
- Requiere seguimiento_4_revision_anual.sql.

## v2.23.2 (21 dic 2026)
- Análisis financiero: los movimientos de caja (es_caja) ya no entran en ninguna cifra (retiros, compras y "por aclarar" que salieron del cajón). Quedan solo como referencia al final de "6. Egresos". Ahora cuadra con la pantalla de Finanzas.

## v2.23.1 (21 dic 2026)
- Encargos para Sergio: solo se muestran los pendientes; los comprados ya no aparecen en Finanzas ni Inventario.

## v2.23.0 (21 dic 2026)
- Finanzas → Descargar análisis: ahora por mes, por fechas específicas o todo el histórico de un jalón. Propone el periodo que se está viendo.
- El paquete lee todos los registros del periodo (antes cada consulta se cortaba en 1,000 filas).

## v2.22.3 (17 dic 2026)
- Laboratorio confidencial: el nombre del laboratorio y sus costos solo los ven el administrador y el repartidor. A gerente y vendedoras ya no se les muestra ni se les envía (Laboratorio, Expedientes y reimpresión desde Ventas).

## v2.22.2 (17 dic 2026)
- Ventas: botones "Reimprimir ticket" y "Hoja de laboratorio" en el detalle de la venta. El PDF de la venta pasa a un enlace discreto.
- Laboratorio: nueva etapa "Por enviar" (lentes en sucursal que aún no van al laboratorio). Botón "Imprimir orden" visible en sus tarjetas y como acción principal en su resumen.

## v2.22.1 (17 dic 2026)
- Teléfonos con lada: se reconocen +52, +1 y números viejos sin lada. Ya no aparecen en rojo los números con lada.
- Llamar en computadora abre una ventana con el número en grande, país y cómo marcarlo; en celular llama directo.
- WhatsApp muestra a qué número se envía y, si el teléfono no tiene lada registrada, pide elegir México o EE.UU.

## v2.22.0 (17 dic 2026)
- Laboratorio rediseñado por etapas: En laboratorio, En tránsito, Por revisar, Listos para entrega y Retrasos e incidencias.
- Listos para entrega: Todos, Sin contactar, Visita programada y En espera (recordatorio cada 7 días). Plazo de resguardo de 60 días a la vista.
- Resumen de cada orden con resultado del contacto, observaciones e historial. Llamar, WhatsApp (admin y gerente) y Entregar debajo del nombre.
- Entregar revisa el saldo y permite registrar el abono ahí mismo (pesos, dólares con tipo de cambio, débito, crédito o transferencia); solo deja entregar con la venta liquidada.
- Nueva orden solo para administrador y gerente.
- Requiere laboratorio_1_contactos.sql.

## v2.21.4 (16 dic 2026)
- Encargos para Sergio también en Inventario. Monse (gerente) puede pedir y cancelar encargos; no ve montos ni gastos (la API no se los manda).

## v2.21.3 (16 dic 2026)
- Mensaje de cotizaciones: invitación a pasar con 10% de descuento si se decide esa semana. Nuevo mensaje para quien se examinó y no compró.

## v2.21.2 (16 dic 2026)
- La gerente también tiene WhatsApp en Laboratorio (avisos de lentes listos) y en Seguimiento → No compraron (cotizaciones). El resto de los WhatsApp sigue siendo solo del administrador.

## v2.21.1 (16 dic 2026)
- Laboratorio en celular: "Listos para entrega" va primero (antes de En proceso) y el cuadro "Listas" lleva directo a esa sección.

## v2.21.0 (16 dic 2026)
- **Mensajes de WhatsApp bien escritos**: nombre de pila con mayúscula inicial (no en MAYÚSCULAS), fecha "el viernes 18 de diciembre", hora "a las 4:30 de la tarde" y nombre de la óptica por sucursal. El sistema elige solo el mensaje según el caso.
- **Laboratorio · lentes listos (solo administrador)**: días esperando con color (verde, amarillo al mes, rojo desde el día 50), botón Avisar / Recordar con el mensaje según la etapa (listos con o sin saldo, recordatorio a los 5 días, un mes, por vencer los 2 meses con fecha límite), "Avisar a N" de uno en uno y aviso de los que están por vencer. Cada aviso queda anotado.
- **Seguimiento**: la revisión anual cuenta desde la última compra real de lentes o micas (venta con orden de laboratorio, sin cotizaciones, accesorios ni garantías); los pacientes de OptikSoft, desde su último examen. Nueva sección **No compraron** (cotizaron o se examinaron en los últimos 30 días sin compra) con su propio mensaje. Requiere seguimiento_3_compras_y_avisos.sql.

## v2.20.0 (15 dic 2026)
- **Equipo → Nómina (pre-nómina, vista previa)**: cada lunes muestra lo que toca pagar de la semana que terminó el domingo, calculado desde el checador: sueldo por días pagados, séptimo proporcional, prima dominical, descanso o festivo trabajado al doble, horas extra (solo si las incluyes; doble/triple), adicional semanal y tus ajustes (+ bono, − adelanto). Avisos de faltas, días sin salida y sueldo abajo del mínimo. El pago se sigue registrando en Pagos. Requiere nomina_1_prenomina.sql para guardar ajustes.
- Asistencia: descanso "variable" en la ficha = el primer día sin marcas de la semana cuenta como su descanso (y ya no avisa "trabajó en su descanso").

## v2.19.1 (15 dic 2026)
- Asistencia: tolerancia de 10 min también para horas de más (2 min de más ya no cuentan como extra); los días antes de la fecha de ingreso ya no salen como falta; minutos se muestran como "min".

## v2.19.0 (15 dic 2026)
- **Checador con 4 marcas** (registro electrónico de jornada, LFT art. 132 fr. XXXIV, obligatorio desde 2027): Entrada, Salgo a comer, Regresé de comer y Salida. La hora la pone el servidor; cada marca se guarda una vez y en orden; solo desde la computadora de la óptica. Horas trabajadas sin contar la comida.
- **Equipo → Asistencia** (solo administrador): la semana de cada empleado contra su horario (Horarios o el de su ficha): retardos (más de 10 min), salidas antes, comida larga, faltas, descansos, festivos, vacaciones, trabajo en descanso o festivo, horas de más con el tope 2027 (9 h al doble, el resto al triple). Aviso si un sueldo diario queda abajo del mínimo de la zona fronteriza ($462.91 en 2027).
- Correcciones solo del administrador con motivo obligatorio y bitácora: la marca original nunca se pierde. Justificar un día (permiso, incapacidad). Requiere checador_1_marcas.sql.

## v2.18.0 (15 dic 2026)
- **Agenda nueva** (Etapa 2 de Seguimiento): vista de Día, Semana y **Mes**. Tipos de cita que sí se usan: Examen de la vista (dice si es primera vez o ya es paciente), Seguimiento 1/2/3 y Ajuste o garantía; los tipos viejos se muestran como Examen de la vista. "¿Cómo nos contactó?" (pasó, llamada, WhatsApp, Facebook/Instagram, web) y aviso si el paciente ya tiene otra cita pendiente.
- Al tocar una cita: recorrido Agendada → Confirmada → Llegó → En consulta → Atendida y "¿Qué pasó?" (confirmó, llegó, no llegó, cambiar, cancelar). Al llegar: revisión de seguimiento (mini test: agudeza OD/OI/cerca y 4 preguntas; sugiere examen si sale mal), examen o venta con el paciente cargado. Al guardar el mini test ofrece agendar el siguiente seguimiento.
- Historial de la cita con las llamadas, WhatsApp y mini tests de Seguimiento. Tarjeta "Seguimiento · esta semana" en la Agenda. Desde Seguimiento, "Cambiar día" abre la cita y "Se agendó" abre la cita nueva ya con el paciente. Requiere seguimiento_2_agenda.sql.

## v2.17.1 (15 dic 2026)
- Seguimiento: las citas de examen dicen si es "Primera vez" o "Examen · ya es paciente" (según sus recetas), y avisan cuando el paciente tiene más de una cita en la semana (posible cita duplicada).

## v2.17.0 (15 dic 2026)
- **Expedientes → Seguimiento** (Etapa 1): la lista de llamadas de la semana con avance "Llevas X de Y". Confirmar citas de primera vez y de seguimiento (desde la Agenda), quienes no llegaron a su cita, y revisión anual (pacientes cuyo último examen cumple años esta semana, incluye OptikSoft). "¿Qué pasó?" en dos pasos: contestó (confirmó / cambia / cancela, o se agendó / recordar en 3 meses / ya no) o no contestó (sonó o buzón → vuelve en 3 días; llamar después → día elegido; número equivocado → sale). A las 3 llamadas sin respuesta pasa a WhatsApp (administrador). Confirmar o cancelar aquí cambia la cita en la Agenda. Vendedoras ven solo su sucursal; el administrador las tres y WhatsApp con mensaje listo. Requiere seguimiento_1_tablas.sql.

## v2.16.1 (15 dic 2026)
- Usuarios: al crear un usuario (o ponerle contraseña nueva) ahora sí se crea su acceso para iniciar sesión. Antes solo se guardaba la ficha y la contraseña se perdía, por eso los nuevos no podían entrar.

## v2.16.0 (10 dic 2026)
- Caja (solo administrador): lápiz en cada ingreso y egreso manual para corregir monto, método (pesos/dólares), categoría y descripción, o borrarlo. Solo toca movimientos de caja, nunca Finanzas.
- Caja · Historial: botón "Reimprimir corte" dentro del desglose de cualquier corte anterior (sale marcado como REIMPRESIÓN).

## v2.15.0 (10 dic 2026)
- Horarios con diseño nuevo: indicadores de la semana (cobertura, horas programadas, traslados, horas extra), aviso "Todo cuadra" / días por revisar, Semana 1 y 2, línea de tiempo más grande con la comida como pausa, y panel lateral con lo que no cuadra o la semana de la persona que toques. Ajustes en el engrane.
- **Mi horario** (vista previa, solo administrador): cómo lo ve cada empleada en el celular — hoy paso a paso con traslados y comida, con quién coincide, "Ya lo leí" y su semana con total. Las empleadas lo verán cuando se publique la catorcena (siguiente fase).

## v2.14.1 (7 dic 2026)
- Al agregar un turno largo se pone su comida en el mismo paso (sugerida a la mitad). Tocar un turno permite cambiarle la hora, agregarle comida o quitarlo. Al elegir "Comida" se acomoda sola dentro del turno de esa persona. horarios_2_febrero_2027.sql precarga el ejemplo de febrero.
- Antes de 2027 ya aplica la jornada de 46 h (para practicar desde ahora).

## v2.14.0 (7 dic 2026)
- **Horarios** (Fase 1, solo administrador · Equipo → Horarios): armar catorcenas por sucursal o por persona sobre una línea de tiempo de 15 min. Alertas en vivo: sucursal sin nadie (con quién está libre), empalmes, traslado de 15 min que no alcanza, más de 8 h al día o de la jornada semanal (46 h en 2027) como hora extra que autoriza la administración, sin descanso en la semana, sin comida. Festivos de ley calculados solos, días especiales, vacaciones aprobadas y ausencias. Ajustes: personal (plazas Nueva 1 y 2), jornada por año, horario de cada sucursal. Requiere horarios_1_tablas.sql.

## v2.13.1 (7 dic 2026)
- Pagos: el Inicio muestra solo el balance (sin desglose por cuenta ni la línea de laboratorio por pagar). En Más, el punto de partida se pone con un solo monto.

## v2.13.0 (3 dic 2026)
- Pagos: el balance se lleva por cuenta (efectivo, tarjeta, dólares). En Inicio, "Tienes" se abre con el desglose y "Pasar dinero" (depósitos, cambio de dólares; el balance no cambia). Sin la línea de "debes".
- Ahora también restan los egresos de caja (bono diario, adelantos, compras, otros); los retiros admin no. Los sueldos se registran solo en Finanzas.
- Más: "Lo que tienes ahora" — pones lo contado en efectivo, tarjeta y dólares y el balance arranca exacto desde ese momento.
- Los abonos a deudas ya no cuentan en "Gastado hoy". Requiere balance_3_cuentas_y_traspasos.sql (reemplaza a balance_2).

## v2.12.1 (3 dic 2026)
- Balance real = dinero − deudas de corto plazo marcadas (ej. préstamo). Pagar esa deuda baja el dinero y la deuda a la vez (el balance no se mueve). Los pagos de deudas ya no se mandan a Finanzas por defecto. Requiere balance_2_punto_de_partida.sql.

## v2.12.0 (3 dic 2026)
- Pagos: **Balance** automático en el Inicio (todo lo que entró − todo lo que salió desde la fecha de inicio, negocio + personal; con las reglas de Finanzas). Debajo, hasta 3 opciones de "Puedes adelantar" solo cuando hay dinero libre de verdad (ya descontado el laboratorio por pagar y los gastos sueltos de la semana; sin nóminas).
- Registrar Personal: elegir un pago pendiente del calendario (se palomea o abona ahí mismo, sin contarlo doble).
- Más: empezar el balance desde una fecha, de cero o con un saldo.

## v2.11.0 (3 dic 2026)
- Pagos: Inicio nuevo (hoy te toca, avance del mes en anillo, gastado hoy, pendientes plegados). Calendario mensual en cuadrícula: cada día muestra lo que falta, ✓ al liquidar, amarillo si se atrasa y rojo después de 7 días. Abonos en cualquier pago (se van sumando hasta liquidar). Colores por tipo al registrar (personal morado, negocio verde azulado, ingreso verde). Versión de computadora en 3 columnas. Sin textos explicativos.

## v2.10.3 (2 dic 2026)
- Pagos: el gastado del negocio ahora incluye los pagos al laboratorio (órdenes pagadas, por fecha de pago; garantías aparte), igual que Finanzas. Solo lectura.

## v2.10.2 (2 dic 2026)
- Pagos → Registrar más sencillo: monto grande con el teclado del celular (ya no choca con la barra de abajo), sin íconos ni "Otro"; concepto con tus más usados en texto y una lista simple (categoría, empleado, sucursal, pagado con, fecha). Abre en Personal.

## v2.10.1 (2 dic 2026)
- Pagos rediseñado: Hoy con anillo negocio/personal y la semana en barras; Calendario con tira de días y vista del mes; Registrar como calculadora (monto grande, teclado propio, categorías con ícono, empleado/sucursal/método prellenados); Resumen con dona y comparación contra el mes pasado. En el menú se llama "Pagos".

## v2.10.0 (1 dic 2026)
- **Sección Pagos** (solo administrador), con su propia barra en el celular: **Hoy** (gastado hoy, lo que falta, mañana, cómo va el mes) · **Calendario** (lo pagado y los fijos que faltan) · **Registrar** (negocio → directo a Finanzas con categoría, sucursal, empleado y método; personal; ingreso) · **Resumen** (hoy / semana / mes, en qué se va, vs mes pasado) · **Más** (pagos fijos, deudas, discretos, tipo de cambio).
- Al pagar algo del negocio desde el calendario: "Registrar también en Finanzas" crea el egreso ligado (se cuenta una sola vez). Al quitar el pagado pregunta si borrar ese egreso.
- Se guarda con qué se pagó (efectivo, transferencia, tarjeta, dólares). Requiere calendario_4_finanzas.sql.

## v2.9.3 (30 nov 2026)
- Calendario: "¿Cuándo lo pagas?" en cada pago para moverlo "solo esta vez" o "de aquí en adelante" (lo ya pagado no se mueve). Aclaración de qué hace "Omitir este". Requiere calendario_3_mover_fechas.sql.

## v2.9.2 (30 nov 2026)
- Celular del administrador: el botón del centro de la barra ahora es "Gasto" (registro rápido personal). Venta sigue en el menú.
- Calendario más tranquilo: arriba "Hoy" y "Mañana" con lo que toca pagar; semana, mes y pendientes de días pasados en chiquito. Deudas como "Poniéndome al corriente" con porcentaje de avance.

## v2.9.1 (30 nov 2026)
- Calendario: el check ya no marca pagado con un solo toque; abre la ventana para confirmar (monto, fecha, nota). "Ya pagados" se ve abierto para quitarlo si fue error. Botón "Gasto personal" arriba en computadora. Finanzas del mes visto. Nómina sin etiqueta "estimado" ni sucursal "Todas".

## v2.9.0 (30 nov 2026)
- **Calendario de pagos** (solo administrador): Finanzas y reportes → Calendario de pagos. General / Ópticas / Personal: vencidos, hoy, semana, próxima semana y mes; check de pagado; monto "solo este mes" o "de aquí en adelante"; nómina automática desde el perfil (con prima dominical y adicionales); comisiones calculadas con las ventas; deudas con abonos; gastos e ingresos personales con registro rápido y conceptos discretos. Módulo aparte: no toca Finanzas, Caja ni Ventas. Requiere calendario_1_tablas.sql y calendario_2_datos.sql.

## v2.8.1 (30 nov 2026)
- DP total (ej. 60) ya no se parte en 30/30: en la receta, la orden de laboratorio, la etiqueta y la hoja del paciente sale "60". Por ojo solo cuando se capturó por ojo (pupilómetro).

## v2.8.0 (30 nov 2026)
- **El examen nuevo es el oficial.** "Nuevo paciente", "Nueva consulta" (expediente e Inicio) abren el examen nuevo. Editar una consulta nueva abre el examen nuevo; las consultas viejas se siguen editando con el examen anterior, que queda de respaldo en /dashboard/expedientes/nuevo.

## v2.7.3 (30 nov 2026)
- Examen nuevo, celular: la rueda (eje, esfera, cilindro) se mueve con el dedo sin arrastrar la pantalla de atrás. Agudeza con el ojo que se mide bien grande y una pausa antes de pasar al otro ojo; sin "cuenta dedos / mov. de manos / percibe luz".
- Subjetiva: sin cilindro se quita el eje solo; atajos "Copiar OD → OI" y "Sin cilindro" más visibles; la adición se captura ahí mismo (con la sugerida por edad).
- Resumen: diabetes / glaucoma familiar ya no salen como alerta (nota chica); "Seguimiento" 1, 3, 6, 12 meses. Ventana "¿Dónde vas a capturar?" más limpia.

## v2.7.2 (30 nov 2026)
- Examen nuevo: el optometrista es siempre el usuario que inicia la consulta (ya no se puede cambiar). Tarjetas de Rápida / Completa / Receta externa rediseñadas.

## v2.7.1 (30 nov 2026)
- Nueva venta: en pantallas bajitas el botón **Finalizar venta** quedaba fuera de la pantalla (sobre todo con el recuadro de "¿para qué visión es?"). Ahora la ventana de pago se puede bajar y los botones quedan siempre a la vista. Arriba de los botones dice qué falta si no deja finalizar.

## v2.7.0 (30 nov 2026)
- **Examen nuevo (en prueba)**, junto al de siempre: botón "Examen nuevo" en el expediente y Expedientes → Consultas en curso.
  - Alta corta del paciente (edad automática, lada, WhatsApp, aviso de duplicado).
  - Consulta rápida, completa o receta externa (marcada "Externa").
  - Anamnesis formal con signos de alarma; rutina general que se adapta a la edad (AV cercana y ADD desde 40) y pruebas extra.
  - Captura "lo apunto y lo paso al salir" o en el celular con QR sin contraseña (vence a la 1 h 30, guarda sin internet y se ve en vivo en la compu).
  - Resumen y diagnóstico con alertas, guía para explicar al paciente y Hacer venta.
  - Requiere correr examen_1_columnas.sql.

## v2.3.1 (29 oct 2026)
- Tienda en línea · GON: etiqueta naranja **"Falta examen"** cuando el cliente pagó sin graduación (no mandarlo a hacer hasta tener su examen).

## v2.3 (29 oct 2026)
- **Tienda en línea · GON**: pedidos pagados en gonmx.com con Apartar / Anticipo / Liquidar. Se ve cuánto pagó, cuánto debe, en qué sucursal recoge y hasta cuándo vale el apartado (en rojo si venció, con su saldo a favor). Estados de GON: apartado, pendiente, en proceso, listo, entregado; "listo" le manda correo al cliente para que pase a recoger.

## v2.2 (28 oct 2026)
- **Código web (WEB-XXXXX)**: el cliente que aparta en gonmx.com recibe un código. En Nueva venta se escribe en el recuadro "Código web" y se aplica solo el precio web: armazones publicados en GON −60% y micas/filtros de la página −15% (Varilux, Kodak, Transitions, Crizal, Younger, LC, consumibles y servicios quedan a precio normal). Sirve para toda la compra, una vez, 30 días. No se junta con el cupón de ticket.
- gonmx.com toma los precios de micas y filtros de OptiOS (−15%) automáticamente.

## v2.1.6 (27 oct 2026)
- Las micas nuevas o editadas se guardan en MAYÚSCULAS, igual que el resto del catálogo.

## v2.1.5 (27 oct 2026)
- **Micas Younger**: nueva visión "Younger" junto a Monofocal, Bifocal y Progresivo (SKU YNG-…). Se agrega desde Inventario → Productos → Micas y se comporta igual que las demás micas (orden de laboratorio, tratamientos, paquetes).

## v2.1.4 (22 oct 2026)
- **Paquetes por sucursal**: al editar un paquete eliges en qué ópticas es válido (Baja Visión, 5 de Mayo, Plaza Laureles). En la lista se ve en verde dónde aplica y tachado dónde no.

## v2.1.3 (22 oct 2026)
- **Ventas en celular**: Nueva venta ya no se desborda (datos del cliente en 2 columnas, productos como tarjetas con cantidad, descuento y quitar; botones de Cotización/Venta a lo ancho). En el historial, el detalle de la venta sale como panel desde abajo con más espacio para los productos y botones compactos.

## v2.1.2 (22 oct 2026)
- **Reportes · Otros saldos**: al darle clic se abre la lista de ventas con saldo que no están en laboratorio ni listas (cliente, folio, sucursal, fecha, artículos, saldo) con botón **Cobrar** que abre el abono. Marca en rojo las que ya se entregaron.

## v2.1.1 (6 oct 2026)
- **Regla automática: un color se ve en la web solo si tiene fotos.** Al subirle foto a un color de un modelo publicado se hace visible solo; al publicar el modelo se muestran los colores con fotos; si le borras la última foto, se oculta solo.

## v2.1 (6 oct 2026)
- **5 fotos por color**: 4 del armazón (frente, tres cuartos, lado, detalle) + 1 **foto de ambiente** opcional. En Verly la de ambiente sale en la tarjeta del catálogo y al pasar el mouse se ve la del armazón.
- Al **publicar** un modelo, los colores que ya tienen fotos se hacen visibles solos (antes había que quitar "Oculto" color por color).

## v2.0.2 (6 oct 2026)
- Al guardar una entrada, cada armazón trae el botón **Abrir ficha** para subir fotos y datos de la web de una vez.

## v2.0.1 (6 oct 2026)
- **Fotos por color más rápidas**: se pueden escoger las 3 fotos de una vez y se suben al mismo tiempo; ya no se pierde una foto si se toca otra casilla mientras la anterior sigue subiendo.
- Alta de modelo nuevo sin apodo ya no marca error (el apodo queda igual al modelo).

## v2.0 (2 oct 2026)
- **Inventario nuevo activo**: el punto de venta busca y descuenta por SKU de color (VRL-1xxx-xx). Un solo inventario para ópticas, bodega y web. El inventario viejo queda solo como consulta.

## v1.13 (2 oct 2026)
- **Ajustar existencias** desde la ficha (admin y gerente): por color y ubicación, "dice el sistema / hay de verdad", con motivo (error de captura, conteo físico, dañado o perdido). Queda en la bitácora.
- **Corregir errores de dedo** (admin): marca, modelo y nombre de color.

## v1.12.1 (1 oct 2026)
- Inventario cómodo desde el celular: lista en tarjetas, ficha con tablas deslizables y campos apilados, botones de foto visibles sin mouse, teclado numérico en medidas y piezas.
- Las fotos se reducen antes de subir (de 3–5 MB a ~300 KB) para que la web cargue rápido.
- Rol "Web" (antes "Encargado web"); no ve el inventario viejo.

## v1.12 (1 oct 2026)
- **Entrada de armazones nueva**: entra a Bodega por defecto, un solo buscador, marca de lista, medidas en 3 cajitas, varios colores de una vez, aviso de modelos repetidos o parecidos, sin costo.
- **Gamas de precio** por marca (Básico / Estándar / Premium): el precio se pone solo dentro del rango, nunca cerrado. **Precio Verly automático** = pesos ÷ tipo de cambio × 50%.
- **Cola de etiquetas**: cada entrada agrega sus etiquetas; se imprimen todas juntas en tabloide y se marcan como impresas. Reimpresión por color desde la ficha.
- **Ficha reordenada**: primero colores y existencias, datos y precio, movimientos; abajo el bloque **Para la web** (fotos por color con ⭐ portada, datos web y publicar). Se quitó la sección de fotos generales.
- **Pendientes de web en rojo**: modelos con 3+ piezas sin fotos o sin publicar.
- **Rol "Encargado web"**: solo inventario (entradas, etiquetas, fotos, datos web, publicar). Sin ventas, costos ni traspasos.

## v1.11 (1 oct 2026)
- **Datos para la web** en la ficha del armazón (solo admin): nombre en la web (apodo), para quién, forma, tipo de armazón, etiqueta y descripción en español e inglés. La talla se calcula sola de las medidas. Base para que Verly y GON tomen todo de OptiOS.

## v1.10 (1 oct 2026)
- **Colores en la web**: en la ficha del armazón (inventario nuevo) cada color tiene su circulito, hasta 3 fotos y un botón para mostrarlo u ocultarlo en la web.
- Pedidos de la tienda en línea: muestran el color del armazón que eligió el cliente (con su SKU) y el color de los filtros.

## v1.9.2 (30 sep 2026)
- Cupones del ticket: se generan, validan y canjean desde el servidor (antes no se guardaban).

## v1.9.1 (30 sep 2026)
- Catálogo: corrección de marca vacía al guardar productos.

## v1.9 (30 sep 2026)
- **Catálogo de productos por pestañas**: Micas y tratamientos (micas, tratamientos con colores por mica, paquetes), Lentes de contacto (en stock / sobre pedido), Consumibles (con o sin control de stock) y Servicios. Costos solo para administrador.
- Logo e isotipo de OptiOS en menú y login; favicon e íconos nuevos.

## v1.8 (28–29 sep 2026)
- **Inventario nuevo (vista previa)**: SKU por color, ficha de armazón con fotos y publicación, entradas de mercancía, bodega, bitácora de movimientos, traspasos con confirmación y aviso en campanita, POS por color en modo prueba.
- **Seguridad**: todas las rutas del servidor revisan sesión y rol; el costo solo llega al administrador.

## v1.7 (25 sep 2026)
- Botón de **garantía** en expedientes (cambio de producto o de graduación, 60 días).
- **Cupón de descuento** en el ticket según tabulador y canje en ventas.
- Búsqueda de pacientes por todas las palabras en todos los buscadores; sucursales legacy normalizadas.

## v1.6 (sep 2026)
- Laboratorio: nota 4×6, reimprimir entregadas, vista del repartidor, filtro de sucursal.
- Sucursal del día en el encabezado para todos los roles (registra el check-in).
- Cupones de la tienda en línea (fase 1).

## v1.5 (sep 2026)
- **Análisis mensual** de finanzas (Excel de 16 hojas) y pantalla de pendientes del cierre.
- Finanzas con cobrado real, garantías como línea propia y comisiones por método.
- Borrar venta (admin) devolviendo stock; editar método de pago.

## v1.4 (agosto 2026)
- Inventario de armazones por **color/variante**: un SKU por modelo, colores con stock por sucursal, publicación y fotos por color.
- **Bodega central**: piezas guardadas sin exhibir, separadas de lo exhibido por sucursal.
- Fusión de SKU duplicados y reconciliación del catálogo web.
- **Hoja de paciente** rediseñada: logo GON, tipografía Poppins, datos reales de sucursal, ilustración dinámica y diagnóstico refractivo profesional por ojo con recomendación de lente.
- Etiquetas de armazones (PDF tabloide con logo, SKU, precio y color).
- Estabilidad de sesión: middleware con `getSession` + login con timeout (fin del "Verificando" congelado).
- Check-in/out de asistencia solo desde computadora.

## v1.3 — Tienda en línea, finanzas
## v1.2 — RRHH, checador, vacaciones
## v1.1 — Ventas, expedientes, laboratorio, caja
## v1.0 — Primera versión de producción
