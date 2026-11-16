#!/usr/bin/env python3
"""Genera la entrega completa: colección .http, ZIP del frontend y backend, y el PDF final con índice paginado.

Uso (desde la raíz del repositorio, con las evidencias ya generadas en entrega/evidencias/):
    python3 entrega/herramientas/generar_documento.py
"""
import re
import shutil
import subprocess
import sys
import zipfile

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))

import doc_base as B
import doc_parte1 as P1
import doc_parte2 as P2
from doc_base import BUILD, E, ROOT, TOC, esc

PDF = E / "ProyectoFinal_Sprache.pdf"


# ----------------------------------------------------------------------------------- colección de pruebas .http
def write_http_file():
    lines = [
        "### Colección de pruebas de la API de Sprache (cliente HTTP de IntelliJ IDEA).",
        "### Arranca el servidor (./gradlew run) y ejecuta cada petición con Ctrl+Enter. El token se guarda solo al registrar o iniciar sesión.",
        "",
        "@host = http://localhost:8080",
        "@email = prueba.http@example.com",
        "@password = Prueba-HTTP-2026",
        "",
        "### Salud: indica también qué base de datos se usa (h2 o firestore)",
        "GET {{host}}/api/health",
        "",
        "### Registro (guarda el token)",
        "POST {{host}}/api/auth/register",
        "Content-Type: application/json",
        "",
        '{"name":"Prueba HTTP","email":"{{email}}","password":"{{password}}","initialLevel":"A1","dailyGoalMinutes":10,"timezone":"America/Bogota"}',
        "",
        '> {% client.global.set("token", response.body.token); %}',
        "",
        "### Registro con correo repetido → 409",
        "POST {{host}}/api/auth/register",
        "Content-Type: application/json",
        "",
        '{"name":"Otra","email":"{{email}}","password":"{{password}}"}',
        "",
        "### Registro con datos inválidos → 400",
        "POST {{host}}/api/auth/register",
        "Content-Type: application/json",
        "",
        '{"name":"","email":"sin-arroba","password":"abc"}',
        "",
        "### Inicio de sesión (guarda el token)",
        "POST {{host}}/api/auth/login",
        "Content-Type: application/json",
        "",
        '{"email":"{{email}}","password":"{{password}}"}',
        "",
        '> {% client.global.set("token", response.body.token); %}',
        "",
        "### Inicio de sesión con contraseña incorrecta → 401",
        "POST {{host}}/api/auth/login",
        "Content-Type: application/json",
        "",
        '{"email":"{{email}}","password":"incorrecta-123"}',
        "",
        "### Usuario autenticado",
        "GET {{host}}/api/auth/me",
        "Authorization: Bearer {{token}}",
        "",
        "### Sin token → 401",
        "GET {{host}}/api/auth/me",
        "",
        "### Renovar el token",
        "POST {{host}}/api/auth/refresh",
        "Authorization: Bearer {{token}}",
        "",
        "### Actualizar el perfil",
        "PUT {{host}}/api/auth/profile",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"name":"Prueba HTTP Editada","dailyGoalMinutes":20,"preferences":{"sessionMinutes":10,"reviewOrder":"interleaved"}}',
        "",
        "### Exportar los datos de la cuenta",
        "GET {{host}}/api/auth/export",
        "Authorization: Bearer {{token}}",
        "",
        "### Catálogo (público)",
        "GET {{host}}/api/activities?level=A1&category=Vocabulario",
        "",
        "GET {{host}}/api/readings?level=A2",
        "",
        "GET {{host}}/api/theory?level=B1",
        "",
        "GET {{host}}/api/lessons/vocabulary-basics",
        "",
        "GET {{host}}/api/lessons/by-activity/vocabulary",
        "",
        "### Evaluación inicial",
        "GET {{host}}/api/placement/questions",
        "",
        "POST {{host}}/api/placement/evaluate",
        "Content-Type: application/json",
        "",
        '{"answers":["Casa","Der","Ich gehe morgen zur Uni."]}',
        "",
        "### Lección en curso (borrador)",
        "PUT {{host}}/api/lessons/draft",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"activityId":"vocabulary","completionId":"http-1","questionIndex":1}',
        "",
        "### Completar una lección (idempotente: repite esta petición y la respuesta es idéntica)",
        "POST {{host}}/api/lessons/vocabulary-basics/complete",
        "Authorization: Bearer {{token}}",
        "Idempotency-Key: clave-http-1",
        "Content-Type: application/json",
        "",
        '{"activityId":"vocabulary","durationSeconds":60,"answers":["Haus","Libro","Morgen"],"hintsUsed":[false,false,false]}',
        "",
        "### Descartar el borrador",
        "DELETE {{host}}/api/lessons/draft",
        "Authorization: Bearer {{token}}",
        "",
        "### Progreso y logros",
        "GET {{host}}/api/progress",
        "Authorization: Bearer {{token}}",
        "",
        "GET {{host}}/api/achievements",
        "Authorization: Bearer {{token}}",
        "",
        "### Palabras falladas y repasos",
        "POST {{host}}/api/progress/failed-word",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"question":{"id":"q1","vocabulary":{"term":"Hallo","translation":"hola"}},"correct":false}',
        "",
        "GET {{host}}/api/lessons/failed-words-review",
        "Authorization: Bearer {{token}}",
        "",
        "GET {{host}}/api/lessons/spaced-review",
        "Authorization: Bearer {{token}}",
        "",
        "POST {{host}}/api/progress/learning-module",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"type":"readings","moduleId":"reading-city","payload":{"completed":true}}',
        "",
        "### Mascota",
        "GET {{host}}/api/mascot",
        "Authorization: Bearer {{token}}",
        "",
        "PUT {{host}}/api/mascot/accessories",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"slot":"neck","accessoryId":"scarf"}',
        "",
        "POST {{host}}/api/mascot/dismiss-reward",
        "Authorization: Bearer {{token}}",
        "",
        "### Tutor",
        "POST {{host}}/api/ai/chat",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"message":"Explícame el acusativo","level":"A1"}',
        "",
        "POST {{host}}/api/ai/generate-exercise",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"level":"A2"}',
        "",
        "### Recuperación de contraseña (en modo demostración la respuesta incluye el código; en producción responde 503)",
        "POST {{host}}/api/auth/forgot-password",
        "Content-Type: application/json",
        "",
        '{"email":"{{email}}"}',
        "",
        "POST {{host}}/api/auth/reset-password",
        "Content-Type: application/json",
        "",
        '{"email":"{{email}}","token":"CODIGO","newPassword":"Nueva-Clave-2026"}',
        "",
        "### Reiniciar el progreso",
        "POST {{host}}/api/progress/reset",
        "Authorization: Bearer {{token}}",
        "",
        "### Eliminar la cuenta (pide la contraseña)",
        "DELETE {{host}}/api/auth/account",
        "Authorization: Bearer {{token}}",
        "Content-Type: application/json",
        "",
        '{"password":"{{password}}"}',
        "",
    ]
    (ROOT / "backend-to-ktor" / "api-tests.http").write_text("\n".join(lines), encoding="utf-8")


