# CLAUDE.md - Law Analytics Front-end Guide

## Commands

- `npm run start` - Start development server
- `npm run build` - Build for production
- `npm run build-stage` - Build for staging using .env.qa
- `npm run test` - Run tests
- `npm run lint` - Run ESLint to check for issues
- `npm run format` - Format code with Prettier

## Deploy a producción

`./deploy-local.sh` (desde el 16/12/2026). Compila **en esta máquina** y sube el resultado; el servidor solo hace el
cambio atómico de `build/`. Publica siempre `origin/main`, desde cualquier rama, en una copia aparte
(`~/.cache/la-front-build`), con el `.env` del servidor.

- **No compilar en el hub**: el build ya no entra en su memoria (murió dos veces el 16/12/2026) y arriesga tirar el box,
  que sirve la autenticación de todo el ecosistema. `./deploy.sh` en el servidor se niega salvo `--build-en-servidor`.
- **Sin cortes para quien navega**: no hay página de mantenimiento y los archivos de la versión anterior
  (`build/assets`) se conservan 14 días, así quien tiene la app abierta sigue cargando sus pantallas.
- Desde una rama que todavía no tiene el script: `git fetch origin && git show origin/main:deploy-local.sh > /tmp/dl.sh && bash /tmp/dl.sh`.

## Code Style Guidelines

- **TypeScript**: Use strict typing and interfaces
- **Imports**: Order imports logically, avoid deep MUI imports (`@mui/*/*/*`)
- **Formatting**:
  - Use tabs for indentation
  - 140 characters print width
  - Double quotes, not single quotes
  - Trailing commas
- **Naming**: Use camelCase for variables/functions, PascalCase for components/classes
- **Error Handling**: Use try/catch for API calls and async operations
- **Components**: Follow React functional component patterns with hooks
- **State Management**: Use Redux for global state, React context for theme/auth
- **Styling**: Use MUI theming system and styled components
- **Icons**: Use iconsax

## Consejos para el proyecto

1. Sigue las convenciones de TypeScript para nombramiento y estructura
2. Usa variables prefijadas con `_` cuando tengas variables obligatorias que no se usan
3. Al trabajar con componentes React, asegúrate de utilizar todos los props o desestructurarlos con `...rest`

Use VS Code with auto-formatting on save for consistent code style.

---

## Vista `/funciones` (aterrizaje del tráfico pago)

Existe desde el 19/09/2026. Los anuncios de Meta ya **no** van a `/register`: van a
`/funciones?source=meta_ads` y desde ahí al registro. Motivo: sobre 188 visitas a `/register` en
una semana nadie escribió un carácter en el formulario.

| Archivo | Qué es |
|---|---|
| `src/pages/funciones.tsx` | Página; arma los bloques y maneja los CTA |
| `src/sections/funciones/funcionesData.ts` | Las funciones: copy, captura, puntos, datos |
| `src/sections/funciones/FuncionesHero.tsx` | Encabezado |
| `src/sections/funciones/FuncionBloque.tsx` | Bloque en zig-zag, reutilizable |
| `src/sections/funciones/CierreFunciones.tsx` | Cierre y barra fija de móvil |

### Nada de capturas de la app en marketing

La vista usaba capturas reales y mostraban **carátulas con nombre y apellido de las partes** y la
agenda personal del dueño de la cuenta, publicadas en una página con tráfico pago. Se sacaron el
19/09/2026. En su lugar hay **maquetas dibujadas** en `src/sections/funciones/mocks/`:

- `MockPantallas.tsx` — un marco reutilizable (`MockVentana`) y una maqueta por función,
  registradas en `MOCKS` por el `id` de la función.
- `datosFicticios.ts` — todo el contenido. **Nada de acá sale de la base**: carátulas, nombres,
  montos y teléfonos son inventados.

Ventajas frente a la captura: acompañan el tema claro y oscuro, se animan con framer-motion,
pesan una fracción y se editan cambiando una línea.

Para **agregar una función**: una entrada en `funcionesData.ts`. Si además querés maqueta, sumá el
componente a `MOCKS` con el mismo `id`; sin maqueta, el bloque muestra su lista `datos`. Si alguna
vez hace falta una captura real, hay que revisar que no tenga datos de terceros.

