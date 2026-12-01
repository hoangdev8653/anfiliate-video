"""Split people in a product photo and export transparent PNGs locally."""

import json
import sys
from pathlib import Path

import cv2
from PIL import Image
from insightface.app import FaceAnalysis
from rembg import new_session, remove


def split_bounds(width, faces):
    """Use the midpoint between detected faces as each person's crop boundary."""
    centers = sorted(float((face.bbox[0] + face.bbox[2]) / 2) for face in faces)
    bounds = [0]
    bounds.extend(int((left + right) / 2) for left, right in zip(centers, centers[1:]))
    bounds.append(width)
    return list(zip(bounds[:-1], bounds[1:]))


def main(source_path: str, destination: str):
    image = Image.open(source_path).convert("RGB")
    cv_image = cv2.cvtColor(__import__("numpy").array(image), cv2.COLOR_RGB2BGR)
    analyzer = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
    analyzer.prepare(ctx_id=-1, det_size=(320, 320))
    faces = analyzer.get(cv_image)
    if not faces:
        raise RuntimeError("No face was detected in this image.")

    # A contact sheet may contain many small portraits. Cap it to the three
    # largest faces so it remains a deliberate user-review step.
    faces = sorted(faces, key=lambda face: (face.bbox[2] - face.bbox[0]) * (face.bbox[3] - face.bbox[1]), reverse=True)[:3]
    faces = sorted(faces, key=lambda face: float((face.bbox[0] + face.bbox[2]) / 2))
    session = new_session("u2net_human_seg")
    destination_dir = Path(destination)
    destination_dir.mkdir(parents=True, exist_ok=True)
    result = []
    for index, (left, right) in enumerate(split_bounds(image.width, faces)):
        # Preserve a little room beside each person; the segmentation model
        # removes the room/background from the final transparent PNG.
        padding = max(8, int((right - left) * 0.08))
        crop = image.crop((max(0, left - padding), 0, min(image.width, right + padding), image.height))
        isolated = remove(crop, session=session, alpha_matting=False)
        output = destination_dir / f"{Path(source_path).stem}-{index + 1}.png"
        isolated.save(output, "PNG")
        result.append(output.name)
    print(json.dumps({"images": result, "people": len(result)}))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: isolate_people.py SOURCE_IMAGE OUTPUT_DIRECTORY")
    main(sys.argv[1], sys.argv[2])