# ----------------------------------------------------------------------------------- ZIP
def make_zip(name, source, exclude_dirs, exclude_files, extra=()):
    target = E / name
    if target.exists():
        target.unlink()
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in sorted(source.rglob("*")):
            rel = path.relative_to(source)
            if path.is_dir() or any(part in exclude_dirs for part in rel.parts):
                continue
            if any(re.fullmatch(pattern, path.name) for pattern in exclude_files):
                continue
            z.write(path, f"{source.name}/{rel}")
        for src, arc in extra:
            z.write(src, arc)
    return target


def package():
    skip_common = [r"\.env", r".*\.mv\.db", r".*\.trace\.db", r"\.dev-jwt-secret", r".*\.iml", r".*service-account.*\.json", r".*-firebase-adminsdk-.*\.json"]
    readme = E / "README.md"
    front = make_zip("Frontend_Sprache.zip", ROOT / "Sprache", {"node_modules", "dist", "test-results", "playwright-report", ".expo", "web-build", ".idea"}, skip_common + [r"Informe_Frontend_Sprache_APA\.docx"], [(readme, "README.md")])
    back = make_zip("Backend_Sprache.zip", ROOT / "backend-to-ktor", {"build", ".gradle", ".kotlin", ".idea"}, skip_common, [(readme, "README.md")])
    # Comprobación de que no se cuela ningún secreto.
    for z in (front, back):
        with zipfile.ZipFile(z) as archive:
            for info in archive.infolist():
                data = archive.read(info.filename)[:400000] if not info.filename.endswith((".png", ".jpg", ".jar", ".jpeg", ".webp", ".ttf", ".mp3")) else b""
                text = data.decode("utf-8", "ignore")
                if "BEGIN PRIVATE KEY" in text or re.search(r"^JWT_SECRET=\S{16,}", text, flags=re.M) or re.search(r"^FIREBASE_PROJECT_ID=sprache", text, flags=re.M):
                    raise SystemExit(f"Posible secreto en {z.name}: {info.filename}")
                if info.filename.endswith((".env", ".mv.db")) or "node_modules/" in info.filename:
                    raise SystemExit(f"Archivo que no debe entregarse en {z.name}: {info.filename}")