Reglas de la vista, para no romperlas al editar:

- El copy visible dice **Law||Analytics**, igual que el resto del landing. En `alt` y en el título
  para buscadores va "Law Analytics" (un lector de pantalla leería las barras).
- Los CTA propagan `source` y `feature` por query string hasta `/register`: si se tocan, se rompe
  la atribución de las campañas.
- Cada clic al registro emite `cta_click_funciones` con `cta_location`. **Todo evento nuevo
  necesita su etiqueta en GTM o no llega a GA4** (setup B); documentarlo en
  `la-ads/docs/tracking-map.md`.
- Los botones llevan `textTransform: "none"`: el tema global capitaliza cada palabra.

Detalle completo del diseño y la medición: `la-ads/docs/bitacora-2026-09-19.md`.

## Flujo de credenciales judiciales (SCBA / PJN)

UX de la card de cred + sincronización + manejo de errores. SCBA y PJN comparten patrón, con algunas particularidades por jurisdicción.

### Componentes principales

| Archivo | Rol |
|---|---|
| `sections/apps/folders/step-components/ScbaAccountConnect.tsx` | Card SCBA + form + estado sync. Usado en `TabPjnIntegration` y como step de wizard. |
| `sections/apps/folders/step-components/PjnAccountConnect.tsx` | Gemelo para PJN. Mismo patrón. |
| `sections/apps/profiles/account/TabPjnIntegration.tsx` | Tab "Integraciones" del perfil (`/apps/profiles/account/pjn?view=scba`). Hostea las dos cards + pill de estado. |
| `utils/scbaBindingState.ts` | Fuente única de verdad SCBA (gemelo de `pjnBindingState`): estado de carpeta (`unlinked / list_removed / cred_error / ok`, labels y copy "Integraciones → SCBA", `SCBA_PROFILE_PATH`) y de credencial (`getScbaStatusReason`, `isScbaConnected`, `isScbaCredentialBroken`, `isScbaRetryDeferred`, `scbaStatusNotice`). No recalcular estos predicados en las vistas. |
| `pages/apps/folders/folders.tsx` | Listado de folders. Renderiza el badge "Vinculado a SCBA/PJN" por folder. |
| `pages/apps/folders/details/details.tsx` | Detalle de un folder. Renderiza la "binding pill" (Vinculado / Sincronización pausada). |
| `hooks/useScbaCredentialError.ts` | Hook con cache singleton. 1 fetch para N folders. Reactivo al slice `scbaSync`. |
| `components/GlobalSyncErrorListener.tsx` | Mounted en `App.tsx`. Dispara snackbar global de error desde cualquier ruta. |

### Estados de la cred (UI)

Tres estados visibles, basados en `credentialsStatus.syncStatus`:

| Estado | Pill (TabPjnIntegration) | Card | Folders en listado | Pill detalle |
|---|---|---|---|---|
| `completed` / `pending` (OK) | "Conectado" verde | "Cuenta conectada" verde | TickCircle azul | "Vinculado con SCBA" verde |
| `error` (cred rechazada) | "Requiere atención" amber | "Error de sincronización" rojo + form re-link | Warning2 amber + tooltip | "SCBA — Sincronización pausada" amber |
| sin cred | "No conectado" gris | Form de conexión | (sin badge) | "Vincular con Poder Judicial" |

El callback `onConnectionStatusChange` pasa el enum `"connected" | "error" | "disconnected"` (NO un boolean).

### Form re-link inline (cred en error)

Cuando `syncStatus === 'error'` la card muestra botón **"Actualizar contraseña"** que abre un form inline (CUIL + password + Cancelar/Guardar). NO obliga al user a desvincular + re-vincular (2 pasos confusos).

- El CUIL viene **pre-populado y bloqueado** desde `credentialsStatus.username` (SCBA) o `.cuil` (PJN). Si el user lo edita, el endpoint `saveCredentials` actualizaría con el valor nuevo y dejaría la cred con CUIL incorrecto.
- Si el backend NO devuelve el username/cuil (cred legacy o server sin el fix nuevo), el campo cae a editable como fallback.
- El submit reutiliza el `handleSubmit` existente: POST `/api/scba-credentials` actualiza la cred existente (`saveCredentials` controller), no crea duplicado.

