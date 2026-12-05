import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv


load_dotenv(Path(__file__).resolve().parents[1] / '.env')


def _tomato_model_dir() -> Path:
    for parent in Path(__file__).resolve().parents:
        model_dir = parent / 'models' / 'tomato'
        if model_dir.is_dir():
            return model_dir
    return Path('/models/tomato')


TOMATO_MODEL_DIR = _tomato_model_dir()


def _mongo_database_name() -> str:
    configured_name = os.getenv('MONGODB_DATABASE')
    if configured_name:
        return configured_name
    mongo_uri = os.getenv('MONGODB_URI', 'mongodb://localhost:27017/freshguard')
    return urlparse(mongo_uri).path.lstrip('/') or 'freshguard'


@dataclass(frozen=True)
class Settings:
    mongodb_uri: str = os.getenv('MONGODB_URI', 'mongodb://localhost:27017/freshguard')
    mongodb_database: str = _mongo_database_name()
    jwt_secret: str = os.getenv('JWT_SECRET', 'change-this-development-secret')
    max_upload_size_mb: int = int(os.getenv('MAX_UPLOAD_SIZE_MB', '10'))
    frontend_url: str = os.getenv('FRONTEND_URL', 'http://localhost:3000')
    tomato_classifier_path: str = os.getenv(
        'TOMATO_CLASSIFIER_PATH',
        str(TOMATO_MODEL_DIR / 'ripeness_yolo26s-cls_best.pt'),
    )
    tomato_detector_path: str = os.getenv(
        'TOMATO_DETECTOR_PATH',
        str(TOMATO_MODEL_DIR / 'detector_yolo26s_best.pt'),
    )
    accept_threshold: float = float(os.getenv('ACCEPT_THRESHOLD', '0.85'))
    review_threshold: float = float(os.getenv('REVIEW_THRESHOLD', '0.60'))
    temperature_min_c: float = float(os.getenv('TEMPERATURE_MIN_C', '2'))
    temperature_max_c: float = float(os.getenv('TEMPERATURE_MAX_C', '8'))
    temperature_critical_margin_c: float = float(os.getenv('TEMPERATURE_CRITICAL_MARGIN_C', '5'))
    shock_warning_g: float = float(os.getenv('SHOCK_WARNING_G', '0.8'))
    shock_critical_g: float = float(os.getenv('SHOCK_CRITICAL_G', '1.5'))
    telemetry_device_token: str = os.getenv('TELEMETRY_DEVICE_TOKEN', '')


settings = Settings()
