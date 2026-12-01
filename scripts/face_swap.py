import sys
import cv2
from insightface.app import FaceAnalysis
from insightface import model_zoo

MODEL = r"C:\Users\PC\.insightface\models\inswapper_128.onnx"

def main(face_path: str, target_path: str, output_path: str):
    app = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
    app.prepare(ctx_id=-1, det_size=(320, 320))
    swapper = model_zoo.get_model(MODEL, providers=["CPUExecutionProvider"])
    source = app.get(cv2.imread(face_path))
    target_image = cv2.imread(target_path)
    targets = app.get(target_image)
    if not source: raise RuntimeError("Không tìm thấy khuôn mặt người mẫu đã chọn.")
    if not targets: raise RuntimeError("Không tìm thấy khuôn mặt trong ảnh sản phẩm.")
    result = swapper.get(target_image, max(targets, key=lambda face: face.bbox[2] - face.bbox[0]), source[0], paste_back=True)
    if not cv2.imwrite(output_path, result): raise RuntimeError("Không thể lưu ảnh đã thay mặt.")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
