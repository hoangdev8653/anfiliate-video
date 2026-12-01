"""Label imported Shopee gallery images locally with CLIP."""

import json
import sys

import torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor

MODEL_ID = "openai/clip-vit-base-patch32"
LABELS = [
    ("model", "a fashion product photo with a model wearing clothing"),
    ("product", "a clean clothing product catalog photo"),
    ("qr", "a QR code"),
    ("promotion", "a discount voucher or sale advertisement banner"),
    ("info", "a text-heavy size chart or product information graphic"),
    ("video", "a video thumbnail with a play button"),
]


def main(paths: list[str]) -> None:
    processor = CLIPProcessor.from_pretrained(MODEL_ID)
    model = CLIPModel.from_pretrained(MODEL_ID)
    model.eval()
    prompts = [prompt for _, prompt in LABELS]
    results = []
    for path in paths:
        image = Image.open(path).convert("RGB")
        inputs = processor(text=prompts, images=image, return_tensors="pt", padding=True)
        with torch.inference_mode():
            probabilities = model(**inputs).logits_per_image[0].softmax(dim=0)
        index = int(probabilities.argmax())
        label, _ = LABELS[index]
        results.append({"label": label, "confidence": round(float(probabilities[index]), 3)})
    print(json.dumps(results))


if __name__ == "__main__":
    main(sys.argv[1:])
