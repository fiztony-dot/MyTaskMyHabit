# MyTaskMyHabit — Migración a arquitectura cliente-servidor

## Resumen del proyecto

Migración progresiva de la app Android "MyTaskMyHabit" (actualmente 100% local con Room/SQLite) a una arquitectura cliente-servidor: backend Node.js/Express en Render + PostgreSQL en Supabase, autenticación JWT propia, y una PWA futura en Cloudflare Pages. Un solo usuario real. La migración se hace vertical, módulo a módulo: Tareas → Hábitos → Shopping.

## Stack

- **Backend:** Node.js/Express en Render
- **Base de datos:** PostgreSQL en Supabase
- **Auth:** JWT propio, usuarios válidos en variable de entorno AUTH_USERS (bcrypt hashes)
- **App Android:** Kotlin/Jetpack Compose (Room/SQLite, en proceso de retirada módulo a módulo)
- **PWA:** React + Vite, Cloudflare Pages
- **Repositorio:** monorepo en GitHub (proyecto Android + `server/` + `web/`)

## Servicios de terceros

| Servicio | Uso en el proyecto | Plan | Dashboard / acceso | Notas |
|----------|-------------------|------|-------------------|-------|
| Render (Web Service) | Hosting del backend Node/Express | Free | https://dashboard.render.com/ | Nombre del servicio: `mytaskmyhabit-api` |
| Supabase (PostgreSQL) | Base de datos de producción | Free | https://supabase.com/dashboard | Sustituye a Render PostgreSQL (descartado por expiración a 90 días). Sin expiración en el tier free. |
| GitHub | Repositorio monorepo | Free | https://github.com/fiztony-dot/MyTaskMyHabit | Contiene proyecto Android + server/ + web/. Rama: `master` |
| Cloudflare Pages | Hosting de la PWA | Free | https://dash.cloudflare.com/ | Nombre del proyecto: `mytaskmyhabit`. URL: pendiente primer despliegue manual. Root dir: `web`, build command: `npm run build`, output: `dist` |
| SendGrid | Email inbound (Inbound Parse) + envío de confirmaciones | Free | https://app.sendgrid.com/ | Inbound Parse: recibe emails y hace POST al webhook. Mail Send: sin uso desde P17 (prueba gratuita terminada el 10/10/2026). |
| Cloudflare Email Sending | Correo saliente del Worker (recuperación de contraseña y confirmaciones) | Workers Free | https://dash.cloudflare.com/ | Binding `EMAIL`, remitente `noreply@myafiappdomain.com`. Solo destinatarios verificados. |

## Variables de entorno por servicio

| Variable | Dónde vive | Propósito |
|----------|-----------|-----------|
| `DATABASE_URL` | Render (Web Service) — sección Environment | Conexión a PostgreSQL en Supabase (connection string completo) |
| `JWT_SECRET` | Render (Web Service) — sección Environment | Firma de tokens JWT |
| `AUTH_USERS` | Render (Web Service) — sección Environment | Usuarios válidos (formato `usuario:bcryptHash`) |
| `PORT` | Render (Web Service) — inyectado automáticamente | Puerto del servidor (no configurar manualmente) |
| `WEBHOOK_SECRET` | Render (Web Service) — sección Environment | Clave para verificar que el webhook viene del Email Worker (incluir en la URL: `?secret=VALOR`) |
| `SENDGRID_API_KEY` | Render (Web Service) — sección Environment | API Key de SendGrid con permiso "Mail Send" para enviar emails de confirmación |
| `SENDGRID_FROM_EMAIL` | Render (Web Service) — sección Environment | Dirección verificada en SendGrid desde la que se envían las confirmaciones |
| `SENDGRID_INBOUND_EMAIL` | Solo documentación | Dirección asignada por SendGrid Inbound Parse a la que el usuario reenvía correos |
| `VITE_SUPABASE_URL` | Cloudflare Pages → Settings → Environment variables + `web/.env` local | URL del proyecto Supabase (formato `https://<id>.supabase.co`). Ver `web/.env.example`. |
| `VITE_SUPABASE_ANON_KEY` | Cloudflare Pages → Settings → Environment variables + `web/.env` local | Clave anon pública de Supabase (Supabase → Settings → API → Project API keys). Ver `web/.env.example`. |

## Estado de la migración por módulo

| Módulo | Schema | Migración datos | API | Android | Estado |
|--------|--------|-----------------|-----|---------|--------|
| Base común (auth + usuarios) | ✅ | N/A | ✅ | N/A | Completado (Iteración 1-2) |
| Tareas | ✅ | ✅ | ✅ | ✅ | Completado (Iteraciones 3-7) |
| Hábitos | ⬜ | ⬜ | ⬜ | ⬜ | Pendiente |
| Shopping | ⬜ | ⬜ | ⬜ | ⬜ | Pendiente |
| PWA | ✅ | — | — | — | Scaffolding completado (Iteración P1). Despliegue Cloudflare Pages pendiente primer setup manual. |

## Módulos de la PWA: cómo añadir uno (Iteración B1.1, ampliado en B1.2)

El registro es `web/src/components/layout/modulos.jsx`. De ahí salen el menú, las cabeceras, el título de las barras laterales, Inicio, el título de la pestaña, la pantalla de entrada y las rutas. Para añadir un módulo:

1. Crear su página en `web/src/pages/`, con `AppLayout`, `Rail` y `CabeceraModulo modulo="<clave>"`, como las demás.
2. Añadir su entrada al registro: `clave`, `nombre`, `subtitulo`, `icono` (trazos SVG), `ruta` y `app` (lo que se guarda como último módulo abierto). `patron` si la ruta lleva parámetros y `privado: true` si solo lo ve su dueño (hace falta que el usuario traiga un campo con la misma `clave`).
3. En `web/src/App.jsx`, declarar su página con `diferido(() => import(...))` y apuntarla en `PAGINAS` con la misma `clave`. Sus hojas de estilo se apuntan además en `web/src/estilos.js`.
4. Si sale en Inicio, su resumen (abajo).

- **Orden:** el del registro es el del menú: Inicio, MyTasks, MyHabits, MyExercise, MyFood, MyTravels.
- **Fallos:** cada ruta de módulo va dentro de `ModuloSeguro`: si la página falla al pintarse, se ve el aviso con «Reintentar» y el menú sigue funcionando. Cubre también el fallo al descargar el código del módulo (ahí «Reintentar» recarga la página, que trae la versión nueva). No cubre los de peticiones o botones, que cada página trata por su cuenta.
- **Carga por separado (B2):** cada página y cada resumen se descargan al abrirlos. El CSS va en una sola hoja (`cssCodeSplit: false`) y su orden lo fija `estilos.js`.
- **Barra lateral:** probada con ocho opciones a 1280×800; los botones encogen de 74 a 63 px (nunca menos de 44).
- **Logo de la barra:** 68×68 px; la imagen `web/src/assets/logo-menu.webp` mide 204×204 (nítida a 2x).
- **Barra inferior del móvil:** con cinco módulos queda justa; un sexto pedirá otro diseño.
- **Nombre general:** `web/src/nombreApp.js` (pantallas de acceso, manifiesto, título y avisos).

### Inicio

`web/src/pages/Inicio.jsx` (`/inicio`, estilos en `styles/inicio.css`): un bloque por módulo, solo de consulta y solo de escritorio. En el móvil no sale en la barra, y `/` o `/inicio` abren el último módulo. En el escritorio `/` abre Inicio; si se entra con un enlace a un módulo, tras iniciar sesión se vuelve a ese enlace.

**Cómo añade un módulo su resumen:** un componente sin propiedades en `web/src/components/inicio/`, y `resumen: <Componente>` en su entrada del registro. El título y el «Abrir» los pone Inicio. El componente:

- carga lo suyo (`useCarga` de `comun.jsx`), y muestra `Cargando`, `Fallo` con «Reintentar» o una `Nota` si no hay datos (no ceros);
- usa los mismos cálculos que su módulo, para que las cifras coincidan (si viven dentro de una página, se llevan a `web/src/lib/`);
- exporta aparte `Vista` (solo pinta) y se prueba en `web/tests/inicio.test.js`: cargando, error, sin datos y sus cifras;
- no importa CSS ni nada de `components/layout/` (evita ciclos con el registro); sus estilos van en `inicio.css`, solo con tokens.

---

## Configuración Email Worker en Cloudflare (Iteración E2)

El Worker `mytaskmyhabit-email-worker` está desplegado en Cloudflare Workers. Para activarlo end-to-end se necesitan dos pasos manuales:

### Paso 1 — Actualizar WEBHOOK_SECRET en Render

El Worker ya tiene configurado su `WEBHOOK_SECRET`. Hay que poner **el mismo valor** en el backend de Render:

1. En Render → `mytaskmyhabit-api` → **Environment**
2. Añadir o editar la variable `WEBHOOK_SECRET` con el valor generado durante el despliegue (visible en el terminal al ejecutar `wrangler secret put WEBHOOK_SECRET`). Si se perdió el valor, regenerar uno nuevo y actualizarlo tanto en Render como en el Worker con `npx wrangler secret put WEBHOOK_SECRET` (desde `email-worker/`).
3. Render redesplegará automáticamente al guardar.

### Paso 2 — Conectar el Worker en Email Routing

1. Ir a **Cloudflare Dashboard → myafiappdomain.com → Email → Email Routing**
2. Ir a la pestaña **Routing rules**
3. Hacer clic en **Create address** o en la regla existente de `tareas@myafiappdomain.com`
4. Cambiar la acción de la regla a **Send to a Worker**
5. Seleccionar el Worker `mytaskmyhabit-email-worker`
6. Guardar

Una vez activado, cualquier email enviado a `tareas@myafiappdomain.com` creará automáticamente una tarea en Supabase con `pendiente_clasificar=true`.

### Verificar el Worker end-to-end

```bash
WEBHOOK_SECRET=<valor> node email-worker/scripts/test.js
```

---

## Configuración manual de SendGrid (Iteración E1 — descartado)

Los siguientes pasos deben realizarse manualmente en el dashboard de SendGrid **una sola vez**:

### a) Crear cuenta y verificar remitente

1. Registrarse en https://sendgrid.com (plan Free: 100 emails/día permanente)
2. Verificar el email remitente: **Settings → Sender Authentication → Single Sender Verification**
   - Este email será `SENDGRID_FROM_EMAIL` (p.ej. `tareas@tudominio.com` o `tu@gmail.com`)
   - SendGrid enviará un email de verificación — hacer clic en el enlace

### b) Generar API Key para envío

1. **Settings → API Keys → Create API Key**
2. Nombre: `mytaskmyhabit-mail`
3. Permisos: **Restricted Access → Mail Send** (solo el permiso necesario)
4. Copiar el API Key generado → guardarlo como `SENDGRID_API_KEY` en Render

### c) Activar Inbound Parse

1. **Settings → Inbound Parse → Add Host & URL**
2. **Subdomain** (opcional): dejar vacío o poner un subdominio propio
3. **Domain**: usar el dominio asignado por SendGrid (si no tienes dominio propio, contactar soporte o usar la dirección que SendGrid proporcione)
4. **Destination URL**:
   ```
   https://mytaskmyhabit-production.up.railway.app/webhooks/email?secret=TU_WEBHOOK_SECRET
   ```
   — sustituir `TU_WEBHOOK_SECRET` por el valor generado con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
5. **Check spam** y **POST the raw, full MIME message**: dejar **desmarcados** (queremos el parse estructurado con campos individuales)
6. SendGrid asignará una dirección de email inbound (p.ej. `parse@tu-subdominio.sendgrid.net`) — esta es `SENDGRID_INBOUND_EMAIL`

### d) Configurar variables de entorno en Render

En el dashboard de Render, servicio `mytaskmyhabit-api`, sección **Environment**:

| Variable | Valor |
|----------|-------|
| `WEBHOOK_SECRET` | Valor aleatorio generado (hex de 32 bytes) |
| `SENDGRID_API_KEY` | API Key del paso b) |
| `SENDGRID_FROM_EMAIL` | Email verificado del paso a) |

Render redesplegará automáticamente al guardar las variables.

### e) Crear contacto en el gestor de correo

Crear un contacto llamado **"Tareas"** (o similar) con la dirección `SENDGRID_INBOUND_EMAIL` para poder reenviar correos fácilmente desde el móvil.

### f) Verificar el webhook

```bash
WEBHOOK_SECRET=tu_secret node scripts/test_webhook.js https://mytaskmyhabit-production.up.railway.app
```

---

## Decisiones de diseño

### Autenticación (Iteración 1)

- **Formato de AUTH_USERS:** `usuario:bcryptHash,usuario2:bcryptHash2`. El separador entre username y hash es el primer `:` (se usa `indexOf(':')` para no romper hashes que contengan `:`). El separador entre usuarios es `,`.
- **JWT payload:** `{ sub: "username" }`, expiración 30 días, sin refresh token (app personal con un solo usuario real).
- **Librería bcrypt:** `bcryptjs` (implementación pure-JS, sin compilación nativa — evita problemas con node-gyp en Windows y CI).
- **CORS:** Abierto (`*`) temporalmente. Pendiente restringir al dominio de la PWA en Cloudflare Pages cuando exista.
- **Sin tabla de usuarios en BD (Iteración 1):** Los usuarios se definen exclusivamente en la variable de entorno AUTH_USERS. No hay registro público ni tabla de contraseñas.

### Tabla usuarios (Iteración 2)

- Tabla `usuarios` creada como referencia de integridad para FKs de todas las tablas de negocio.
- **NO gestiona contraseñas** — eso lo resuelve AUTH_USERS + JWT. Es solo tabla de referencia.
- Schema: `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, username TEXT NOT NULL UNIQUE, nombre_visible TEXT, creado_en TIMESTAMPTZ DEFAULT now()`
- Usuario único dado de alta: `tony` (id = 1). El username coincide con el configurado en AUTH_USERS.
- `GET /auth/me` devuelve el id numérico de esta tabla (para usar como `usuario_id` en FKs).

### Migraciones SQL (Iteración 2)

- **Carpeta:** `server/migrations/`
- **Formato de nombres:** `NNN_descripcion.sql` (ej: `001_create_usuarios.sql`, `002_seed_usuario.sql`)
- **Tabla de control:** `migration_log` (campos: `id`, `filename UNIQUE`, `applied_at`)
- **Mecanismo:** Al arrancar el servidor, `initSchema()` llama a `runMigrations()` que:
  1. Crea `migration_log` si no existe (`CREATE TABLE IF NOT EXISTS`)
  2. Lee todos los `.sql` de `migrations/` ordenados por nombre
  3. Compara con los ya registrados en `migration_log`
  4. Aplica los pendientes en orden, cada uno en una transacción (`BEGIN`/`COMMIT`/`ROLLBACK`)
  5. Registra cada migración aplicada con `INSERT INTO migration_log`
- **Idempotencia:** Cada SQL individual usa `IF NOT EXISTS` / `ON CONFLICT DO NOTHING`. Además, el runner nunca reaplica una migración ya registrada.
- **Fichero:** `src/migrator.js`

### Esquema Tareas (Iteración 3)

- **Tipo ENUM:** `prioridad_tarea` con valores `'ALTA'`, `'MEDIA'`, `'BAJA'` (idempotente con `DO $$ ... EXCEPTION WHEN duplicate_object`)
- **categorias_table:** id, usuario_id (FK CASCADE), titulo, icono, fecha_creacion, activa. Índice en usuario_id.
- **tareas_table:** id, usuario_id (FK CASCADE), titulo, descripcion, esta_completada, prioridad (ENUM), fecha_creacion, fecha_limite, hora_limite, categoria_id (FK SET NULL a categorias_table), repeticion, pendiente_clasificar, repeticion_fin, repeticion_veces, repeticion_contador.
- **Corrección respecto a Room:** `categoria_id` es FK formal con `ON DELETE SET NULL` (en Room era un string libre sin integridad referencial). Al borrar una categoría las tareas quedan sin clasificar en vez de huérfanas.
- **Índices:** usuario_id, categoria_id, compuesto (usuario_id, prioridad, fecha_creacion) para la ordenación habitual, parcial (usuario_id, esta_completada WHERE false) para la consulta de pendientes.
- **Nombres de tabla:** Se mantienen `tareas_table` y `categorias_table` (idénticos a Room) para simplificar el mapeo en la migración de datos.

### Migración de datos Tareas (Iteración 4)

- **Script:** `server/scripts/migrate_tareas.js`
- **Dependencia:** `better-sqlite3` (lectura síncrona del .db extraído)
- **Comando de extracción del .db:**
  ```
  adb exec-out "run-as com.example.mistareasapp cat databases/tareas_db" > tareas_db.sqlite
  ```
  (Usar `cmd /c` en Windows para evitar corrupción por encoding de PowerShell)
- **Uso:** `node scripts/migrate_tareas.js ./scripts/tareas_db.sqlite`
- **Idempotencia:** Migración `004_tareas_unique_constraint.sql` crea UNIQUE indexes `(usuario_id, titulo)` en categorías y `(usuario_id, titulo, fecha_creacion)` en tareas. El script usa `ON CONFLICT DO NOTHING`.
- **Resolución de categorías:** El campo `categoria` (string libre en Room) se mapea a `categoria_id` (FK) buscando coincidencia exacta por titulo. Si no existe → NULL.
- **Datos reales verificados (agosto 2026):** 11 categorías, 401 tareas, 67 tareas huérfanas (categorías eliminadas: "MiApp", "App Tareas", "App Hábitos", "App ShopList"), 91 tareas sin categoría, 0 errores de conversión.
- **Tratamiento de "null" string:** Room almacena en algunos casos el literal `"null"` en vez de NULL real; el script lo trata como sin categoría.

### API REST Tareas (Iteración 5)

- **Prefijo:** `/api/` — todos los endpoints protegidos con `requireAuth` + `resolveUser`
- **resolveUser middleware:** Resuelve `req.user.sub` (username del JWT) → `req.usuarioId` (id numérico de tabla usuarios). Se ejecuta después de `requireAuth`.
- **Convención de respuesta:** `{ data: ... }` para éxito, `{ error: "..." }` para errores.

**Endpoints de Categorías:**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/categorias` | Lista categorías del usuario (orden: fecha_creacion ASC) |
| POST | `/api/categorias` | Crea categoría. Body: `{ titulo, icono? }` |
| PUT | `/api/categorias/:id` | Edita categoría. Body: `{ titulo?, icono?, activa? }` |
| DELETE | `/api/categorias/:id` | Elimina categoría (tareas quedan con categoria_id=NULL) |

**Endpoints de Tareas:**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/tareas` | Lista tareas (orden: prioridad DESC, fecha_creacion ASC). `?pendientes=true` filtra solo no completadas |
| GET | `/api/tareas/:id` | Obtiene una tarea por id |
| POST | `/api/tareas` | Crea tarea. Body: `{ titulo, descripcion?, prioridad?, fecha_limite?, hora_limite?, categoria_id?, repeticion?, pendiente_clasificar?, repeticion_fin?, repeticion_veces? }` |
| PUT | `/api/tareas/:id` | Edita tarea. Body: cualquier subconjunto de campos |
| PATCH | `/api/tareas/:id/completar` | Marca/desmarca completada. Body: `{ esta_completada: bool }` |
| DELETE | `/api/tareas/:id` | Elimina tarea |

### PWA — Scaffolding (Iteración P1)

- **Framework:** React 18 + Vite 6, sin TypeScript (JS es suficiente para app personal con un único desarrollador).
- **Routing:** `react-router-dom` v7 con `BrowserRouter`. Rutas: `/login`, `/tareas` (protegida), `/` → redirect a `/tareas`.
- **Auth en PWA:** Token JWT guardado en `localStorage` (clave `jwt_token`). `ProtectedRoute` comprueba `localStorage` en cada render — si no hay token, redirige a `/login`. Sin contexto React de auth: el token en localStorage es la fuente de verdad, lo cual es suficiente para un solo usuario.
- **Cliente HTTP:** `axios` con interceptor de request (añade `Authorization: Bearer <token>` automáticamente) e interceptor de response (limpia token y redirige a `/login` en 401, **excepto** en el endpoint `/auth/login` propio para evitar redirect en credenciales erróneas).
- **Login response:** El servidor devuelve `{ token, user: { username } }` directamente (sin envoltura `{ data: ... }`). Los endpoints `/api/*` sí usan la convención `{ data: ... }`.
- **PWA manifest:** `vite-plugin-pwa` v0.21 con `registerType: 'autoUpdate'`. Theme color: `#6366f1` (indigo). Iconos: PNG sólidos generados por `scripts/generate-icons.cjs` (sin dependencias externas — solo `zlib` built-in de Node).
- **Service worker strategy:** `generateSW` (Workbox automático). Assets estáticos: precache. Llamadas a la API (`/api/*` en Render): `NetworkFirst` con cache de 24h y máx. 50 entradas.
- **SPA redirect en Cloudflare Pages:** `public/_redirects` con `/* /index.html 200` para que el routing client-side funcione en cualquier URL.
- **`package.json` `"type": "module"`:** Los scripts de utilidad (generate-icons) usan extensión `.cjs` para seguir usando CommonJS sin conflicto con el ES module scope de Vite.
- **Versiones:** Fijadas exactas en `package.json` (sin rangos `^`) siguiendo la convención del proyecto. Resolución desde `package-lock.json`.

### PWA — Auth completo (Iteración P2)

- **Claves localStorage:** `mtmh_token` (JWT) y `mtmh_user` (JSON `{id, username}`). El cambio de claves respecto a P1 (`jwt_token`) implica que los usuarios deban logarse de nuevo tras el deploy — aceptable para app personal.
- **`AuthContext` y patrón de inicialización:**
  1. `useState(() => localStorage.getItem('mtmh_token'))` — inicialización lazy del token para evitar re-renders innecesarios.
  2. `useEffect` en mount llama a `GET /auth/me`. Si el servidor (Render free tier) está dormido y tarda o falla por red (`error.response` es `undefined`), la sesión se restaura desde `mtmh_user` en caché. Solo se limpia la sesión si el servidor devuelve HTTP 401/403 explícitamente.
  3. Después del login: se llama inmediatamente a `GET /auth/me` para enriquecer el usuario básico (del body del login) con el `id` de la tabla usuarios (necesario en P3 para las llamadas a la API).
- **Patrón `setUnauthorizedHandler`:** `client.js` exporta una función para registrar un callback que se llama en respuestas 401 no relacionadas con el login. `AuthContext` registra su `logout()` en un `useEffect`. Esto evita importar el contexto React desde un módulo de red (dependencia circular).
- **`ProtectedRoute` con spinner:** el spinner evita el "auth flash" (login visible brevemente a usuarios autenticados mientras `isLoading = true`). El spinner también aparece en `Login.jsx` por la misma razón — si hay token, se valida antes de mostrar el formulario.
- **Spinner compartido:** `src/components/Spinner.jsx` — CSS animation `@keyframes mtmh-spin` con nombre prefijado para evitar colisiones si se combina CSS global.
- **`useNavigate` en `AuthContext`:** `AuthProvider` debe estar dentro de `BrowserRouter` (que vive en `main.jsx`) para que `useNavigate` funcione. La posición en `App.jsx` (dentro del Router, fuera de Routes) es correcta.

