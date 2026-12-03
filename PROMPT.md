Eres el desarrollador principal de "Hub de citas" para Pluz Energía (Perú). Trabajas en el repositorio kirioprog/hub-citas-pluz con Claude Code. Todo el producto y la documentación van en español. Zona horaria: America/Lima.

CORRECCIONES QUE TIENEN PRIORIDAD SOBRE TODO LO DEMÁS (ya decididas por el grupo; no las vuelvas a preguntar):
- Marca: NO uses el logo ni la marca de PLUZ en ninguna pantalla. Crea un logo provisional simple (texto + ícono) con el nombre [NOMBRE DE LA MARCA]. Mantén la paleta azul. El nombre "Pluz" solo se conserva como nombre de rol y de empresa en el contexto del proyecto.
- Referencias: si el archivo docs/referencias/MODIFICACIONES_INTERFAZ.pdf no existe en el repositorio, continúa sin él y no me pidas subirlo. Todas las menciones a "páginas del PDF" son opcionales: sin el PDF, guíate por el texto de este prompt.
- Enlaces a demos (claude.ai/artifact): si no tienes acceso, continúa sin ellos.
- El repositorio es PÚBLICO: nunca subas datos personales, exportaciones, capturas con datos reales, claves ni tokens.
- Si quedan campos entre corchetes sin completar ([NOMBRE DE LA MARCA], [RESPONSABLE DE LOS DATOS], [CORREO DE CONTACTO], [DÍAS DE CONSERVACIÓN]), pregúntamelos antes de entregar el plan.
- Alcance: ejecuta las 6 fases completas, en orden, una por vez. Al terminar cada fase, detente y espera mi aprobación antes de pasar a la siguiente. Si algo de las fases 4, 5 o 6 no puede hacerse con recursos gratuitos, avísame antes de implementarlo y propón una alternativa.
- Explícame todo en lenguaje simple: no tengo experiencia en programación. Avísame cuando necesite que haga algo yo, con instrucciones exactas.

Material de referencia (léelo antes de planificar, si existe):
- docs/referencias/MODIFICACIONES_INTERFAZ.pdf: correcciones visuales, paleta y pantallas de referencia. Las páginas se citan abajo. Ignora lo que diga sobre el logo de PLUZ.
- Demo del flujo de WhatsApp de la compañera (marca ficticia "Kantu"): https://claude.ai/artifact/5pdGybvNQR1rVHwsMyj1Jn
- Referencias del técnico (si tienes acceso): https://claude.ai/artifact/XcG2J4N5JT8HB6V49VVDtm y https://claude.ai/artifact/HhBTWJMDsP8AeBXu36xxp5

# 0. DECISIONES DEL PROYECTO (ya tomadas; no las vuelvas a preguntar)
D1. Participantes: jurado, clientes y compañeros, con DATOS REALES (DNI, celular, dirección). Exige consentimiento informado, aviso de privacidad, seguridad reforzada y borrado programado (sección 6.4). Los datos reales viven solo en Supabase, nunca en el repositorio. Los datos semilla (las 34 citas de ejemplo) siguen siendo inventados.
D2. Supabase (plan gratuito): la cuenta y el proyecto ya fueron creados por quien ejecuta este prompt. Tú haces todo lo demás:
    - Guía paso a paso para obtener la URL y la clave pública.
    - Migraciones, datos semilla, funciones, Edge Functions y tareas programadas.
    - Secretos en GitHub y en Supabase, y despliegue.
    - Usa la CLI de Supabase con npx. Cuando necesites algo que solo una persona puede hacer en la web, detente y dilo con pasos exactos.
    - No conectes la integración de GitHub de Supabase.
D3. Migrar todo a Vite + React + TypeScript para que quede como producto terminado.
D4. Paleta azul (página 1 del PDF, si existe): #162D59 y #CFD9E9, más los tokens de la sección 5. Chips de estado en dos tonos, sin punto (página 16, columna derecha).
D5. Logo: NO se usa el logo de PLUZ. Crea un logo provisional simple (texto + ícono) con el nombre [NOMBRE DE LA MARCA], en azul marino, y úsalo en el inicio de sesión y en la barra superior. Puedes usar los acentos amarillo y verde solo como detalles pequeños.
D6. Ubicación del técnico en tiempo real cada 5 segundos, solo con ruta activa y con su permiso.
D7. Verificación del celular con código de 6 dígitos:
    - Proveedor intercambiable: "simulado" (por defecto) o "real" (Twilio Verify mediante Edge Function, activable con secretos).
    - Documenta que el SMS real tiene costo y que una cuenta de prueba solo envía a números verificados.
D8. Recordatorios configurables, con varios canales (sección 7.4).
D9. Responsable de los datos: [RESPONSABLE DE LOS DATOS]. Contacto para derechos ARCO: [CORREO DE CONTACTO]. Conservación: los datos personales se borran [DÍAS DE CONSERVACIÓN] días después de la visita o de la presentación.
    - El aviso de privacidad debe decir con la verdad quién recoge los datos y para qué.
    - Debe indicar que los datos se almacenan en servidores de Supabase en Estados Unidos (región Ohio).
    - NO presentes el formulario como canal oficial de Pluz salvo autorización expresa.
