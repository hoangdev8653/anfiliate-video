"""Create a transparent PNG that keeps garments and removes the person/background."""

import json
import sys
from pathlib import Path

import torch
import torch.nn.functional as functional
from PIL import Image, ImageFilter
from transformers import AutoImageProcessor, AutoModelForSemanticSegmentation

MODEL_ID = "mattmdjaga/segformer_b2_clothes"
# Upper clothes, skirt, pants, dress, belt and scarf from the model's label map.
GARMENT_LABELS = {4, 5, 6, 7, 8, 17}


def cutout(source: str, processor, model):
    source_image = Image.open(source).convert("RGBA")
    inputs = processor(images=source_image.convert("RGB"), return_tensors="pt")
    with torch.inference_mode():
        logits = model(**inputs).logits
    logits = functional.interpolate(logits, size=(source_image.height, source_image.width), mode="bilinear", align_corners=False)
    labels = logits.argmax(dim=1)[0].cpu().numpy()

    import numpy as np
    mask = np.isin(labels, list(GARMENT_LABELS))
    alpha = Image.fromarray((mask.astype("uint8") * 255), "L")
    # A small blur prevents harsh, jagged garment edges in the exported PNG.
    alpha = alpha.filter(ImageFilter.GaussianBlur(radius=1.2))
    source_image.putalpha(alpha)
    # Prefer one centered garment instead of a contact sheet of small thumbnails.
    height, width = mask.shape
    total = max(int(mask.sum()), 1)
    center = int(mask[:, int(width * .18):int(width * .88)].sum()) / total
    coverage = int(mask.sum()) / (height * width)
    score = center * 2 + min(coverage, .30)
    return source_image, score


def main(sources: list[str], destination: str) -> None:
    processor = AutoImageProcessor.from_pretrained(MODEL_ID)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL_ID)
    model.eval()
    results = [cutout(source, processor, model) for source in sources]
    selected = max(range(len(results)), key=lambda index: results[index][1])
    Path(destination).parent.mkdir(parents=True, exist_ok=True)
    results[selected][0].save(destination, "PNG")
    print(json.dumps({"selected": selected, "count": len(sources)}))


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit("Usage: garment_cutout.py OUTPUT_PNG INPUT_IMAGE [INPUT_IMAGE ...]")
    main(sys.argv[2:], sys.argv[1])