### PWA — Pantalla Tareas completa (Iteración P3)

- **Carga de datos:** `useTareas` y `useCategorias` se inicializan en parallel desde `Tareas.jsx`. La carga de categorías falla silenciosamente (no bloquea la pantalla; las tareas sin categoría simplemente no muestran etiqueta).
- **Filtro client-side:** Se cargan **todas** las tareas (no solo pendientes). El filtro Todas/Pendientes es estado local en `Tareas.jsx` — no re-fetcha. Esto evita dobles cargas en apps con pocos cientos de ítems (401 en este caso).
- **Toggle optimista:** `useTareas.toggleCompletada` invierte `esta_completada` inmediatamente en el estado local, llama a `PATCH /api/tareas/:id/completar`, y en caso de error revierte al valor original del servidor (`error.response?.data?.data || { ...tarea, esta_completada: !nuevoValor }`). La UX es fluida incluso en conexiones lentas.
- **Grupos por prioridad:** Las tareas pendientes se muestran en secciones ALTA → MEDIA → BAJA. Las secciones vacías no se renderizan. Las completadas van en una sección colapsada al final (oculta por defecto).
- **Estrategia CSS:** Un único fichero `src/styles/tareas.css` importado donde se usa. Prefijo `.t-` para la página de tareas y `.m-` para el modal, para evitar colisiones con estilos globales de `index.css`. Sin CSS-in-JS ni CSS modules — suficiente para una app personal de escala pequeña.
- **Responsive:** `@media (max-width: 480px)` colapsa el grid de 2 columnas del formulario (`.m-row`) a 1 columna, y permite que el título de la tarea haga wrap en vez de truncar con ellipsis.
- **`TareaForm` — hora_limite:** El campo hora está desactivado si no hay fecha límite. Al enviar, si no hay fecha, `hora_limite` se manda como `null` al servidor aunque el campo tenga valor en el estado del formulario.
- **`TareaItem` — fechas:** `isVencida` usa `T12:00:00` (mediodía local) para el parsing, evitando que fechas como `2026-08-11` se interpreten como UTC medianoche y aparezcan vencidas un día antes en zonas horarias +0X.
- **`catMap`:** `Object.fromEntries(categorias.map(c => [c.id, c.titulo]))` — lookup O(1) en `TareaItem` sin propagar el array completo.
- **Build P3:** 107 módulos, `dist/assets/index-Bzu28zq_.js` 245.51 kB (69.49 kB gzip), service worker actualizado.

### PWA — Pantalla Categorías (Iteración P4)

- **`useCategorias` con CRUD completo:** El hook se reescribió para exponer `crear`, `editar`, `eliminar` además de la lista. Ya no filtra por `activa` en el fetch — devuelve todas las categorías. Esto permite a `Categorias.jsx` mostrar categorías inactivas y a `TareaItem.jsx` mostrar el nombre de la categoría aunque esté inactiva. El único lugar donde se filtra es el selector de `TareaForm` (`categorias.filter(c => c.activa !== false)`), para no ofrecer categorías inactivas al crear o editar tareas.
- **Contador de tareas sin endpoint extra:** `Categorias.jsx` llama a `useTareas()` (fetch independiente) y calcula un mapa `categoriaId → nº de tareas` con `reduce`. No se añadió ningún endpoint al backend. El coste es un fetch adicional de las tareas al entrar en `/categorias`, aceptable para 401 registros.
- **Icono como texto libre:** El campo `icono` es un `<input type="text">` (igual que en la app Android). Se muestra en `CategoriaItem` en un badge monospace de color indigo, o con un guión gris si no hay icono. No hay picker visual.
- **Advertencia de eliminación:** `window.confirm` con texto explícito: _"Las tareas asociadas NO se borrarán, pero quedarán sin categoría asignada."_ Refleja el comportamiento real del endpoint `DELETE /api/categorias/:id` (FK `ON DELETE SET NULL` en la base de datos).
- **Checkbox `activa` solo en edición:** El campo activa no existe al crear (el servidor lo inicializa a `true`). Al editar, si se desmarca, aparece un hint: _"Las categorías inactivas no aparecen en el selector al crear tareas."_
- **Prefijo CSS `.c-` / `.cf-`:** Equivalente al `.t-` / `.m-` de `tareas.css`. Cada pantalla tiene su propio fichero CSS (`categorias.css`) sin dependencias entre ellos — los estilos de modal se duplican deliberadamente para evitar acoplamiento.
- **Navegación:** Botón "Categorías" en la cabecera de Tareas (outline indigo, clase `.t-btn-cats`). Botón "←" en la cabecera de Categorías vuelve a `/tareas` con `useNavigate`.
- **Build P4:** 111 módulos, `dist/assets/index-CqDuT9w-.js` 251.14 kB (83.86 kB gzip), service worker actualizado.

### PWA — Rediseño visual y funcional de Tareas (Iteración P3b)

- **Material Icons:** Cargado desde CDN de Google Fonts en `index.html`. Los nombres de icono coinciden con los almacenados en la columna `icono` de `categorias_table` (ej. `work`, `home`, `payments`). Renderizado con `<span class="material-icons">nombre</span>`. No hay fallback local — la app requiere conexión para los iconos (aceptable en PWA con NetworkFirst strategy).
- **Layout pantalla completa:** `max-width: 900px` (antes 700px), background `#f8f9fa` en la página, cards blancas con sombra sutil. En móvil: `max-width: 100%` y secciones sin margen lateral.
- **Header indigo fijo (56px):** 5 iconos Material a la derecha: `search` (buscador), `filter_list` (chips), `visibility`/`visibility_off` (completadas), `category` (navega a /categorias), `exit_to_app` (logout). Los iconos activos tienen fondo blanco semitransparente.
- **Tabs integrados en el header indigo** (fondo `#4f46e5`): "Por vencimiento" y "Por categoría". Pestaña activa con `border-bottom: 2px solid white`.
- **Vista Vencimiento — 7 secciones colapsables:**
  - Clasificación usa fechas locales (`new Date(y, m-1, d)`) para evitar desfase UTC
  - `pendiente_clasificar = true` → siempre va a "Pendientes de clasificar" independientemente de la fecha
  - "Esta semana" = mañana hasta el domingo del calendario actual (incluyendo el domingo)
  - "Este mes" = semana siguiente hasta el último día del mes
  - "Pendientes de clasificar" y "Vencidas" arrancan expandidas; el resto colapsado
  - Cada sección tiene un color y un icono Material propio
- **Vista Categorías:** Secciones colapsables (todas colapsadas por defecto) agrupadas y ordenadas alfabéticamente. Las tareas sin categoría van al final en "Sin categoría" con icono `label_off`.
- **Buscador local:** Filtra por `titulo.includes(texto)` sobre las tareas ya cargadas. Al abrir el buscador, el input recibe autoFocus. Al cerrarlo, borra el texto.
- **Chips de categoría:** Solo muestra categorías activas. El chip seleccionado filtra las dos vistas simultáneamente. Al cerrar el filtro, limpia la selección.
- **TareaItem rediseñado:** Sin botones de editar/eliminar en la lista (tap = abre el form). Icono de categoría (`cat.icono`) a la derecha. Indicador `repeat` si la tarea tiene repetición. Borde izquierdo: rojo (ALTA), ámbar (MEDIA), verde muy pálido (BAJA).
- **FAB:** Botón circular indigo fijo en la esquina inferior derecha. En desktop se posiciona respecto al `max-width: 900px` del contenedor.
- **`catData`:** Añadido a `useCategorias` como `id → objeto completo`, para que `TareaItem` pueda acceder tanto a `titulo` como a `icono` de la categoría en una sola consulta O(1).
- **Build P3b:** 116 módulos, `dist/assets/index-CbaqY0rt.js` 256.64 kB (85.45 kB gzip).

### Despliegue en Cloudflare Pages (setup manual único)

Pasos para conectar el repositorio la primera vez desde https://dash.cloudflare.com/:

1. **Pages → Create project → Connect to Git**
2. Seleccionar repositorio `fiztony-dot/MyTaskMyHabit`
3. Configuración del build:
   - Framework preset: **Vite**
   - Root directory: **`web`**
   - Build command: **`npm run build`**
   - Build output directory: **`dist`**
   - Branch de producción: **`master`**
4. Sin variables de entorno adicionales (la base URL de la API está hardcodeada como fallback en `src/api/client.js`: `https://api.myafiappdomain.com`; se puede sobreescribir con `VITE_BACKEND_URL`)
5. Hacer clic en **Save and Deploy**
6. Una vez desplegado, anotar la URL asignada (formato `*.pages.dev`) y actualizar este fichero

### Adaptación Android (Iteración 6)

- **HTTP Client:** Ktor (ya existía en el proyecto para AI/voz) — no se añadió Retrofit. `ApiClient` singleton con inyección automática de JWT via `defaultRequest`.
- **Token storage:** `AuthManager` usa `DataStore Preferences` (disco interno, cifrado por defecto del sandbox de la app). Persiste `jwt_token` y `username`.
- **Login flow:** `AuthGate` composable envuelve `MisTareasApp()` en `MainActivity`. Si no hay token → muestra `LoginScreen`. Si hay token → carga directa.
- **Arquitectura:** `TareasApiViewModel` es un drop-in replacement del `TareasViewModel` original, con la misma interfaz pública (mismo nombre de propiedades y métodos). La diferencia: en vez de usar Room DAOs con Flows reactivos, hace llamadas HTTP y recarga tras cada mutación.
- **Estrategia de migración:** Room de Tareas se mantiene intacto en el código. El swap se hace en `MiApp.kt` cambiando `TareasViewModel(dao, catDao)` → `TareasApiViewModel()`. Esto permite revertir fácilmente si el corte falla.
- **Mapeo DTO ↔ Modelo:** `TareasApiRepository` traduce entre DTOs del servidor (snake_case, `categoria_id` como FK numérica) y los modelos locales (camelCase, `categoria` como String nombre). Mantiene un mapa `categoriaId → titulo` que se actualiza al cargar.
- **Estados de red:** `TareasApiViewModel` expone `isLoading: StateFlow<Boolean>` y `errorRed: StateFlow<String?>` para que las pantallas muestren feedback.
- **Base URL:** Hardcodeada en `ApiClient.BASE_URL` apuntando al Worker de Cloudflare en el dominio propio `https://api.myafiappdomain.com` (Iteración A3; antes `https://mytaskmyhabit-worker.fiztony.workers.dev`). Para desarrollo local se puede cambiar a `http://10.0.2.2:10000`.

### Adjuntos en tareas (Iteración A1 — Fase 1)

- **Modelo de datos:** tabla `tarea_adjuntos` (migración `server/migrations/005_create_tarea_adjuntos.sql`) con `id`, `tarea_id` (FK CASCADE a `tareas_table`), `usuario_id` (FK CASCADE a `usuarios`), `nombre_fichero`, `tipo_mime`, `tamaño_bytes`, `storage_path`, `url_publica`, `creado_en`. Índice en `tarea_id`. Al borrar una tarea, sus adjuntos se borran en cascada en la BD (el fichero físico de Storage se limpia al eliminar el adjunto vía la API; el borrado de tarea no purga Storage automáticamente en esta fase — aceptable para app personal).
- **Storage:** bucket **privado** `tarea-adjuntos`. Los ficheros NO se sirven con URL pública permanente: cada lectura genera una **URL firmada válida 1h** (`/storage/v1/object/sign`). Paths: `{usuario_id}/{tarea_id}/{timestamp}_{nombre_saneado}`.
- **Bucket autocreado:** el Worker crea el bucket (idempotente, `ensureAdjuntosBucket`) en el primer POST de adjunto usando la service-role key. No requiere paso manual en el dashboard.
- **Backend (Cloudflare Worker):** endpoints `POST/GET/DELETE /api/tareas/:id/adjuntos[/:adjuntoId]`, todos con `requireAuth` + `resolveUser` y verificación de pertenencia de la tarea al usuario. `POST` recibe `multipart/form-data` (campo `file`), valida tamaño (≤10MB) y tipo (jpg/png/gif/webp, pdf/doc/docx/xls/xlsx/txt), sube a Storage e inserta la fila (con rollback del fichero si la inserción falla). `GET` devuelve la lista con URL firmada fresca. `DELETE` borra primero de Storage y luego la fila. `handleGetTareas` anota cada tarea con `adjuntos_count` (una consulta agregada; tolerante a que la tabla aún no exista).
- **Validación en dos capas:** cliente (tamaño + extensión/MIME, feedback inmediato) y servidor (autoritativo: 413 si >10MB, 400 si tipo no permitido).
- **PWA:** `web/src/api/adjuntos.js` + `web/src/components/tareas/AdjuntosSection.jsx` (solo en modo edición de `TareaForm`, requiere tarea guardada). Lista con thumbnail para imágenes e icono Material por tipo para documentos, botón "Añadir adjunto" (selector de ficheros del navegador), barra de progreso de subida, confirmación al eliminar, y mensajes de error de tamaño/tipo. `TareaItem` muestra un badge `attach_file` cuando `adjuntos_count > 0`. `useTareas` preserva `adjuntos_count` al mergear respuestas de toggle/editar/Realtime (esas respuestas no incluyen el contador, que solo aporta el endpoint de listado).
- **Android:** `SeccionAdjuntos.kt` (composable autocontenido) integrado en `PantallaEditarTarea` (solo si `tareaId > 0`). Botón "Añadir adjunto" con menú de tres orígenes: **Cámara** (`TakePicture` + `FileProvider` + permiso `CAMERA` en runtime), **Galería** (`GetContent` `image/*`) y **Ficheros** (`OpenDocument` con MIME permitidos). Miniaturas de imagen con **Coil** (`io.coil-kt:coil-compose:2.7.0`, nueva dependencia) e icono por MIME para documentos. Progreso con `LinearProgressIndicator`, confirmación de borrado con `AlertDialog`, validación de tamaño (10MB) y tipo. `TareaCard` muestra icono `AttachFile` si `adjuntosCount > 0`. Se retiró el `contentType(application/json)` global del `defaultRequest` de Ktor (rompía las subidas multipart; ContentNegotiation ya fija el tipo al serializar objetos).
- **Fase 2 (no incluida):** adjuntos en el flujo de email (Inbound Parse) queda fuera de esta iteración.

#### Fixes posteriores (Iteración A2)

- **Android — abrir adjunto:** al pulsar un adjunto en la lista se abre. `core/network/AdjuntoOpener.kt` descarga el fichero desde la URL firmada (válida 1h) a `cacheDir/adjuntos`, lo expone con `FileProvider` (authority `${applicationId}.fileprovider`) y lanza `Intent.ACTION_VIEW` con el MIME correcto y `FLAG_GRANT_READ_URI_PERMISSION` + `FLAG_ACTIVITY_NEW_TASK`. Sirve tanto para imágenes como para documentos (el sistema elige el visor). Si no hay app capaz de abrir el tipo, se muestra un Toast. Mientras descarga, la fila del adjunto muestra un spinner.
- **PWA — adjuntar al crear:** `AdjuntosSection` pasó a `forwardRef` con dos modos. En creación (`tareaId == null`) acumula los ficheros en memoria (con preview local vía `URL.createObjectURL`) y expone `subirPendientes(nuevoId)` / `tienePendientes()`. `TareaForm` renderiza la sección también al crear; tras `onGuardar` (que ahora devuelve la tarea creada), sube los pendientes a la tarea recién creada. Si la subida falla, la tarea ya está creada y se avisa sin bloquear.
- **Android — adjuntar al crear:** `SeccionAdjuntos` admite `tareaId: Int?` y una lista `pendientes: SnapshotStateList<AdjuntoPendiente>` propiedad del padre. `PantallaCrearTarea` mantiene esa lista; al guardar, si hay pendientes usa `viewModel.crearTareaYObtenerId(...)` para obtener el id y luego `subirAdjuntoTarea(...)` por cada fichero, y refresca. El botón GUARDAR se deshabilita y muestra "GUARDANDO…" durante la subida. Sin adjuntos, se conserva el flujo `insertar` original.

#### Paso manual pendiente — aplicar la migración en Supabase

El Worker **no ejecuta migraciones** (a diferencia del antiguo backend Node/Express). Hay que aplicar la tabla una sola vez en el **SQL Editor** de Supabase (Dashboard → SQL Editor → New query), pegando el contenido de `server/migrations/005_create_tarea_adjuntos.sql` y ejecutando. El bucket `tarea-adjuntos` se crea solo en la primera subida. Hasta aplicar la migración, `adjuntos_count` sale 0 y las llamadas de adjuntos devolverán error de tabla inexistente.

## Pasos manuales — Web Push / VAPID

Estos pasos se realizan **una sola vez** para activar las notificaciones push.

### 1) Generar claves VAPID

```bash
node task-worker/scripts/generate-vapid-keys.mjs
```

El script imprime las instrucciones para los siguientes pasos.

### 2) Configurar secretos en el Worker (desde `task-worker/`)

```bash
npx wrangler secret put VAPID_PRIVATE_KEY_JWK
# Pegar el JSON completo que imprimió el script (una sola línea)

npx wrangler secret put VAPID_SUBJECT
# Pegar: mailto:tu-email@dominio.com
```

### 3) Actualizar `task-worker/wrangler.toml`

En la sección `[vars]`, reemplazar:
```toml
VAPID_PUBLIC_KEY = ""   # → pegar el valor del script (87 chars base64url)
```

La clave pública la sirve el Worker en `GET /api/push/public-key` (autenticado). La PWA la obtiene de ahí al suscribirse — **no** hace falta ninguna variable de entorno en Cloudflare Pages para la clave VAPID.

**Para cambiar la hora del resumen diario** (por defecto 08:30 hora de Madrid):
```toml
DIGEST_HORA = "08:30"   # formato HH:MM, zona horaria Europe/Madrid
```
El cron se dispara cada 15 minutos (`*/15 * * * *`); solo envía si la hora actual de Madrid está en la ventana `[DIGEST_HORA, DIGEST_HORA + 14 min]`. Para probar temporalmente, cambia el valor a unos minutos en el futuro y haz `wrangler deploy`; restaura a `08:30` después.

### 4) Redeployar el Worker

```bash
cd task-worker
npx wrangler deploy
```

### 5) Aplicar migración SQL en Supabase

En el **SQL Editor de Supabase** (Dashboard → SQL Editor → New query), pegar el contenido completo de `server/migrations/007_push_subscriptions.sql` y ejecutar.

### Decisiones de diseño — Web Push

- **Sin librería npm:** `web-push` usa el módulo `crypto` de Node.js, no disponible en Cloudflare Workers. Implementación custom con `crypto.subtle` (WebCrypto nativo en CF Workers): ECE aes128gcm (RFC 8291 + RFC 8188) y VAPID JWT ES256 (RFC 8292). Cero dependencias externas en el Worker.
- **RFC 8291 key derivation:** dos pasos HKDF. Step 1: `HKDF(salt=auth_secret, ikm=ecdh_secret, info=keyInfo, 32)` → IKM. Step 2 (CEK): `HKDF(salt=random_salt, ikm=IKM, info=cekInfo, 16)`. Step 3 (nonce): `HKDF(salt=random_salt, ikm=IKM, info=nonceInfo, 12)`. WebCrypto `deriveBits` hace Extract+Expand en una sola llamada, igual que el RFC.
- **IEEE P1363 → JWT ES256:** `crypto.subtle.sign('ECDSA', ...)` devuelve R‖S (64 bytes) directamente, que es el formato JWT ES256. Sin conversión DER necesaria.
- **Clave pública VAPID desde el Worker:** `GET /api/push/public-key` (autenticado) devuelve la clave pública desde `env.VAPID_PUBLIC_KEY`. La PWA la obtiene al suscribirse; no se necesita `VITE_VAPID_PUBLIC_KEY` en Cloudflare Pages.
- **Resumen diario en hora de Madrid:** cron `*/15 * * * *` + ventana de 14 minutos. `DIGEST_HORA` (variable de entorno, default `08:30`) determina la hora de envío. `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })` gestiona el DST automáticamente. La deduplicación usa la fecha de Madrid (`YYYY-MM-DD`) como clave en `push_log`, no UTC.
- **Dedup daily summary:** `push_log(usuario_id, tipo, clave)` — `tipo='daily_summary'`, `clave='YYYY-MM-DD'` (fecha Madrid). El cron verifica antes de enviar; si ya existe, omite ese usuario ese día. Si no hay tareas pendientes/vencidas, no registra en `push_log` (permite reintento en la misma ventana por si aparecen tareas más tarde).
- **SW strategy injectManifest:** permite escribir código propio en `sw.js` (handlers push/notificationclick) manteniendo el precache automático de Workbox. Con `generateSW` no es posible añadir listeners personalizados.
- **Botón campana en Sidebar:** `usePushNotifications` hook autocontenido dentro del componente. No se pasan props desde `Tareas.jsx`. El estado (`suscrito`) es local al componente — si se recarga la página el hook llama a `pushManager.getSubscription()` para restaurar el estado real. Cuando el permiso está denegado, el botón campana se oculta del header; la sección "Notificaciones" muestra instrucciones de desbloqueo.
- **Sección Notificaciones en Sidebar:** 4 estados — no soportado (texto plano), denegado (instrucciones del candado), suscrito (estado activo + botón "Enviar notificación de prueba"), no suscrito (botón "Activar"). `POST /api/push/test` devuelve `{intentadas, enviadas}` para feedback inmediato.
- **Logout desuscribe:** `AuthContext.logout()` llama a `desuscribirAlLogout()` (fire-and-forget) antes de limpiar localStorage; borra la suscripción del servidor y del navegador sin bloquear el flujo de logout.

### Pasos manuales — Cambio y recuperación de contraseña (P12)

#### 1) Aplicar migración SQL en Supabase

En el **SQL Editor de Supabase** (Dashboard → SQL Editor → New query), pegar el contenido completo de `server/migrations/008_password_reset.sql` y ejecutar. La migración añade a `usuarios` las columnas `password_hash`, `password_changed_at` y `email`; crea las tablas `password_resets` y `auth_rate_limits`; aplica RLS y REVOKE ALL.

#### 2) Correo: Cloudflare Email Sending (desde P17)

No requiere secretos. El Worker usa el binding `EMAIL` y la variable `MAIL_FROM` (ambos en `wrangler.toml`). En Cloudflare deben estar el dominio `myafiappdomain.com` dado de alta en Email Sending y la dirección de `usuarios.email` verificada como destino (el plan Workers Free no permite otros destinatarios).

#### 3) Verificar funcionamiento