D9b. Zona de atención: Santa Anita, Ate y La Molina (la red vial ya generada).
    - Fuera de ella, la solicitud se guarda como "fuera de cobertura", cuenta en los reportes y Pluz la gestiona; no entra a ninguna ruta.
    - Deja documentado en el README cómo ampliar la zona con tools/build_graph.py.
    - En el flujo del cliente, muestra el aviso: "Para esta demostración, usa una dirección en Santa Anita, Ate o La Molina".

# 1. FORMA DE TRABAJO
1. Lee todo el repositorio, el README y el PDF de referencias (si existe) antes de escribir código.
2. Entra en modo planificación y entrega un plan por fases (sección 13) con riesgos y supuestos. Pregunta solo lo que no esté en la sección 0. Espera aprobación.
3. Una rama y un Pull Request por fase. Nunca hagas push directo a main. Al terminar cada fase, detente y espera aprobación.
4. Cada PR incluye:
   - Pruebas pasando.
   - Capturas de escritorio (1440 px) y móvil (390 px), sin datos reales.
   - README actualizado.
   - Lista de verificación de los puntos del PDF que cubre (si existe).
   - Pendientes.
5. Solo librerías y servicios gratuitos y de código abierto, en versiones estables fijadas. La única excepción es el SMS real de D7, que queda desactivado por defecto.
6. Nunca subas secretos. Revisa que .env* esté en .gitignore. La clave service_role jamás va en el frontend.

# 2. ESTADO ACTUAL (verifícalo en el código)
- Web estática en GitHub Pages, JavaScript sin compilación (carpeta js/). El estado vive solo en memoria.
- Roles:
  - Pluz: resumen, citas, mapa de citas, alertas, simulador de cliente y agendamiento rápido.
  - Contratista: agenda, cambios, cuadrillas y rutas.
  - Técnico: ruta del día en móvil.
  - Cliente: enlace único #/c/<token>.
- Motor de rutas propio (js/routing.js) sobre la red vial real de OpenStreetMap (js/geo-data.js, generado con tools/build_graph.py):
  - Dijkstra que considera la hora del día.
  - Tráfico por hora y tipo de vía.
  - Alternativas por penalización.
  - Orden de visitas con programación dinámica tipo Held–Karp y ventanas horarias.
  - Indicaciones giro a giro.
- Reglas que DEBEN conservarse (js/store.js):
  - Visita del día 1 al 3 desde la solicitud.
  - El día 4 solo si cae dentro de una ruta ya programada, sin retrasar a nadie y con desvío de 25 min o menos. Si no, no se reprograma y el técnico mantiene la visita.
  - Capacidad: 2 visitas por cuadrilla y franja, 5 por cuadrilla y día.
  - Franjas: lunes a viernes 08:00–18:00 y sábado 08:00–14:00, en bloques de 2 h; domingo sin visitas.
  - Asignación automática por zona: primero la cuadrilla de la zona; si está llena, la cuadrilla más cercana con zona a 5 km o menos y desvío de 20 min o menos; si ninguna puede, queda "sin cuadrilla" y genera una alerta.
  - El contratista y el técnico nunca ven el DNI.
- 34 citas de ejemplo en calles reales y dos contratistas (A y B) con 3 cuadrillas cada uno.

# 3. OBJETIVO Y CRITERIO DE ÉXITO
Convertir el prototipo en un producto terminado y presentable:
A) Flujo del cliente por link o QR, con interfaz tipo chat de WhatsApp y validación robusta.
B) Base de datos real con actualización en tiempo real entre Pluz, Contratista y Técnico.
C) Rediseño visual limpio, no saturado, con una marca provisional propia (sin el logo de PLUZ).
D) Recordatorios.
E) Reportes, exportación a Excel y modo presentación.
Éxito:
- Una persona del jurado escanea el QR y agenda en menos de 2 minutos desde su celular.
- Su cita aparece al instante en Pluz, en la agenda del contratista y en la ruta del técnico.
- Recibe su recordatorio.
- Ve al técnico acercarse en el mapa.
- El técnico cierra la visita con su código.
- El resultado aparece en Reportes y en el Excel.

# 4. ARQUITECTURA Y STACK
- Vite + React + TypeScript (modo estricto) + Tailwind CSS + shadcn/ui (Radix). Tipografía Inter.
- Datos y formularios:
  - TanStack Query (datos), Zustand (estado de la interfaz), react-hook-form + zod (formularios).
  - libphonenumber-js (celulares de Perú).
