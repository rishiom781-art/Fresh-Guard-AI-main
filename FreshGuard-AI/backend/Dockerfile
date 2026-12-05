FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY FreshGuard-AI/backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu "torch>=2.6,<3" "torchvision>=0.21,<1" \
    && pip install --no-cache-dir -r requirements.txt
COPY FreshGuard-AI/backend/ .
COPY models/tomato/ /models/tomato/
ENV TOMATO_CLASSIFIER_PATH=/models/tomato/ripeness_yolo26s-cls_best.pt \
    TOMATO_DETECTOR_PATH=/models/tomato/detector_yolo26s_best.pt

EXPOSE 10000
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-10000}"]
