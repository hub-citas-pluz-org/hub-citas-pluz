# Agentica · Hub de citas

Aplicación web para agendar y seguir las **visitas técnicas de factibilidad** en Santa Anita, Ate y La Molina. Tiene cuatro espacios: Pluz (seguimiento), Contratista (agenda y rutas), Técnico (ruta del día en el celular) y Cliente (enlace único, sin registro).

Proyecto académico del **EQUIPO 10 · desafío OPEN LAB - UPC**. No es un canal oficial de Pluz. Contacto: agentica728@gmail.com.

> Estado: **fase 2 de 6** (base de datos). La base de datos de Supabase está lista (tablas, reglas, permisos por rol, DNI cifrado y tiempo real). Mientras no se configure, la app funciona en **modo en memoria**, con las mismas reglas y permisos, y sincroniza las pestañas abiertas. Al cerrar todas las pestañas, vuelve a las citas inventadas. Guía: [`docs/supabase.md`](docs/supabase.md).

## Tecnología

| Parte | Herramienta |
|---|---|
| Interfaz | React 19 + TypeScript (modo estricto) + Vite |
| Estilos | Tailwind CSS 4, letra Inter, componentes accesibles de Radix |
| Mapas | MapLibre GL + OpenFreeMap (sin clave), botón Mapa / Satélite |
| Rutas | Motor propio sobre la red vial de OpenStreetMap, en un Web Worker |
| Datos | Supabase (PostgreSQL, Auth, Realtime, Vault) o modo en memoria sin claves |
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
| `npm run test:db` | Pruebas de la base de datos (necesita un PostgreSQL de prueba, ver `docs/supabase.md`) |
| `npm run semilla` | Genera `supabase/seed.sql` con las 34 citas inventadas y fechas de hoy |
| `npm run supabase:aplicar` | Aplica las migraciones a Supabase (necesita el token, ver la guía) |

## Cuentas de prueba

En **modo en memoria** la contraseña de todas es `Prueba2026!`. Con Supabase, los mismos correos con la contraseña que elija el dueño del proyecto (nunca se publica).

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
| **Pluz** | Resumen, Citas, Mapa de citas, Alertas, Simulador de cliente, Agendamiento rápido | Todas las solicitudes. DNI enmascarado (`****1234`); «Ver DNI» lo muestra 30 s y queda registrado |
| **Contratista** | Agenda, Cambios, Cuadrillas, Rutas | Solo su empresa: nombre, celular parcial (`9** *** 601`), dirección, franja y estado. **Nunca el DNI** |
| **Técnico** | Ruta de hoy (lista y mapa), detalle, cómo llegar | Solo su cuadrilla y el día de hoy, con el celular completo para llamar. **Nunca el DNI** |
| **Cliente** | `#/c/<token>` | Solo su cita: confirmar, cambiar horario, representante o cancelar |

Estos permisos los aplica el **servidor** (Row Level Security y funciones de Supabase), no solo la pantalla: aunque alguien consulte la base directamente, no recibe lo que su rol no puede ver.

## Reglas de agenda (se conservan sin cambios)

- Franjas de 2 h: lunes a viernes 08:00–18:00 y sábado 08:00–14:00. Domingo sin visitas.
- La visita va del **día 1 al 3** desde la solicitud. El **día 4** solo si cabe en una ruta ya programada, sin retrasar a nadie y con un desvío de 25 min como máximo.
- Capacidad: 2 visitas por cuadrilla y franja, 5 por cuadrilla y día.
- Cada cuadrilla atiende una zona. Si está llena, apoya la cuadrilla **más cercana** (zona a 5 km o menos y desvío de 20 min o menos). Si ninguna puede, la cita aparece en Alertas.
- Estados permitidos: `src/lib/rules/transitions.ts` (la base de datos aplica la misma tabla y rechaza cualquier otro cambio, venga de donde venga).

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
src/lib/rules/      reglas de agenda, estados y acciones (estado compartido)
src/lib/api/        capa de datos: Supabase o modo en memoria
src/lib/geo/        mapas con MapLibre
src/styles/         colores, tipografía y estilos
tests/unit/         Vitest (paridad, reglas, contraste)
tests/e2e/          Playwright (humo, tiempo real y capturas)
tests/db/           pruebas de la base de datos (PostgreSQL 16)
supabase/           migraciones y configuración de Supabase
scripts/            aplicar migraciones con la API de Supabase
tests/legacy/       código anterior, solo para las pruebas de paridad
tools/              generador de la red vial y de la semilla
docs/               capturas y despliegue
```

## Publicación

El sitio publicado sigue siendo la versión anterior. El despliegue de la versión nueva está **preparado pero no activado**: ver [`docs/despliegue/README.md`](docs/despliegue/README.md).

## Seguridad

- El repositorio es público: nunca se suben claves, archivos `.env`, exportaciones ni capturas con datos reales (ver `.gitignore`).
- La clave `service_role` de Supabase nunca va en la web: la app usa solo la URL y la clave pública (anon).
- El DNI se guarda cifrado en la base; el contratista y el técnico nunca lo reciben. Cada vez que Pluz lo ve, queda registrado.
- Los datos personales se borran automáticamente 7 días después de la visita.
- Las funciones del cliente tienen límite de intentos y bloquean temporalmente tras 10 enlaces falsos.

## Créditos

Calles y límites distritales © colaboradores de OpenStreetMap (ODbL). Mapa base de OpenFreeMap / OpenMapTiles. Imágenes satelitales © Esri.