### Snackbar global de error

`GlobalSyncErrorListener` (montado en `App.tsx` dentro de `<Notistack>`) escucha `scbaSync.hasError` y `pjnSync.hasError` desde cualquier ruta. Sin esto, el snackbar viviría solo en `Scba/PjnAccountConnect` (mounted-scoped) y el user en otra vista nunca se enteraría del error en vivo.

Importante: los handlers locales en `Scba/PjnAccountConnect` siguen haciendo `loadCredentialsStatus + stopPolling` cuando llega el WS de error (para que la card transita visualmente al estado de error), pero ya NO disparan `enqueueSnackbar` (lo hace el global). Si los locales también disparaban, salían 2 snackbars.

El listener llama a `invalidateScbaCredentialErrorCache()` para que el hook re-fetche y propague el cambio a todos los chips/pills de folders SCBA en uso.

### Indicador visual en folders con cred en error

Cuando la cred del user está en error, **todos** los folders SCBA del user muestran un indicador amber en lugar del check azul:
- **Listado** (`folders.tsx`): `Warning2` amber + tooltip `SCBA_BINDING_COPY.cred_error` ("…Actualizá tu contraseña desde Integraciones → SCBA…"), clickeable a `SCBA_PROFILE_PATH`.
- **Badge BA** (`FoldersSyncBadges`): estado `attention` ámbar "BA · Requiere atención — El portal rechazó tus credenciales".
- **Detalle** (`details.tsx`): binding pill amber "SCBA — Sincronización pausada".

El hub manda `statusReason` (`credential_invalid | sync_error | user_inactive | unlinked | rejection_pending | session_conflict | portal_unstable | syncing | ok | never_synced`) y `rejectionProgress {count, required}`; la card traduce con `scbaStatusNotice`. Con `syncStatus='pending'` + `rejection_pending | session_conflict | portal_unstable` (`isScbaRetryDeferred`) NO mostrar "Sincronizando" ni arrancar el polling: el worker difirió el reintento.

El hook `useScbaCredentialError` hace un **único fetch global** (cache singleton con TTL 30s + queue de Promise en-flight) para que N cards/pills no spammeen el backend. Reactivo al slice `scbaSync` — cuando llega un WS de error, el listener global invalida el cache → el hook revalida → todos los suscriptores re-renderizan con el indicador correcto.

### Bypass del modal de desvinculación

Si `folders.total === 0` (cred fallida desde el principio, nunca sincronizó nada), `handleUnlinkClick` desvincula **directo** sin mostrar el modal "Conservar / Eliminar carpetas" — no hay carpetas que preguntar qué hacer con ellas. El backend acompaña el mensaje contextual: "Cuenta desvinculada." (sin el sufijo "carpetas eliminadas/conservadas").

### Loading bar guard

El bloque "Sincronizando causas..." en la card chequea **primero** `credentialsStatus.syncStatus`. Si está en estado terminal (`completed` o `error`), NO renderiza la card de loading aunque `isSyncing` (local) o `pjnSync.isActive` (slice) quedaron stuck en true. El state de DB es la fuente de verdad — evita el caso de loading bar perpetuo cuando el WS de `phase=completed` no llega al componente.

### Polling de estado

`scbaCredentialsService.pollSyncStatus(intervalMs, onProgress, onComplete, onError)`:

- Detiene al ver `syncStatus === 'completed'` (llama `onComplete`).
- Detiene al ver `syncStatus === 'error'` (llama `onError` con `lastError.message` real).
- **Detiene silenciosamente** si `response.data` viene null (cred eliminada o desvinculada mid-flight). Sin esto, mostraría un snackbar genérico "Error obteniendo estado" que pisaba el mensaje real.

### Patrones a respetar al tocar este flujo

1. **Snackbar de error de sync**: solo desde `GlobalSyncErrorListener`. NO duplicar en componentes locales.
2. **Cred en error visible**: el endpoint server filtra por `enabled OR syncStatus='error'`. Si tocás filtros del endpoint, NO removas la rama de error — la UI necesita ver creds en error para mostrar el form de re-link.
3. **Pre-popular form re-link**: si agregás un campo nuevo al form, asegurate de que el backend lo devuelva en `getCredentialsStatus` (con decrypt si es encriptado) Y que el frontend lo pre-popule en el click del botón "Actualizar contraseña".
4. **PJN paridad**: la mayoría de los fixes SCBA tienen gemelo en PJN. Si arreglás algo en SCBA, chequeá si aplica también a PJN.

