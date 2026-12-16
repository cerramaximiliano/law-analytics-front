#!/usr/bin/env python3
"""
Hook PreToolUse (Bash) de Claude Code: frena `gh pr merge` y el deploy del front cuando el cambio toca una
sección que tiene guía para el usuario (scripts/guias/guias-map.json) y la guía no se actualizó.

Entrada: el JSON del hook por stdin ({ tool_input: { command }, cwd }).
Salida: nada si no hay objeción; si la hay, un JSON con permissionDecision "deny" y el motivo.

Si el cambio no altera lo que la guía explica, se repite el comando con GUIAS_OK=1 adelante
(por ejemplo `GUIAS_OK=1 gh pr merge 59 --merge`) y se le avisa al usuario.

Nunca bloquea por un error propio (sin red, sin gh, JSON raro): ante la duda deja pasar.
"""
import json
import os
import re
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAPA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "guias-map.json")
VERSION_URL = "https://lawanalytics.app/version.json"
ES_TEST = re.compile(r"(\.test\.|\.spec\.|/__tests__/|^tests/)")


def run(args, cwd=REPO, timeout=20):
    try:
        r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        return r.stdout.strip() if r.returncode == 0 else None
    except Exception:
        return None


def dir_en(command, hasta, cwd):
    """Directorio vigente en la posición `hasta` del comando, siguiendo los `cd` anteriores."""
    actual = cwd
    for m in re.finditer(r"(?:^|[;&|(\s])cd\s+(\"[^\"]+\"|'[^']+'|[^\s;&|)]+)", command[:hasta]):
        destino = m.group(1).strip("\"'")
        if "$" in destino or "`" in destino:
            continue  # ruta remota o con variables (el `cd` de adentro de un ssh)
        destino = os.path.expanduser(destino)
        actual = destino if os.path.isabs(destino) else os.path.normpath(os.path.join(actual, destino))
    return actual


def es_el_front(directorio):
    top = run(["git", "rev-parse", "--show-toplevel"], cwd=directorio) if os.path.isdir(directorio) else None
    return bool(top) and os.path.realpath(top) == os.path.realpath(REPO)


def archivos_del_pr(numero):
    args = ["gh", "pr", "view"] + ([numero] if numero else []) + ["--json", "files", "-q", ".files[].path"]
    out = run(args)
    return out.splitlines() if out is not None else None


def archivos_del_deploy():
    """Lo que entra a producción: desde el commit publicado hasta origin/main."""
    raw = run(["curl", "-s", "-m", "8", VERSION_URL])
    try:
        publicado = json.loads(raw)["git_commit"]
    except Exception:
        return None
    run(["git", "fetch", "-q", "origin", "main"])
    out = run(["git", "diff", "--name-only", f"{publicado}..origin/main"])
    return out.splitlines() if out is not None else None


def faltantes(archivos):
    with open(MAPA, encoding="utf-8") as fh:
        secciones = json.load(fh)["secciones"]
    tocados = set(archivos)
    out = []
    for s in secciones:
        del_area = [a for a in archivos if not ES_TEST.search(a) and any(a.startswith(p) for p in s["paths"])]
        if del_area and not tocados.intersection(s["guias"]):
            out.append((s, del_area))
    return out


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return
    command = (payload.get("tool_input") or {}).get("command") or ""
    cwd = payload.get("cwd") or os.getcwd()
    if not command or re.search(r"\bGUIAS_OK=1\b", command):
        return

    archivos, motivo = [], None
    for m in re.finditer(r"\bgh\s+pr\s+merge\b(?:\s+(\d+))?", command):
        if es_el_front(dir_en(command, m.start(), cwd)):
            lista = archivos_del_pr(m.group(1))
            if lista:
                archivos += lista
                motivo = "merge"
    m = re.search(r"(?<![\w.-])(?:\./)?deploy(?:-local)?\.sh\b", command)
    if m and es_el_front(dir_en(command, m.start(), cwd)):
        lista = archivos_del_deploy()
        if lista:
            archivos += lista
            motivo = motivo or "deploy"
    if not archivos:
        return

    pendientes = faltantes(archivos)
    if not pendientes:
        return
    lineas = []
    for s, del_area in pendientes:
        muestra = ", ".join(del_area[:3]) + (f" y {len(del_area) - 3} más" if len(del_area) > 3 else "")
        lineas.append(f"- {s['nombre']}: cambió {muestra}; guía sin tocar: {', '.join(s['guias'])}")
    razon = (
        f"Guías sin actualizar antes del {motivo}:\n" + "\n".join(lineas) + "\n"
        "Actualizá la guía de cada sección (y commiteala en la misma rama) antes de seguir. "
        "Si el cambio no altera lo que la guía le explica al usuario, repetí el comando con GUIAS_OK=1 adelante "
        "y avisale al usuario qué guía quedó sin tocar y por qué."
    )
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": razon}}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
