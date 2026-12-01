"""Create a transparent PNG that keeps garments and removes the person/background."""

import sys
from pathlib import Path

import torch
import torch.nn.functional as functional
from PIL import Image, ImageFilter
from transformers import AutoImageProcessor, AutoModelForSemanticSegmentation

MODEL_ID = "mattmdjaga/segformer_b2_clothes"
# Upper clothes, skirt, pants, dress, belt and scarf from the model's label map.
GARMENT_LABELS = {4, 5, 6, 7, 8, 17}


def main(source: str, destination: str) -> None:
    source_image = Image.open(source).convert("RGBA")
    processor = AutoImageProcessor.from_pretrained(MODEL_ID)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL_ID)
    model.eval()

    inputs = processor(images=source_image.convert("RGB"), return_tensors="pt")
    with torch.inference_mode():
        logits = model(**inputs).logits
    logits = functional.interpolate(logits, size=(source_image.height, source_image.width), mode="bilinear", align_corners=False)
    labels = logits.argmax(dim=1)[0].cpu().numpy()

    alpha = Image.fromarray((__import__("numpy").isin(labels, list(GARMENT_LABELS)).astype("uint8") * 255), "L")
    # A small blur prevents harsh, jagged garment edges in the exported PNG.
    alpha = alpha.filter(ImageFilter.GaussianBlur(radius=1.2))
    source_image.putalpha(alpha)
    Path(destination).parent.mkdir(parents=True, exist_ok=True)
    source_image.save(destination, "PNG")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: garment_cutout.py INPUT_IMAGE OUTPUT_PNG")
    main(sys.argv[1], sys.argv[2])
