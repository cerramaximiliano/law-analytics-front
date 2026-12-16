#!/bin/bash
#
# Deploy del front a producción con el build hecho en ESTA máquina (16/12/2026).
#
# Por qué: el build de Vite ya no entra en el hub. El 16/12/2026 murió dos veces por memoria
# ("JavaScript heap out of memory" con el tope de 3 GB) y subir el tope arriesga ahogar el box,
# que además sirve la autenticación de todo el ecosistema (así cayó producción el 16/09/2026
# con el build remoto del panel admin). Acá se compila, y el servidor solo recibe el paquete.
#
# Sin interrupciones para quien está navegando:
#   - el sitio sigue sirviendo la versión actual hasta el cambio atómico de build/;
#   - los archivos de la versión anterior (build/assets) se CONSERVAN 14 días: quien tiene la app
#     abierta sigue cargando sus pantallas, y toma la versión nueva al recargar;
#   - sin página de mantenimiento.
#
# Uso (desde cualquier rama: publica SIEMPRE origin/main, nunca lo que hay en el árbol de trabajo):
#   ./deploy-local.sh                 # verifica tipos, compila y publica
#   ./deploy-local.sh --skip-checks   # sin la verificación de tipos
#   git fetch origin && git show origin/main:deploy-local.sh | bash -s    # desde una rama que aún no tiene el script
#
# Necesita en .env.local del repo: DEPLOY_SSH_KEY, DEPLOY_SSH_USER, DEPLOY_SSH_HOST,
# DEPLOY_REMOTE_PATH y, para la verificación final, DEPLOY_PROD_URL.

set -euo pipefail

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; BLUE='\033[0;34m'; NC='\033[0m'
paso() { echo -e "${YELLOW}$*${NC}"; }
ok() { echo -e "${GREEN}✓ $*${NC}"; }
falla() { echo -e "${RED}✗ $*${NC}" >&2; exit 1; }

SKIP_CHECKS=false
for arg in "$@"; do
	case $arg in
		--skip-checks) SKIP_CHECKS=true ;;
		--help) sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
		*) falla "Opción desconocida: $arg" ;;
	esac
done

REPO=$(git rev-parse --show-toplevel 2>/dev/null) || falla "Hay que correrlo dentro del repo del front"
# Con varias copias de trabajo, .env.local vive en la principal.
PRINCIPAL=$(dirname "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)")
ENV_FILE="$REPO/.env.local"; [ -f "$ENV_FILE" ] || ENV_FILE="$PRINCIPAL/.env.local"
[ -f "$ENV_FILE" ] || falla "Falta .env.local con las variables DEPLOY_*"
set -a; . "$ENV_FILE"; set +a
for v in DEPLOY_SSH_KEY DEPLOY_SSH_USER DEPLOY_SSH_HOST DEPLOY_REMOTE_PATH; do
	[ -n "${!v:-}" ] || falla "Falta $v en .env.local"
done
REMOTO="$DEPLOY_SSH_USER@$DEPLOY_SSH_HOST"
SSH=(ssh -i "$DEPLOY_SSH_KEY" -o ConnectTimeout=30 -o BatchMode=yes "$REMOTO")
# -n: sin entrada estándar, para que ssh no se trague el resto del script cuando llega por una tubería.
SSHN=(ssh -n -i "$DEPLOY_SSH_KEY" -o ConnectTimeout=30 -o BatchMode=yes "$REMOTO")

echo "========================================="
echo -e "${BLUE}🚀 LAW ANALYTICS FRONT — deploy con build local${NC}"
echo "========================================="

# 1. Qué se publica: origin/main, y el servidor en el mismo commit ---------------------------------
paso "1. Sincronizando origin/main acá y en el servidor..."
git -C "$REPO" fetch -q origin main
TARGET=$(git -C "$REPO" rev-parse origin/main)
CORTO=$(git -C "$REPO" rev-parse --short=8 "$TARGET")
EN_SERVIDOR=$("${SSHN[@]}" "sudo bash -c 'cd $DEPLOY_REMOTE_PATH && git fetch -q origin && git reset -q --hard origin/main && git rev-parse HEAD'")
[ "$EN_SERVIDOR" = "$TARGET" ] || falla "El servidor quedó en ${EN_SERVIDOR:0:8} y origin/main es $CORTO"
ok "Commit a publicar: $CORTO — $(git -C "$REPO" log -1 --format=%s "$TARGET" | cut -c1-70)"

# 2. Copia de trabajo limpia para compilar (no toca la rama en la que estés) -----------------------
OBRA="${LA_FRONT_BUILD_DIR:-$HOME/.cache/la-front-build}"
paso "2. Preparando la copia de compilación en $OBRA..."
if [ ! -e "$OBRA/.git" ]; then
	git -C "$REPO" worktree prune
	mkdir -p "$(dirname "$OBRA")"
	git -C "$REPO" worktree add -q --detach "$OBRA" "$TARGET"
else
	git -C "$OBRA" reset -q --hard
	git -C "$OBRA" clean -fdq -e node_modules -e .deps-lock
	git -C "$OBRA" checkout -q --detach "$TARGET"
fi
cd "$OBRA"
rm -rf build .env .env.local .env.production .env.production.local
limpiar() { rm -f "$OBRA/.env" "$OBRA/.env.production.local" "${PAQUETE:-}"; }
trap limpiar EXIT

LOCK=$(git hash-object package-lock.json)
if [ "$(cat .deps-lock 2>/dev/null || true)" != "$LOCK" ] || [ ! -d node_modules ]; then
	paso "   Instalando dependencias (cambió package-lock.json)..."
	[ -L node_modules ] && rm -f node_modules
	npm ci --no-audit --no-fund >/dev/null </dev/null
	echo "$LOCK" > .deps-lock
