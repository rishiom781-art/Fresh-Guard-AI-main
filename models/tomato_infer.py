import json
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image
from ultralytics import YOLO

folder = Path(__file__).parent / 'tomato'
weights = folder / 'weights' if (folder / 'weights').exists() else folder
image = Image.open(BytesIO(sys.stdin.buffer.read())).convert('RGB')
detector = YOLO(str(weights / 'detector_yolo26s_best.pt'))
classifier = YOLO(str(weights / 'ripeness_yolo26s-cls_best.pt'))
result = detector.predict(image, conf=0.25, imgsz=640, device='cpu', verbose=False)[0]
tomatoes = []

for box in result.boxes or []:
    x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
    crop = image.crop((x1, y1, x2, y2))
    prediction = classifier.predict(crop, imgsz=160, device='cpu', verbose=False)[0]
    label = prediction.names[int(prediction.probs.top1)].replace('-', '_').replace(' ', '_').lower()
    tomatoes.append({
        'box_2d': [round(y1 * 1000 / image.height), round(x1 * 1000 / image.width),
                   round(y2 * 1000 / image.height), round(x2 * 1000 / image.width)],
        'ripeness': label,
        'confidence': round(float(prediction.probs.top1conf) * 100),
    })
    if len(tomatoes) == 50:
        break

print(json.dumps({'tomatoes': tomatoes}))
