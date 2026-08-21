from pathlib import Path

from PIL import Image, ImageDraw, ImageOps


ROOT = Path(__file__).parent / "properties"
CROP_BOX = (452, 344, 749, 573)
OUTPUT_SIZE = (1188, 916)
SPECIAL_CROPS = {
    "fb-1900378257308057": (430, 450, 770, 705),
}


def main() -> None:
    outputs: list[tuple[str, Path]] = []
    for source in sorted(ROOT.glob("fb-*/photos/pantalla.jpg")):
        with Image.open(source) as image:
            image = image.convert("RGB")
            listing_id = source.parents[1].name
            cropped = image.crop(SPECIAL_CROPS.get(listing_id, CROP_BOX))
            cropped = cropped.resize(OUTPUT_SIZE, Image.Resampling.LANCZOS)
            output = source.with_name("principal.jpg")
            cropped.save(output, quality=88, optimize=True, progressive=True)
            outputs.append((listing_id, output))

    thumb_size = (240, 150)
    cols = 5
    rows = (len(outputs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 260, rows * 185), "#f1eee7")
    draw = ImageDraw.Draw(sheet)
    for index, (listing_id, output) in enumerate(outputs):
        with Image.open(output) as image:
            thumb = ImageOps.fit(image.convert("RGB"), thumb_size, Image.Resampling.LANCZOS)
        x = (index % cols) * 260 + 10
        y = (index // cols) * 185 + 10
        sheet.paste(thumb, (x, y))
        draw.text((x, y + 155), listing_id.replace("fb-", "FB "), fill="#172b31")
    sheet.save(Path(__file__).parent / "contact-sheet.jpg", quality=88, optimize=True)
    print(f"Procesadas {len(outputs)} fotografías")


if __name__ == "__main__":
    main()