def human(size):
    for unit in ("B", "KB", "MB", "GB"):
        if size < 1024 or unit == "GB":
            return f"{size:.0f} {unit}" if unit == "B" else f"{size:.1f} {unit}"
        size /= 1024


# ----------------------------------------------------------------------------------- documento
def build_html(pages, sizes):
    TOC.clear()
    B._counter.update({"fig": 0, "tab": 0})
    results = B.load_json("pruebas-api.json")["resultados"]
    body = (
        P1.portada()
        + P1.s1() + P1.s2() + P1.s3(ROOT / "Sprache" / "docs" / "visual" / "wireframes") + P1.s4() + P1.s5() + P1.s6(results)
        + P2.s7() + P2.s8() + P2.s9() + P2.s10() + P2.s11() + P2.s12() + P2.s13() + P2.s14() + P2.s15() + P2.s16(sizes) + P2.s17()
    )
    body = body.replace("<!--TOC-->", B.toc_html(pages))
    return f'<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Sprache · Proyecto final</title><style>{B.CSS}</style></head><body>{body}</body></html>'


def render(html_path, pdf_path):
    subprocess.run(["node", str(B.HERE / "render_pdf.mjs"), str(html_path), str(pdf_path)], check=True)


def page_texts(pdf_path):
    out = subprocess.run(["pdftotext", "-layout", str(pdf_path), "-"], capture_output=True, text=True, check=True).stdout
    return [re.sub(r"\s+", " ", t) for t in out.split("\f")]


def compute_pages(pdf_path):
    texts = page_texts(pdf_path)
    toc_pages = {i for i, t in enumerate(texts) if sum(1 for _, _, title in TOC if title in t) > 12}
    pages = {}
    for _, sid, title in TOC:
        for i, t in enumerate(texts):
            if i in toc_pages:
                continue
            if re.sub(r"\s+", " ", title) in t:
                pages[sid] = i + 1
                break
    return pages, len([t for t in texts if t.strip()])


def main():
    write_http_file()
    shutil.copy(ROOT / "backend-to-ktor" / "database" / "BaseDatos_Sprache.sql", E / "BaseDatos_Sprache.sql")
    package()
    sizes = {p.name: human(p.stat().st_size) for p in E.glob("*") if p.is_file()}
    html_path = BUILD / "documento.html"
    # Primera pasada: sin números de página; segunda: con los números reales.
    html_path.write_text(build_html({}, {**sizes, "ProyectoFinal_Sprache.pdf": "—"}), encoding="utf-8")
    render(html_path, PDF)
    pages, total = compute_pages(PDF)
    sizes["ProyectoFinal_Sprache.pdf"] = human(PDF.stat().st_size)
    html_path.write_text(build_html(pages, sizes), encoding="utf-8")
    render(html_path, PDF)
    pages2, total2 = compute_pages(PDF)
    if pages2 != pages:  # el índice cambió de longitud: una pasada más con los números nuevos
        html_path.write_text(build_html(pages2, sizes), encoding="utf-8")
        render(html_path, PDF)
        pages2, total2 = compute_pages(PDF)
    missing = [t for _, sid, t in TOC if sid not in pages2]
    print(f"PDF: {PDF} · {total2} páginas · {human(PDF.stat().st_size)} · títulos sin página: {missing}")


if __name__ == "__main__":
    main()
