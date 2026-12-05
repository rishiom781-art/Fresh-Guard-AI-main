from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

from core.config import settings

if TYPE_CHECKING:
    from ultralytics import YOLO


def _normalized_name(name: str) -> str:
    return name.strip().lower().replace('_', ' ').replace('-', ' ')


def _class_names(model: YOLO) -> list[str]:
    names = model.names
    if isinstance(names, dict):
        return [str(name) for name in names.values()]
    return [str(name) for name in names]


class ModelManager:
    def __init__(self) -> None:
        self.tomato_classifier: YOLO | None = None
        self.tomato_detector: YOLO | None = None
        self.status = {'tomato_classifier': 'not_loaded', 'tomato_detector': 'not_loaded'}

    def load(self) -> None:
        classifier_path = Path(settings.tomato_classifier_path).resolve()
        detector_path = Path(settings.tomato_detector_path).resolve()
        if not classifier_path.is_file():
            raise FileNotFoundError(f'Tomato classifier checkpoint not found: {classifier_path}')
        if not detector_path.is_file():
            raise FileNotFoundError(f'Tomato detector checkpoint not found: {detector_path}')

        try:
            from ultralytics import YOLO
        except ImportError as exc:
            raise ImportError(
                'Ultralytics is required for tomato inference. Install backend requirements.'
            ) from exc

        classifier = YOLO(str(classifier_path), task='classify')
        detector = YOLO(str(detector_path), task='detect')
        classifier_names = {_normalized_name(name) for name in _class_names(classifier)}
        detector_names = {_normalized_name(name) for name in _class_names(detector)}
        if not {'half ripe', 'riper', 'rotten'}.issubset(classifier_names):
            raise ValueError(
                'Tomato classifier must contain the half_ripe, riper, and rotten classes'
            )
        if 'tomato' not in detector_names:
            raise ValueError('Tomato detector checkpoint must contain a tomato class')

        self.tomato_classifier = classifier
        self.tomato_detector = detector
        self.status = {
            'tomato_classifier': 'loaded',
            'tomato_detector': 'loaded',
        }


model_manager = ModelManager()
