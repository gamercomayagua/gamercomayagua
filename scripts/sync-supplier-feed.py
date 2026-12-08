"""Import an authorized supplier feed normalized to Gamer Comayagua's public schema.

No price is inferred from wholesale cost. Missing products are not sold out.
"""
import argparse
import datetime as dt
import json
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parents[1]

def read(path):
    return json.loads((ROOT / path).read_text())

def write(path, value):
    (ROOT / path).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")

def sync(feed):
    stamp = dt.datetime.fromisoformat(feed["checkedAt"].replace("Z", "+00:00"))
    now = dt.datetime.now(dt.timezone.utc)
    if not stamp.tzinfo or not dt.timedelta(0) <= now-stamp <= dt.timedelta(hours=24):
        raise ValueError("Feed antiguo o fecha inválida")
    incoming = feed["products"]
    if not isinstance(incoming, list) or not incoming:
        raise ValueError("Feed vacío")
    meta = read("data/meta.json")
    parts = {path: read(path) for path in meta["parts"]}
    known = {str(p["id"]): p for chunk in parts.values() for p in chunk["products"]}
    stock = read("data/stock-proveedor.json")
    dates = stock.setdefault("verifiedAt", {})
    updates = {}
    new = []
    for row in incoming:
        key = str(row["id"])
        if not re.fullmatch(r"[0-9]{1,20}", key) or key in updates:
            raise ValueError("ID inválido o repetido: "+key)
        units = row["stock"]
        if type(units) is not int or not 0 <= units <= 1000000:
            raise ValueError("Cantidad inválida: "+key)
        code = str(row["code"]).strip()
        if not code:
            raise ValueError("Código requerido")
        old = known.get(key)
        if old and str(old.get("code", "")).strip() != code:
            raise ValueError("Código no coincide: "+key)
        last = dates.get(key, stock.get("checkedAt"))
        if last and stamp < dt.datetime.fromisoformat(last.replace("Z", "+00:00")):
            continue
        updates[key] = units
        if not old:
            price = row.get("salePrice")
            if type(price) not in (int, float) or not 0 < price <= 1000000:
                raise ValueError("Producto nuevo sin precio de venta aprobado: "+key)
            if not all(isinstance(row.get(f), str) and row[f].strip() for f in ("name", "category", "subcategory")):
                raise ValueError("Producto nuevo sin categoría o nombre: "+key)
            photo = row.get("photo", "")
            if photo and not photo.startswith("https://"):
                raise ValueError("URL de foto inválida")
            new.append(dict(id=key, name=row["name"], code=code, category=row["category"],
                            subcategory=row["subcategory"], price=price, photo=photo,
                            description=row.get("description", ""), freeShipping=False,
                            soldOut=False, stock=units, stockVerifiedAt=stamp.isoformat()))
    # Validate entire feed before writing any files.
    for key, units in updates.items():
        stock["units"][key] = units
        dates[key] = stamp.isoformat()
    if new:
        path = "data/catalogo-"+stamp.strftime("%Y%m%d")+"-novedades.json"
        chunk = parts.get(path, {"supplemental": True, "products": []})
        chunk["products"] = new + chunk["products"]
        write(path, chunk)
        if path not in meta["parts"]:
            meta["parts"].insert(0, path)
        meta["count"] = len(known)+len(new)
        meta["generatedAt"] = stamp.date().isoformat()
        write("data/meta.json", meta)
    write("data/stock-proveedor.json", stock)
    print(f"{len(updates)} existencias verificadas; {len(new)} productos nuevos")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", help="Archivo JSON o URL HTTPS autorizada")
    arg = parser.parse_args().source
    if arg.startswith("https://"):
        with urllib.request.urlopen(arg, timeout=40) as response:
            sync(json.load(response))
    else:
        sync(json.loads(Path(arg).read_text()))