- **Cambio con sesión:** ir a `/cambiar-password` (botón `lock_reset` en la cabecera del sidebar), introducir contraseña actual y nueva. El Worker devuelve un nuevo JWT que el cliente guarda sin cerrar sesión.
- **Recuperación sin sesión:** ir a `/forgot-password` desde la pantalla de login, introducir el nombre de usuario. El email llega a la dirección almacenada en `usuarios.email` (seed ya incluido en la migración: `email = 'tonyfiz@yahoo.es'` para `usuario_id = 1`). El enlace del email lleva a `/reset-password#token=...`.

### Decisiones de diseño — Cambio y recuperación de contraseña (P12)

- **password_hash en BD:** columna nullable en `usuarios`. Cuando es NULL, `handleLogin` hace fallback a `AUTH_USERS` (estado inicial antes del primer cambio). Tras el primer cambio, la BD tiene prioridad permanentemente. La columna de `AUTH_USERS` queda como bootstrap de emergencia.
- **JWT invalidation tras cambio:** `requireAuth` consulta `password_changed_at` de `usuarios`. Si `iat < password_changed_at`, devuelve 401 "Sesión inválida". Fail-open si Supabase está caído (un JWT criptográficamente válido pasa). Coste: una query extra por request autenticado (~20-50ms), aceptable para app personal.
- **Nuevo JWT tras `change-password`:** el Worker devuelve un token con `iat = Math.floor(new Date(password_changed_at).getTime() / 1000)` (timestamp exacto de BD). La PWA lo guarda con `updateToken()` sin logout. Garantiza `iat >= password_changed_at` al microsegundo.
- **Tokens de reset en URL fragment:** el enlace es `{APP_URL}/reset-password#token={token}`. El fragmento no llega al servidor (ni en logs ni en Referer). Solo el SHA-256 del token se almacena en BD. Los tokens caducan a las 24h y se marcan como usados.
- **Rate limiting con `auth_rate_limits`:** tabla en Supabase en vez de memoria (los Workers son stateless). Acepta race conditions (app personal con un solo usuario). Claves: `failed:change:{username}`, `failed:reset:{token[:8]}`, `forgot_ip:{ip}`.
- **Respuesta idéntica en `/forgot-password`:** siempre devuelve `{ ok: true }` independientemente de si el usuario existe, para no filtrar información de usuarios válidos.
- **Email en `usuarios`:** columna `email TEXT` nullable. La migración hace un seed `UPDATE usuarios SET email = 'tonyfiz@yahoo.es' WHERE usuario_id = 1 AND email IS NULL` para el usuario existente. Si en el futuro hay más usuarios, habrá que seeding manual para cada uno.

### Decisiones de diseño — Tema visual "Vivo" (P14)

- **Sin librerías externas de UI ni estilos:** CSS propio con variables, fuente del sistema (`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`). Material Icons del CDN de Google permanece (ya existía).
- **Paleta claro (light):** `--color-bg: #EEF1FA`, `--color-surface: #FFFFFF`, `--color-surface-2: #F6F7FD`, `--color-text: #1E1B4B`, `--color-primary: #6366F1`, cabecera `#6366F1`.
- **Paleta oscuro (dark):** `--color-bg: #12131A`, `--color-surface: #1B1D27`, `--color-surface-2: #222534`, `--color-text: #E8E9F5`, `--color-primary: #818CF8`, cabecera `#1E2144`.
- **Contraste botones rellenos:** `#6366F1` con texto blanco queda justo por debajo de 4,5:1; los botones rellenos de formularios y auth usan `--color-primary-hover: #4F46E5` (4,6:1 con blanco). Las cabeceras usan `#6366F1` (3:1), aceptable para texto grande/negrita.
- **Toggle 3 estados:** `auto` (sigue al sistema) → `light` (forzado claro) → `dark` (forzado oscuro). Icono: `contrast` / `light_mode` / `dark_mode`. La preferencia se persiste en `localStorage` bajo la clave `mtmh_theme`. Script anti-flash en `<head>` carga la preferencia antes del primer render para evitar el parpadeo.
- **Franja de categoría en TareaItem:** el borde izquierdo de 5px usa el color de la categoría (vía `borderLeftColor` inline, extraído de `getIconColor()`) en vez de los colores de prioridad anteriores (rojo/ámbar/verde). La información de prioridad sigue disponible en el formulario de edición.
- **Sección headers "sobrios":** `SeccionVencimiento` mantiene el punto de color semántico (`.config.color`) pero el icono y el nombre usan variables neutras (`var(--color-text-muted)` y `var(--color-text)`). Elimina los bloques saturados previos sin cambiar el JS ni los arrays de colores de sección.
- **Píldoras de fecha con texto explícito:** `formatPillFecha()` devuelve "Vencida 15/12", "Hoy 14:30", "Mañana", "15/12" — la semántica no depende solo del color (accesibilidad).
- **Píldora de categoría:** `background: catColor`, `color: #3B2A2A` (contraste 7,27:1 sobre pasteles). En modo oscuro se usa el mismo fondo pastel (los colores de `iconColors.js` no cambian).
- **CSS colores de sección** (sección "Por tiempo") — las variables están en `tokens.css`: `--section-vencidas: #EF4444`, `--section-hoy: #F59E0B`, `--section-semana: #10B981`, `--section-resto: #6B7280`. Los arrays JS en `Tareas.jsx` / `SeccionVencimiento.jsx` siguen usando los valores hardcodeados de antes; en la próxima iteración visual se podrían leer de los tokens, pero no es necesario ahora.
- **`prefers-reduced-motion`:** bloque al final de `tokens.css` desactiva todas las animaciones y transiciones para usuarios que lo soliciten.
- **Touch targets mínimos 40px:** `min-width: 40px; min-height: 40px` en botones del sidebar header, ítems de sidebar, botones de cabecera del panel y botones de modal.

---

### Pasos manuales — P15 Mis lugares

#### 1) Aplicar migración SQL en Supabase

En el **SQL Editor de Supabase** (Dashboard → SQL Editor → New query), pegar el contenido completo de `server/migrations/009_create_lugares.sql` y ejecutar.

La migración:
- Crea la tabla `lugares` con `BIGINT GENERATED ALWAYS AS IDENTITY` como PK
- Crea índices `idx_lugares_usuario` e `idx_lugares_pais`
- Activa RLS y hace `REVOKE ALL ON TABLE lugares FROM anon; REVOKE ALL ON TABLE lugares FROM authenticated;`

#### 2) Redesplegar el Worker

```bash
cd task-worker
npx wrangler deploy
```

Los nuevos endpoints `/api/lugares` estarán activos tras el despliegue. No se necesitan nuevas variables de entorno ni secretos.

#### 3) Verificar funcionamiento

Desde la PWA desplegada o en dev (`npm run dev` en `web/`):
- Ir a `/lugares` (link "Mis lugares" en el sidebar de Tareas)
- Añadir un lugar con el botón `+` de la cabecera
- Comprobar que aparece en el mapa (con año = año actual) y en la lista
- Mover el slider de año hacia atrás: el país debe cambiar de color (actual → antes → pendiente)

---

### Decisiones de diseño — Mis lugares (P15)

- **Tabla `lugares` sin acceso anon/authenticated:** a diferencia de `tareas_table` (que tiene una política `realtime_select_own` para Realtime), `lugares` solo es accesible con `service_role` vía el Worker. Los datos de ubicación son más sensibles y no se usan en Realtime ni desde el cliente directamente.
- **ISO alpha-2 como clave de país en BD:** más legible que el código numérico (que usa el TopoJSON internamente). La conversión numérico→alpha2 vive en `data/paises.js` solo en el frontend.
- **D3 "React como contenedor, D3 como renderer":** el elemento `<svg>` es una ref; D3 gestiona su DOM interno (`<g>`, `<path>`, `<circle>`). React gestiona el contenedor exterior, el tooltip, los controles y el formulario. Los eventos D3 actualizan estado React con `setTooltip`. El hook `useEffect` de dibujo re-corre con `[lugares, anioSeleccionado]` y actualiza clases + puntos; el hook de zoom solo se ejecuta una vez (deps vacías).
- **Colores del mapa 100% via CSS vars:** los `<path>` de países obtienen su color via clase CSS (`.mapa-pais--pendiente/antes/actual`) que usa `fill: var(--mapa-*)`. D3 no pasa valores de color en ningún momento — solo asigna la clase. Esto permite que el modo oscuro cambie los colores del mapa sin ningún código JS adicional.
- **TopoJSON de world-atlas@2 vía CDN:** `countries-110m.json` (~84 KB) se descarga una sola vez por sesión (singleton a nivel de módulo JS). La PWA no incluye el TopoJSON en el bundle para no aumentar el tamaño de la descarga inicial.
- **Selector de país con `<select>` nativo:** 170 países en un select HTML estándar es perfectamente usable y no requiere ninguna librería de UI. El array `PAISES` está pre-ordenado por nombre en español en `paises.js`; el select hereda ese orden sin sort en cada render.
- **Play/pause con `setInterval`:** el intervalo de 700ms avanza el año en 1; al llegar al año máximo se detiene automáticamente. El intervalo se limpia en el cleanup del `useEffect` para evitar memory leaks.
- **Formulario en modal bottom sheet (móvil) / modal centrado (desktop):** misma estrategia que `TareaForm` de Tareas — `align-items: flex-end` en el overlay con `border-radius: r-md r-md 0 0`; en ≥480px pasa a `align-items: center` y radios en los 4 lados.
- **Click en el mapa pre-rellena el país en el formulario:** `onPaisClick(alpha2, nombre)` abre el formulario con el país del país clickado preseleccionado (y el año = año seleccionado actualmente en el slider). Reduce fricción al añadir lugares directamente desde el mapa.
- **Confirmación de eliminación inline en la lista:** en vez de `window.confirm` (bloqueante), la fila se transforma en un mini-diálogo de confirmación en su propio lugar. Patrón consistente con otros patrones de la app.

---

### Pasos manuales — P15b MyTravel + Rail nav

#### 1) Aplicar migración SQL en Supabase

En el **SQL Editor de Supabase** (Dashboard → SQL Editor → New query), pegar el contenido de `server/migrations/010_add_fecha_visita.sql` y ejecutar:

```sql
ALTER TABLE lugares ADD COLUMN IF NOT EXISTS fecha_visita DATE;
```

La columna es nullable — los registros existentes (que solo tienen `anio`) no se ven afectados.

#### 2) Redesplegar el Worker

```bash
cd task-worker
npx wrangler deploy
```

Esto activa el nuevo endpoint `GET /api/lugares/buscar?q=...` y el soporte de `fecha_visita` en POST/PUT.

#### 3) Verificar funcionamiento

- Ir a `/travel` (el Rail aparece a la izquierda en desktop, en la barra inferior en móvil)
- Pulsar "Añadir lugar", buscar una ciudad → debe aparecer el dropdown de autocompletado
- Seleccionar un resultado → resumen del lugar + formulario con fecha y etiqueta
- Guardar → aparece en mapa y lista

---

### Decisiones de diseño — MyTravel + Rail nav (P15b)

