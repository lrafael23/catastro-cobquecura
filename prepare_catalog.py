import json
import math
import shutil
from pathlib import Path


ROOT = Path(__file__).parent
CATALOG = ROOT / "catalogo.json"
PROPERTIES = ROOT / "properties"
SITE_ASSETS = ROOT / "site" / "assets"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    value = math.sin(d_lat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lng / 2) ** 2
    return radius * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    center = data["meta"]["center"]
    image_dir = SITE_ASSETS / "images"
    image_dir.mkdir(parents=True, exist_ok=True)

    for item in data["properties"]:
        if item.get("lat") is not None and item.get("lng") is not None:
            item["distance_km"] = round(
                haversine_km(center["lat"], center["lng"], item["lat"], item["lng"]), 1
            )
        folder = PROPERTIES / item["id"]
        photos = folder / "photos"
        photos.mkdir(parents=True, exist_ok=True)
        source_ref = item["source_url"]
        if item.get("source_ref"):
            source_ref += f"\n{item['source_ref']}"
        (folder / "fuente.url.txt").write_text(source_ref + "\n", encoding="utf-8")

        principal = photos / "principal.jpg"
        if principal.exists():
            item["image"] = f"assets/images/{item['id']}.jpg"
            shutil.copy2(principal, image_dir / f"{item['id']}.jpg")
        else:
            item["image"] = None

        (folder / "ficha.json").write_text(
            json.dumps(item, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    SITE_ASSETS.mkdir(parents=True, exist_ok=True)
    (SITE_ASSETS / "catalogo.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (ROOT / "catalogo_enriquecido.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Preparadas {len(data['properties'])} carpetas y {len(list(image_dir.glob('*.jpg')))} imágenes")


if __name__ == "__main__":
    main()
