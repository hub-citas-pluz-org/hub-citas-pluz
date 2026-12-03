# Despliegue en GitHub Pages

La aplicación es Vite + React + TypeScript: hay que **compilarla** antes de publicarla. Por eso Pages ya no puede servir la carpeta raíz de `main` tal cual (el navegador recibiría `/src/main.tsx` sin compilar y la página quedaría en blanco).

El flujo `.github/workflows/deploy-pages.yml` compila la app (`npm run build`), corre las pruebas y publica la carpeta `dist/` en cada push a `main`.

## Configuración necesaria (una sola vez, dueño del repositorio)

GitHub → **Settings** → **Pages** → **Build and deployment** → **Source** → **GitHub Actions**.

Después: **Actions** → **Desplegar en GitHub Pages** → **Run workflow** (o vuelve a ejecutar el último). En unos 2 minutos el sitio queda en https://kirioprog.github.io/hub-citas-pluz/.

## Secretos (a partir de la fase 2)

En *Settings* → *Secrets and variables* → *Actions* → *New repository secret*:

| Nombre | Valor | ¿Es secreto? |
|---|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto de Supabase | No (va en la web) |
| `VITE_SUPABASE_ANON_KEY` | Clave pública *anon* | No (va en la web; la protege RLS) |

Nunca se guarda aquí la clave `service_role`.

## Pendiente

- `public/brand/login-bg.jpg` (fondo del inicio de sesión) todavía no existe: la página funciona, pero ese archivo devuelve 404 hasta que se suba.