## Santa Fe (SISFE) — etapa 1: solo guardar la clave (26/12/2026)

Vista `?view=santafe` en Integraciones (`TabPjnIntegration`), componente `sections/apps/profiles/account/SantaFeAccountConnect.tsx`,
servicio `api/santaFeCredentials.ts` → hub `/api/santafe-credentials`.

- **Solo la ven las cuentas habilitadas**: el hub responde `access` según el grant `santafe_access` (admin → Usuarios → Feature
  grants). Sin acceso no se dibuja el botón y `?view=santafe` cae en PJN. No abrirla a todos mientras no haya worker.
- El alta pide lo mismo que el login del portal: usuario, clave, **circunscripción** (5) y **colegio** (por ahora solo Abogados).
- **No hay validación ni sincronización**: la clave queda cifrada y a la espera. Por eso la card dice «Integración en desarrollo»
  y no usa `StatusPill` ni el punto de estado («Conectado» sería falso), y el usuario guardado se puede corregir al editar.
- Cuando exista el worker: sumar estados reales (patrón `scbaBindingState`), snackbar global y el espejo del admin.

## Campos de número de expediente (`utils/expedienteInput.ts`)

Todo campo donde el usuario tipea o pega un número de expediente (tarjeta "Primera causa", wizard
`automaticStep`, `LinkToJudicialPower`, `LinkToPJBuenosAires`) usa `parseExpedienteInput(raw, maxDigits)`
en el `onChange`, con `type="text"` + `inputProps={{ inputMode: "numeric" }}`:

- Si lo pegado trae "número/año" (barra o guion) separa las dos partes, expande el año de 2 cifras
  (`expandYear`) y completa el campo Año. **Nunca** `type="number"`: el navegador descarta la barra en
  silencio y manda "6952015" por "69520/15" (3 carpetas inválidas reales, 2026-10-14/15).
- Tope: `PJN_NUMBER_MAX_DIGITS` = 6; `OTHER_NUMBER_MAX_DIGITS` = 8 (ancho del bloque numérico del CUIJ;
  la numeración de los portales crece, no bajar). Año ≥ `EXPEDIENTE_MIN_YEAR` (1980; hay causas de 1989).
- Al separar se emite `expediente_input_split` (jurisdiction / source / mode / count) para medir cuánto
  se pega con formato. El hub valida lo mismo del lado del servidor (`utils/expedienteValidation.js`).
- Tests: `src/utils/expedienteInput.test.ts` (vitest).

## Reglas de visualización de carpetas ↔ espejo del admin

Cómo se ve una carpeta sale de **un estado por jurisdicción**: `utils/pjnBindingState.ts`
(`getPjnBindingState`), `utils/scbaBindingState.ts`, `utils/mevCredential.ts` (`mevCredIssue`), la rama
IOL-7 de `FolderView.tsx` y el gate de `details.tsx`. La lista tiene dos indicadores distintos: la
columna Carátula (chips) y el ícono de la fuente (`FolderSourceBadge`, cadena propia por jurisdicción).

El panel admin replica estas reglas en `law-analytics-server/admin-api/services/folderUserView.js`
(guía `/admin/causas/user-view-guide`, diálogo "vista del usuario", tab Carpetas con anomalías). **Si
tocás una regla acá, actualizá ese módulo y sus tests**; no hay paridad automática y la auditoría del
2026-10-16 encontró 21 desfasajes por no hacerlo. Carpetas manuales nunca llevan flags de jurisdicción
(`AddFolder._submitForm` los fuerza en false; el hub también los limpia).

## Carpetas archivadas por el plan (2026-10-24)

Vista de carpeta archivada por plan, intercambio con una activa, aviso de tope al desarchivar y banner del listado,
alimentados por `GET /api/folders/archived-summary`. Evento `upgrade_cta_click`. Detalle: `docs/CARPETAS_ARCHIVADAS_POR_PLAN.md`.
