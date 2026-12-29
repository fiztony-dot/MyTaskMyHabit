# Claves del Worker `mytaskmyhabit-worker`

Estado comprobado el 29-12-2026. Aquí no hay ningún valor secreto.

## Qué pasaba

- Hay un secreto cuyo **nombre** empieza por `2gtT`, de 88 caracteres en base64: el formato del «Legacy JWT Secret» de
  Supabase. Es casi seguro el valor pegado donde iba `SUPABASE_JWT_SECRET`. No está en el repositorio ni en su historial.
- Faltan `SUPABASE_JWT_SECRET`, `VAPID_PRIVATE_KEY_JWK` y `VAPID_SUBJECT`, y `VAPID_PUBLIC_KEY` estaba vacía.
- Por eso no funcionan el tiempo real (`/auth/realtime-token` responde 500) ni las notificaciones push. La app
  Android no depende de ninguno de los dos.

## A. Recuperar el tiempo real (5 minutos, sin cortar nada)

1. Abre `https://supabase.com/dashboard/project/clpowitmhoibiuszetpg/settings/jwt`, pestaña **Legacy JWT Secret**,
   muestra el valor y cópialo. Comprueba que empieza por `2gtT`. Si no empieza así, el secreto mal puesto es otra cosa:
   sigue igual, pero no lo borres en el paso 4.
2. En PowerShell, y pega el valor cuando lo pida (no se ve al escribir):

   ```powershell
   cd C:\Users\Usuario\Projects\MyTaskMyHabit\task-worker; npx wrangler secret put SUPABASE_JWT_SECRET
   ```

3. Abre la PWA en dos ventanas, en Tareas. El punto de la cabecera debe estar en verde y una tarea creada en una
   aparece en la otra sin recargar.
4. Solo si el paso 3 funciona: en Cloudflare → Workers & Pages → `mytaskmyhabit-worker` → Settings → Variables and
   Secrets, borra la fila cuyo nombre empieza por `2gtT`.

## B. Activar las notificaciones

1. Crea las claves, guarda la privada como secreto y despliega (no enseña ni pide nada):

   ```powershell
   cd C:\Users\Usuario\Projects\MyTaskMyHabit\task-worker; node scripts/generate-vapid-keys.mjs
   ```

2. Guarda la clave pública, que no es secreta:

   ```powershell
   cd C:\Users\Usuario\Projects\MyTaskMyHabit; git add task-worker/wrangler.toml; git commit -m "Clave pública VAPID"
   ```

3. En la PWA, Tareas → menú lateral → **Activar notificaciones** → **Enviar notificación de prueba**.

## C. Cambiar la clave que ha estado a la vista (opcional)

El valor se ha podido leer en el panel de Cloudflare y en la salida de `wrangler secret list`, es decir, por quien
entre en tu cuenta. Con él se puede fabricar un acceso total a la base. Si alguien más ha podido verlo, haz esto.
El orden evita cortes; no saltes pasos. Los nombres de los botones de Supabase son los de su documentación y no los
he podido ver en tu panel.

1. Haz primero el apartado A y publica la PWA y el Worker actuales (`git push` y `npx wrangler deploy`).
2. Supabase → `settings/api-keys`: crea una clave **publishable** y una **secret**. Las antiguas siguen valiendo.
3. Worker: pega la clave `sb_secret_…`.

   ```powershell
   cd C:\Users\Usuario\Projects\MyTaskMyHabit\task-worker; npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   ```

   Prueba: entra en la PWA, crea una tarea, sube un adjunto y ábrelo. Si falla, vuelve a poner la `service_role`.
4. Cloudflare Pages → proyecto de la PWA → Settings → Variables: cambia `VITE_SUPABASE_ANON_KEY` por la clave
   `sb_publishable_…` y repite el último despliegue. Cambia la misma línea en `web/.env`. Prueba el tiempo real (A.3).
5. Supabase → `settings/jwt`: **Migrate JWT secret**. Nada cambia todavía.
6. Crea tu propia clave para los tokens de tiempo real e impórtala. El script te guía y no la muestra. Si Supabase ya
   tiene una clave «standby» creada por la migración, quítala antes de importar la tuya.

   ```powershell
   cd C:\Users\Usuario\Projects\MyTaskMyHabit\task-worker; node scripts/nueva-clave-realtime.mjs
   ```

7. Prueba el tiempo real (A.3). Este punto, con las claves nuevas, no lo confirma la documentación de Supabase: si
   falla, borra el secreto `SUPABASE_SIGNING_JWK` y el Worker vuelve a firmar con el antiguo.
8. Espera al menos 1 hora y 15 minutos. Supabase → `settings/api-keys`: desactiva las claves `anon` y `service_role`
   (se pueden reactivar). Prueba otra vez tareas, adjuntos y tiempo real.
9. Supabase → `settings/jwt` → «Previously used»: **Revoke** la clave heredada.
10. Borra del Worker `SUPABASE_JWT_SECRET`, que ya no se usa.

## Qué deja de funcionar al cambiar cada clave en su origen

| Clave | Si se cambia o revoca sin preparar lo demás |
|---|---|
| Legacy JWT Secret de Supabase | Caen `anon` (tiempo real de la PWA) y `service_role` (todo lo que hace el Worker: entrar, tareas, hábitos, ejercicio, viajes, adjuntos; y con ello la app Android) y los tokens de tiempo real. |
| Claves VAPID | Las suscripciones a notificaciones dejan de valer y hay que volver a activarlas. Hoy no hay ninguna que funcione. |

`JWT_SECRET` (tus sesiones) y `WEBHOOK_SECRET` (correo a tarea) no tienen que ver con este problema.
`SENDGRID_API_KEY` no la usa el código; la dejo como está.
