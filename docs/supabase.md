# Guía de Supabase (base de datos real)

Mientras no se configure Supabase, la app funciona en **modo en memoria**: simula el servidor en el navegador con las mismas reglas y permisos, y sincroniza las pestañas abiertas. Al configurar la URL y la clave pública, la app usa Supabase automáticamente.

> **Nunca** pegues claves, tokens ni contraseñas en un chat, en un issue o en el repositorio (es público).
> La clave `service_role` (o «secret») **nunca** va en la web ni en GitHub.

## Qué hay en `supabase/`

| Archivo | Qué hace |
|---|---|
| `migrations/…_esquema.sql` | Tablas: solicitudes, personas, direcciones, eventos, conversación, cambios, perfiles del personal, etc. |
| `migrations/…_reglas.sql` | Máquina de estados, plazo (día 1 al 4) y capacidad (2 por franja, 5 por día) dentro de la base |
| `migrations/…_seguridad.sql` | Permisos por rol (RLS): cada rol solo lee lo suyo; el contratista y el técnico nunca reciben el DNI |
| `migrations/…_dni.sql` | DNI cifrado (pgcrypto, clave en Vault). Solo Pluz puede verlo y queda registrado quién lo vio |
| `migrations/…_rpc.sql` | Funciones que usa la app, con validación por rol, por campo y límite de intentos |
| `migrations/…_tiempo_real_y_borrado.sql` | Tiempo real y borrado automático de datos personales a los 7 días |
| `seed.sql` | Se genera con `npm run semilla` (34 citas inventadas con fechas de hoy). No se sube al repositorio |

## Pasos (los hace el dueño del proyecto)

Los nombres de los menús de Supabase cambian a veces; si no encuentras uno, búscalo con la lupa del panel.

### 1. URL y clave pública
1. Entra a <https://supabase.com/dashboard> y abre el proyecto.
2. **Project Settings → API Keys** (o **API**): copia la clave **anon** (también llamada **publishable**). Esta clave es pública: puede ir en la web.
3. **Project Settings → Data API** (o **API**): copia la **Project URL** (`https://<ref>.supabase.co`). Las 20 letras y números de `<ref>` son el identificador del proyecto.

### 2. Cerrar el registro público
**Authentication → Sign In / Providers**: desactiva **Allow new users to sign up**. Solo el dueño crea las cuentas del personal.

### 3. Crear las cuentas del personal
**Authentication → Users → Add user → Create new user**, con **Auto Confirm User** marcado. Usa estos correos y una contraseña elegida por ti (no la compartas por chat):

| Rol | Correo |
|---|---|
| Pluz | `pluz@hubcitas.test` |
| Contratista A / B | `contratista.a@hubcitas.test` · `contratista.b@hubcitas.test` |
| Técnicos | `tecnico.a1@hubcitas.test` … `tecnico.a3@hubcitas.test` · `tecnico.b1@hubcitas.test` … `tecnico.b3@hubcitas.test` |

El rol de cada correo ya está en la tabla `perfiles` (se carga con la semilla). Una cuenta sin perfil no ve nada.

Recomendado para las cuentas de Pluz: activar la verificación en dos pasos (TOTP) en **Authentication → Multi-Factor**. La pantalla para pedir el código en la app queda pendiente.

### 4. Aplicar las migraciones y la semilla
Necesita un **token de acceso personal**: **Account → Access Tokens → Generate new token**. Es secreto.

- Si lo hace Claude: entrega el token por el **formulario seguro** que aparece en la sesión (nunca en el chat). El proxy lo agrega a cada petición sin que Claude lo vea.
- Si lo haces tú en tu computadora (con Node.js 22):

```bash
SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run supabase:revisar
```

```bash
SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run supabase:aplicar
```

```bash
SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run supabase:semilla
```

El script recuerda qué migraciones ya aplicó (tabla `privado.migraciones_aplicadas`). La semilla se puede volver a cargar: reemplaza solo las solicitudes inventadas y ajusta las fechas a hoy.

### 5. Conectar la web (permiso de administrador del repositorio)
En GitHub: **Settings → Secrets and variables → Actions → New repository secret**:

| Nombre | Valor |
|---|---|
| `VITE_SUPABASE_URL` | la Project URL del paso 1 |
| `VITE_SUPABASE_ANON_KEY` | la clave anon / publishable del paso 1 |

El despliegue preparado (`docs/despliegue/deploy-pages.yml`) usa esos secretos al compilar. Sigue **sin activarse** hasta que lo autorices.

Para probar en tu computadora, crea un archivo `.env.local` (no se sube; está en `.gitignore`) copiando `.env.example` y completando los dos valores.

## Cosas a tener en cuenta
- **El plan gratuito se pausa** tras 7 días sin uso. Abre el proyecto en el panel el día anterior a una presentación.
- Región: el aviso de privacidad dirá dónde están los datos. Revisa la región del proyecto en **Project Settings → General**.
- El borrado automático usa `pg_cron` (todos los días a las 03:17 de Lima). Si la extensión no está disponible, la migración lo omite y se puede activar después en **Database → Extensions**.
- La comprobación del desvío de ruta (que una visita encaje en el recorrido) la hace hoy la app; la base valida plazo, capacidad y estados. Llevar esa comprobación al servidor queda para una fase posterior.

## Pruebas de la base sin Supabase
`tests/db` crea un PostgreSQL 16 de prueba con un simulador mínimo de Supabase (`tests/db/shim.sql`) y comprueba permisos por rol, DNI cifrado, reglas y funciones. Se ejecutan en GitHub Actions (trabajo «base-de-datos»). En una computadora con PostgreSQL:

```bash
PGHOST=localhost PGUSER=postgres npm run test:db
```
