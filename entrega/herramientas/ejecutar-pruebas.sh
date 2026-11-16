#!/bin/bash
# Ejecuta todas las suites automáticas y guarda su salida en entrega/evidencias/consola/.
# Uso (desde la raíz del repositorio): bash entrega/herramientas/ejecutar-pruebas.sh
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/entrega/evidencias/consola"
mkdir -p "$OUT"

echo "== App · pruebas unitarias, arquitectura, rendimiento y cobertura" | tee "$OUT/pruebas-app.txt"
(cd "$ROOT/Sprache" && npm run check 2>&1) | sed -E 's/\x1b\[[0-9;]*m//g' >> "$OUT/pruebas-app.txt"

echo "== Backend · ./gradlew check (tests + cobertura mínima)" | tee "$OUT/pruebas-backend.txt"
(cd "$ROOT/backend-to-ktor" && ./gradlew check --rerun-tasks --console=plain 2>&1 | grep -E "BUILD|Task :(test|jacoco)|tests completed|FAILED" ) >> "$OUT/pruebas-backend.txt"
python3 - >> "$OUT/pruebas-backend.txt" <<'PY'
import glob, re
total = failed = skipped = 0
print()
for f in sorted(glob.glob('backend-to-ktor/build/test-results/test/*.xml') or glob.glob('%s/backend-to-ktor/build/test-results/test/*.xml' % '.')):
    s = open(f).read()
    m = re.search(r'<testsuite name="([^"]+)" tests="(\d+)" skipped="(\d+)" failures="(\d+)" errors="(\d+)"', s)
    n, t, sk, fl, er = m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4)), int(m.group(5))
    total += t; failed += fl + er; skipped += sk
    print(f"{n:<48} pruebas: {t:>3}  fallidas: {fl+er}")
print(f"\nTOTAL backend: {total} pruebas, {failed} fallidas, {skipped} omitidas")
PY

echo "== App · E2E en navegador con la demo local (sin servidor) y auditoría de accesibilidad" | tee "$OUT/pruebas-e2e-local.txt"
(cd "$ROOT/Sprache" && npx playwright test 2>&1) | sed -E 's/\x1b\[[0-9;]*m//g' | grep -E "✓|✘|passed|failed|Running" >> "$OUT/pruebas-e2e-local.txt"

echo "== App contra el backend real · E2E (API Ktor + base H2 en memoria)" | tee "$OUT/pruebas-e2e-remoto.txt"
(cd "$ROOT/Sprache" && npx playwright test --config playwright.remote.config.mjs 2>&1) | sed -E 's/\x1b\[[0-9;]*m//g' | grep -E "✓|✘|passed|failed|Running" >> "$OUT/pruebas-e2e-remoto.txt"
echo "FIN" > "$OUT/.pruebas-terminadas"
