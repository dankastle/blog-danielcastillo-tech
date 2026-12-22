# blog.danielcastillo.tech — Astro + GitHub Pages

Migración desde Blogger. Proyecto 0 del plan de aprendizaje GCP/IaC —
sirve como base de flujo Git + CI/CD antes de meter Terraform/Kubernetes
en los siguientes proyectos.

## Estructura

```
src/
  content/
    posts/          ← posts en Markdown (generados por el script de migración)
    config.ts        ← schema de validación del frontmatter
  layouts/
    BaseLayout.astro
  pages/
    index.astro       ← listado de posts
    posts/[...slug].astro
    rss.xml.js
  styles/
    global.css         ← placeholder, se rediseña aparte
scripts/
  convert-blogger-export.mjs   ← migración Blogger → Markdown
.github/workflows/
  deploy.yml           ← build + deploy a GitHub Pages vía OIDC
public/
  CNAME                ← dominio custom (blog.danielcastillo.tech)
  robots.txt
```

## 1. Migrar el contenido

Hay dos formas de obtener el export, el script acepta ambas:

**Opción A — Backup clásico de Blogger:**
Configuración → Administrar blog → Hacer copia de seguridad del
contenido → Descargar. Guarda el archivo como `scripts/blogger-export.xml`
y corre `npm run migrate:blogger` sin argumentos.

**Opción B — Google Takeout** (la que usaste): el archivo que te
interesa es `Blogger/Blogs/<TuBlog>/feed.atom`. Los demás archivos
(`followers.csv`, `settings.csv`, `theme-*.html/xml`) no se usan aquí.
Corre el script pasándole la ruta directamente:
```bash
npm install
node scripts/convert-blogger-export.mjs "/ruta/a/Takeout/Blogger/Blogs/DanielCastilloDotTech/feed.atom"
```

**Sobre las imágenes (`Albums/Inspiración Tecnológica/` en tu Takeout):**
el contenido HTML de cada post sigue referenciando las imágenes por su
URL original de `blogger.googleusercontent.com`, no por el nombre de
archivo que les dio Takeout (`im1.png`, `tools1.png`, etc.). No hay
manera confiable de mapear un archivo local a su URL automáticamente
— los `.json` de metadata de Takeout no traen esa referencia cruzada.

Decisión tomada: el script **deja las URLs de `blogger.googleusercontent.com`
tal cual**, porque Google las ha mantenido activas por más de una
década. Solo si al revisar un post ves una imagen rota, reemplázala a
mano con el archivo correspondiente de tu carpeta `Albums/` (cópialo a
`public/images/` y actualiza la ruta en el `.md`).

Después de migrar:
```bash
npm run build   # o npm run dev para ver el resultado en vivo
```

Revisa cada `.md` generado en `src/content/posts/`. Los puntos que casi
siempre necesitan un ajuste manual:
- Bloques de código (ya se preservan sin escapes falsos, pero revisa
  que el lenguaje resaltado sea el correcto — el script no detecta
  lenguaje, deja el bloque genérico)
- Imágenes rotas (ver nota arriba)
- Enlaces internos entre tus propios posts (van a apuntar a URLs
  viejas tipo `/2020/03/...`, hay que actualizarlos a `/posts/tu-slug-nuevo/`)

## 2. Probar en local

```bash
npm install
npm run dev
```

Abre `http://localhost:4321`.

## 3. Configurar GitHub Pages

1. Crea el repo en GitHub (público, para que quien quiera lo consulte,
   como pediste).
2. `git init && git add . && git commit -m "Proyecto 0: migración inicial Blogger → Astro"`
3. `git remote add origin <tu-repo>` y `git push -u origin main`
4. En GitHub: **Settings → Pages → Source: GitHub Actions** (no "Deploy
   from branch" — el workflow ya incluido se encarga).
5. El primer push a `main` dispara `.github/workflows/deploy.yml`
   automáticamente.

## 4. Apuntar el dominio (en tu proveedor de DNS actual, no GCP)

Como el DNS de `danielcastillo.tech` está fuera de Google Cloud, esto
se hace en el panel de tu proveedor (Namecheap/GoDaddy/Cloudflare/etc.),
no con Terraform en este proyecto:

- Registro **CNAME**: `blog` → `<tu-usuario>.github.io`
- En GitHub: **Settings → Pages → Custom domain** → escribe
  `blog.danielcastillo.tech` y guarda (esto también commitea el archivo
  `public/CNAME`, que ya está incluido)
- Activa **Enforce HTTPS** una vez el certificado se emita (puede
  tardar unos minutos después de que el DNS propague)

## Pendiente / siguiente iteración

- [ ] Diseño visual definitivo (tipografía, paleta, layout — placeholder
      actual es solo funcional)
- [ ] Migrar los 5 posts reales y ajustar bloques de código
- [x] Comentarios con Giscus (ver sección 5; falta pegar los dos IDs)

## 5. Comentarios (Giscus)

Los comentarios usan [Giscus](https://giscus.app/es): cada post se enlaza a
una Discussion del propio repo, así que no hay base de datos ni cuenta extra.
El componente es `src/components/Giscus.astro` y se muestra al final de cada post.

Mientras `REPO_ID` o `CATEGORY_ID` valgan `PENDIENTE`, el componente no
renderiza nada.

1. **Activar Discussions**: repo → Settings → General → Features → Discussions.
2. **Crear la categoría**: pestaña Discussions → icono de lápiz junto a
   Categories → New category → nombre `Announcements` (la que trae GitHub por defecto, formato **Announcement**)
   (solo tú y las apps pueden abrir hilos; los lectores solo responden).
3. **Instalar la app**: https://github.com/apps/giscus → Install → solo este repo.
4. **Obtener los IDs**: en https://giscus.app/es escribe el repo
   `dankastle/blog-danielcastillo-tech`, elige la categoría `Announcements`
   y copia `data-repo-id` y `data-category-id` del script generado.
5. **Pegarlos** en `src/components/Giscus.astro` (constantes `REPO_ID` y `CATEGORY_ID`),
   commit y push a `main`; el workflow despliega solo.
6. **Moderar**: los hilos aparecen en la pestaña Discussions; ahí puedes
   ocultar, borrar o bloquear. Notificaciones: Watch → Custom → Discussions.

Nota: el mapeo es por `pathname`, así que si cambias el slug de un post
se pierde el hilo asociado (queda huérfano en Discussions).
