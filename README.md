# Agentica · Hub de citas

Aplicación web para agendar y seguir las **visitas técnicas de factibilidad** en los **23 distritos de la zona de concesión de Pluz en Lima y Callao** (ver más abajo). Tiene cuatro espacios: Pluz (seguimiento), Contratista (agenda y rutas), Técnico (ruta del día en el celular) y Cliente (enlace único, sin registro).

Proyecto académico del **EQUIPO 10 · desafío OPEN LAB - UPC**. No es un canal oficial de Pluz. Contacto: agentica728@gmail.com.

> Estado: **fase 1 de 6** (base técnica). Los datos aún viven en la memoria del navegador: al recargar la página se reinician. La base de datos real llega en la fase 2.

## Tecnología

| Parte | Herramienta |
|---|---|
| Interfaz | React 19 + TypeScript (modo estricto) + Vite |
| Estilos | Tailwind CSS 4, letra Inter, componentes accesibles de Radix |
| Mapas | MapLibre GL + OpenFreeMap (sin clave), botón Mapa / Satélite |
| Rutas | Motor propio sobre la red vial de OpenStreetMap, en un Web Worker |
| Pruebas | Vitest (unitarias y de paridad) y Playwright (punta a punta) |
| Automatización | GitHub Actions: compila y prueba cada Pull Request |

Todas las librerías son gratuitas y de código abierto, con versiones fijas.

## Cómo correrlo en tu computadora

