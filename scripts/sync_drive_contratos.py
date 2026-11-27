#!/usr/bin/env python3
"""
Sube a Google Drive los contratos PDF que baja de PopEstate descargar_contratos_popestate.py
(proyecto INSITU Due Dilligence 20260812), y publica en el visor las carpetas nuevas.

Para cada edificio recorre Contratos/<Edificio>/<Departamento|Estacionamiento|Bodega> N/:
  - carpeta con folder_id en data/drive-folders-<edificio>.csv: sube los PDF que faltan en Drive (por nombre)
  - carpeta sin folder_id: la crea en Drive bajo "Contratos - Estructurados" del edificio, sube sus PDF
    y anota el id en el CSV
Si algún CSV cambió, lo sube a main (GitHub Pages): el visor lee los CSV publicados, sin recompilar.
Nunca borra nada en Drive.

Uso:
  pip install google-api-python-client google-auth
  python scripts/sync_drive_contratos.py [irr|ech|tm]
Lo llama descargar_contratos_popestate.py al terminar cada descarga mensual.
"""

import csv, re, subprocess, sys, tempfile
from pathlib import Path
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from google.oauth2 import service_account

sys.stdout.reconfigure(encoding='utf-8', errors='replace')  # nombres con tildes en la consola/log de Windows (cp1252)

ROOT = Path(__file__).resolve().parent.parent
CREDS_JSON = ROOT / 'visor-de-rent-roll-situ-77333dd6d7c0.json'
CONTRATOS = ROOT.parent / 'INSITU Due Dilligence 20260812' / 'Contratos'

# edificio del visor → (carpeta local, carpeta "Contratos - Estructurados" en su unidad compartida de Drive)
EDIFICIOS = {
    'irr': ('Irarrazaval', '1nC0g5rWgT56lZCdASI3_LYUH6MrDSOSx'),
    'ech': ('Echaurren', '1YIVYyeIahVRFQfuV4URA15DKkGB9tBMe'),
    'tm': ('Tomas Moro', '1qAGF4XXqQstCkl5EhWeUfEZosSz3kLN9'),
}
CUENTA = 'update-contratos-estructurados@visor-de-rent-roll-situ.iam.gserviceaccount.com'

# "Departamento 506 B" → ('depto', '506B'), igual que los nombres de unidad del visor
PATRON = re.compile(r'^(Departamento|Estacionamiento|Bodega)\s+(\d+)(?:\s*([A-Z]))?$', re.I)
TIPOS = {'departamento': 'depto', 'estacionamiento': 'estac', 'bodega': 'bod'}

SD = dict(supportsAllDrives=True)


def ruta_csv(ed):
    return ROOT / 'data' / f'drive-folders-{ed}.csv'


def load_csv(path):
    if not path.exists():
        return {}
    with open(path, newline='', encoding='utf-8') as f:
        return {(TIPOS.get(r['tipo'], r['tipo']), r['numero']): r['folder_id'] for r in csv.DictReader(f)}


def save_csv(path, data):
    orden = {'depto': 0, 'estac': 1, 'bod': 2}
    filas = sorted(data.items(), key=lambda x: (orden.get(x[0][0], 9), int(re.sub(r'\D', '', x[0][1]) or 0), x[0][1]))
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['tipo', 'numero', 'folder_id'])
        w.writerows([t, n, fid] for (t, n), fid in filas)


def nombres_en_drive(service, folder_id):
    names, token = set(), None
    while True:
        resp = service.files().list(q=f"'{folder_id}' in parents and trashed=false", fields='nextPageToken, files(name)',
                                    pageToken=token, includeItemsFromAllDrives=True, **SD).execute()
        names.update(f['name'] for f in resp.get('files', []))
        token = resp.get('nextPageToken')
        if not token:
            return names


def crear_carpeta(service, name, parent_id):
    meta = {'name': name, 'mimeType': 'application/vnd.google-apps.folder', 'parents': [parent_id]}
    return service.files().create(body=meta, fields='id', **SD).execute()['id']


def subir(service, path, folder_id):
    media = MediaFileUpload(str(path), mimetype='application/pdf')
    service.files().create(body={'name': path.name, 'parents': [folder_id]}, media_body=media, fields='id', **SD).execute()


def sync_edificio(service, ed, carpetas):
    local_dir, padre = EDIFICIOS[ed]
    base = CONTRATOS / local_dir
    if not base.exists():
        print(f'  [WARN] No existe: {base}')
        return False
    cambio = False
    for sub in sorted(base.iterdir()):
        m = PATRON.match(sub.name) if sub.is_dir() else None
        pdfs = {p.name: p for p in sub.glob('*.pdf')} if m else {}
        if not pdfs:
            continue
        key = (TIPOS[m[1].lower()], m[2] + (m[3] or '').upper())
        folder_id = carpetas.get(key)
        try:
            if folder_id:
                faltan = sorted(set(pdfs) - nombres_en_drive(service, folder_id))
            elif padre:
                folder_id = carpetas[key] = crear_carpeta(service, sub.name, padre)
                cambio, faltan = True, sorted(pdfs)
                print(f'  {sub.name}: carpeta NUEVA en Drive ({folder_id})')
            else:
                print(f'  {sub.name}: sin carpeta en Drive para {local_dir} (falta configurar EDIFICIOS["{ed}"])')
                continue
            for name in faltan:
                subir(service, pdfs[name], folder_id)
                print(f'    + {name}')
        except Exception as e:
            print(f'  {sub.name}: [ERROR] {e}  (¿la carpeta está compartida con {CUENTA} como Editor?)')
    return cambio


def publicar_csv(rutas):
    """Sube los CSV a main sin tocar la rama ni los cambios de la copia de trabajo (worktree temporal)."""
    git = lambda *a, cwd=ROOT: subprocess.run(['git', *a], cwd=cwd, check=True, capture_output=True, text=True)
    git('fetch', 'origin', 'main')
    with tempfile.TemporaryDirectory() as tmp:
        wt = Path(tmp) / 'main'
        git('worktree', 'add', '--detach', str(wt), 'origin/main')
        try:
            for r in rutas:
                (wt / 'data' / r.name).write_bytes(r.read_bytes())
            git('add', 'data', cwd=wt)
            if subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=wt).returncode == 0:
                return
            git('commit', '-m', 'data: Carpetas de Drive nuevas para contratos', cwd=wt)
            git('push', 'origin', 'HEAD:main', cwd=wt)
            print('  → CSV publicados en main')
        finally:
            git('worktree', 'remove', '--force', str(wt))


def main():
    filtro = sys.argv[1].lower() if len(sys.argv) > 1 else None
    if filtro and filtro not in EDIFICIOS:
        sys.exit(f"Edificio no reconocido: '{filtro}'. Opciones: {', '.join(EDIFICIOS)}")
    creds = service_account.Credentials.from_service_account_file(str(CREDS_JSON), scopes=['https://www.googleapis.com/auth/drive'])
    service = build('drive', 'v3', credentials=creds)

    cambiados = []
    for ed in [filtro] if filtro else EDIFICIOS:
        print(f'\n== {ed.upper()}')
        carpetas = load_csv(ruta_csv(ed))
        if sync_edificio(service, ed, carpetas):
            save_csv(ruta_csv(ed), carpetas)
            cambiados.append(ruta_csv(ed))
    if cambiados:
        publicar_csv(cambiados)
    print('\nListo.')


if __name__ == '__main__':
    main()