fi
ok "Dependencias al día"

# 3. Variables del build: las del servidor, no las de esta máquina --------------------------------
paso "3. Tomando las variables de entorno de producción..."
"${SSHN[@]}" "sudo cat $DEPLOY_REMOTE_PATH/.env" > .env
chmod 600 .env
grep -q '^VITE_BASE_URL=' .env || falla "El .env del servidor no trae VITE_BASE_URL"
TIMESTAMP=$(date +"%Y%m%d.%H%M%S")
VERSION="$TIMESTAMP"
echo "VITE_APP_VERSION=${VERSION}" > .env.production.local
ok "Versión $VERSION"

# 4. Verificación de tipos y build ------------------------------------------------------------------
if [ "$SKIP_CHECKS" = false ]; then
	paso "4. Verificando tipos TypeScript..."
	npx tsc --noEmit </dev/null || falla "Errores de TypeScript: no se publica nada"
	ok "Tipos verificados"
fi
paso "5. Compilando (acá, no en el servidor)..."
# Node directo, NO npx: el .npmrc del repo trae `node-options=--no-deprecation` y npm/npx lo exportan como
# NODE_OPTIONS, pisando el tope de memoria (así el build moría con el heap por defecto, ~2 GB, aunque se
# pidieran 3 o 6 GB). El build necesita más que eso.
node --max-old-space-size=6144 node_modules/vite/bin/vite.js build --outDir build --mode production >/tmp/la-front-build.log 2>&1 </dev/null \
	|| { tail -n 25 /tmp/la-front-build.log; falla "Falló el build: producción no se tocó"; }
ok "Build completado"

# 5. Lo mismo que hacía deploy.sh después del build -------------------------------------------------
paso "6. Pre-renderizado, versión y recursos..."
node scripts/prerender-funciones.mjs build >/dev/null 2>&1 </dev/null || echo -e "${YELLOW}⚠ Pre-renderizado de /funciones omitido${NC}"
cat > build/version.json <<EOF
{
  "version": "${VERSION}",
  "timestamp": "${TIMESTAMP}",
  "deployment": "production",
  "git_commit": "${CORTO}",
  "no_service_worker": true
}
EOF
sed -i "s|</head>|<meta name=\"app-version\" content=\"${VERSION}\">\\n</head>|" build/index.html
if ! grep -q "no-store" build/index.html; then
	sed -i '/<head>/a <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />' build/index.html
	sed -i '/<head>/a <meta http-equiv="Pragma" content="no-cache" />' build/index.html
fi
for f in public/logo192.png public/logo512.png public/manifest.json; do [ -f "$f" ] && cp "$f" build/; done
[ -f maintenance.html ] && cp maintenance.html build/maintenance.html
echo "// No Service Worker" > build/sw.js

[ -s build/index.html ] || falla "El build no generó index.html"
N_ASSETS=$(find build/assets -type f | wc -l)
[ "$N_ASSETS" -ge 50 ] || falla "El build trae solo $N_ASSETS archivos en assets/: algo salió mal"
ok "Build listo: $N_ASSETS archivos en assets/, $(du -sh build | cut -f1)"

# 6. Subir y publicar con cambio atómico -----------------------------------------------------------
PAQUETE="/tmp/lafront-build-${VERSION}.tgz"
tar -czf "$PAQUETE" -C build .
paso "7. Subiendo el paquete ($(du -h "$PAQUETE" | cut -f1))..."
scp -q -i "$DEPLOY_SSH_KEY" -o ConnectTimeout=30 "$PAQUETE" "$REMOTO:$PAQUETE" </dev/null

paso "8. Publicando (cambio atómico, conservando los archivos de la versión anterior)..."
"${SSH[@]}" "sudo bash -s" <<EOF
set -euo pipefail
cd "$DEPLOY_REMOTE_PATH"
rm -rf build_new && mkdir build_new
# -m: fecha de extracción, así la limpieza de abajo nunca toca un archivo de este build.
tar -xzmf "$PAQUETE" -C build_new --no-same-owner
rm -f "$PAQUETE"
[ -s build_new/index.html ] || { echo "paquete sin index.html"; exit 1; }
chmod -R a+rX build_new
# Quien tiene la app abierta sigue pidiendo los archivos de SU versión: se conservan 14 días.
if [ -d build/assets ]; then
	cp -rpn build/assets/. build_new/assets/ 2>/dev/null || true
	find build_new/assets -type f -mtime +14 -delete 2>/dev/null || true
fi
rm -rf build_old
[ -d build ] && mv build build_old
mv build_new build
rm -rf build_old
nginx -t >/dev/null 2>&1 && systemctl reload nginx
echo "publicado: \$(grep -o '"git_commit": "[^"]*"' build/version.json) · \$(find build/assets -type f | wc -l) archivos en assets"
EOF
ok "Publicado"

# 7. Verificación desde afuera ---------------------------------------------------------------------
if [ -n "${DEPLOY_PROD_URL:-}" ]; then
	paso "9. Verificando ${DEPLOY_PROD_URL}..."
	SERVIDO=$(curl -s -m 20 "${DEPLOY_PROD_URL%/}/version.json" | tr -d '\n ')
	echo "$SERVIDO" | grep -q "\"git_commit\":\"$CORTO\"" || falla "El sitio no sirve el commit $CORTO: $SERVIDO"
	CODIGO=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$DEPLOY_PROD_URL")
	[ "$CODIGO" = "200" ] || falla "El sitio respondió $CODIGO"
	ok "El sitio sirve $CORTO y responde 200"
fi

echo ""
echo -e "${GREEN}✅ DEPLOY COMPLETADO — versión ${VERSION}, commit ${CORTO}${NC}"
