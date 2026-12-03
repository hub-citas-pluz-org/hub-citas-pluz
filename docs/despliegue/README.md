# Despliegue en GitHub Pages (preparado, no activado)

El sitio publicado hoy sigue siendo la versión anterior. La versión nueva **no se publica** hasta que el dueño del repositorio lo autorice. Todo está listo para activarlo en tres pasos.

## Qué hace

`deploy-pages.yml` compila la aplicación (`npm run build`), corre las pruebas y sube la carpeta `dist/` a GitHub Pages cada vez que se actualiza `main`.

## Cómo activarlo (solo cuando se autorice)

1. **Mover la plantilla** (lo hace Claude o cualquier persona con permiso de escritura):
   `docs/despliegue/deploy-pages.yml` → `.github/workflows/deploy-pages.yml`.
2. **Cambiar la fuente de Pages** (requiere permiso de administrador):
   GitHub → *Settings* → *Pages* → *Build and deployment* → *Source* → **GitHub Actions**.
3. **Unir a `main`** la rama `v2` (Pull Request de `v2` hacia `main`). Al aceptarlo, el robot publica la versión nueva en unos 2 minutos.

## Secretos (a partir de la fase 2)

En *Settings* → *Secrets and variables* → *Actions* → *New repository secret*:

| Nombre | Valor | ¿Es secreto? |
|---|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto de Supabase | No (va en la web) |
| `VITE_SUPABASE_ANON_KEY` | Clave pública *anon* | No (va en la web; la protege RLS) |

Nunca se guarda aquí la clave `service_role`.

## Cómo volver atrás

En *Settings* → *Pages* → *Source*, elegir de nuevo **Deploy from a branch** (`main`, carpeta raíz) y borrar `.github/workflows/deploy-pages.yml`.