- **Rail vertical 56px (desktop) / barra inferior 56px (móvil):** componente `Rail.jsx` autocontenido (usa `useNavigate`, `useLocation`, `useTheme`, `useAuth`). En desktop: columna izquierda con apps (Task, Travel) + controles globales al fondo (tema, contraseña, logout). En móvil (≤767px): barra fija inferior con Task, Travel y Menú; los controles globales se duplican al fondo del sidebar con `.sidebar-mobile-global` (ocultos en desktop via CSS).
- **`has-rail` class en AppLayout:** cuando `rail` prop está presente, `.app-layout.has-rail` oculta el hamburger (`display: none !important`), añade `padding-bottom: 56px` en móvil al panel y sube el FAB.
- **Rutas MyTravel:** `/travel` (mapa) y `/travel/lista` (lista). `/lugares` → redirect a `/travel`. La raíz `/` lee `localStorage.mtmh_app`; si es `'travel'` redirige a `/travel`, si no a `/tareas`. `localStorage.setItem('mtmh_app', ...)` se actualiza al entrar en cada app.
- **MyTravel.jsx absorbe Lugares.jsx:** la nueva página tiene todo: mapa + lista + formulario. `Lugares.jsx` se elimina (ruta convertida en `Navigate`).
- **Autocompletado Nominatim:** `buscarLugar(q)` llama a `GET /api/lugares/buscar?q=...` (Worker proxea a Nominatim con User-Agent). Debounce 300ms, min 2 chars. El Worker parsea la respuesta Nominatim y devuelve `{nombre, region, pais_codigo, pais_nombre, lat, lng, display}`. El frontend muestra hasta 5 resultados en un dropdown accesible (role="listbox", arrow keys, Enter, Esc).
- **`fecha_visita DATE` en BD:** migración 010 (nullable). El Worker deriva `anio` de `fecha_visita` al crear/editar (retrocompat: registros sin `fecha_visita` siguen funcionando con solo `anio`). La PWA muestra la fecha completa si está disponible, solo el año si no.
- **Sección manual plegada:** "Introducir país y coordenadas a mano" colapsada por defecto. Los placeholders describen el formato sin poner valores de ejemplo. `autoComplete: 'off'` + atributos `data-*` para deshabilitar gestores de contraseñas en todos los campos de edición.
- **"Guardar y añadir otro":** guarda el lugar, muestra aviso "Lugar guardado" flotante 2.5s, abre nuevo formulario conservando la fecha y la etiqueta del guardado anterior, refoca el campo de búsqueda.
- **SidebarMyTravel:** etiquetas con multiselect (Set) + "Todas" para limpiar el filtro. Mismo estilo que Sidebar (SidebarItem, SidebarSeccion). Los controles globales solo visibles en móvil (`.sidebar-mobile-global`).
- **Tokens nuevos:** `--rail-bg` (#312E81 / #161830) y `--rail-icono` en `tokens.css`. Ningún color escrito a mano en `rail.css`; todos via variables.

---

### Pasos manuales — P15c (FAB, Open-Meteo, fecha opcional)

#### 1) Aplicar migración 011 en Supabase (si anio es NOT NULL)

Si la columna `anio` de `lugares` tiene restricción `NOT NULL`, ejecutar en SQL Editor:

```sql
-- Contenido de server/migrations/011_anio_opcional.sql
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'lugares'
      AND column_name = 'anio' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.lugares ALTER COLUMN anio DROP NOT NULL;
  END IF;
END $$;
```

La migración es idempotente: si ya es nullable, no hace nada.

#### 2) Redesplegar Worker y Pages

Ya ejecutado y desplegado en este commit. Worker: `df44d089`, Pages: `9b99ef9e`.

---

### Esquema real de `public.lugares` (observado en producción)

| Columna | Tipo | Nullable | Notas |
|---------|------|----------|-------|
| id | bigint | NOT NULL | PK, generado automáticamente |
| usuario_id | bigint | NOT NULL | FK → usuarios.id |
| nombre | text | NOT NULL | |
| pais_codigo | text | NOT NULL | ISO alpha-2 en mayúsculas |
| pais_nombre | text | NOT NULL | |
| anio | integer | NULL* | (*) requiere migración 011 si es NOT NULL |
| lat | double precision | NULL | |
| lng | double precision | NULL | campo del DB; la API de búsqueda devuelve `lon` |
| etiqueta | text | NULL | |
| notas | text | NULL | |
| creado_en | timestamptz | NOT NULL | default now() |
| fecha_visita | date | NULL | añadida en migración 010 |

Registros anteriores a P15 tienen solo `anio`; `fecha_visita` es NULL. Desde P15c pueden tener fecha exacta, solo año, o ninguna fecha.

Ver `server/migrations/009_nota_esquema_real.sql` para comentarios explicativos en las migraciones.

---

### Decisiones de diseño — P15c (FAB, Open-Meteo, fecha opcional)

#### Geocodificación: Open-Meteo en vez de Nominatim

Nominatim (OpenStreetMap) fue usado en P15b por error: lo acordado previamente era Open-Meteo. Nominatim tiene restricciones de ToS que prohíben el autocompletado y está bloqueado frecuentemente desde IPs de Cloudflare Workers. Open-Meteo Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`) es gratuita, sin API key, usa la base de datos GeoNames, está disponible sin restricciones de autocompletado, y devuelve campos `feature_code` y `population` que permiten filtrado y ordenación por relevancia.

- **Respuesta de búsqueda:** `{nombre, region, pais_codigo, pais_nombre, lat, lon, display}`. Nótese `lon` (nombre de Open-Meteo) en vez del `lng` anterior — el Worker guarda el campo como `lng` en la BD, el frontend adapta al leer.
- **Filtrado por feature_code:** se conservan solo lugares visitables (PPL*, ISL*, MT*, etc.); se descartan divisiones administrativas (ADM*), entidades políticas (PCL*) y masas de agua.
- **Deduplicación:** por `(nombre_lower, region, pais_codigo)` y por coordenadas ≤0.045° (~5km).
- **Ordenación:** coincidencias exactas primero, luego preferred codes, luego por población descendente.
- **Rate limit:** 30 búsquedas/min por usuario (módulo-level Map, se reinicia en cold start — aceptable para app personal).
- **Caché:** 3 minutos via Cache API de Cloudflare Workers, clave `https://geocache.internal/v1?q=...`.
- **Timeout:** 5s con AbortController → 502 con mensaje en castellano. Sin log del texto buscado.
- **Limpieza de nombre:** elimina prefijos "Town of", "City of", "Village of", etc.
- **Todo el código Nominatim eliminado** de `index.js` y de esta documentación.

#### FAB visible (A1-A3)

- Botón `.t-fab.travel-fab` (reutiliza estilos de Tareas) con `<span class="travel-fab-label">Añadir lugar</span>` oculto en móvil y visible en ≥768px. En móvil: FAB circular de 52px. En desktop: FAB extendido con texto.
- El botón `add_location_alt` de la cabecera se elimina. Queda solo el play button (desactivado si slider no tiene rango).
- Estado vacío en mapa: icono `travel_explore` + texto + botón "Añadir lugar" centrado.

#### Tabs solo en móvil (A4)

- La nav `.lugares-tabs` recibe la clase adicional `.lugares-tabs--mobile`. CSS: `@media (min-width: 768px) { .lugares-tabs--mobile { display: none; } }`.
- En desktop, Mapa/Lista se navegan exclusivamente desde el sidebar (`SidebarMyTravel`).
- Contador de lugares añadido al `SidebarItem` "Lista de lugares" vía prop `nLugares`.

#### Slider desactivado con un solo año (A5)

- `sliderDesactivado = aniosUnicos.size <= 1` (0 años: todo sin fecha; 1 año: todos igual).
- Play button y slider con `disabled`. Texto bajo el slider: "Añade lugares de otros años para ver la evolución" (solo si hay al menos un lugar con año).
- El counter del header omite "hasta AÑO" cuando el slider está desactivado.

#### Fecha opcional con 3 niveles de precisión (C1-C6)

- **"Fecha exacta"** (default al añadir): input date, hoy por defecto.
- **"Solo el año"**: input number 1900–año_actual.
- **"No lo recuerdo"**: ningún campo. `fecha_visita = null`, `anio = null`.
- **Registros viejos** (solo `anio`, sin `fecha_visita`): se muestran como "Solo el año". Editables sin error.
- **Guardar y añadir otro**: conserva nivel de precisión y valor de fecha/año del registro guardado.
- **Worker POST/PUT**: `anio` y `fecha_visita` opcionales. Si se proporciona `fecha_visita`, deriva `anio` de ella. Validaciones individuales con mensajes claros.
- **Ordenación de lista**: `fecha_visita` desc → `anio` desc → sin fecha al final.
- **Filtro "Sin fecha"**: chip adicional en la lista cuando hay al menos un lugar sin fecha.
- **`formatFecha`**: devuelve fecha completa, "Año XXXX", o "Sin fecha".

#### Países sin año en el mapa (C4)

- País con SOLO lugares sin año → clase `.mapa-pais--sin-anio` → `fill: var(--mapa-antes)` siempre visible a cualquier año del slider.
- Ciudad sin año: punto visible siempre (filtro cambiado a `anio == null || anio <= anioSeleccionado`).
- Counter del header: "N países hasta AÑO · M sin año" cuando hay países sin año.
- Leyenda: ítem adicional "Año desconocido" solo cuando `nPaisesSinAnio > 0`.
- Tooltip: "Año: sin fecha" para países sin año conocido.

#### Método de edición (C7)

La PWA usa `PUT` (no `PATCH`) para editar lugares. Confirmado en `handlePutLugar` del Worker.

---

### Pasos manuales — P15d (Países/Ciudades, tipo, mapa plano, zoom)

#### 1) Aplicar migración 012 en Supabase

Ejecutar en SQL Editor de Supabase (`server/migrations/012_lugares_tipo.sql`):

```sql
ALTER TABLE public.lugares ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'ciudad';
ALTER TABLE public.lugares DROP CONSTRAINT IF EXISTS lugares_tipo_check;
ALTER TABLE public.lugares ADD CONSTRAINT lugares_tipo_check CHECK (tipo IN ('ciudad','pais'));
```

La migración es idempotente: si el `ADD COLUMN IF NOT EXISTS` ya existe no hace nada; el DROP+ADD del CHECK garantiza que la restricción quede bien definida.

#### 2) Worker y Pages desplegados

Ya ejecutado en este commit. Worker: `054deab7`, Pages: `8e0710ed`.

---

### Decisiones de diseño — P15d (Países/Ciudades, tipo, mapa plano)

#### Dos tipos de lugar: 'ciudad' y 'pais'

- `tipo='ciudad'` (default) = lugar con nombre de ciudad/pueblo + geocodificación Open-Meteo.
- `tipo='pais'` = representación del país entero; coordenadas del centroide TopoJSON vía `getCentroPais(alpha2)`.
- El Worker tolera la columna `tipo` ausente: el INSERT solo incluye `tipo` si está en el body; lo mismo el UPDATE.
- Duplicados `tipo='pais'`: máximo uno por país por usuario. Duplicados `tipo='ciudad'`: mismo nombre NFD + mismo país, o dos ciudades a <5 km con el mismo nombre → 409.

#### Geocodificación mejorada (D1-D2)

- `_normalizar`: NFD strip para exactMatch. Antes: `"paris" !== "París"` → ciudades US sorted first. Fix: ambos lados normalizados.
- `isCapital = featureCode === 'PPLC'`: nueva capa de ordenación entre exactMatch y isPreferred.
- `count=20` (antes 10): más candidatos para ciudades de países con nombres similares.
- Filtra PCLI/PCLH/PCLX: evita que "France" (entidad política) aparezca en resultados de ciudades.

#### Mapa plano sin esfera ni Antártida (F1)

- Se elimina el `<path>` de la esfera del SVG (antes pintaba un óvalo azul de fondo).
- Antártida (feature ID 10 en world-atlas@2) excluida antes de `fitSize`.
- `fitSize([W, H], worldFC)` donde `worldFC = FeatureCollection` sin Antártida. La proyección NaturalEarth1 llena el contenedor.

#### Territorios de ultramar FR (B3)

- Francia (ID 250) en world-atlas@2 es un MultiPolygon que incluye Guyana Francesa (~4°N, -53°W).
- `OVERSEAS_SKIP = { 250: ([lon, lat]) => lat < 20 && lon < -20 }`: cualquier polígono de Francia cuyo centroide (media de puntos del outer ring) caiga al sur de 20°N y al oeste de -20°W se omite del render.
- El centroide se calcula como promedio de los vértices del primer ring, suficientemente preciso para distinguir Metropolitana/DROM.

#### Zoom suave (F2)

- `wheelDelta`: 1.5% por tick de rueda (factor = `Math.exp(-0.015 * event.deltaY * (1/75))`), ×2 con Ctrl/Meta para gestos de pinch.
- Botones ±1.4×, transición 175ms ease.
- `scaleExtent([1, 16])`, `translateExtent([[0,0],[W,H]])` — el mapa no se sale del viewport.
- Teclado: `+/-` = scaleBy 1.4, flechas = translateBy 60px, 200ms ease.

#### Paneles plegables (F3)

- `SidebarMyTravel`: botón colapsar en la cabecera (solo desktop ≥768px via CSS). Estado en `localStorage` clave `mtmh_travel_menu`. AppLayout recibe `sidebarCollapsed` → clase `sidebar-collapsed` → `width: 0; overflow: hidden; border-right: none`.
- Panel de lista: botón colapsar en la cabecera del panel. Estado en `localStorage` clave `mtmh_travel_panel`. Clase `travel-panel--collapsed` → `width: 40px` para mantener botón visible.
- Ambos son accesibles (aria-label, aria-expanded).

#### Shared singleton TopoJSON

- `worldTopo.js`: singleton global para el fetch de `countries-110m.json`. Evita descarga doble cuando MapaMundi y geoCentroid se usan en la misma sesión.
- `geoCentroid.js`: usa `feature()` + `d3.geoCentroid` para computar `{lat, lng}` del centroide geográfico de cada país. Fallback `MICROESTADOS_COORDS` para países no representados en la topología 110m (ej. Mónaco, San Marino, Liechtenstein).

#### Esquema actualizado de `public.lugares`

| Columna | Tipo | Nullable | Notas |
|---------|------|----------|-------|
| id | bigint | NOT NULL | PK, generado automáticamente |
| usuario_id | bigint | NOT NULL | FK → usuarios.id |
| nombre | text | NOT NULL | |
| pais_codigo | text | NOT NULL | ISO alpha-2 en mayúsculas |
| pais_nombre | text | NOT NULL | |
| tipo | text | NOT NULL | DEFAULT 'ciudad'; CHECK IN ('ciudad','pais') — añadida en migración 012 |
| anio | integer | NULL | nullable desde migración 011 |
| lat | double precision | NULL | |
| lng | double precision | NULL | campo del DB; la API de búsqueda devuelve `lon` |
| etiqueta | text | NULL | |
| notas | text | NULL | |
| creado_en | timestamptz | NOT NULL | default now() |
| fecha_visita | date | NULL | añadida en migración 010 |

---

## Convenciones establecidas

- Nombres de tabla y columna en **snake_case**, en español (coherencia con el código Android existente)
- Toda tabla de datos lleva `usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE`
- Puerto por defecto del backend: **10000** (coherente con OurMoments)
- Dependencias con versiones fijadas en package.json (no rangos abiertos)
- `trust proxy` activado para funcionar detrás del reverse proxy de Render
- ENUMs de PostgreSQL para campos con valores finitos (ej: `prioridad_tarea`)
- FK formales con `ON DELETE` explícito: `CASCADE` para usuario_id, `SET NULL` para referencias opcionales (ej: categoría de una tarea)
- Índices parciales para consultas frecuentes filtradas (ej: tareas pendientes)
- Nombres de tabla idénticos a Room (`tareas_table`, `categorias_table`) para facilitar mapeo de migración de datos

## Reglas invariables del proyecto

- **NUNCA** romper ni corromper datos existentes en la base de datos de producción. Nunca `DROP`, `TRUNCATE`, `DELETE` masivo sin respaldo verificado previo.
- La app Android debe seguir siendo usable durante toda la migración: el corte de Room a API se hace módulo a módulo, nunca de golpe.
- **Nunca** incluir secretos ni credenciales reales en PROYECTO.md ni en ningún fichero versionado en git — solo referencias a dónde están gestionados.
- Las migraciones SQL deben ser **idempotentes** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ADD COLUMN IF NOT EXISTS`) siempre que sea posible.

## Estructura del monorepo

```
MyTaskMyHabit/
├── app/                    # Proyecto Android (Kotlin/Compose)
├── server/                 # Backend Node.js/Express
│   ├── package.json
│   ├── .env.example
│   ├── README.md
│   ├── migrations/
│   │   ├── 001_create_usuarios.sql
│   │   ├── 002_seed_usuario.sql
│   │   ├── 003_create_tareas_schema.sql
│   │   └── 004_tareas_unique_constraint.sql
│   ├── scripts/
│   │   └── migrate_tareas.js       # Migración datos Room → Postgres
│   └── src/
│       ├── index.js        # Entrada principal, Express setup
│       ├── config.js       # Parseo de variables de entorno
│       ├── db.js           # Pool PostgreSQL + initSchema
│       ├── migrator.js     # Runner de migraciones SQL versionadas
│       ├── middleware/
│       │   ├── auth.js     # Middleware JWT (requireAuth)
│       │   └── resolveUser.js # Resuelve usuario_id desde JWT
│       └── routes/
│           ├── auth.js     # POST /auth/login, GET /auth/me
│           ├── categorias.js # CRUD /api/categorias
│           └── tareas.js   # CRUD /api/tareas
├── web/                    # PWA React + Vite
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── .gitignore
│   ├── scripts/
│   │   └── generate-icons.cjs  # Genera iconos PNG placeholder sin dependencias externas
│   ├── public/
│   │   ├── _redirects          # SPA fallback para Cloudflare Pages
│   │   └── icons/
│   │       ├── icon-192.png
│   │       └── icon-512.png
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── api/
│       │   ├── client.js           # Axios con interceptores de auth y 401
│       │   ├── auth.js             # login(), getMe()
│       │   ├── tareas.js           # getTareas, crearTarea, editarTarea, completarTarea, eliminarTarea
│       │   └── categorias.js       # getCategorias
│       ├── components/
│       │   ├── ProtectedRoute.jsx  # isLoading→spinner, !auth→/login
│       │   ├── Spinner.jsx         # Spinner centrado compartido
│       │   ├── CategoriaItem.jsx   # Fila de categoría con icono, contador tareas, acciones
│       │   ├── CategoriaForm.jsx   # Modal crear/editar categoría
│       │   ├── layout/             # Componentes del layout principal (P7)
│       │   │   ├── AppLayout.jsx       # Contenedor flex sidebar + panel + overlay móvil
│       │   │   ├── Sidebar.jsx         # Sidebar completo (bandeja/tiempo/cats/archivo)
│       │   │   ├── SidebarItem.jsx     # Ítem individual con icono, label, badge
│       │   │   ├── SidebarSeccion.jsx  # Sección colapsable del sidebar
│       │   │   ├── PanelCabecera.jsx   # Header sticky del panel (hamburguesa, título, acciones)
│       │   │   └── OrdenMenu.jsx       # Dropdown ordenación/agrupación (P8)
│       │   └── tareas/             # Componentes de la lista de tareas
│       │       ├── TareaItem.jsx       # Fila con Material Icon de categoría e indicador repetición
│       │       ├── TareaForm.jsx       # Modal crear/editar (campos completos)
│       │       ├── BuscadorTareas.jsx  # Input de búsqueda por título (filtrado local)
│       │       └── SeccionVencimiento.jsx # Sección colapsable con color/icono propio
│       ├── context/
│       │   └── AuthContext.jsx     # AuthProvider + AuthContext
│       ├── lib/
│       │   ├── supabase.js         # Cliente Supabase (null si faltan env vars — Realtime desactivado)
│       │   └── iconColors.js       # Mapeo icono Material → color (replicado de Android CategoriaUI.kt)
│       ├── hooks/
│       │   ├── useAuth.js          # Hook con error si fuera de AuthProvider
│       │   ├── useTareas.js        # Estado de lista, CRUD, toggle optimista, realtimeConectado
│       │   ├── useRealtimeTareas.js # Suscripción postgres_changes con useRef callbacks
│       │   ├── useCategorias.js    # CRUD + catMap + catData (id → objeto completo)
│       │   ├── useFiltros.js       # Estado de filtros, contadores, displayMode, auto-posicionamiento
│       │   └── useOrden.js         # Agrupación/ordenación/dirección con localStorage (P8)
│       ├── styles/
│       │   ├── tareas.css          # Estilos TareaItem, secciones, modal TareaForm, FAB, vacío
│       │   ├── categorias.css      # Estilos pantalla Categorías (prefijos .c- y .cf-)
│       │   └── layout.css          # Estilos layout dos columnas, sidebar, panel header (P7)
│       └── pages/
│           ├── Login.jsx           # Usa useAuth().login()
│           ├── Tareas.jsx          # Orquestador principal: layout + filtros + contenido panel
│           └── Categorias.jsx      # Pantalla de gestión de categorías (CRUD completo)
├── PROYECTO_PWA.md         # Este fichero
├── DATABASE_ANALYSIS.md    # Análisis del schema Room/SQLite actual
└── ...                     # Ficheros del proyecto Android (gradle, etc.)
```

## Seguridad — RLS en Supabase (Iteración S1)

### Inventario de tablas y usos de anon key

**Tablas en `public`:** `migration_log`, `usuarios`, `categorias_table`, `tareas_table`, `tarea_adjuntos`

**Verificación de accesos:**
- **Worker:** usa exclusivamente `SUPABASE_SERVICE_ROLE_KEY` en todas las llamadas a la REST API de Supabase y Storage. Nunca la anon key.
- **Android:** solo habla con el Worker (`https://api.myafiappdomain.com`). No contacta con Supabase directamente.
- **PWA:** `VITE_SUPABASE_ANON_KEY` se usa SOLO en `src/lib/supabase.js` para crear el cliente Supabase. Este cliente se usa SOLO en `src/hooks/useRealtimeTareas.js` para la suscripción a `postgres_changes`. Ningún otro archivo de la PWA usa el cliente supabase.
- **Storage bucket `tarea-adjuntos`:** privado, solo accesible via URLs firmadas generadas por el Worker con la service_role key.

### Realtime seguro — cómo funciona

1. **Worker:** nuevo endpoint `GET /auth/realtime-token` (autenticado con JWT propio) que genera un JWT de Supabase (HS256, 1 hora) firmado con `SUPABASE_JWT_SECRET`. Claims: `role: "authenticated"`, `sub: String(usuario_id)`, `aud: "authenticated"`. El secreto se configura como secret del Worker (`wrangler secret put SUPABASE_JWT_SECRET`).

2. **PWA:** `useRealtimeTareas.js` llama a `/auth/realtime-token` antes de suscribirse. Inyecta el token con `supabase.realtime.setAuth(token)`. Programa la renovación automática 5 minutos antes de la expiración.

3. **RLS policy en `tareas_table`:** `CREATE POLICY "realtime_select_own" ... USING (usuario_id::text = (auth.jwt() ->> 'sub'))` — solo el `authenticated` con `sub` = su propio `usuario_id` puede hacer SELECT.

### Secreto a configurar antes de aplicar RLS

```bash
# Desde task-worker/
npx wrangler secret put SUPABASE_JWT_SECRET
# Valor: Supabase Dashboard → Settings → API → JWT Settings → Legacy JWT Secret
```

### Orden de despliegue

1. Configurar `SUPABASE_JWT_SECRET` en el Worker (`wrangler secret put SUPABASE_JWT_SECRET` desde `task-worker/`)
2. Desplegar Worker (`npx wrangler deploy` desde `task-worker/`) — ya incluye el endpoint `/auth/realtime-token`
3. Push a master → Cloudflare Pages despliega automáticamente la PWA con el `useRealtimeTareas.js` actualizado
4. Verificar que la PWA sigue recibiendo Realtime (punto verde en el sidebar)
5. **Solo entonces** aplicar `server/migrations/006_enable_rls.sql` en el SQL Editor de Supabase
6. Verificar: PWA (listar/crear/editar/completar/borrar/adjuntos), Android (ídem), email → tarea

### Verificación post-RLS

Comprobar que una petición directa con la anon key devuelve vacío o error:
```bash
curl "https://clpowitmhoibiuszetpg.supabase.co/rest/v1/tareas_table?select=id" \
  -H "apikey: <VITE_SUPABASE_ANON_KEY>" \
  -H "Authorization: Bearer <VITE_SUPABASE_ANON_KEY>"
# Resultado esperado: [] (array vacío, no datos)
```

### Rollback (si algo falla después de aplicar RLS)

Ejecutar en el SQL Editor de Supabase:
```sql
ALTER TABLE usuarios         DISABLE ROW LEVEL SECURITY;
ALTER TABLE categorias_table DISABLE ROW LEVEL SECURITY;
ALTER TABLE tareas_table     DISABLE ROW LEVEL SECURITY;
ALTER TABLE tarea_adjuntos   DISABLE ROW LEVEL SECURITY;
ALTER TABLE migration_log    DISABLE ROW LEVEL SECURITY;
```

---

## Historial de iteraciones

| # | Título | Fecha | Resumen |
|---|--------|-------|---------|
| 1 | Esqueleto backend + auth JWT | Agosto 2026 | Backend Node/Express creado en `server/`. Pool PostgreSQL con SSL condicional. Auth JWT con bcryptjs. Endpoints: GET /health, POST /auth/login, GET /auth/me. 10/10 tests passing. Preparado para despliegue en Render (instrucciones en README.md). |
| 2 | Tabla usuarios + migraciones SQL | Agosto 2026 | Sistema de migraciones versionadas (`server/migrations/` + `migrator.js` + tabla `migration_log`). Tabla `usuarios` creada. Usuario único `tony` (id=1) dado de alta con seed idempotente. GET /auth/me actualizado para devolver id numérico. 13/13 tests passing. |
| 3 | Esquema PostgreSQL módulo Tareas | Agosto 2026 | Tipo ENUM `prioridad_tarea`, tabla `categorias_table` y tabla `tareas_table` creadas con FK formales, índices optimizados y corrección del problema de categoría-string-libre de Room. Migración `003_create_tareas_schema.sql`. 12/12 validaciones estáticas OK. Se aplicará en Render en el próximo deploy. |
| 4 | Script migración datos Tareas | Agosto 2026 | Script `scripts/migrate_tareas.js` creado y verificado contra la BD real del dispositivo (11 categorías, 401 tareas, 67 huérfanas de 4 categorías eliminadas, 0 errores de conversión). Migración `004_tareas_unique_constraint.sql` para idempotencia. Comando adb de extracción documentado. NO ejecutado contra producción — pendiente Iteración 7 (corte coordinado). |
| 5 | API REST módulo Tareas | Agosto 2026 | Endpoints CRUD para categorías (`/api/categorias`) y tareas (`/api/tareas`) con auth JWT, resolución de usuario_id desde JWT, validaciones, ordenación por prioridad DESC + fecha_creacion ASC, filtro de pendientes. Middleware `resolveUser` creado. Todos los módulos cargan correctamente. Pendiente desplegar en Render y verificar manualmente. |
| 6 | Adaptar Android: Tareas → API | Agosto 2026 | Capa de red completa con Ktor: `ApiClient` (JWT automático), `AuthManager` (DataStore), `TareasApiService`, `TareasApiRepository` (mapea DTOs ↔ modelos locales). `TareasApiViewModel` como drop-in replacement del ViewModel original. Login screen + AuthGate. Room de Tareas permanece intacto pero desconectado del nuevo flujo. BUILD SUCCESSFUL. Pendiente: swap a TareasApiViewModel en Iteración 7. |
| 7 | Corte coordinado Tareas | Agosto 2026 | Migración de datos ejecutada contra Supabase: 11 categorías insertadas, 401 tareas insertadas, 67 con categoría huérfana (→ NULL), 0 errores. Swap de ViewModel completado (`TareasViewModelRoom` archivado, `TareasViewModel` API activo). App instalada y verificada. Módulo Tareas completamente migrado a servidor. |
| 8 | Limpieza: retirar Room de Tareas | Agosto 2026 | Eliminados: TareaDao, CategoriaDao, TareasViewModelRoom, TareasViewModelFactory, TareaRepository (Room). Tarea.kt y Categoria.kt convertidas a plain data classes (sin @Entity). AppDatabase v31→v32 sin entidades de Tareas. NotificacionWorker y BootReceiver actualizados (no dependen de Room). TareasBackupJson convertido a no-op. Room sigue activo para Hábitos y Shopping. |
| P1 | Scaffolding PWA | Agosto 2026 | Carpeta `web/` creada con React 18 + Vite 6. `vite-plugin-pwa` con manifest (name: MyTaskMyHabit, theme: #6366f1, display: standalone, iconos 192+512). Iconos PNG generados por script propio sin dependencias. Cliente HTTP Axios con interceptores de auth (token de localStorage) y 401 (redirect a /login, excepto en el endpoint de login). Routing protegido con `react-router-dom` v7. Páginas placeholder Login y Tareas. `public/_redirects` para SPA en Cloudflare Pages. Build de producción OK (97 módulos, sw.js + workbox). Verificado en dev: error 401 con credenciales erróneas muestra mensaje correcto. Despliegue Cloudflare Pages: pendiente setup manual (pasos documentados en sección "Decisiones de diseño"). |
| P2 | Auth completo (AuthContext + useAuth + ProtectedRoute robusto) | Agosto 2026 | `AuthContext` con estado de sesión completo (user, token, isLoading, isAuthenticated, login, logout). En mount verifica token con GET /auth/me: 401 cierra sesión, error de red mantiene sesión desde caché localStorage (`mtmh_user`). `useAuth` hook con error descriptivo fuera del provider. `client.js` usa patrón callback `setUnauthorizedHandler` para que el interceptor 401 llame a `logout()` del contexto sin acoplamiento directo. `ProtectedRoute` con spinner durante isLoading. `Login.jsx` usa `useAuth().login()`, muestra spinner durante validación inicial y evita flash del formulario a usuarios autenticados. Clave localStorage: `mtmh_token` / `mtmh_user`. Build OK: 100 módulos. Verificado en dev: routing protegido, redirección correcta. Commit `4b28bbe` pusheado a master. |
| P3 | Pantalla Tareas completa (CRUD, filtros, grupos por prioridad) | Agosto 2026 | Módulos añadidos: `api/tareas.js`, `api/categorias.js`, `hooks/useTareas.js` (toggle optimista con revert automático), `hooks/useCategorias.js` (catMap id→titulo), `components/TareaItem.jsx` (borde de color por prioridad, badge categoría, fecha roja si vencida, badge "Sin clasificar"), `components/TareaForm.jsx` (modal crear/editar con todos los campos, cierre al pulsar fuera). `Tareas.jsx` reescrita: filtro Todas/Pendientes client-side, grupos ALTA/MEDIA/BAJA con sección de completadas colapsable. CSS en `styles/tareas.css` (prefijos `.t-`/`.m-`), responsive en 480 px. Build: 107 módulos, 245.51 kB. Commit `19256bf` pusheado a master. Cloudflare Pages desplegando automáticamente. |
| P4 | Pantalla de Categorías (CRUD completo) | Agosto 2026 | `api/categorias.js` extendido con `crearCategoria`, `editarCategoria`, `eliminarCategoria`. `useCategorias` reescrito con CRUD y catMap que incluye categorías inactivas. `CategoriaItem.jsx` (icono monospace, contador de tareas calculado desde `useTareas`, badge "Inactiva", confirm con advertencia de SET NULL antes de eliminar). `CategoriaForm.jsx` (modal crear/editar, checkbox activa solo en edición, hint explicativo). `Categorias.jsx` (pantalla `/categorias` protegida, back button a Tareas). `TareaForm.jsx` actualizado: selector filtra solo categorías activas. Header de Tareas: botón "Categorías" → navega a `/categorias`. `categorias.css` con prefijos `.c-`/`.cf-`. Build: 111 módulos, 251.14 kB. Commit `2adaf0f` pusheado a master. |
| P3b | Rediseño visual y funcional completo de Tareas | Agosto 2026 | Material Icons desde CDN Google Fonts. Header indigo fijo con 5 iconos (búsqueda, filtro, visibilidad, categorías, logout). Tabs "Por vencimiento" / "Por categoría". 7 secciones colapsables de vencimiento con color e icono Material propio (Pendientes/Vencidas expandidas, resto colapsadas). Vista Categorías agrupada alfabéticamente. Buscador en tiempo real por título (filtrado local). Chips horizontales de filtro por categoría. Toggle mostrar/ocultar completadas. FAB indigo fijo para nueva tarea. `TareaItem` rediseñado sin botones visibles: tap = abre form, icono Material de categoría a la derecha, indicador `repeat`. Layout hasta 900px. `catData` (id→objeto completo) añadido a `useCategorias`. Eliminados `components/TareaItem.jsx` y `components/TareaForm.jsx` (movidos a `components/tareas/`). Build: 116 módulos, 256.64 kB. Commit `d907e1f` pusheado a master. |
| E2 | Cloudflare Email Worker: recibir emails y crear tareas | Agosto 2026 | Worker `mytaskmyhabit-email-worker` desplegado en Cloudflare Workers. Usa `postal-mime` para parsear el MIME completo del email (subject, from envelope, text/plain con fallback HTML→texto). `limpiarCuerpo()` elimina historial quoted y firmas, trunca a 1000 chars. Llama al backend `POST /webhooks/email?secret=...` con `FormData`. No relanza errores (el Worker no debe fallar). `WEBHOOK_SECRET` configurado como Cloudflare Worker secret via `wrangler secret put`. Pendiente manual: (1) poner el mismo `WEBHOOK_SECRET` en Render → backend; (2) conectar el Worker en Cloudflare Email Routing → Routing rules → `tareas@myafiappdomain.com` → Send to Worker. Commit `8aed126` pusheado a master. |
| E1 | Email inbound: crear tareas desde correo (SendGrid + backend) | Agosto 2026 | Endpoint `POST /webhooks/email` sin JWT, verificado por `WEBHOOK_SECRET` en query param (403 si no coincide). Parsing multipart/form-data con `multer` (upload.none()). `limpiarCuerpo()` elimina historial quoted (líneas `>`, bloques "On...wrote:", "El...escribió:"), firmas (`--`/`—`/`---`) y trunca a 1000 chars. INSERT en `tareas_table` con `pendiente_clasificar=true`, `prioridad=MEDIA`, `categoria_id=NULL`. Email de confirmación via `@sendgrid/mail` ("✅ Tarea creada: [título]"); si falla se loguea sin romper el webhook. Responde 200 siempre (incluso en error) para que SendGrid no reintente. `server/scripts/test_webhook.js`: 4 tests con `fetch`+`FormData` de Node 18 (403 bad secret, tarea normal, quoted history, sin asunto). Variables de entorno: `WEBHOOK_SECRET`, `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `SENDGRID_INBOUND_EMAIL`. Pasos manuales de configuración SendGrid documentados en PROYECTO_PWA.md. Commit `6f28667` pusheado a master. Deploy Render en curso. |
| P5 | Ajustes finales PWA: expandir/contraer, fade-out, CORS, meta tags | Agosto 2026 | **Botón expandir/contraer todas las secciones** añadido al header (icono `unfold_more`/`unfold_less`): `expandirCtrl` en `Tareas.jsx` (objeto `{open,seq}` que cambia referencia en cada click); `SeccionVencimiento` y `SeccionCategoria` escuchan el prop con `useEffect([expandirCtrl])` para sincronizar estado interno. **Fade-out al completar tarea** con completadas ocultas: `fadingIds` (Set) mantiene la tarea visible 400ms con clase `ti-fading-out` (animación CSS fadeOut+translateX) antes de que el filtro la retire. **Mensaje vacío con término** de búsqueda: "Sin resultados para '{término}'" + "Prueba con otras palabras". **Meta tags Apple PWA**: `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-mobile-web-app-title`, `apple-touch-icon`. **Manifest PWA**: ya tenía `background_color: '#ffffff'` y `start_url: '/'` correctos. **CORS backend** restringido a `mytaskmyhabitpwa.pages.dev` + `localhost:5173/5174` (eliminado el wildcard `*` del TODO). Build: 116 módulos, 257.75 kB. Commit `f57bfb7` pusheado a master. |
| P7 | Layout dos columnas con sidebar de navegación | Agosto 2026 | **Estructura:** `AppLayout.jsx` (flex sidebar 260px + panel flex:1 + overlay móvil). **Sidebar:** cabecera indigo con logo, punto Realtime y logout; 4 secciones — Bandeja (badge rojo cuando hay `pendiente_clasificar`), Por tiempo (Vencidas/Hoy/Esta semana/Resto/Todas, selección múltiple), Categorías (una por categoría activa, badge contador, link "Gestionar" → `/categorias`, colapsable si >7), Archivo (Completadas); botón "Limpiar filtros" visible cuando no es el estado inicial. **Panel:** `PanelCabecera.jsx` sticky con hamburguesa (solo móvil), título dinámico (`modo · tiempos · categorías`), contador de tareas, búsqueda, expandir/colapsar, +nueva. **useFiltros.js:** estado `modo` ('bandeja'/'tiempo'/'completadas'), `tiempos` (Set<'vencidas'\|'hoy'\|'semana'\|'resto'\|'todas'>), `categorias` (Set<id>); `displayMode` derivado ('flat'/'flat-desc'/'sections-all'/'sections'/'sections-cat'); contadores por bucket; auto-posicionamiento al cargar (bandeja si hay pendientes, hoy si no). **Contenido panel:** lista plana (bandeja/completadas/cat-sin-tiempo), 4 secciones alineadas con sidebar (resto=mes+adelante+sinFecha), combinación tiempo+categoría muestra secciones filtradas. **Responsive 768px:** sidebar oculto, deslizante desde izquierda con overlay oscuro, cierra al seleccionar filtro. **Buscador, fade-out, CRUD y Realtime sin cambios.** Build: 165 módulos, 483 kB. Commit `4a6b671` pusheado a master. |
| P6 | Supabase Realtime + fix pendiente_clasificar | Agosto 2026 | **Supabase Realtime:** `@supabase/supabase-js` instalado. `src/lib/supabase.js` crea el cliente con fallback `null` si faltan las env vars (Realtime desactivado silenciosamente). `src/hooks/useRealtimeTareas.js` suscribe al canal `postgres_changes` para `tareas_table` (`event: '*'`); usa `useRef` para callbacks estables sin re-suscribir. `useTareas` integra el hook y expone `realtimeConectado`. De-duplicación en handler INSERT (evita duplicar la tarea que el propio usuario acaba de crear). **Indicador visual:** Punto de 8px en el header (verde `#22c55e` = conectado, gris `#6b7280` = sin Realtime), clase `.t-realtime-dot`. **Fix `pendiente_clasificar`:** En `TareaForm.handleSubmit`, si `tarea.pendiente_clasificar && body.categoria_id !== null`, se añade `body.pendiente_clasificar = false` antes de la llamada a la API; el backend actualiza el campo en el mismo PATCH. **Pasos manuales pendientes:** (1) Activar Realtime en Supabase Dashboard para `tareas_table` (Database → Replication → Source → tareas_table); (2) crear `web/.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`; (3) añadir esas mismas variables en Cloudflare Pages → Settings → Environment variables. Sin las variables, la PWA funciona exactamente igual que antes (sin Realtime). Build: 161 módulos, 258.63 kB. Commit `c9d461f` pusheado a master. |
| P9 | Color de iconos de categoría + campo repetición en TareaForm | Agosto 2026 | **iconColors.js:** nuevo módulo `src/lib/iconColors.js` con el mapeo completo icono→color extraído de `obtenerColorIcono()` en `CategoriaUI.kt` (Android) — 20 entradas con colores suaves, default `#757575`. **Color en TareaItem:** `getIconColor(cat.icono)` reemplaza el indigo fijo; placeholder `#e5e7eb` cuando no hay categoría asignada. **Color en Sidebar:** `SidebarItem` acepta prop `iconColor` y lo aplica via `style` cuando el ítem no está activo (activo mantiene el indigo del CSS). **Color en CategoriaItem:** reemplaza el badge de texto monospace por un `<span class="material-icons c-item-icon-mat">` de 36×36px con fondo sutil `rgba(0,0,0,0.05)` y color del mapeo. **Preview en TareaForm:** icono Material de la categoría seleccionada visible junto al `<select>` (`.m-cat-wrap` flex + `.m-cat-icon-preview`). **Repetición en TareaForm:** selector con las 5 opciones exactas de la app Android ("Sin repetición" / "Una vez al día" / "Una vez a la semana" / "Una vez al mes" / "Una vez al año"); campos `repeticion_fin` (date) y `repeticion_veces` (number) aparecen condicionalmente cuando hay repetición activa; ambos opcionales; `formToBody` incluye los tres campos; `tareaToForm` los precarga al editar. `repeticion_contador` no se envía (el backend lo gestiona internamente). Build: 168 módulos, 490 kB. Commit `b68d0d1` pusheado a master. |
| P8 | Icono categoría a la izquierda + menú de ordenación/agrupación | Agosto 2026 | **Icono categoría izquierda:** `TareaItem` mueve el icono Material entre el checkbox y el título; siempre visible — si no hay categoría muestra `circle` en `#e5e7eb` para mantener la alineación. El icono de repetición (`repeat`) permanece en `ti-right`. **useOrden:** nuevo hook con tres ejes de estado (`agrupacion`/`ordenarPor`/`orden`) persistidos en `localStorage` (clave `mtmh_orden`); memoiza `sortFn` para aplicarla a `tareasFiltradas` y a cada grupo del panel. **OrdenMenu:** dropdown posicionado absoluto bajo el header (backdrop transparente fijo para cerrar al clic fuera); tres secciones — "Agrupar por" (Tiempo/Prioridad/Categoría, oculta en bandeja y completadas), "Ordenar por" (Fecha límite/Prioridad/Creación/Título), "Orden" (Asc/Desc). **PanelCabecera:** botón `swap_vert` que activa/cierra el dropdown y se ilumina cuando está abierto. **Tareas.jsx:** `effectiveDisplayMode` sobreescribe la agrupación del sidebar con la del menú — añade `sections-prio` (ALTA/MEDIA/BAJA) y `sections-cat-group` (secciones dinámicas por categoría con orden de la lista); cuando `agrupacion=tiempo` con filtro de todas+cat, convierte el `flat` original en `sections-all`. La `sortFn` se aplica en `tareasFiltradas` (lista completa) y los grupos heredan ese orden. Build: 167 módulos, 488 kB. Commit `c8d7421` pusheado a master. |
| P10 | Selector de hora: reemplazar drum por input+popover (PC-first) | Septiembre 2026 | `TimePicker.jsx` reescrito como campo de texto + popover inline (sin modal). Escritura directa con formato `HH:mm`: auto-inserción de `:` al 2º dígito, soporte de entrada `HHMM` sin dos puntos, validación y commit en Tab/Enter/clic fuera, reset en Escape. Popover con: atajos rápidos (09:00/12:00/14:00/18:00/20:00), grid de horas 6×4, fila de minutos cada 15′ (:00/:15/:30/:45), botón "Quitar hora". Cierre al pulsar fuera o Escape. `TareaForm.jsx`: eliminado estado `showTimePicker` y botón trigger; reemplazado por `<TimePicker id="tf-hora" value=... onChange=... disabled=... />`. CSS `tareas.css`: eliminados `.m-time-btn` y bloque drum (`tp-overlay`, `tp-panel`, `tp-drum*`, `tp-highlight`, `tp-mask*`, `tp-footer`, `tp-btn-*`); añadido bloque popover (`.tp-wrap`, `.tp-row`, `.tp-pop`, `.tp-atajos`, `.tp-hours`, `.tp-mins`, `.tp-clear`). Build: `npm run build` OK. Commit pusheado a master. |
| BUGFIX | Voz: recorte de frases al crear tarea por voz | Agosto 2026 | **Bug:** frases de 3+ palabras dictadas por voz se guardaban recortadas a solo la ultima palabra (ej. 'Alerta de habitos criticos' -> 'Criticos'). **Causa raiz:** en VozTaskParser.kt, la regex de extraerFechaDiaMes() (reutilizada en limpiarTitulo()) para detectar fechas tipo '15 de mayo' aceptaba cualquier palabra como mes, coincidiendo con patrones genericos 'palabra de palabra' como 'alerta de habitos', y limpiarTitulo() eliminaba ese fragmento del titulo completo. **Fix:** se restringio el grupo de mes a una lista cerrada de meses reales (MESES_REGEX, enero-diciembre). Verificado con pruebas de regex aisladas (ya no matchea 'alerta de habitos'/'tarea de casa', sigue reconociendo 'el 15 de mayo'). gradlew assembleDebug BUILD SUCCESSFUL, gradlew installDebug instalado en dispositivo sin desinstalar (datos preservados). |
| H1 | Límite Máximo: editar y eliminar registro diario (Listado y Vista Mensual) | Diciembre 2026 | **Bug:** `DialogoLimiteMaximoFecha` (usado en Vista Semana/Listado y Vista Mensual) siempre sumaba al acumulado del día y no permitía reducir ni eliminar el registro. `DialogoLimiteMaximo` de Flash ya tenía los modos Añadir/Editar-total desde la iteración 51, pero ese código no se replicó al diálogo de fecha. **Causa:** `registrarLimiteMaximo` en el VM hace `previo + valorDecimal` (correcto para "añadir un consumo"), y `DialogoLimiteMaximoFecha` siempre lo llamaba, sin ofrecer la alternativa de reemplazar. **Fix:** reemplazado `DialogoLimiteMaximoFecha` por versión con selector **Añadir / Editar total** (igual a Flash): modo Añadir suma, modo Editar total precarga el valor del día y llama a `establecerTotalLimiteMaximo` que reemplaza. Añadido botón **Eliminar registro del día** (con confirmación) que llama a `viewModel.eliminarRegistroDia`. El recálculo automático del acumulado, badge y % ya funcionaba vía `_refreshTrigger`. Hábitos cuantitativos correctos desde antes (`registrarCumplimientoCuantitativo` reemplaza; `DialogoCuantitativo` precarga el valor previo). No se tocaron DAO, Room ni ningún otro módulo. assembleDebug BUILD SUCCESSFUL + installDebug. |
| A3 | Backend a dominio propio (`api.myafiappdomain.com`) | Septiembre 2026 | El Worker principal pasa a servirse en el dominio propio **`https://api.myafiappdomain.com`** (antes `mytaskmyhabit-worker.fiztony.workers.dev`). Actualizada la URL en: `ApiClient.BASE_URL` (Android), fallback de `client.js` (PWA) y `VITE_BACKEND_URL` de `web/.env.example`, y `BACKEND_URL` por defecto del `email-worker/src/index.js` (`.../webhooks/email`). Verificado `GET /health` → 200. CORS del Worker sin cambios (la PWA sigue en `mytaskmyhabitpwa.pages.dev`, que permanece en la whitelist). Android assembleDebug BUILD SUCCESSFUL + installDebug; PWA `npm run build` OK; email-worker redeploy con `wrangler deploy`. Docs (`task-worker/README.md`, `docs/README.md`) actualizadas. |
| A2 | Adjuntos: abrir en Android + adjuntar al crear (Android y PWA) | Septiembre 2026 | **Android abrir adjunto:** `AdjuntoOpener.kt` descarga la URL firmada a caché, la expone con `FileProvider` y lanza `ACTION_VIEW` con el MIME (imágenes y documentos); spinner por fila y Toast si no hay visor. **PWA adjuntar al crear:** `AdjuntosSection` → `forwardRef` con modo creación (ficheros pendientes en memoria + preview local); `TareaForm` los sube tras crear la tarea (`handleGuardar` devuelve la tarea con su id). **Android adjuntar al crear:** `SeccionAdjuntos` con `tareaId: Int?` + lista `pendientes` propiedad del padre; `PantallaCrearTarea` crea la tarea (`crearTareaYObtenerId`), sube cada pendiente y refresca; botón "GUARDANDO…". Build PWA OK y assembleDebug BUILD SUCCESSFUL; installDebug en dispositivo (sin uninstall). |
| H3a | Copia y subida única de Hábitos (Android) | Diciembre 2026 | En Gestión de hábitos → «Copia y nube»: exportar copia JSON (7 tablas, versión y recuentos), «Comprobar sin subir», subida única repetible en lotes (máx. 500 operaciones / 500 KB) y verificación contra el servidor. Estado en DataStore `habitos_migracion`. Solo lee Room (v33). **Queda para H3b:** cola de sincronización continua (cambios y bajas posteriores a la subida). |
| H3b | Sincronización continua de Hábitos (Android) | Diciembre 2026 | Un vigilante del fichero de la base detecta cualquier escritura, anota en una cola fuera de Room (`habitos_sincro.json`) la última operación por fila y la envía con WorkManager (con red, lotes de 500 / 500 KB, espera creciente). Con la sesión caducada se pausa sin avisos y se reanuda al volver a entrar. Reconciliación diaria fila a fila. Los borrados masivos esperan confirmación. Room sigue en v33. **Queda para H4:** panel de análisis en la PWA. |
| H4 | Panel de análisis de Hábitos (PWA) | Diciembre 2026 | Ruta `/habitos` (y `/habitos/:id`), solo lectura: resumen, lista por categorías con filtros, calendario, evolución, valores, versiones, pausas y tareas. Cálculos en `web/src/lib/habitos/`, con `npm test` (`node --test`). Sin dependencias nuevas; gráficos en SVG propio. **Pendiente:** contrastar las cifras con datos reales contra el móvil. |
| H4b | Cuadrícula compacta de Hábitos y estado de hoy (PWA) | Diciembre 2026 | **Estado de hoy:** en semanales y mensuales depende de si hay registro hoy (cantidad mayor que 0 o marcado); el objetivo del periodo se indica aparte. Diarios y Límite Máximo, sin cambios. Una sola función (`estadoDia`) para tarjeta, mini-semana, calendario y detalle. En semanales y mensuales, un día sin registro es gris («sin actividad»). **Diseño:** cuadrícula de 1 a 4 columnas a todo el ancho, filtros en chips, resumen en una fila, agrupación por categoría opcional y calendario junto a la evolución en pantallas anchas. Las cifras no cambian respecto a H4. |
| H4c | Retoques de la cuadrícula de Hábitos (PWA) | Diciembre 2026 | Los diarios ya no repiten el estado en una segunda línea (los de tareas muestran cuántas van hoy). La mini-semana lleva letras L–D y un texto emergente con fecha, estado y cantidad. Sección 12 de `docs/HABITOS_MIGRACION.md` actualizada. Sin cambios de cálculo. |
| H5 | Pestaña «Estadísticas» en Hábitos (PWA, solo lectura) | Diciembre 2026 | «Hoy» y «Estadísticas» con rango compartido (`?pestana=estadisticas`): mapa de calor de diarios, comparativa de semana y mes, evolución mensual por categoría, ranking con tendencia, tendencia 30/90 días y pausas. Reglas en la sección 13 de `docs/HABITOS_MIGRACION.md`. |
| H6 | Pestaña «Por hábito» y retoques de Estadísticas (PWA, solo lectura) | Diciembre 2026 | Nueva pestaña por hábito (cifras, comparativa, tendencia, evolución, mapa de calor e historial). En Estadísticas, nuevo orden, color por categoría, ejes verticales, meses legibles y mapa a todo el ancho con hoy en curso. Pestañas separadas del rango. Corregida la comparativa de límites que pasaba del 100 %. Reglas en la sección 14 de `docs/HABITOS_MIGRACION.md`. |
| H6b | «Por hábito» compacta (PWA) | Diciembre 2026 | Solo distribución. Franja única de cabecera, cifras en tira, comparativa, tendencia y evolución con el historial al lado (con desplazamiento propio) y mapa de calor al final con celdas de 12 a 20 px. Cortes: desde 1100 px, historial en columna aparte; de 700 a 1099 px, dos columnas; por debajo, una. En Estadísticas, las tres tarjetas de la fila igualan su altura. |
| H6c | Periodos parciales fuera de las cifras por hábito (PWA) | Diciembre 2026 | Media, mejor, peor y periodos cumplidos cuentan solo periodos terminados y enteros dentro del rango; «—» si no hay ninguno. Las gráficas avisan de los extremos parciales. El cumplimiento no cambia. Regla en la sección 14 de `docs/HABITOS_MIGRACION.md`. |
| H6d | Del nombre de un hábito a su pestaña «Por hábito» (PWA) | Diciembre 2026 | Tarjetas de «Hoy», mejor racha, ranking (fila y «Ver datos»), tendencia y pausas enlazan a la pestaña del hábito con el rango en la dirección; «volver» recupera pestaña, scroll y categoría del ranking. Retirado el detalle antiguo (calendario, evolución, valores diarios y reparto por tarea); `/habitos/:id` redirige a la pestaña. Sin cambios de cálculo |
| H6e | Recuperado en «Por hábito» lo del detalle antiguo (PWA) | Diciembre 2026 | Descripción en la cabecera, cumplimiento por tarea junto al historial y valores diarios (cantidad y límite máximo) bajo el mapa de calor, con todo el rango, desplazable y con línea de objetivo en los diarios. Misma lógica que el detalle retirado; comparado con él en 2 hábitos por tareas y 2 por cantidad, sin diferencias. El calendario mensual no vuelve. Sin cambios de cálculo |
| H6f | Semanas cumplidas, falladas y superadas en «Por hábito» (PWA) | Diciembre 2026 | En semanales y mensuales por veces o cantidad, la gráfica muestra el valor real (ámbar bajo el 100 %, exceso más oscuro, pausas rayadas, eje hasta 300 %) y el mapa de calor pinta cada día con actividad según cómo acabó su periodo; los días sin actividad de un periodo no cumplido llevan un ámbar muy suave. Nota cuando lo hecho de más compensa. Sin cambios de cálculo |
| H6g | «Cumplimiento mensual por hábito» en Estadísticas (PWA) | Diciembre 2026 | Debajo del panel por categoría: una tarjeta por hábito activo o en pausa con su % del rango (el de «Por hábito») y sus barras mensuales, con el mismo cálculo mensual aplicado a un solo hábito. Orden «Por categoría» o «Peor primero» (los hábitos sin periodos cerrados, al final y con su nota), lectura de cada barra con ratón, toque o flechas (en los hábitos por cantidad, lo sumado frente al objetivo de los periodos del mes; en el resto, periodos cumplidos), y una sola tabla hábito × mes. Sin cambios en `calculo.js`, el Worker, el SQL ni Android |
| H6i | El cumplimiento mensual se explica a sí mismo (PWA) | Diciembre 2026 | «cumplidos/evaluables» sobre las barras de hábito por debajo del 100 %, desglose al pasar o con teclado, base rayada en meses con pausa, «pausa» y «sin datos aún», subtítulo en los dos paneles y columnas Evaluables, Cumplidos, En pausa y % en «Ver datos». La barra sigue siendo la media de lo hecho en cada periodo, así que con periodos a medias no coincide con la fracción y el desglose lo dice. En el panel por categoría no hay etiquetas: es una media ponderada. Sin cambios de cálculo |
| H9 | Rediseño de Hábitos: panel de análisis (PWA, solo lectura) | Diciembre 2026 | Pestañas Resumen, Hábitos y Por hábito (se van «Hoy» y «Estadísticas») con rango común, variación en puntos por tramos y barras uniformes; detalle en [`docs/DOCUMENTACION_HABITOS.md`](docs/DOCUMENTACION_HABITOS.md). El % de cada hábito no cambia. Sin cambios en Android, Worker, SQL ni API |
| M4 | Marco: un solo acento coral (PWA) | Diciembre 2026 | Los colores base de `tokens.css` (claro y oscuro) pasan de índigo y lavanda a coral, papel y tinta; en el mapa, países en coral y ciudades en tinta; `theme-color` en papel. Los iconos PNG de la app no cambian |
| M1 | Marco: barra lateral clara (PWA) | Diciembre 2026 | 104 px en tono papel, iconos SVG, etiquetas Tareas, Viajes, Hábitos y Ejercicio, módulo activo en coral con `aria-current=page`; abajo tema, cambiar contraseña y salir. Sustituye a la barra morada de 56 px |
| M2 | Marco: cabecera de módulo común (PWA) | Diciembre 2026 | `CabeceraModulo` en las cuatro páginas. Subtítulos: «Tus tareas pendientes y su calendario», «Mapa de los lugares que has visitado», «Análisis de cumplimiento: ranking, categorías y evolución de cada hábito», «Entrenamientos del reloj y bitácora de natación, por deporte y periodo». Contenedor de 1600 px como Ejercicio; los cortes por ancho suben 64 px |
| M3 | Marco: pantalla de entrada (PWA) | Diciembre 2026 | Fondo papel, título y presentación, las cuatro tarjetas de módulo y el formulario en tarjeta blanca. Mismos campos, textos y lógica. Sin cambios de rutas, datos, Android, Worker, SQL ni API |
| H10 | Ajustes de Hábitos tras H9 (PWA) | Diciembre 2026 | Vuelve el detalle por tareas, valores diarios y cantidades en «Por hábito»; una sola cifra global (la ponderada) en el Resumen; los hábitos de máximo mensual muestran lo consumido frente al límite. El % de cada hábito no cambia. Solo `web/` y docs |
| P1b | Marco: cabecera compacta y ajustes (PWA) | Diciembre 2026 | Con menos de 900 px de alto (sea cual sea el ancho) la cabecera mide 70 px y el subtítulo pasa a `title`; Ejercicio cabe sin scroll y el panel flotante de Viajes ya no tapa la cabecera. Ventanas de comprobación: 1280×800, 1912×818 y 1920×1080 |
| H11 | Tarjetas de Hábitos que se entienden (PWA) | Diciembre 2026 | Ninguna barra se corta: si algo pasa del 100 %, la escala sube hasta el mayor valor, la línea «objetivo» marca el 100 % y el exceso va en tono suave (el rayado queda solo para el periodo en curso). Cifra etiquetada «cumplimiento», variaciones en «pts», leyenda propia por rango y el objetivo como frase («Objetivo: …» / «Máximo: …»). En objetivos mensuales a 90 días y Todo las barras son días con actividad y la línea marca la parte que pide el objetivo. Corregido el hueco en blanco que dejaban las tablas ocultas en «Por hábito». |
| H12 | Vista diaria en «Por hábito» (PWA) | Diciembre 2026 | El mapa de calor tiene un selector «Por día \| Por semana» (o «Por mes»), con «Por día» por defecto. Cada celda dice el estado del día: hecho (lleno), en parte (medio; solo diarios con cantidad o varias veces al día), no hecho (contorno), sin actividad o no tocaba (liso) y en pausa (rayado). Regla de `estadoDia`: en semanales y mensuales un día sin hacer es «sin actividad»; en máximos se marca el consumo. «N de M días hechos» solo en diarios (días cerrados del %). |
| H13 | Cómo se calcula el % de cumplimiento | Diciembre 2026 | Panel «Cómo se calcula» en tres niveles (global, categoría y hábito), solo lectura, con las cifras del rango elegido y las mismas funciones que el resto de la PWA. Sin cambios de cálculo, Android, Worker ni SQL. |
| H14 | Hábitos sin periodos cerrados fuera de los promedios | Diciembre 2026 | Sin periodos cerrados en el rango, un hábito no cuenta en los promedios global y de categoría (ni numerador ni peso) y sale con «—»; categoría o global sin ninguna cifra, también «—». Implementado en `web/src/lib/habitos/calculo.js` (`cifraDelRango`, `porcentajeGeneral`), con `panel.js`, `estadisticas.js` y `detalleCalculo.js`. Excepción, como en Android: con periodos en toda su vida pero todos en pausa, cuenta como 0 %. Sin cambios en Android, Worker, SQL ni API. |
| H15 | Retoques en pantallas pequeñas | Diciembre 2026 | Criterio: los «N pts» nunca se parten (espacio de no separación; en «Suben» y «Bajan» el nombre se corta con puntos suspensivos y el texto completo va en `title`, filas de igual alto y lista de alto fijo) y el mapa de calor no provoca scroll horizontal de página (en «Todo» y hasta 1600 px de ancho las celdas se ajustan, con 9 px como mínimo; si no basta, scroll interno con el primer mes visible siempre entero). Sin cambios de cálculo, Android, Worker ni SQL. |
| A-H2 | Pausa con fecha futura (PWA y Android) | Diciembre 2026 | «En pausa» se decide con la fecha de hoy y los periodos: lo programado cuenta como activo y muestra «Pausa programada desde el [fecha]»; el peso baja desde el inicio de la pausa |
| P2 | Paletas pastel y modo oscuro aparte (PWA) | Diciembre 2026 | Cinco paletas para el modo claro desde el botón Tema y el modo oscuro como interruptor. Ver «Paletas y modo oscuro». |
| H7 (análisis) | Gestión de hábitos desde la PWA | Diciembre 2026 | **Análisis entregado, sin código**: ver [`docs/HABITOS_GESTION_PWA.md`](docs/HABITOS_GESTION_PWA.md). Propone que la PWA envíe órdenes que aplica el móvil, por fases. Pendiente de decidir las preguntas de la sección 10. |
| Fase 0 (H8) | Protección del histórico de hábitos (Android) | Diciembre 2026 | La primera edición de un objetivo guarda también el anterior; copia automática antes de reescribir el histórico, visible y restaurable en «Copia y nube»; borrado y edición en transacción; sin `REPLACE` en hábitos; arreglos en categorías, pausas y validaciones. Sin cambios de esquema (Room 33) ni de datos existentes. Estado de cada defecto en la sección 11 de [`docs/HABITOS_GESTION_PWA.md`](docs/HABITOS_GESTION_PWA.md). **Pendiente:** prueba en el móvil (11.2). |
| E0 (análisis) | Ejercicio desde Amazfit vía Health Connect | Diciembre 2026 | **Análisis entregado, sin código**: ver [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md). Reloj → Zepp → Health Connect → Android → Supabase → PWA (solo lectura), en fases E1–E3 (E4, descarga desde la nube, más adelante). E1 exige `compileSdk 36`. Decisiones tomadas (sección 12): base aparte `salud_db`, excluida de la copia automática de Android. **Pendiente:** comprobaciones en el móvil (2.3). |
| E1a | Ejercicio: prueba de acceso a Health Connect (Android) | Diciembre 2026 | **Hecho y probado en el móvil real** (Android 16, sin Google Play): `compileSdk 36`, librería 1.1.0, permisos (todos concedidos, también historial y segundo plano) y pantalla temporal «Ejercicio (prueba)» en Configuración, que no guarda nada. Llegan natación (74), senderismo (37), pasos, distancia, pulso y reposo. Sin verificar el tipo de fuerza, caminata, running, pádel y spinning. Ver la sección 1.4 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md). |
| E1b | Ejercicio en Android con base propia `salud_db` | Diciembre 2026 | **Hecho; probado en emulador y en el móvil real:** coincide con E1a, repetir la importación no cambia nada, la etiqueta se conserva, «Verificar sin subir» de hábitos es correcta y «Exportar a archivo» ofrece la copia de ejercicio avisando de que no va cifrada. **Sin probar:** lectura en segundo plano, tema claro y TalkBack. Importador de Health Connect (solo sesiones de Zepp, pasos y frecuencia en reposo), pantalla «Ejercicio» en Configuración con etiquetas manuales y objetivo de pasos, copias manuales con restauración validada y exclusión de la copia de Android y del traspaso. `tareas_db` sigue en la versión 33. Sin nube. Ver la sección 16 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md). |
| E2a | Ejercicio: tablas en Supabase y endpoints del Worker | Diciembre 2026 | **Código y pruebas hechos; sin aplicar ni desplegar.** `server/migrations/014_ejercicio.sql` (3 tablas con RLS sin políticas y función `ejercicio_aplicar_cambios`; probado solo con PGlite) y `task-worker/src/ejercicio.js` (`GET /api/ejercicio/sesiones` y `/diario`, `POST /api/ejercicio/cambios`, `Cache-Control: no-store`). 29 pruebas de Node (18 nuevas) con Supabase simulado. Contrato y pasos manuales en las secciones 13 y 14 de `docs/EJERCICIO_HEALTH_CONNECT.md`. Pendiente: aplicar el SQL y **después** desplegar. |
| E2b | Ejercicio: envío desde Android a la nube | Diciembre 2026 | **Hecho y probado solo contra servidores falsos (PC y emulador); sin probar contra la API real ni instalar en el móvil.** Interruptor «Enviar a la nube» en «Ejercicio», apagado por defecto; envía sesiones con etiqueta, pasos y frecuencia en reposo cuando cambian, nunca borrados; estado fuera de Room y excluido de las copias de Android; «Enviar ahora» y «Verificar sin subir». Sin cambios de esquema (`tareas_db` 33, `salud_db` 1). Pendiente: aplicar `014_ejercicio.sql`, desplegar el Worker e instalar. Ver la sección 17 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md). |
| E3 | Ejercicio: panel en la PWA (solo lectura) | Diciembre 2026 | **Hecho y revisado con datos inventados; sin desplegar ni ver con datos reales.** Ruta `/ejercicio` («Resumen», «Por ejercicio» con natación en detalle, «Mapa y tendencias»), datos de ejemplo mientras no haya nube, `/api/ejercicio` fuera de la caché del service worker, peticiones en tramos de 5 años. Sin pasos. Retoques (E3b): colores propios distinguibles con daltonismo, pulso en línea con eje ajustado, «Evolución» en 2×2, «Ver más» de 8 en 8 y peor semana con sesión. Rediseño (E3c): 90 días por defecto, acento propio verde azulado, detalle por sesión, semana o mes según el rango, mejor barra marcada, ritmo en línea y pantalla de sesión en `/ejercicio/sesion` sin datos en la dirección. Reglas en la sección 15 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md) |
| E5 | Ejercicio: bitácora de natación en la nube (servidor) | Diciembre 2026 | **Código y pruebas hechos; sin aplicar ni desplegar.** `server/migrations/015_ejercicio_natacion_bitacora.sql` (tabla aparte, solo `service_role`) y `GET /api/ejercicio/natacion` de solo lectura. No se mezcla con `ejercicio_sesiones`. El SQL de carga está generado fuera del repositorio. Pendiente: aplicar la 015, ejecutar la carga, desplegar y la pantalla en la PWA. Ver sección 18 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md). |
| E3d | Ejercicio: rediseño en la PWA (periodos, deporte, día = sesión, natación con técnica) | Diciembre 2026 | **Hecho y revisado con datos inventados en 1280×800 y 390×844; sin desplegar ni ver con datos reales.** Sustituye la pantalla de E3: Día/Semana/Mes/Año, vistas Resumen y Deporte, sesión, unión de Health Connect con la bitácora de natación. Tokens del rediseño en `web/src/styles/tokens-rediseno.css`; **por ahora solo Ejercicio los aplica** (piloto del rediseño de la PWA). Fuentes autoalojadas (`@fontsource/inter`, `@fontsource/newsreader`). Sección 15 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md) |
| E3e | Ejercicio: ajustes de diseño del Resumen | Diciembre 2026 | **Hecho y revisado con datos inventados a 1280×800 y 1920×1080; sin desplegar.** Ancho máximo 1600 px, «Por deporte» en una fila de 6 tarjetas iguales (3 por debajo de 1500 px) con variación frente al periodo anterior, calendario del Mes compacto y Año con barras apiladas por deporte en lugar de la lista de sesiones. Solo `web/`. Sección 15 de [`docs/EJERCICIO_HEALTH_CONNECT.md`](docs/EJERCICIO_HEALTH_CONNECT.md) |
| A1 | Adjuntos en tareas (Fase 1): Android + PWA | Septiembre 2026 | **BD:** migración `005_create_tarea_adjuntos.sql` (tabla `tarea_adjuntos`, FK CASCADE, índice). **Storage:** bucket privado `tarea-adjuntos` autocreado por el Worker (URLs firmadas 1h, sin público permanente). **Worker:** endpoints GET/POST/DELETE `/api/tareas/:id/adjuntos[/:adjuntoId]` con validación tamaño (10MB) + tipo (jpg/png/gif/webp, pdf/doc/docx/xls/xlsx/txt), subida a Storage con rollback, y `adjuntos_count` en el listado de tareas. Desplegado a producción. **PWA:** `api/adjuntos.js` + `AdjuntosSection.jsx` en `TareaForm` (edición): lista con thumbnail/icono por tipo, subir con progreso, eliminar con confirmación, errores de tamaño/tipo; badge `attach_file` en `TareaItem`. Build OK (171 módulos). **Android:** `SeccionAdjuntos.kt` en `PantallaEditarTarea` con cámara/galería/ficheros (permiso CAMERA + FileProvider), thumbnails con Coil, progreso, confirmación y validaciones; icono `AttachFile` en `TareaCard`; se retiró el Content-Type JSON global de Ktor para permitir multipart. assembleDebug BUILD SUCCESSFUL + installDebug en dispositivo (sin uninstall). **Paso manual pendiente:** aplicar `005_...sql` en el SQL Editor de Supabase (el Worker no corre migraciones). Fase 2 (adjuntos por email) fuera de alcance. |
| H2 | Base de datos y Worker para Hábitos | Diciembre 2026 | **SQL** `server/migrations/013_habitos.sql` (sin aplicar): 7 tablas con los ids de Room, un registro por hábito y día, RLS sin políticas y función `habitos_aplicar_cambios` (idempotente, ignora cambios antiguos). **Worker** `src/habitos.js` (sin desplegar): `GET /api/habitos/definiciones`, `GET /api/habitos/registros` y `POST /api/habitos/cambios` (máx. 500 operaciones). Pruebas en `task-worker/test/`. Pasos de despliegue y prueba en la sección 9 de `docs/HABITOS_MIGRACION.md`. |
| A2 | Alertas y día de marcado de Hábitos (Android) | Diciembre 2026 | Marcar usa la fecha del momento de la acción (`DiaHabitos`); las pantallas se refrescan al cambiar el día, la hora o la zona y al volver a primer plano. Las alertas desde las 23:45 se evalúan contra su día aunque el ciclo corra pasada la medianoche (margen de 60 min, texto «Ayer…», sin repetidos con `ControlAvisos`). Un hábito cumplido hoy no avisa. Sin cambios de Room (v33) ni de datos. |
| S1b | Bugfix Realtime token: 401 sin logout + polling fallback | Noviembre 2026 | **Causa raíz:** `client.js` disparaba `logout()` en cualquier 401, incluido el de `/auth/realtime-token`, expulsando al usuario si el token de Realtime fallaba. **Fixes:** (1) `client.js`: `/auth/realtime-token` añadido a la exclusión del trigger de logout en 401 (junto a `/auth/login`). (2) `task-worker/src/index.js`: `handleRealtimeToken` envuelto en try-catch para devolver JSON 500 estructurado en vez de página de error de Cloudflare. (3) `useTareas.js`: polling cada 30 s + refetch en focus de pestaña cuando `realtimeConectado = false` — la app sigue sincronizada aunque Realtime no esté disponible. Worker redesplegado, PWA compilada OK (172 módulos). |
| S1 | Activar RLS en Supabase (seguridad) | Noviembre 2026 | **Worker:** nuevo endpoint `GET /auth/realtime-token` (autenticado con JWT propio): genera JWT de Supabase HS256 (1 hora) firmado con `SUPABASE_JWT_SECRET`, claims `role=authenticated`, `sub=String(usuario_id)`, `aud=authenticated`. Secreto gestionado como Worker secret. **PWA:** `api/realtimeToken.js` (nuevo). `useRealtimeTareas.js` reescrito: obtiene el token antes de suscribirse, llama a `supabase.realtime.setAuth(token)`, programa renovación automática 5 min antes de expirar con reintento en 60 s si falla. `wrangler.toml` actualizado con instrucciones de `SUPABASE_JWT_SECRET`. **SQL:** `server/migrations/006_enable_rls.sql` creado (NO ejecutado): activa RLS en las 5 tablas de public, REVOKE ALL de anon en todas, REVOKE INSERT/UPDATE/DELETE de authenticated en tareas_table, política `realtime_select_own` (SELECT para authenticated donde `usuario_id::text = auth.jwt()->>sub`). **Despliegue:** Worker redesplegado (`wrangler deploy`), PWA compilada (`npm run build` OK, 172 módulos). **Pasos manuales pendientes:** (1) configurar `SUPABASE_JWT_SECRET` en el Worker; (2) verificar Realtime con token nuevo; (3) aplicar `006_enable_rls.sql` en SQL Editor de Supabase. Orden de despliegue, verificación post-RLS y rollback documentados en sección "Seguridad — RLS en Supabase". |
| S2 | Bugfix polling silencioso: sin parpadeo ni recarga visible | Noviembre 2026 | **Causa raíz:** `cargar()` activaba `setIsLoading(true)` y reemplazaba la lista completa cada 30 s, causando parpadeos y pérdida de scroll. **Fixes en `useTareas.js`:** (1) `refetchSilencioso()`: nueva función que hace el fetch sin tocar `isLoading`, y solo actualiza estado si hay cambios reales. (2) `mergeTareas()`: compara por `updated_at`; devuelve la misma referencia de array si nada cambió (cero re-renders); preserva identidad de objetos no modificados (React no repinta esos ítems); preserva `adjuntos_count` en ítems actualizados. (3) `usuarioInteractuando()`: salta el refetch si hay un `<input>`/`<textarea>`/`<select>` enfocado **o** si hay un `[role="dialog"]` abierto en el DOM (cubre TareaForm y CategoriaForm). (4) El polling y el refetch al volver a la pestaña usan `refetchSilencioso` en lugar de `cargar`. (5) Gestión de visibilidad: el intervalo se pausa con `clearInterval` cuando `document.hidden = true` (tab oculta) y se reanuda con un fetch inmediato al volver. Eliminado el listener de `window.focus` (sustituido por `visibilitychange`). (6) El intervalo solo corre mientras `realtimeConectado = false`; al conectar Realtime el `useEffect` hace cleanup y no crea ningún intervalo nuevo. Build OK (173 módulos). |
| P11 | Suprimir autorrelleno de gestores de contraseñas en formularios | Noviembre 2026 | **Problema:** Dashlane y otros gestores mostraban icono de autorrelleno en campos como "Fecha límite" (y otros no relacionados con credenciales). **Solución:** `src/lib/noFill.js` creado con `NO_FILL` (5 atributos: `autoComplete="off"`, `data-dashlane-ignore`, `data-lpignore`, `data-1p-ignore`, `data-bwignore`) y `NO_FILL_FORM` (solo `autoComplete="off"`). Spread `{...NO_FILL}` aplicado a todos los `<input>`, `<textarea>` y `<select>` que no son de login en: `TareaForm.jsx` (8 campos), `CategoriaForm.jsx` (2 campos), `BuscadorTareas.jsx` (1 campo), `TimePicker.jsx` (1 campo). `{...NO_FILL_FORM}` aplicado a los `<form>` de `TareaForm.jsx` y `CategoriaForm.jsx`. `Login.jsx` no tocado (mantiene `autoComplete="username"` y `autoComplete="current-password"` correctos). Build OK (173 módulos, 502 kB). |
| P11b | Notificaciones push web (Web Push / VAPID) | Noviembre 2026 | **Objetivo:** PWA recibe push incluso con la app cerrada: (a) al llegar tarea por email, (b) resumen diario a las 8:30 hora Madrid. **SW:** `vite-plugin-pwa` migrado de `generateSW` a `injectManifest`. `web/src/sw.js` creado (workbox-precaching + NetworkFirst para la API + handlers `push` y `notificationclick`). **BD:** `server/migrations/007_push_subscriptions.sql` — tablas `push_subscriptions` y `push_log` con RLS habilitado y REVOKE ALL (a aplicar manualmente en Supabase). **Worker:** 4 funciones auxiliares puras (ECE aes128gcm con WebCrypto, VAPID JWT ES256, sendWebPush, sendPushToUser que devuelve `{enviadas, intentadas}`); handlers `POST/DELETE /api/push/subscribe`; `GET /api/push/public-key` (devuelve `VAPID_PUBLIC_KEY`, sin necesidad de var en Pages); `POST /api/push/test` (manda push de prueba y devuelve `{intentadas, enviadas}`); `handleScheduledDailySummary` (consulta tareas vencidas/hoy, comprueba ventana de 14min en hora Madrid con `DIGEST_HORA`, omite si sin tareas); cron trigger `*/15 * * * *`. `DIGEST_HORA = "08:30"` en `[vars]` de `wrangler.toml`. **PWA:** `api/push.js` (subscribe/unsubscribe/desuscribirAlLogout/enviarPrueba), `hooks/usePushNotifications.js` (permiso + suscripción + test), `AuthContext.jsx` llama a `desuscribirAlLogout()` al logout; sección Notificaciones en `Sidebar.jsx` con 4 estados (no soportado/denegado/suscrito con test/no suscrito). **Dependencias añadidas:** `workbox-precaching`, `workbox-routing`, `workbox-strategies` v7.4.1 (devDeps). Worker desplegado (cron `*/15 * * * *` activo). Build PWA OK (175 módulos, 519 KiB precacheados). **Pasos manuales pendientes:** ver sección "Pasos manuales — Web Push / VAPID". |
| P12 | Cambio y recuperación de contraseña | Noviembre 2026 | **Worker:** 3 nuevos endpoints: `POST /auth/change-password` (autenticado, cambia contraseña con sesión activa), `POST /auth/forgot-password` (público, envía email de recuperación), `POST /auth/reset-password` (público, aplica nueva contraseña con token). `requireAuth` actualizado: invalida JWTs con `iat < password_changed_at` (columna nueva en `usuarios`). `handleLogin` actualizado: DB-first (consulta `password_hash` en `usuarios`), fallback a `AUTH_USERS` si no hay hash en BD. Rate limiting via tabla `auth_rate_limits`: 5 intentos/15 min por usuario (change/reset) y 10 intentos/hora por IP (forgot). Token de reset: 32 bytes random base64url en URL fragment (#token=), solo SHA-256 almacenado en BD (tabla `password_resets`). Email de recuperación enviado con `ctx.waitUntil` (fire-and-forget). `APP_URL` añadida a `wrangler.toml`. El correo se enviaba con SendGrid (sustituido en P17 por Cloudflare Email Sending). **PWA:** 3 nuevas páginas — `ForgotPassword.jsx` (ruta pública `/forgot-password`, respuesta siempre idéntica), `ResetPassword.jsx` (ruta pública `/reset-password`, lee token del fragmento URL), `CambiarPassword.jsx` (ruta protegida `/cambiar-password`, refresca JWT tras cambio con `updateToken`). `AuthContext` extendido con `updateToken()`. Botón `lock_reset` añadido en la cabecera del Sidebar. Enlace "¿Olvidaste tu contraseña?" en `Login.jsx`. Worker desplegado (versión `4cb38b8f`). Build PWA OK (178 módulos). **Pasos manuales pendientes:** (1) aplicar `server/migrations/008_password_reset.sql` en SQL Editor de Supabase. El paso de configurar la clave de SendGrid ya no aplica (ver P17). |
| P14b | Ajustes tema "Vivo": cabecera redondeada, píldora de contador, márgenes uniformes | Diciembre 2026 | **Cambio puramente visual.** Tres correcciones sobre P14. (1) `PanelCabecera` pasó de ser una barra indigo a ancho completo a un bloque redondeado (`border-radius: var(--r-md)`) con margen 12px en los cuatro lados, usando `var(--color-primary)` como fondo. Título 16px/500 y botones en `var(--color-on-primary)`. (2) El contador "N tareas" (que aparecía como texto bajo el título) se convierte en una píldora inline a la derecha del título: fondo `var(--color-primary-tint)`, texto `var(--color-primary-strong)`, radio 999px. En pantallas ≤ 480px el texto "tarea/tareas" se oculta y la píldora muestra solo el número (clase `.panel-header-count-unit` ocultada en CSS). (3) Margen lateral de `.t-section` cambiado de 0.5rem (8px) a 0.75rem (12px) en todos los breakpoints, alineando las tarjetas con el bloque de cabecera. `.panel-sticky` recibe `background: var(--color-bg)` para evitar transparencia al hacer scroll. `orden-menu` actualizado a dropdown flotante independiente (separado 4px del header, alineado a right: 12px, border-radius 10px en todos los lados). Build OK (180 módulos). Commit `e7d52d3` pusheado a master. **Diferencias con el estilo Vivo aún pendientes (no cambiadas):** el buscador (`.t-search-bar`) sigue siendo una barra indigo a ancho completo bajo la cabecera; en el futuro podría convertirse también en un bloque redondeado con margen similar, o integrarse dentro del bloque de cabecera. Los chips de categoría (`.t-chips`) siguen con fondo `--color-surface` a ancho completo sin margen adicional. |
| P14 | Tema visual "Vivo" — tokens CSS, modo oscuro, rediseño de componentes | Diciembre 2026 | **Cambio puramente visual. Sin cambios en lógica, rutas, datos, Worker, Android, Room ni SQL.** Sistema completo de tokens CSS (`web/src/styles/tokens.css`): paleta indigo/oscuro con variables semánticas para colores, espaciado (`--sp-1`…`--sp-6`), radios (`--r-sm/md/pill`), tipografía (`--text-xs`…`--text-2xl`), transiciones (`--t-fast/std`), focus ring, píldoras de fecha/sección. Modo oscuro implementado con `[data-theme="dark"]` y `@media prefers-color-scheme` sin duplicar reglas. Script anti-flash en `<head>` de `index.html`. `ThemeContext.jsx`: toggle 3 estados (auto/light/dark), clave `localStorage` `mtmh_theme`, `cyclePref()`, icono dinámico (contrast/light_mode/dark_mode) en la cabecera del sidebar. `auth.css` compartido para las 4 páginas de autenticación. `layout.css`, `tareas.css`, `categorias.css`: todos los valores de color hardcodeados reemplazados por variables. `TareaItem` rediseñado: tarjetas con `border-radius: 12px`, franja izquierda de 5px con color de categoría (en vez de prioridad), píldoras de fecha con etiqueta explícita (Vencida/Hoy/Mañana/resto), píldora con nombre de categoría. `SeccionVencimiento`: cabecera sobria (nombre e icono en color neutro, solo el punto usa el color semántico). `Login`, `ForgotPassword`, `ResetPassword`, `CambiarPassword`: estilos inline → clases de `auth.css`. `Spinner`: variables CSS en vez de colores hardcodeados. Accesibilidad: targets min 40px en botones de cabecera y sidebar, `:focus-visible` global, `aria-hidden` en iconos decorativos, `prefers-reduced-motion` en `tokens.css`. Build OK (180 módulos). Commit `627278f` pusheado a master. |
| P15 | Pantalla "Mis lugares" con mapa mundi y máquina del tiempo | Diciembre 2026 | **Nueva pantalla de viajes.** Tabla `lugares` en Supabase (migración `009_create_lugares.sql`): `id`, `usuario_id`, `nombre`, `pais_codigo` (ISO alpha-2), `pais_nombre`, `anio`, `lat`, `lng`, `etiqueta`, `notas`, `creado_en`. RLS habilitado, `REVOKE ALL` a `anon` y `authenticated` — solo el Worker con `service_role` puede acceder. **Worker:** 4 endpoints — `GET /api/lugares`, `POST /api/lugares`, `PUT /api/lugares/:id`, `DELETE /api/lugares/:id` — todos con `requireAuth + resolveUser`, verificación de pertenencia vía `usuario_id=eq.{id}`. **Frontend:** `api/lugares.js` (CRUD), `hooks/useLugares.js` (estado + CRUD optimista), `data/paises.js` (170 países ISO 3166-1 con lookup numérico→alpha2+nombre y alpha2→nombre). **MapaMundi.jsx:** React+D3 integración "React como contenedor, D3 como renderer"; proyección Natural Earth via `d3-geo`; datos TopoJSON de `world-atlas@2` cargados desde CDN (singleton, solo una descarga); zoom/pan con `d3-zoom` (extent 1×–8×); colores por CSS classes (`mapa-pais--pendiente/antes/actual`) usando exclusivamente `var(--mapa-*)` de `tokens.css`; puntos de ciudad para lugares con coordenadas; tooltip React absolutamente posicionado; controles de zoom (+/-/reset) con Material Icons. **Lugares.jsx:** cabecera tipo `panel-header` (mismo CSS); tabs Mapa/Lista; slider de año con play/pause automático (700ms/año); leyenda del mapa; sección lista con búsqueda de texto, chips de filtro por país y año, tarjetas con editar/eliminar (confirmación inline); modal formulario con `<select>` de 170 países, lat/lng opcionales, etiqueta, notas. **Routing:** ruta protegida `/lugares` en `App.jsx`. **Sidebar:** sección "Explorar" con ítem "Mis lugares" (icono `public`). **Deps añadidas:** `d3-geo`, `d3-zoom`, `d3-selection`, `topojson-client`. Build OK (613 KB, warning de chunk esperado con D3). Commit `1a12e20` pusheado a master. **Paso manual pendiente:** aplicar `server/migrations/009_create_lugares.sql` en SQL Editor de Supabase y redesplegar el Worker (`npx wrangler deploy`). |
| P15c | FAB añadir, geocodificación Open-Meteo, fecha opcional con 3 precisiones | Diciembre 2026 | **Formulario con FAB.** Botón flotante `+` en la esquina inferior derecha (`lugares-fab`). **Geocodificación Open-Meteo.** Reemplaza Nominatim por `geocoding-api.open-meteo.com/v1/search` (sin CORS, rate limit propio, sin User-Agent). Worker `GET /api/lugares/buscar`: usa Open-Meteo (campo `lon` no `lng`), devuelve `{nombre,region,pais_codigo,pais_nombre,lat,lon,display}`. Nótese `lon` en la respuesta — el Worker al guardar lo almacena como `lng` en la BD. Bug P15b: el formulario usaba `r.lng` (campo inexistente en Open-Meteo) → ciudades guardadas antes de este fix tienen `lng=null` → no aparece dot en el mapa; se muestra pill "Sin mapa" en la lista, editar+guardar de nuevo lo corrige. **Migración 011** (`011_lugares_anio_nullable.sql`): hace `anio` nullable (antes NOT NULL) para soportar registros sin fecha. Worker POST/PUT deriva `anio` de `fecha_visita` si se proporciona, y acepta `anio=null`. **FechaSelector.** 3 precisiones: `sin_fecha` (default), `anio`, `mes`, `dia`; tabs de precisión arriba, input de fecha abajo según precisión; label "Primera visita", hint "Si has estado varias varias veces, pon la primera.". **"No lo recuerdo"** es la opción por defecto (sin_fecha). **Guardar y añadir otro** mantiene país y abre de nuevo. `autoFocus` en el buscador. `{...NO_FILL}` en todos los campos. Build OK (216 módulos). Worker y Pages desplegados. **Pasos manuales:** aplicar `011_lugares_anio_nullable.sql` en Supabase. |
| P16 | Rediseño MyTravel: continentes, estadísticas, pills, panel resizable, banderas círculo, leyenda interna, sidebar icon-only | Diciembre 2026 |
 **Part A — paises.js:** 197 entradas con continente como 4.º elemento. Continentes: EU=45, AS=48, AF=55, NA=23, SA=12, OC=14. `TOTAL_PAISES=195` (excluye EH y TW del denominador "mundo explorado"). `CONTINENTES` {EU/AS/AF/NA/SA/OC → nombre ES}. `PAISES_POR_CONT` (continente → Set de alpha2). `PAISES_POR_A2` (alpha2 → {nombre, num, cont}). Casos especiales: RU/CY → EU; AM/GE/AZ/TR/KZ → AS; EG → AF. **Part B — Tarjetas de estadísticas:** fila de 4 tarjetas (40-44px) debajo de la cabecera índigo: "N países", "N ciudades", "X,X% mundo" (barra de progreso 2px debajo), "+N en AÑO" (cifra en `--color-primary-strong`). Siguen el slider de año. Grid 2×2 en móvil. **Part C — Pills de continente:** fila entre tarjetas y mapa. Pills: Todos + 6 continentes con contador de países visitados en ese continente. Scroll horizontal sin scrollbar, `scroll-snap`. Estado `continenteSel` compartido entre VistaPaises y VistaCiudades (elevado a MyTravel). Click: zoom del mapa al continente (500-520ms, 0ms con `prefers-reduced-motion`), filtra panel de lista. Bounds geográficos por continente en `CONT_BOUNDS` dentro de MapaMundi. Estilo discreto: transparente/`--color-surface`, borde `--color-border`; activo: `--color-primary-tint` / `--color-primary-strong`, NUNCA solid primary. **Part D — Panel resizable:** ancho default 260px, drag handle en borde izquierdo (220-420px), guardado en `localStorage` (key `mtmh_travel_panel_w`), doble clic para reset, flechas de teclado cuando el handle tiene foco. <1100px: panel flotante sobre el mapa (sombra, `--color-surface`, 260px, alineado a la derecha). **Part E — Banderas:** se descartó `country-flag-icons` (>80KB comprimido). Implementado círculo 24px con fondo `--color-primary-tint`, texto `--color-primary-strong`, código alpha2 en 8px bold monospace. Componente `Bandera({ alpha2, size })`. **Part F — Leyenda interna del mapa:** movida al interior del `mapa-wrapper` (posición absolute bottom-left, `--color-surface` card, 8px radius, `--color-border`). Controles de zoom movidos a esquina superior derecha (`mapa-controls--right`). Eliminadas las divs `.mapa-leyenda` externas de VistaPaises/VistaCiudades. **Part G — Sidebar icon-only:** sidebar de 56px por defecto en desktop (key `mtmh_travel_menu_v2`, default false = icon-only). La key antigua `mtmh_travel_menu` se ignora. `SidebarMyTravel` acepta props `iconOnly`/`onExpand`: modo icon-only renderiza panel 56px con expand button, Países/Ciudades icon buttons con badges, tooltips. `AppLayout` acepta `sidebarIconOnly`; añade clase CSS `sidebar-icon-only` → `width: 56px` en ≥768px. Build OK (216 módulos, 649 kB, 0 errores). Commit pusheado a master. |
| P16f | MyTravel: aro de foco solo con teclado y contadores de ciudades coherentes | Diciembre 2026 | **Foco** (`lugares.css`): la casilla «Ciudades» usaba `:focus-within` y además el checkbox recibía el aro global (doble cuadrado); pasa a `:has(:focus-visible)`. `.lugares-page :focus:not(:focus-visible) { outline: none }`, sin aro global duplicado en pills, cabeceras de país, «Contraer todo», menú del FAB, botón «Añadir», chips del mapa y botones de lista vacía; el asa de redimensionar usa `:focus-visible`. **Contadores** (`MyTravel.jsx`): función única `ciudadesContadas` para cabecera, barra y subtítulo; con el control en el año actual no descarta ninguna. **Causa de la discrepancia:** no era la ubicación, sino el filtro por año de la barra: una ciudad con fecha posterior al año actual (los campos de fecha lo permiten) se contaba en la cabecera y no en la barra. El subtítulo añade «N sin ubicación» y «N con fecha futura» (nombres en el `title`). El filtrado de mapa y lista no cambia, así que las ciudades con fecha futura cuentan pero no se listan. Solo `web/`; no requiere desplegar el Worker. |
| P17 | Envío de correo con Cloudflare Email Sending (sustituye a SendGrid) | Diciembre 2026 | **Motivo:** la prueba gratuita de SendGrid terminó el 10/10/2026. **Worker:** función única `enviarCorreo` sobre el binding `EMAIL` (`[[send_email]]`), usada en la recuperación de contraseña y en la confirmación del webhook de email; variable `MAIL_FROM = noreply@myafiappdomain.com`; en logs solo el resultado y `e.code`. **Limitación:** en Workers Free solo se envía a direcciones de destino verificadas, así que la confirmación a otros remitentes falla con `E_RECIPIENT_PLAN_RESTRICTED`, y `usuarios.email` debe ser una dirección verificada. No necesita secretos nuevos; `SENDGRID_API_KEY` puede borrarse del panel. |
| H1 (análisis) | Migración de Hábitos a Supabase y panel de análisis: análisis y diseño | Diciembre 2026 | Solo documentación: ver [`docs/HABITOS_MIGRACION.md`](docs/HABITOS_MIGRACION.md). Inventario de Room, esquema propuesto (migración 013), API, estrategia Android recomendada (Room local + cola de envío), plan de datos, panel de la PWA y fases H2–H4. Sin cambios de código, SQL ni datos. |
| A1 | Android: corrección de las alertas de hábitos | Diciembre 2026 | Solo `HabitoAlertaEvaluador` y sus pruebas. **Pausados:** se seguía avisando; ahora no. **Días no aplicables:** un hábito diario avisaba en días que no le tocan y los días restantes del periodo los contaban; ahora no. **Cuantitativos semanales/mensuales:** se comparaban días cumplidos con una cantidad (avisaba casi a diario); ahora se suma la cantidad del periodo (el registro de id más alto de cada día) y, como no hay máximo por día, el último día posible es el último día aplicable del periodo. Frecuencia (15 min), textos, regla del «último día posible» y esquema Room (33) sin cambios. 11 pruebas unitarias en verde. |
| P16e-bis | MyTravel: página única de países y ciudades, y zoom al país | Diciembre 2026 | **Zoom a país** (`MapaMundi.jsx`): pinchar un país en el mapa o el botón de encuadre de su cabecera en la lista lo lleva a pantalla; usa el polígono principal y los cercanos (Alaska queda fuera); los países que no están en el atlas 110m se encuadran por sus ciudades. Repetir el clic, la «×» sobre el mapa o restablecer zoom vuelven atrás. **Página única** (`MyTravel.jsx`): desaparecen las vistas Países y Ciudades; `/travel/ciudades` redirige a `/travel`. Lista agrupada por país (los países sin ciudades muestran sus botones de editar y borrar). Casilla «Ciudades» sobre el mapa (`localStorage` `mtmh_travel_ver_ciudades`, activada por defecto): al desmarcarla se ocultan puntos y tarjetas. Sin menú lateral en escritorio; en móvil el cajón conserva tema, contraseña y salir. La lista de países ahora respeta el control de año. Solo `web/`; no requiere desplegar el Worker. |
| P16e | MyTravel: contorno del continente en el mapa, pill «Todos» activa y lista de ciudades compacta | Diciembre 2026 | **Contorno** (nuevo `components/mapa/contornoContinente.js`, `MapaMundi.jsx`, `lugares.css`): unión con `topojson.merge` calculada con `useMemo` solo al cambiar de continente; capa `g.mapa-contorno` sobre los países y bajo los puntos, 2px `--color-primary`, `non-scaling-stroke`, `pointer-events: none`, `aria-hidden`, fundido 180ms. Los países no visitados de otros continentes se atenúan. Los ids ISO numéricos de `world-atlas` se cruzan con `paises.js` mediante `PAISES_POR_NUM`; territorios sin entrada asignados a mano (Groenlandia, Puerto Rico, Malvinas, Nueva Caledonia, Kosovo, N. de Chipre, Somalilandia). **Ultramar:** cada polígono se filtra antes de unir: solo entra si su centroide cae en la región del continente (quedan fuera la Guayana Francesa y Hawái). **Transcontinentales** según `paises.js`: Rusia entera en Europa, Turquía y Kazajistán en Asia, Egipto entero (con el Sinaí) en África. **Pill «Todos»** activa cuando no hay continente. **Lista compacta** (`MyTravel.jsx`, `lugares.css`): tarjeta de una fila sin año ni etiquetas que sean un año (el resto de etiquetas se conserva); fecha en el `title`; cabeceras de país más bajas; botones de 32px. Tarjeta de 63px → 46px. Solo `web/`; no requiere desplegar el Worker. |
| P16d | MyTravel: continente seleccionado visible y países plegables en la lista de Ciudades | Diciembre 2026 | **Pills de continente** (`ContinentePills` en `MyTravel.jsx`, `lugares.css`): la activa lleva borde de 2px (1px + inset) `--color-primary`, fondo `color-mix` 14% y texto semibold `--color-primary-strong`, con el ancho semibold reservado para no mover las demás; las otras se atenúan (opacidad 0.72) y recuperan opacidad en hover/foco; texto base de las pills pasa a `--color-text` para mantener contraste al atenuar. Sin selección ninguna se resalta. Pulsar la activa la quita. **Países plegables** (`ListaCiudades`): cabecera `<button>` con `aria-expanded`/`aria-controls`, chevron y contador de ciudades visibles; control «Contraer todo»/«Expandir todo» (afecta a los países visibles). Persistencia en `localStorage`, clave `mtmh_travel_paises_colapsados` (códigos de país). Al buscar, los grupos con coincidencias se muestran expandidos de forma temporal: lo que se pliegue durante la búsqueda no se guarda y al borrar el texto vuelve el estado anterior. La vista Países es una lista plana y no cambia. En móvil (≤767px) el panel lateral sigue oculto, como antes. Solo `web/`; no requiere desplegar el Worker. |
| P16c | 4 correcciones MyTravel: edición 405→PATCH, FAB sin solapamiento, última tarjeta visible, textos pill/panel/asterisco | Diciembre 2026 | **C1 — 405 en edición.** Causa raíz: `handlePutLugar` en el Worker enviaba `PUT` a Supabase PostgREST con filtros de query (`lugares?id=eq.{id}&usuario_id=eq.{usuarioId}`); PostgREST no soporta PUT con query params para actualizar filas (solo PATCH). Supabase devolvía 405 que el Worker re-enviaba al cliente. Fix: `supabaseRequest(env, 'PATCH', ...)` en `handlePutLugar`. Añadido helper `methodNotAllowed(allow)` y routing correcto para PATCH. `traducirError(e)` exportado en `api/lugares.js` mapea status HTTP a mensajes en español; usado en LugarCiudadForm y LugarPaisForm. Acción "Corregir" en ListaCiudades: abre formulario con `modoCorregir=true`, query pre-rellena con nombre del lugar, búsqueda lanzada automáticamente, permite guardar sin seleccionar lugar nuevo (aviso primero, segundo tap guarda con coordenadas originales). **C2 — FAB sin solapamiento.** Causa raíz: `.travel-fab` tenía `position: fixed; bottom: 1.5rem; right: 1.5rem; z-index: 51` propio, sacándolo del flujo flex de `.travel-fab-container`. Resultado: botón y menú se posicionaban de forma independiente. Fix: eliminado `position: fixed`, `bottom`, `right`, `z-index` de `.travel-fab`; el contenedor `.travel-fab-container` es el único elemento fixed. **C3 — Última tarjeta visible.** `padding-bottom: 88px` en `.travel-panel-cuerpo` y `.lugares-lista-contenedor`. Móvil con rail: `padding-bottom: calc(88px + 56px)`. **C4 — Textos.** Pill cabecera: `{pillBase}{sinAnio > 0 && <span clase muted> · X sin fecha</span>}` (sin doble espacio, render inline). Panel ciudades: `Ciudades · N` / `Ciudades · X de N` + subtítulo muted con `nOcultas posteriores a AÑO · N sin fecha`. Panel países: `Países visitados · N`. Asterisco: `tabIndex={0}`, `aria-label`, `title`, `cursor: help`. CSS: `.travel-panel-titulo-wrap { flex: 1; flex-direction: column }`, `.travel-panel-subtitulo` muted 0.6875rem. Worker versión `f5c4bc59`, 100% tráfico. Build OK. Commit pusheado a master. |
| P16b | 7 ajustes MyTravel: hamburguesa única, stats uniformes, control año coherente, búsqueda sin resultados con CTA, totales correctos, banderas reales, menú FAB accesible | Diciembre 2026 | **A1 — Hamburguesa única.** El botón hamburgesa de la cabecera recibe siempre la clase `lugares-header-back--desktop-hidden` → solo visible en móvil (≤767px), donde actúa como drawer. En desktop el único control es el botón expand del sidebar icon-only. `onClick` simplificado: llama solo `setSidebarOpen(true)`. **A2 — Fila de stats uniforme.** Todas las tarjetas tienen `justify-content: center`. La tarjeta `.travel-stat-card--mundo` pierde `flex-direction: column` y el override de tamaño de fuente → queda igual que las demás (cifra + etiqueta en línea, mismo alto 40-44px, barra 2px absolute al borde inferior). **A3 — Control de año coherente.** `VistaPaises` unificado con `VistaCiudades`: `const aniosUnicos = new Set(anios); const sliderDisabled = aniosUnicos.size <= 1` (antes usaba `anios.length === 0`). `headerPlayDisabled` del componente raíz también unificado: `aniosTodosSet.size <= 1` para la vista países. Texto de hint `mapa-timeline-hint` añadido a VistaPaises (ya existía en VistaCiudades). **A4 — Búsqueda sin resultados.** Callbacks `onAnadirCiudad(queryText)` y `onAnadirPais(alpha2, nombre)` propagados desde `MyTravel` → `vistaProps` → vistas → listas. `ListaPaises`: si hay búsqueda y sin resultados → si coincide con un país de `paises.js` y no está guardado → "Marcar «Nombre» como visitado" → `LugarPaisForm` con `form.paisInicial`; si no → "Añadir ciudad «texto»" → `LugarCiudadForm` con `form.queryInicial`. `ListaCiudades`: "Añadir «texto»" → `LugarCiudadForm` con `form.queryInicial` y búsqueda lanzada (`useEffect` sobre `queryInicial`). `LugarPaisForm` pre-selecciona `form.paisInicial`. `.lugares-lista-vacia` → flex column; `.lugares-lista-vacia-btn` con estilo `primary-tint`. **A5 — Totales coherentes.** `TOTAL_PAISES` movido a después del array `PAISES`: `export const TOTAL_PAISES = PAISES.length` → 197. Comentario actualizado: "197 entradas: 195 reconocidos habitualmente + EH + TW". Tooltip mundo explica los 197 países. Aserción DEV: si la suma de conjuntos por continente ≠ TOTAL_PAISES → `console.warn`. **A6 — Banderas reales.** Medición real: `import * as FlagIcons from 'country-flag-icons/react/3x2'` con uso dinámico (sin tree-shaking) = +53.35 kB gzip (todos 267 banderas) < umbral 80 kB → implementado. `Bandera` renderiza el SVG 3:2 escalado a `width: size*1.5, height: size` dentro de un `<span>` con `overflow: hidden; border-radius: 50%` → recorte circular. Fallback al círculo de texto para alpha2 no reconocidos. Build: 887 kB / 251 kB gzip. **A7 — Menú FAB accesible.** `flex-direction: column` en `.travel-fab-container` (antes `column-reverse`): menú como primer hijo (arriba), botón como último hijo (abajo). `gap: 0.75rem`. Orden de opciones: opción principal (la vista actual) cerca del botón — VistaCiudades: país arriba, ciudad abajo; VistaPaises: ciudad arriba, país abajo. `role="menu"`, `role="menuitem"`, `tabIndex={-1}`, `aria-haspopup="menu"`, `aria-expanded`. `fabBtnRef` + `fabMenuRef`. `useEffect`: al abrir el menú, foco al último item. `handleFabMenuKeyDown`: Esc cierra y devuelve foco al FAB; ArrowUp/ArrowDown navegan entre items. Cierre con clic exterior (overlay invisible). `.travel-fab-menu-item` min-height 44px, `border-radius: 12px`, `:focus-visible` outline. Build OK (216 módulos, 887 kB, 0 errores). Commit pusheado a master. |
| P15f | Correcciones P15e: pestañas duplicadas en desktop, desbordamiento horizontal, altura 100dvh con leyenda visible, control de año en vista Ciudades | Diciembre 2026 | **A1 — Pestañas duplicadas.** Causa raíz: `travel.css` (cargado después de `lugares.css`) define `.lugares-tabs { display: flex }` con especificidad 0,1,0, misma que `.lugares-tabs--mobile { display: none }` del media query en `lugares.css` → el último en orden gana y nunca se ocultan. Fix: selector compuesto `.lugares-tabs.lugares-tabs--mobile { display: none }` (especificidad 0,2,0) en `lugares.css` supera a `travel.css`. **A2 — Desbordamiento horizontal.** Causa raíz: `app-panel { height: 100vh; overflow-y: auto }` + `lugares-page { height: 100dvh }`. En Windows con scrollbars clásicos (~16px) el navegador renderizaba scrollbar vertical al iniciar el layout, reduciendo el contenido en 16px; la cabecera con `margin: 12px` aparecía con ~18px izquierda y casi nada a la derecha. Fix: `lugares-page` pasa de `height: 100dvh` a `flex: 1; min-height: 0` — se pliega exactamente al espacio libre de `app-panel` sin desbordar. Verificado a 768, 1024, 1440 y 1920px. **A3 — Altura 100dvh, leyenda siempre visible.** Causa raíz: `lugares-contenido` y `travel-mapa-col` carecían de `min-height: 0`; en un flex-column los hijos tienen `min-height: auto` por defecto y no se comprimen, empujando la leyenda fuera del viewport. Fix: `min-height: 0` en ambos. Combinado con A2, la pantalla ocupa exactamente 100dvh sin scroll y la leyenda permanece siempre visible. **A4 — Control de año en Ciudades.** Estado `anioSel` / `playando` / `playRef` elevados al componente raíz `MyTravel` (compartido entre `VistaPaises` y `VistaCiudades`). `VistaCiudades` reescrita: recibe los mismos props de animación, calcula `aniosUnicos` sobre ciudades propias (no todos los lugares), renderiza el mismo bloque de timeline que `VistaPaises`. Slider desactivado si ≤1 año distinto registrado (texto explicativo). `ListaCiudades` acepta `anioSel` y filtra `anio == null || anio <= anioSel`. Panel muestra "N ciudades hasta AÑO · K sin año". Texto bajo buscador "N ciudades ocultas (posteriores a AÑO)". `useEffect` sobre `vista` detiene la reproducción al cambiar de pestaña. `prefers-reduced-motion`: salta directo al año máximo y detiene. Botón play en cabecera activo en ambas vistas (desactivado solo si ≤1 año). Leyenda Ciudades: "Ciudad" (punto) y "Grupo de ciudades" (círculo mini con número). Sin saltos de mapa ni pérdida de zoom. Build OK (640 KB, 0 errores). Commit pusheado a master. |
| P15e | Correcciones P15d: FAB visible, nav sin duplicados, panel abierto por defecto, dot NYC, zoom invariante | Diciembre 2026 | **C1 — FAB.** Añadida clase base `.travel-fab` (mismo estilo que `.t-fab`: fondo `var(--color-primary)`, 52px círculo, sombra índigo, z-index 51). En desktop: ancho automático + borde-radius 999px + label "Añadir/Cerrar". Controles de zoom movidos a esquina superior izquierda del mapa (ya no solapan con el FAB). **C2 — Navegación sin duplicados.** Las tabs Países/Ciudades ya tenían `display:none` en ≥768px (`lugares-tabs--mobile`). Hamburger ahora añade clase `lugares-header-back--desktop-hidden` cuando el sidebar NO está colapsado, y el CSS lo oculta en desktop (`@media ≥768px`). **C3 — Panel abierto.** Clave localStorage cambiada de `mtmh_travel_panel` a `mtmh_travel_panel_v2`; estado inicial `false` (abierto). Toggle del panel: muestra etiqueta vertical "Lista" cuando colapsado (`.travel-panel-toggle-label` con `writing-mode: vertical-rl`), panel colapsado amplía su header. **C4 — Punto Nueva York.** Causa: ciudad guardada antes de P15c (`r.lng → r.lon`) tenía `lng=null`. Función `coordsValidas(lat, lng)` (isFinite + rangos) usada en: (a) filtro de dots en MapaMundi, (b) icono/mensaje en `ListaCiudades` ("Sin ubicación válida en el mapa" + botón "Corregir" que abre el formulario de edición), (c) advertencia en `LugarCiudadForm`. Worker POST+PUT: valida que lat ∈ [-90,90] y lng ∈ [-180,180] antes de guardar (400 si fuera de rango). **C5 — Búsqueda (casos de prueba).** "Paris" → Paris, "París" → Paris (NFD), "London" → London, "Londres" → London (NFD), "Roma" → Rome, "Madrid" → Madrid, "Valencia" → Valencia (España o Venezuela), "Cordoba" → Córdoba Argentina o Córdoba España (dos resultados, el primero por capital/población), "New York" → New York City, "Nueva York" → New York City (NFD). **C6 — Zoom invariante.** (a) `MapaMundi.jsx` reestructurado: `<g class="mapa-g">` solo para países (recibe el transform de d3-zoom); `<g class="mapa-dots-layer">` fuera del grupo de zoom, posición recalculada en cada evento de zoom y en cada cambio de datos vía `renderDots()` que llama `transform.apply([x,y])`. (b) `vector-effect: non-scaling-stroke` en `.mapa-pais` y `.mapa-ciudad`/`.mapa-cluster-bg` → bordes de países y contornos de dots siempre visibles. (c) Dots `r=5` constante en coordenadas de pantalla (tamaño fijo independiente del zoom). (d) Clustering voraz O(n²) en espacio de pantalla (umbral 20px): puntos cercanos agrupan en círculo con contador; click en cluster hace zoom al extent de sus miembros. (e) Etiquetas de ciudad a zoom ≥3 con supresión de solapamiento. (f) Tooltip tamaño fijo, sin clipping. Worker desplegado (versión `56912e9c`). Pages desplegado (`96ec0cc0`). Build OK (216 módulos, 637 KB). |
| P15d | Dos vistas (Países/Ciudades), tipo lugar, mapa plano, paneles plegables | Diciembre 2026 | **Modelo: columna `tipo`.** Migración `012_lugares_tipo.sql` (idempotente, `ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'ciudad'` con CHECK `ciudad\|pais`). Worker POST/PUT aceptan `tipo` opcionalmente (toleran columna ausente con IF para el INSERT/UPDATE). Detección de duplicados 409: mismo `tipo+pais+nombre` normalizado; dos ciudades a <5 km con mismo nombre; segundo `tipo='pais'` para el mismo country. Worker geocodificación: `_normalizar` (NFD strip) para exactMatch, `count=20`, tier `isCapital` (PPLC), ordena exactMatch→isCapital→isPreferred→population desc, filtra PCLI/PCLH (entradas de país, no ciudad). **Dos vistas.** `/travel` → VistaPaises (mapa coloreado por país + slider de año + leyenda + panel lista de países con clicks para foco), `/travel/ciudades` → VistaCiudades (mapa con dots de ciudad + labels + panel lista agrupada por país). `/travel/lista` redirige a `/travel`. `SidebarMyTravel` sustituye "Mapa"+"Lista de lugares" por "Países" (N badge) + "Ciudades" (M badge). **FAB menú.** Reemplaza el FAB único por un menú desplegable con "Añadir ciudad" / "Añadir país" (orden invertido según vista actual). `LugarCiudadForm`: detección local de duplicados en tiempo real (aviso + botón Ir al duplicado + botón Guardar desactivado), Open-Meteo geocoding, FechaSelector "Primera visita". `LugarPaisForm`: selector local `paises.js` sin internet (búsqueda NFD), `getCentroPais` via TopoJSON+d3-geo centroide, misma FechaSelector. **Mapa plano.** Sin esfera (sin `<path d={sphere} />`), sin Antártida (ID 10 excluido), Francia: filtra polígonos con centroide lat<20 && lon<-20 (excluye Guyana Francesa). Proyección NaturalEarth1 con `fitSize([W,H], worldFC)`. **Zoom refinado.** `wheelDelta` 1.5%/tick, ctrl×2, botones ±1.4×/175ms, min 1 max 16, `translateExtent`, teclado +/-/flechas. **Paneles plegables.** `SidebarMyTravel` colapsable en desktop (`mtmh_travel_menu` en localStorage), panel lista colapsable (`mtmh_travel_panel`). `AppLayout` acepta `sidebarCollapsed` → clase `sidebar-collapsed` → CSS `width:0` en ≥768px. **Shared libs.** `worldTopo.js` singleton para TopoJSON (compartido entre MapaMundi y geoCentroid), `geoCentroid.js` con fallback `MICROESTADOS_COORDS` para islas pequeñas. **Ciudades sin coordenadas.** `lng=null` → pill "Sin mapa" en lista; al editar re-buscar recoge `r.lon` correcto. Build OK (216 módulos, 635 KB). Worker y Pages desplegados. **Paso manual pendiente:** aplicar `server/migrations/012_lugares_tipo.sql` en Supabase. |
| P15b | Rail nav + separación MyTask/MyTravel + formulario de lugar refactorizado | Diciembre 2026 | **Rediseño completo de la navegación y la pantalla MyTravel.** (A) Rail de navegación: `Rail.jsx` (componente autocontenido 56px izquierda desktop / 56px barra inferior móvil) con botones Task y Travel. Controles globales (tema, contraseña, logout) en el rail desktop y duplicados en `.sidebar-mobile-global` del sidebar en móvil (ocultos en desktop via CSS). `AppLayout.jsx` acepta prop `rail`; clase `has-rail` en `.app-layout` oculta el hamburger y ajusta el FAB. `tokens.css` añade `--rail-bg` (#312E81 / #161830) y `--rail-icono` para los 3 bloques de tema. `Sidebar.jsx`: elimina controles globales del header, elimina sección "Explorar/Mis lugares", añade label "MyTask". (B) `MyTravel.jsx` (nueva página, absorbe `Lugares.jsx`): rutas `/travel` y `/travel/lista`; `SidebarMyTravel.jsx` con etiquetas multiselect; formulario con autocompletado Nominatim (300ms debounce, min 2 chars, dropdown accesible arrow/Enter/Esc, 5 resultados max), campo `fecha_visita DATE` (input date, hoy por defecto, no futuro), etiquetas con chips sugeridos + texto libre, notas opcionales, botón "Guardar y añadir otro". Sección manual plegada "Introducir país y coordenadas a mano". (C) Worker: nuevo endpoint `GET /api/lugares/buscar?q=...` (proxea a Nominatim con User-Agent, parsea respuesta en `{nombre,region,pais_codigo,pais_nombre,lat,lng,display}`); POST/PUT de lugares aceptan `fecha_visita DATE` y derivan `anio` automáticamente (retrocompat). (D) Migración `010_add_fecha_visita.sql` (nullable, no rompe datos existentes). (E) `App.jsx`: rutas `/travel/*`, redirect `/lugares→/travel`, raíz lee `localStorage.mtmh_app`. (F) CSS: `travel.css` (formulario, tabs, dropdown autocomplete, chips); `rail.css` (rail desktop+móvil via media query). Sin colores inline: 100% variables de tokens.css. Build OK (214 módulos, 624 KB). Worker desplegado (versión `e889e0cd`). Pages desplegado. **Paso manual pendiente:** aplicar `server/migrations/010_add_fecha_visita.sql` en SQL Editor de Supabase. |

## Paletas y modo oscuro (PWA)

- **Cinco paletas** del modo claro: Papel (predeterminada), Salvia, Lavanda, Melocotón y Cielo. Pastel en superficies, barras, gráficas y marcas; el texto, en tinta (o `accText` sobre `accSoft` y papel).
- **Dónde viven:** `web/src/styles/tokens-rediseno.css`. Cada paleta define las variables `--pal-*` bajo `[data-paleta="…"]`; las variables que usa la interfaz (`--rd-*`, `--color-*`, `--mapa-*`, `--icono-*`, `--sec-*`) salen de ellas. La lista de nombres está en `web/src/lib/paletas.js`.
- **Regla: ningún color fijo fuera de `tokens-rediseno.css`** en `web/src/`. La comprueba `web/tests/paletas.test.js`, sin excepciones dentro de `src/` (`index.html` y el manifest quedan fuera).
- **Modo oscuro:** interruptor aparte, con juego propio de colores que no cambia con la paleta. Ya no hay modo automático: sin preferencia guardada, claro.
- La elección se guarda en `localStorage` (`mtmh_paleta`, `mtmh_theme`) y un script de `index.html` la aplica antes del primer pintado. Sin almacenamiento: Papel y claro.

## Módulo MyFood (MF1 y MF2, diciembre 2026)

Sección `/myfood` de la PWA con Resumen, Diario, Alimentos, Análisis e Informes. Solo la ve su dueño.

- **Datos:** siguen en el Worker y la base D1 del proyecto MyFood; no se copian a Supabase. El Worker de la PWA
  (`task-worker/src/myfood.js`) valida el JWT, comprueba que el usuario es `MYFOOD_USUARIO_ID` (vacío = nadie) y
  los pide por el service binding `MYFOOD` (`myfood-web`, entrada `Interno`). Sin direcciones nuevas.
  `Cache-Control: private, no-store`; el service worker no guarda `/api/myfood`.
- `auth/login` y `auth/me` añaden `myfood: true` para el dueño: solo sirve para mostrar la sección.
- Si MyFood no responde (error, 5xx o 60 s), 502 «MyFood no responde» y solo falla esa sección.
- **Cuentas y pantallas:** un solo origen, el proyecto MyFood. `web/scripts/sync-myfood.mjs` copia `calc.js`,
  `vistas.js` y los datos de paridad; `web/tests/myfood.test.js` falla si la copia se queda atrás.
- **Aspecto:** `web/src/styles/myfood.css`, solo con variables de `tokens-rediseno.css`.
- **Informes:** `web/src/components/myfood/Informes.jsx`. La lógica, los límites y la validación están en el
  Worker de MyFood (ver su `FUNCIONALIDAD.md`).
- **Editar alimentos:** lo único que la PWA escribe. `components/myfood/Correcciones.jsx` y
  `/api/myfood/correcciones` (solo el dueño); el Worker de MyFood las guarda hasta que el móvil las aplica.
  En cualquier pestaña solo se avisa, en una línea, de lo pendiente; la lista, con cancelar y deshacer, está en
  Alimentos → «Correcciones recientes».
- **Orden de despliegue:** primero `myfood/worker`, después `task-worker` (el binding necesita la entrada `Interno`),
  por último la PWA (Pages se publica con `git push`).
- La web antigua (`myfood.myafiappdomain.com`) se apagó el 29-12-2026. Sin conexión la PWA no enseña datos de MyFood.
- **Sesión sin comprobar:** si el Worker no puede leer `password_changed_at`, responde 503 `sesion_no_comprobada`
  (cabecera `X-Sesion`). Nadie cierra la sesión: PWA (`AvisoSesion`) y Android (`BandaSesion`) dejan reintentar.
- **Claves del Worker y su rotación:** `docs/CLAVES_WORKER.md`.

### Resumen (MF4)

El Resumen de la PWA es propio (`web/src/lib/myfood/resumen.js`); Diario, Alimentos y Análisis siguen saliendo de
`vistas.js`. Las cuentas son las de `calc.js`. Responde a «cómo voy en este periodo» y nunca lista las comidas de un día.

- Cabe en una pantalla: una línea (periodo, días anotados, hoy en curso y selector), cuatro cifras (calorías,
  balance, días cumplidos, peso), gráfica con macros, y «Lo que más aporta» con «En qué te desvías». La gráfica se
  queda con el alto que sobra; con 820 px o menos de alto, tres alimentos en vez de cinco; con menos de 700, scroll.
- Se compara con el periodo anterior solo si los dos tienen 3 días terminados y anotados o más.
- En 3 meses las barras son semanas de lunes a domingo, recortadas al periodo: el mismo cálculo (`limites` de
  `calc.js`) que usan Análisis, la web antigua y la app.
- «Lo que más aporta» incluye hoy, como Alimentos; el resto de cifras no, como Análisis.
- Tests: `web/tests/myfood-resumen.test.js` y `web/tests/myfood-alto.test.js` (falla si hay scroll a 1887x906 o
  1280x720; arranca la app con datos inventados en Edge o Chrome sin ventana, y se salta si no hay ninguno).

### Informes: periodo y pocos datos

- El único selector de periodo de Informes está en «Nuevo informe» (semana, mes, 3 meses, año, personalizado); la
  cabecera del periodo se ha quitado de esa pestaña. Lógica en `web/src/lib/myfood/periodoInforme.js`, con tests en
  `web/tests/myfood-informes.test.js`.
- Sin mínimo de días: el servidor (Worker de MyFood) decide qué se envía y qué se admite según los días que haya.
- En el móvil, las gráficas con muchas barras escalonan o alternan las etiquetas.

### Periodo, alimentos por nutriente y Análisis (MF6 a MF9)

- Selector Semana, Mes, 3 meses y Año compartido por todas las pestañas, también Informes; las fechas, siempre a la vista.
  El Diario solo ofrece Semana y Mes.
- Alimentos: botones por nutriente, alimentos sin el dato y cuándo se tomó cada uno. Resumen, «Lo que más aporta», igual.
- Análisis (app 1.27): en una pantalla, pirámide AESAN a la izquierda y seis filas a la derecha; el detalle se abre
  encima (`Escape` o «Cerrar»). Cada nivel de la pirámide va de un color (verde, ámbar o rojo, en cualquier paleta) con
  la cifra del periodo y lo recomendado. Sale de `balance` en `calc.js` (copiado de MyFood);
  «En qué te desvías» del Resumen usa las mismas cuentas. El límite de azúcares añadidos sale del objetivo de calorías.
  Los añadidos los decide la app (app 1.26) con los ingredientes y llegan en el envío como clase y parte; cada fila
  dice «X de Y» y «Dentro», «Te pasas N g», «Faltan N g», «Cumplido» o «Faltan datos».
- Los datos anteriores a la app 1.18 no traen grupo ni omega 3: se ven como «sin clasificar» hasta el siguiente envío.

### Desglose de macros e informes concisos (MF11 y MF12)

- En Alimentos, al elegir proteínas, hidratos o grasas sale la barra «De dónde vienen» con los mismos textos que la app.
- Informes: la respuesta `v: 2` del servidor lleva titular, explicación, hallazgos y `tarjeta` de cambios con antes y
  después (`Respuesta` en `components/myfood/Informes.jsx`). Los informes antiguos se pintan como antes. Un fallo ofrece
  «Reintentar».

### Balance de calorías (MF13, app 1.20)

- El Resumen enseña la diferencia en una cifra y, al pulsarla, se abre encima la comparación «Sin ejercicio / Con
  ejercicio» (comido, ejercicio, neto, objetivo, diferencia y media al día) y una gráfica día a día: barra comido,
  punto neto, línea objetivo (`balanceKcal` en `calc.js`, copiado de MyFood; la app 1.24 hace las mismas cuentas).
  Solo días terminados, anotados y con objetivo. El objetivo va sin lo que el ejercicio suba el tope; un día sin
  dato de ejercicio cuenta como 0 y se dice cuántos lo tienen. En rojo, solo lo que pasa el objetivo en más del 5 %.
- El envío puede traer `ejercicio: [[fecha, kcal, sumado]]`; lo sumado sube el objetivo de calorías de ese día.
- El objetivo de calorías es un tope: un día cumple hasta un 5 % por encima (`cumplido` en `calc.js`); quedar por
  debajo siempre cumple. Las gráficas solo distinguen cumplido y «Por encima» (rojo).
- Macros del Resumen en «% | g» (de entrada %, se recuerda en `mf-macros`): parte de las calorías de cada macro frente
  al reparto de los objetivos en gramos (`macrosEnPorcentaje`); en rojo si supera el suyo en más de un 10 %. La
  comparación de proteínas con el periodo anterior sale en la vista g.

## MyMoments (B3, diciembre 2026)

La web de OurMoments traída a la PWA, solo para ordenador (`soloEscritorio`). El servidor y las fotos siguen en
OurMoments; no se ha tocado nada en `ourmoments-r2` (su API ya admite cualquier origen).

- Código en `web/src/moments/` (pantallas, componentes y utilidades de la web) y `web/src/pages/MyMoments.jsx`
  (cabecera, pestañas y rutas bajo `/moments`). Un arreglo en la web de origen no llega solo: hay que traerlo.
- Acceso con usuario y contraseña de OurMoments dentro del módulo. Se guarda el token (`mtmh_moments`), no la
  contraseña; un 401 lo borra y vuelve a pedirlo sin afectar a la PWA; cerrar sesión en la PWA también lo borra.
- `VITE_OURMOMENTS_URL` cambia el servidor en pruebas (por defecto, el de producción).
- Estilos: `moments/base.css` (los de la web, colgados de `.mm-raiz` y con tokens) y `moments/moments.css`
  (ajustes de escritorio). Ambos en `estilos.js`.
- Dependencias nuevas, las del mapa de la web: `leaflet` 1.9.4 y `leaflet.markercluster` 1.5.3.
- El service worker no guarda fotos ni respuestas de OurMoments. Cuadrículas con miniaturas y `loading="lazy"`.
- Inicio: «Tal día como hoy» con hasta 5 miniaturas; sin sesión, «Entrar».
- Fuera: notificaciones push (siguen en la web y la app de OurMoments). El pase de destacadas se abre con su botón.

### Funciones de la web traídas

Entrar y salir · elegir y cambiar de colección · Biblioteca (años, fechas, cargar más, tal día como hoy, pase) ·
Álbumes por año y detalle · Sitios por país y detalle · Personas (lista, confirmar o descartar grupos, fotos de cada
una, selección, descargar y compartir, portada, sin catalogar, sin identificar, asignar y crear) · Recuerdos · Mapa ·
Búsqueda · Visor (anterior y siguiente, teclado, pase automático, pantalla completa, destacar, personas, descargar,
compartir, vídeo) · Pase de destacadas.

## Inicio (B5, diciembre 2026)

Tres columnas y tres filas iguales (MyTasks ocupa las tres de la primera columna), carrusel de fotos al azar de MyMoments (todas las colecciones, `/library/random`), mapa y próximo viaje de MyTravels; una visita guardada con día 1 se muestra como «mes y año».