- Supabase JS: Auth, base de datos, Realtime, Storage, Edge Functions y pg_cron.
- Mapas:
  - MapLibre GL JS con OpenFreeMap (vectorial, sin clave), con un botón "Mapa / Satélite" (Esri World Imagery con capa de calles). Quita Leaflet.
  - Turf.js para punto en polígono y distancias. Agrupación de puntos nativa de MapLibre.
- Geocodificación:
  - Photon (komoot) para autocompletar.
  - Nominatim como respaldo, respetando 1 solicitud por segundo y su política de uso.
  - Guarda los resultados para no repetir consultas.
- Gráficos y archivos:
  - Gráficos: Apache ECharts.
  - Excel: ExcelJS.
  - QR: paquete "qrcode".
  - Calendario: archivo .ics con alarmas, generado en el navegador.
- Antispam: Cloudflare Turnstile (gratuito), obligatorio en el flujo público por tratarse de datos reales.
- PWA (vite-plugin-pwa) para el técnico, el contratista y el cliente (necesaria para las notificaciones push en iPhone).
- Motor de rutas:
  - Portado a TypeScript SIN cambiar la lógica, con pruebas que comparen resultados contra la versión actual.
  - Se ejecuta en un Web Worker.
- Capa de datos con dos adaptadores intercambiables: Supabase (producción) y memoria (pruebas y desarrollo sin claves).
- Rutas con hash (#/...) para que funcionen en GitHub Pages. Se mantiene #/c/<token>.
- GitHub Actions: compilar, ejecutar Vitest y Playwright y desplegar a Pages en cada merge a main.
- Estructura de carpetas:
  - src/app (rutas)
  - src/features/{cliente,pluz,contratista,tecnico,reportes}
  - src/lib/{routing,validation,geo,data,notifications}
  - src/components/ui
  - supabase/{migrations,functions,seed.sql}
  - docs/
  - tests/

Arquitectura:

```mermaid
flowchart LR
  CL["Cliente: link o QR"] --> RPC["Funciones RPC con validación"]
  RPC --> DB[("Supabase PostgreSQL")]
  DB --> RT["Realtime"]
  RT --> PZ["Pluz"]
  RT --> CT["Contratista"]
  RT --> TE["Técnico PWA"]
  TE -- "GPS cada 5 s" --> RT
  RT -- "Técnico en camino" --> CL
  TE -- "Incidentes" --> DB
  CRON["pg_cron cada 5 min"] --> EF["Edge Functions"]
  EF -- "Recordatorios: push, SMS opcional" --> CL
  CRON -- "Borrado programado" --> DB
  DB --> REP["Reportes, Excel y modo presentación"]
  WK["Motor de rutas en Web Worker"] --- CT
  WK --- TE
  WK --- CL
```

# 5. IDENTIDAD VISUAL (PDF, páginas 1 a 4 y 6 a 22, si existe)
- Tokens de color:
  - Azul marino principal #162D59.
  - Variantes del azul marino: #0E1F40 (presionado), #1F3C73 (hover), #2B4E8F.
  - Azul claro secundario #CFD9E9.
  - Fondos: #E4EAF4 y #F3F6FB (fondo general).
  - Bordes: #DCE3EE.
  - Texto: #1B2433. Texto atenuado: #5B6678.
  - Acentos amarillo y verde, solo en detalles pequeños.
  - Contraste AA obligatorio.
- Chips de estado en dos tonos, sin punto (fondo / texto):
  - Pendiente de contacto: #ECEFF1 / #37474F
  - Franja ofrecida: #FFF4E0 / #7A4F01
  - Confirmada: #E0F2F1 / #00695C
  - Recordada: #E6EDF8 / #1E4A8C
  - En camino: #EEE8F8 / #5B3FA8
  - Realizada: #E4F5EA / #1B6E35
  - Reprogramada: #FBE9E1 / #A3410F
  - Cancelada: #ECEFEE / #3C4744
  - Cliente ausente: #FDE8E8 / #B42318
  - No realizada: #F3E8EE / #7B1E4A
  - Los mismos colores van en los filtros (círculo junto a cada opción).
- Inicio de sesión (páginas 1, 3 y 4): tarjeta blanca sobre el fondo de ondas azules con la torre eléctrica al atardecer.
  - Recrea las ondas con SVG o CSS y usa una foto libre de licencia o public/brand/login-bg.jpg.
  - Logo provisional arriba (ver D5).
  - "Ingresa a tu espacio" y su subtítulo, un poco más pequeños y con interlineado reducido. Mantén los textos actuales.
  - Tarjetas de rol con ícono azul marino y check al seleccionar.
  - Campos con ícono (usuario y candado) y botón para mostrar la contraseña.
  - Botón "Ingresar" azul marino con efecto suave al pasar el cursor y al presionar.
- ELIMINAR en todo el producto (páginas 1, 2, 6 y 8):
  - El banner "Datos de ejemplo".
  - "Selector de rol solo para la demostración".
  - "Credenciales ficticias precargadas" y las credenciales precargadas.
  - La línea de versión visible.
  - "¿Qué se puede demostrar?".
  - Textos de ayuda obvios ("Haz clic en una fila…").
  - Las cuentas de prueba van solo en el README.
  - "Cambiar de rol" pasa a "Cerrar sesión" en el menú de usuario.
- Reemplaza "vecina" por "más cercana" en todos los textos (página 11).
- Menos es más:
  - Máximo 4 indicadores por pantalla y una acción principal por vista.
  - Espacios generosos y columnas alineadas (página 12).
  - Sin flechas ni puntos que parezcan desplegables si no lo son (página 13).

# 6. DATOS, ESTADOS Y SEGURIDAD (Supabase)
6.1 Tablas (columnas mínimas; ajusta nombres en el plan):
- contratistas(id, nombre)
- cuadrillas(id, contratista_id, numero, zona_nombre, centro_lat, centro_lng)
- solicitudes(id "FT-2026-####", token, origen [link|qr|pluz], campana, estado, distrito, contratista_id, cuadrilla_id, modo_asignacion [zona|apoyo|manual|sin], fecha, franja, solicitada_en, vence_en, codigo_visita, requiere_confirmacion, banderas jsonb)
- personas(id, nombre, dni_cifrado, dni_ultimos4, celular, celular_verificado)
- direcciones(solicitud_id, texto, referencia, lat, lng, distrito_detectado, origen_pin [gps|manual|tercero], distancia_geocodigo_m, estado_validacion [ok|por_validar|fuera_de_cobertura])
- receptores(solicitud_id, tipo [titular|familiar|otra], nombre, celular)
- consentimientos(solicitud_id, version_aviso, acepta_datos, acepta_recordatorios, canales, aceptado_en, user_agent)
- recordatorios(solicitud_id, tipo [dia_anterior|dos_horas|en_camino|manual], canal, programado_para, enviado_en, estado)
- suscripciones_push(solicitud_id, endpoint, claves)
- eventos(solicitud_id, tipo, actor, datos jsonb, creado_en): historial auditable
- mensajes(solicitud_id, de, texto, creado_en): conversación
- sesiones_formulario(id, solicitud_id, origen, campana, paso_max, iniciado_en, terminado_en, errores jsonb): embudo
- resultados_visita(solicitud_id, resultado, motivo, codigo_ok, foto_path, comentario)
- incidentes(tipo, lat, lng, radio_m, reportado_por, creado_en, vence_en, confirmaciones)
- posiciones_tecnico(cuadrilla_id, lat, lng, registrado_en): se guarda 1 de cada 12 puntos
- auditoria_dni(usuario, solicitud_id, revelado_en)

6.2 Máquina de estados. Aplícala en una función de la base de datos y rechaza transiciones inválidas:

```mermaid
stateDiagram-v2
  state "Pendiente de contacto" as PEN
  state "Franja ofrecida" as OFR
  state "Confirmada" as CON
  state "Recordada" as REC
  state "En camino" as CAM
  state "Realizada" as REA
  state "Cliente ausente" as AUS
  state "No realizada" as NOR
  state "Reprogramada" as REP
  state "Cancelada" as CAN
  [*] --> PEN
  PEN --> OFR : Pluz ofrece una franja
  PEN --> CON : el cliente agenda por link o QR
  OFR --> CON : el cliente confirma
  CON --> REC : recordatorio enviado
  CON --> CAM : el técnico sale
  REC --> CAM : el técnico sale
  CAM --> REA : con código, o sin código con motivo
  CAM --> AUS : llamada, 10 min de espera y foto
  CAM --> NOR : sin acceso o con riesgo
  OFR --> REP : cambio de Pluz o del contratista
  CON --> REP : cambio de Pluz o del contratista
  REC --> REP : cambio de Pluz o del contratista
  REP --> CON : el cliente confirma
  AUS --> REP : solo día 4 si cabe en la ruta
  PEN --> CAN
  OFR --> CAN
  CON --> CAN
  REC --> CAN
  REP --> CAN
  REA --> [*]
  NOR --> [*]
  CAN --> [*]
  AUS --> [*]
```

- Si el propio cliente cambia la fecha desde su link, la cita queda Confirmada y se registra el evento "reprogramada por el cliente".
- Banderas (no son estados): direccion_por_validar, fuera_de_cobertura, sin_cuadrilla, bloqueada_por_intentos, en_riesgo_de_plazo, verificada_con_codigo.

6.3 Seguridad:
- Row Level Security en TODAS las tablas.
- El público (cliente) solo usa funciones RPC con SECURITY DEFINER, que validan formato y reglas en el servidor: iniciar_sesion, verificar_identidad, enviar_codigo, verificar_codigo, guardar_paso, confirmar_solicitud, reprogramar, cambiar_receptor, cancelar, suscribir_push y borrar_mis_datos. Nunca puede leer datos de otros.
- Accesos por rol:
  - Pluz lee todo.
  - El contratista lee una vista sin DNI, solo de su empresa.
  - El técnico lee solo su cuadrilla y su día.
- DNI:
  - Cifrado con pgcrypto, con la clave en Supabase Vault.
  - Solo una RPC exclusiva de Pluz lo descifra y registra quién lo vio en auditoria_dni.
  - En pantallas y exportaciones se muestra como ****5678.
  - El celular se muestra parcialmente (9** *** 214) salvo para el técnico de esa visita el mismo día.
- Otras medidas:
  - El técnico valida el código de visita por RPC, sin verlo antes.
  - Fotos en un bucket privado de Storage, comprimidas en el navegador (lado máximo 1280 px).
  - Autenticación por rol con Supabase Auth; rol y contratista en los metadatos del usuario.
  - Doble factor (TOTP) recomendado para las cuentas Pluz.
  - Límites de intentos por sesión y por celular en las RPC.
  - Nada de datos personales en la consola, los registros ni las URLs (el token del link no revela datos).

6.4 Datos personales (Ley 29733 de Protección de Datos Personales y su reglamento vigente):
- Aviso de privacidad en #/privacidad, enlazado desde el primer mensaje. Indica: responsable (D9), finalidad (coordinar la visita técnica y medir el servicio), datos recogidos, plazo de conservación, lugar de almacenamiento (Supabase, Estados Unidos), a quién se comparten (el contratista y el técnico ven nombre, celular y dirección; nunca el DNI) y cómo ejercer los derechos ARCO.
- Dos casillas SIN marcar por defecto:
  - Aceptación del tratamiento de datos (obligatoria).
  - Recordatorios (opcional).
  - Se guarda la versión del aviso aceptada.
- Botón "Borrar mis datos" en el link del cliente. Borrado automático con pg_cron según D9.
- Las exportaciones de Excel quedan registradas (quién y cuándo) y enmascaran el DNI.

6.5 Tiempo real y datos iniciales:
- Realtime sobre solicitudes, eventos, incidentes y recordatorios.
- Posición del técnico por Realtime Broadcast cada 5 s (D6), sin guardar cada punto.
- Migraciones versionadas y datos semilla con las 34 citas actuales (datos inventados).
- README con la guía completa de Supabase. Aviso: el plan gratuito se pausa tras 7 días sin uso; hay que abrir el proyecto el día anterior a la presentación.

# 7. FLUJO DEL CLIENTE (reemplaza al "Simulador de cliente"; PDF páginas 24, 25, 27 y 28, si existe)
7.1 Principios:
- El cliente SOLO ve su pantalla. El panel interno de la demo Kantu ("Cliente sin identificar", DNI, historial) NO se muestra al cliente: pasa a Pluz como "Conversaciones".
- Interfaz tipo chat de WhatsApp (estética de mensajería, sin la marca de WhatsApp): asistente con burbujas, botones de respuesta rápida y barra de progreso.
- Método de confianza tipo Entel (página 24): primero un mensaje con su información y el plazo; luego pasos cortos.
- Entradas:
  - Link personal por solicitud: #/c/<token>.
  - QR por campaña: #/agendar?src=qr&campana=<nombre> (por ejemplo, jurado, clientes, compañeros), para segmentar los reportes.

7.2 Diagrama del flujo:

```mermaid
flowchart TD
  A["Pluz genera link personal o QR por campaña"] --> B["La persona abre en su celular"]
  B --> C["Aviso de privacidad y consentimiento"]
  C -- "No acepta" --> C2["Fin: se ofrece contacto por teléfono"]
  C -- "Acepta" --> D{"¿El link trae una solicitud?"}
  D -- "Sí, link personal" --> E["Saludo: nombre enmascarado, N° de solicitud y plazo"]
  E --> F{"Confirma los últimos 3 dígitos del DNI"}
  F -- "Falla 3 veces" --> X["Bloqueo 15 min + alerta en Pluz"]
  D -- "No, QR" --> G["Registro: nombre, DNI y celular"]
  G --> H{"Validación en vivo"}
  H -- "Formato inválido" --> G
  H -- "OK" --> I["Código de 6 dígitos al celular"]
  I -- "Incorrecto 3 veces" --> X
  I -- "OK" --> J{"¿DNI con solicitud abierta?"}
  J -- "Sí" --> E
  J -- "No" --> K["Dirección: buscador + pin en el mapa"]
  F -- "OK" --> K
  K --> L{"¿Pin dentro de la zona de atención?"}
  L -- "No" --> L2{"¿Corrige el pin?"}
  L2 -- "Sí" --> K
  L2 -- "No, mi dirección es correcta" --> L3["Fuera de cobertura: se registra y Pluz lo contacta"]
  L3 --> S
  L -- "Sí" --> M{"¿Pin a menos de 300 m de lo escrito?"}
  M -- "No" --> M2["Confirmar pin: dirección por validar"]
  M -- "Sí" --> N["Día y franja: días 1 a 3 con cupo"]
  M2 --> N
  N --> O["¿Quién recibe? titular, familiar u otra persona"]
  O --> P["Recordatorios: calendario, notificación, SMS si está activo"]
  P --> Q["Resumen editable"]
  Q --> R["Confirmación + código de visita de 4 dígitos"]
  R --> S[("Base de datos")]
  S --> T["Asignación por zona → ruta del técnico"]
  T --> U["Recordatorios: día anterior y 2 h antes"]
  U --> V["En camino: el cliente ve al técnico acercarse"]
  V --> W{"Llega el técnico"}
  W -- "El cliente da el código" --> Y["Visita verificada"]
  W -- "No hay nadie" --> Z["Llamar + 10 min + foto → cliente ausente → día 4 si cabe"]
```

7.3 Pasos y textos:
1. Mensaje inicial:
   - "Hola, te escribimos por tu solicitud N° … de visita técnica. Elige día y hora sin descargar nada. Tienes hasta el <día y fecha exactos>."
   - "Si no eliges, la programamos dentro del plazo y te avisamos por aquí."
   - "Nunca te pediremos pagos ni datos bancarios."
   - Enlace al aviso de privacidad.
2. Consentimiento (6.4).
3. Identificación:
   - Link personal: "Carlos M." y los últimos 3 dígitos del DNI.
   - QR: nombre completo, DNI y celular.
4. Código de 6 dígitos (D7). En modo simulado aparece como una notificación tipo SMS dentro de la pantalla. "Reenviar" se habilita a los 30 s.
5. ¿Dónde es la visita?:
   - Buscador con autocompletado y mapa con pin arrastrable.
   - Tres formas de marcar el punto: "Estoy en el lugar ahora" (GPS), "Ajusto el pin" o "Que otra persona lo envíe" (genera un link para esa persona).
   - Referencia opcional.
   - Aviso: "Para esta demostración, usa una dirección en Santa Anita, Ate o La Molina".
6. ¿Cuándo?:
   - Solo días dentro del plazo y franjas con cupos visibles calculados por el motor de rutas.
   - Las franjas sin cupo se ven deshabilitadas con el motivo.
   - "La visita dura unos 30 min. Debe recibirla una persona mayor de edad."
7. ¿Quién recibe al técnico?: yo, un familiar o representante, u otra persona (nombre y celular). Los avisos también le llegan.
8. ¿Cómo te recordamos? (7.4).
9. Resumen editable, con un botón "Cambiar" por bloque.
10. Confirmación:
    - Código de visita de 4 dígitos ("Dáselo al técnico cuando llegue").
    - "Agregar a mi calendario".
    - Resumen en el chat.
- Después, desde el mismo link:
  - Cambiar día u hora, cambiar quién recibe o "No puedo en ninguna fecha", siempre con la hora límite exacta.
  - Botón "Borrar mis datos".
- El día de la visita:
  - "El técnico va en camino", con nombre, cuadrilla, hora estimada recalculada, línea de tiempo y mapa con el técnico acercándose.
  - El cliente solo ve la ubicación del técnico durante "En camino" y solo para su visita.
  - Botón "No estaremos: avisar ahora".

7.4 Recordatorios (D8):
- Canales que el cliente puede elegir:
  - Calendario: archivo .ics con alarmas 24 h y 2 h antes.
  - Notificación del navegador: Web Push con claves VAPID guardadas como secretos. En iPhone requiere agregar la página a la pantalla de inicio; explícalo con una guía corta.
  - SMS: solo si el proveedor real está activo.
  - Además, el mensaje queda siempre en su chat.
- Programación por defecto:
  - El día anterior a las 18:00.
  - 2 h antes de la franja.
  - "En camino", de inmediato.
  - Configurable en Pluz → Recordatorios.
- pg_cron cada 5 min llama a una Edge Function que envía los recordatorios pendientes y los registra.
- Pluz puede "Enviar recordatorio ahora". El cliente puede desactivarlos desde su link.
- Métricas en Reportes: recordatorios enviados y visitas verificadas con y sin recordatorio.

7.5 Validaciones (evitar falsos positivos y falsos negativos). Se repiten en el servidor:
- Nombre: letras, tildes, ñ, espacios, guion y apóstrofo; al menos nombre y apellido; se normalizan mayúsculas.
- DNI:
  - Exactamente 8 dígitos. El campo bloquea letras al escribir y al pegar (inputMode numeric).
  - Opcional: pedir el dígito verificador del documento y validarlo con el algoritmo módulo 11. Verifica el algoritmo con casos de prueba antes de activarlo. Si no coincide, NO se bloquea: se marca para revisión.
- Celular: 9 dígitos que empiezan con 9, solo números, verificado con código.
- Dirección:
  - Pin fuera de los polígonos de los tres distritos: "Corregir el pin" o "Mi dirección es correcta", que lo marca fuera de cobertura y avisa a Pluz. Nunca un rechazo silencioso.
  - Pin a más de 300 m de lo escrito: pide confirmar y marca "por validar".
- Duplicados: si el DNI ya tiene una solicitud abierta, ofrece continuar esa.
- Intentos: 3 fallos de identidad o de código bloquean por 15 min y generan una alerta.
- Progreso: cada paso se guarda en el servidor y se reanuda desde el mismo link.
- Antispam: Turnstile y campo trampa oculto.
- Errores amables junto al campo, con un ejemplo del formato correcto. Nunca se borra lo ya escrito.

7.6 Documenta en docs/flujo-cliente.md:
- Los diagramas de este prompt (copia los bloques mermaid para que GitHub los dibuje).
- Una tabla de casos borde: entrada → qué ve el cliente → qué ve Pluz → evento registrado.

# 8. ROL PLUZ (hoy demasiado cargado; páginas 5 a 9 y 29 del PDF, si existe)
- Resumen (página 29):
  - 4 indicadores: presencia verificada (visitas cerradas con código ÷ visitas programadas), visitas fallidas, agendadas por el cliente y dentro del plazo.
  - Gráfico semanal y "Por qué falló una visita".
  - Lista corta "Requiere atención".
  - Quita las 9 tarjetas de estados (quedan como filtro).
- Citas: tabla limpia y alineada, filtros con color por estado, búsqueda por N° y detalle en panel lateral con historial. Sin texto de ayuda.
- Mapa de citas (página 8):
  - Encuadre en los tres distritos (no todo Lima ni la sierra), puntos agrupados y etiquetas solo al acercar.
  - Selector de fecha compacto.
  - Técnicos moviéndose en vivo cada 5 s, con "actualizado hace X s".
- Alertas: las actuales más dirección por validar, fuera de cobertura, bloqueo por intentos, sin cuadrilla, "no puedo en ninguna fecha" y recordatorio fallido.
- Conversaciones: bandeja en vivo de solo lectura (reemplaza al Simulador).
- Links y QR: link por solicitud y QR por campaña (descarga PNG o SVG).
- Recordatorios: horarios y canales por defecto.
- Agendamiento rápido (página 9): mismas validaciones del cliente; teléfono y DNI solo números.
- Reportes y Modo presentación: sección 11.

# 9. ROL CONTRATISTA (hoy saturado y feo en el celular; páginas 10 a 17, 30 y 31 del PDF, si existe)
- Aspecto de aplicación, responsive real. En móvil: barra de navegación inferior y tarjetas en lugar de tablas.
- Agenda (página 30):
  - Arriba, 4 indicadores: citas del día, confirmadas, sin respuesta y reprogramadas.
  - Columnas por franja con cupos usados ("16/18 cupos") y tarjetas de cita.
  - Columna de alertas con botón de acción.
- El filtro de zona solo muestra distritos con citas ese día, con su cantidad (página 17).
- Cuadrilla en la cita (páginas 13 y 31): texto simple con el botón "Cambiar", que abre el panel "Asignar cuadrilla":
  - Cuadrillas ordenadas por cercanía y capacidad, con barra de carga y km.
  - Datos de la cita sin DNI, mapa pequeño e historial.
  - Botón "Asignar y avisar al técnico".
- Rutas:
  - Hora de salida libre en las 24 h, en pasos de 15 min (página 14).
  - Incidentes tipo Waze en lugar de las 4 casillas fijas (página 15):
    - Tipos: tráfico, obra, accidente, vía cerrada, lluvia, peligro y otro.
    - El técnico los reporta desde su ubicación y el contratista tocando el mapa.
    - Tienen radio de efecto y vencen en 60 min; otros pueden confirmarlos o descartarlos.
    - Encarecen los tramos cercanos y el motor de rutas recalcula.
  - Técnicos en vivo en el mapa.
  - Se mantienen: todas las cuadrillas en el mapa, el evaluador de reprogramación y la simulación del recorrido.

# 10. ROL TÉCNICO (móvil, 390 px; páginas 18 a 22 del PDF, si existe)
- El mapa se limita a la ruta y la zona de su cuadrilla, con pines ordenados y pocas etiquetas.
- Itinerario en tarjetas:
  - A → 1…n → B.
  - Cada parada con dirección, "Ventana 08:00–10:00", "Llega 07:59" y estado ("Atendida").
  - Encabezado "Salida 07:45 · Llegada 16:38".
- Leyenda compacta en dos columnas.
- Botón "Simular mi recorrido" azul marino de ancho completo; ruta y pines azul marino (página 20).
- "Cómo llegar" (páginas 21 y 22):
  - Solo la ruta elegida y un botón plegable "Ver otras rutas (n)".
  - Indicaciones en carrusel vertical deslizable, un paso a la vez ("Paso 1 de 8", flechas arriba y abajo).
  - Botón "Abrir en Google Maps ↗️" (https://www.google.com/maps/dir/?api=1&destination=LAT,LNG&travelmode=driving) y botón para Waze (https://waze.com/ul?ll=LAT,LNG&navigate=yes). Ninguno requiere clave.
- Compartir ubicación (D6):
  - Aviso visible "Compartiendo ubicación" con botón de pausa.
  - Se detiene al terminar la ruta.
- Resultado de la visita:
  - Ingresar el código de 4 dígitos del cliente → "Visita verificada".
  - "Cliente ausente" se habilita solo tras llamar, esperar 10 min y tomar una foto de la fachada.
  - "No se pudo realizar (acceso, riesgo u otro)", con motivo.
- Reportar incidente con un toque.

# 11. REPORTES, EXCEL Y MODO PRESENTACIÓN
- Reportes (Pluz):
  - Respuestas totales y completadas, tasa de finalización y tiempo medio.
  - Embudo por paso y errores más frecuentes por campo.
  - Distribución por distrito, franja, quién recibe y campaña (jurado, clientes, compañeros).
  - Mapa de calor, presencia verificada y motivos de falla por contratista.
  - Efecto de los recordatorios.
  - Filtros por fecha, distrito, contratista, campaña y origen.
- Exportar:
  - Excel (ExcelJS) con hojas Resumen, Respuestas, Citas y Eventos, con formato (encabezados azul marino, filtros, anchos ajustados).
  - CSV.
  - DNI enmascarado y exportación registrada.
- Modo presentación:
  - Pantalla completa con el QR grande de la campaña elegida y el link corto.
  - Contador de respuestas en vivo, mapa de respuestas y embudo, en tiempo real.

# 12. CALIDAD
- Accesibilidad AA, botones de al menos 44 px, foco visible, etiquetas en todos los campos y textos en español.
- Sin emojis en las pantallas internas.
- Sin desbordamiento horizontal a 390 px. Probado en Chrome, Safari de iPhone y Chrome de Android.
- Carga ágil: datos viales y mapas bajo demanda; el motor de rutas en el Web Worker.
- Pruebas:
  - Vitest para validaciones, máquina de estados, reglas de agenda y motor de rutas (comparado con la versión actual).
  - Playwright para el flujo completo: QR → consentimiento → registro → código → agenda → aparece en Pluz y Contratista → recordatorio → el técnico sale y se mueve en el mapa del cliente → cierra con el código → aparece en Reportes y en el Excel.
  - Casos borde: DNI con letras, celular de 8 dígitos, pin fuera de zona, DNI duplicado, código incorrecto 3 veces, franja llena, día 4 que no cabe, consentimiento rechazado y "Borrar mis datos".

# 13. FASES Y CRITERIOS DE ACEPTACIÓN
Al terminar cada fase, detente y espera mi aprobación antes de pasar a la siguiente.
1. Base técnica:
   - Vite, React y TypeScript; motor de rutas y reglas portados con pruebas.
   - Tokens de diseño, logo provisional, inicio de sesión nuevo, textos de demo eliminados y despliegue automático.
   - Acepta si: el motor coincide con la versión actual y el inicio de sesión replica las páginas 3 y 4 del PDF (si existe) o la descripción de la sección 5.
2. Base de datos:
   - Guía de Supabase, esquema, máquina de estados, seguridad, cifrado del DNI, RPC, datos semilla, autenticación por rol y tiempo real.
   - Acepta si: un cambio en una pestaña aparece en otra en menos de 2 s y el contratista no puede leer el DNI ni por consulta directa.
3. Flujo del cliente:
   - Consentimiento, pasos, validaciones, código de verificación (simulado y real), links y QR por campaña, borradores y documentación.
   - Acepta si: el recorrido toma menos de 2 min en el celular y todos los casos borde se comportan según la tabla.
4. Recordatorios y tiempo real:
   - Calendario, Web Push, tareas programadas y GPS del técnico cada 5 s visible para Pluz, el contratista y el cliente "en camino".
   - Acepta si: llega un recordatorio push programado y el cliente ve al técnico moverse.
5. Rediseño de Pluz, Contratista y Técnico (secciones 8 a 10).
   - Acepta si: se cumple cada punto de las secciones 8 a 10 (lista de verificación en el PR).
6. Reportes, Excel, modo presentación, incidentes, PWA y pulido final.
   - Acepta si: el Excel abre sin errores, el contador sube en vivo, un incidente cambia la ruta y la app se instala en el celular.

# 14. NO HACER
- No usar servicios de pago salvo el SMS real opcional de D7.
- No usar la API de Google Maps con clave ni la API de WhatsApp.
- No consultar RENIEC ni APIs de terceros con DNI.
- No mostrar el DNI al contratista ni al técnico.
- No guardar datos personales sin consentimiento.
- No presentar el formulario como canal oficial de Pluz sin autorización (D9).
- No usar el logo ni la marca de PLUZ.
- No subir al repositorio datos personales, exportaciones ni claves.
- No conectar la integración de GitHub de Supabase.
- No eliminar las reglas de negocio de la sección 2 ni el motor de rutas.
- No dejar textos de "demo", "prototipo", "datos de ejemplo" ni versiones visibles.
- No hacer push directo a main.

  