Requisitos: [Node.js 22](https://nodejs.org).

```bash
npm ci
```

```bash
npm run dev
```

Abre la dirección que aparece (normalmente <http://localhost:5173>).

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias, incluida la paridad con el motor anterior |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run lint` | Revisa el estilo del código |
| `npm run build` | Genera la versión final en `dist/` |
| `npm run e2e` | Pruebas de punta a punta en 1440 px y 390 px |
| `npm run screenshots` | Regenera las capturas de `docs/capturas/` |

## Cuentas de prueba

Solo para probar mientras no exista la base de datos (fase 2). Contraseña de todas: `Prueba2026!`

| Rol | Usuario |
|---|---|
| Pluz | `pluz@hubcitas.test` |
| Contratista A / B | `contratista.a@hubcitas.test` · `contratista.b@hubcitas.test` |
| Técnico (Contratista A, cuadrillas 1 a 3) | `tecnico.a1@hubcitas.test` … `tecnico.a3@hubcitas.test` |
| Técnico (Contratista B, cuadrillas 1 a 3) | `tecnico.b1@hubcitas.test` … `tecnico.b3@hubcitas.test` |

Enlace de cliente de ejemplo: `#/c/c8Kx2Q`. Las 34 citas, nombres, teléfonos y DNI son **ficticios**.

## Qué ve cada rol

| Rol | Pantallas | Datos |
|---|---|---|
| **Pluz** | Resumen, Citas, Mapa de citas, Alertas, Simulador de cliente, Agendamiento rápido | Todo; el DNI aparece marcado «Solo visible para Pluz» |
| **Contratista** | Agenda, Cambios, Cuadrillas, Rutas | Nombre, teléfono, dirección, franja y estado. **Nunca el DNI** |
| **Técnico** | Ruta de hoy (lista y mapa), detalle, cómo llegar | Su ruta. **Nunca el DNI** |
| **Cliente** | `#/c/<token>` | Su cita: confirmar, cambiar horario, representante o cancelar |

## Reglas de agenda (se conservan sin cambios)

- Franjas de 2 h: lunes a viernes 08:00–18:00 y sábado 08:00–14:00. Domingo sin visitas.
- La visita va del **día 1 al 3** desde la solicitud. El **día 4** solo si cabe en una ruta ya programada, sin retrasar a nadie y con un desvío de 25 min como máximo.
- Capacidad: 2 visitas por cuadrilla y franja, 5 por cuadrilla y día.
- Cada cuadrilla atiende una zona. Si está llena, apoya la cuadrilla **más cercana** (zona a 5 km o menos y desvío de 20 min o menos). Si ninguna puede, la cita aparece en Alertas.

Las pruebas `tests/unit/paridad-*.test.ts` ejecutan el código anterior (`tests/legacy/`) y el nuevo con los mismos datos, en cuatro fechas distintas, y comprueban que den exactamente el mismo resultado.

## Motor de rutas

- Red vial real: intersecciones y tramos de OpenStreetMap con sentido de circulación (`src/lib/data/geo-data.json`).
- Tráfico estimado por hora, tipo de vía y eventos (lluvia, obra, congestión, accidente).
- Camino más rápido con Dijkstra dependiente del tiempo; rutas alternativas por penalización; orden de visitas con programación dinámica (Held–Karp) y ventanas horarias; indicaciones giro a giro.
- Los cálculos pesados corren en un **Web Worker** (`src/lib/routing/routing.worker.ts`) para que la pantalla no se congele.

### Ampliar la zona

1. Descarga de Overpass las vías y los límites distritales del nuevo recuadro (las consultas están descritas en `tools/build_graph.py`).
2. Ejecuta:

```bash
python3 tools/build_graph.py roads.json districts.json src/lib/data/geo-data.json
```

3. Ajusta las zonas de las cuadrillas y los lugares en `src/lib/data/constants.ts`.

## Estructura

```
src/app/            inicio de sesión, sesión, navegación y estructura
src/components/     botones, chips, ventanas, logo y piezas de dominio
src/features/       pantallas de pluz, contratista, tecnico y cliente
src/lib/data/       red vial, calendario, constantes y citas iniciales
src/lib/routing/    motor de rutas y Web Worker
src/lib/rules/      reglas de agenda y acciones (estado compartido)
src/lib/geo/        mapas con MapLibre
src/styles/         colores, tipografía y estilos
tests/unit/         Vitest (paridad, reglas, contraste)
tests/e2e/          Playwright (humo y capturas)
tests/legacy/       código anterior, solo para las pruebas de paridad
tools/              generador de la red vial
docs/               capturas y despliegue
```

## Publicación

El sitio publicado sigue siendo la versión anterior. El despliegue de la versión nueva está **preparado pero no activado**: ver [`docs/despliegue/README.md`](docs/despliegue/README.md).

## Seguridad

- El repositorio es público: nunca se suben claves, archivos `.env`, exportaciones ni capturas con datos reales (ver `.gitignore`).
- La clave `service_role` de Supabase nunca va en la web.

## Créditos

Calles y límites distritales © colaboradores de OpenStreetMap (ODbL). Mapa base de OpenFreeMap / OpenMapTiles. Imágenes satelitales © Esri.

## Base de datos en línea (Supabase) — fases 2 a 6

Sin configuración, el hub funciona en **modo local** (los datos quedan en el navegador y se
comparten entre pestañas). Para que las citas del QR lleguen a todos los dispositivos:

1. Crea un proyecto en [supabase.com](https://supabase.com) (región São Paulo).
2. En **SQL Editor**, guarda la clave de cifrado del DNI en Vault (elige una frase larga):
   `select vault.create_secret('una-frase-larga-y-secreta', 'hubcitas_clave');`
3. Ejecuta el esquema: pega `supabase/migrations/20261203000000_esquema.sql` en el SQL Editor
   (o `npx supabase db push`). Crea tablas, RLS, funciones y tiempo real.
4. Crea las cuentas del personal (en tu computadora, con la clave *service_role*, que nunca va al frontend):
   `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... CLAVE_INICIAL='...' node supabase/scripts/crear-usuarios.mjs`
5. En GitHub → *Settings → Secrets and variables → Actions* agrega `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` (clave *anon*, es pública) y vuelve a desplegar.
6. Opcional — SMS real: despliega `supabase/functions/enviar-otp`, define los secretos de Twilio
   (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`), cambia `otp_modo` a `real` en la
   tabla `config` y agrega `VITE_OTP_REAL=1`. Sin esto, el código se muestra en pantalla (modo simulado).
7. Opcional — notificaciones push: despliega `supabase/functions/enviar-push` con las claves VAPID y agrega `VITE_VAPID_PUBLIC_KEY`.

> El plan gratuito pausa el proyecto tras 7 días sin uso: ábrelo un día antes de la presentación.

### Flujo del cliente

- QR / enlace: `…/#/agendar?src=qr&campana=jurado` (Pluz → **Links y QR** genera el QR por campaña).
- Pasos: consentimiento (Ley 29733) → nombre → DNI → celular → código SMS → dirección y pin en el mapa
  → horario con cupo → quién recibe → recordatorios → resumen editable → **código de visita de 4 dígitos**.
- Enlace personal `#/c/<token>`: cambiar horario, representante, calendario (.ics), ver al técnico en camino, cancelar, **borrar mis datos**.
- Diagrama y casos borde: [`docs/flujo-cliente.md`](docs/flujo-cliente.md).

## Cobertura: 23 distritos (Lima Norte, Lima Centro y Callao)

| Contratista | Cuadrilla | Zona | Distritos |
|---|---|---|---|
| A | 1 | Los Olivos · San Martín de Porres | Los Olivos, San Martín de Porres |
| A | 2 | Comas · Puente Piedra · Carabayllo | Comas, Puente Piedra, Carabayllo, Ancón, Santa Rosa |
| A | 3 | San Juan de Lurigancho · Rímac | San Juan de Lurigancho, Rímac, Independencia |
| B | 1 | Cercado de Lima · Breña | Cercado de Lima, Breña |
| B | 2 | Pueblo Libre · San Miguel · Jesús María | Pueblo Libre, San Miguel, Jesús María, Magdalena del Mar |
| B | 3 | Callao · Ventanilla | Callao, Bellavista, Carmen de la Legua, La Perla, La Punta, Ventanilla, Mi Perú |

La cuadrilla de cada visita se asigna sola por cercanía; si su zona está llena, apoya la más cercana
(≤ 5 km y ≤ 20 min de desvío). Las provincias del Norte Chico (Huaral, Huaura, Barranca, Oyón) quedan
para una segunda etapa con cuadrillas propias.

La red vial (avenidas y calles principales, 11 378 intersecciones y 15 819 tramos) y los límites de
los distritos vienen de OpenStreetMap: `tools/overpass-*.q` → `tools/build_graph.py`; las
direcciones de ejemplo se generan con `tools/build_samples.py`.
