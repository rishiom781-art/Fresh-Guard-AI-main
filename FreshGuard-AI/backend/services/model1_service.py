from pathlib import Path

from core.config import settings
from services.model_manager import model_manager


def predict(image_path: Path) -> dict[str, object]:
    model = model_manager.tomato_classifier
    if model is None:
        raise RuntimeError('Tomato classifier is not loaded')

    predictions = model.predict(source=str(image_path), device='cpu', verbose=False)
    if not predictions or predictions[0].probs is None:
        raise RuntimeError('Tomato classifier returned no class probabilities')

    probabilities = predictions[0].probs
    class_index = int(probabilities.top1)
    names = model.names
    class_name = str(names[class_index] if not isinstance(names, dict) else names[class_index])
    confidence = float(probabilities.top1conf)
    normalized_class = class_name.strip().lower().replace('_', ' ').replace('-', ' ')

    if normalized_class in {'rotten', 'spoiled'}:
        condition = 'Rotten'
        quality_score = 0
        decision = 'REJECT' if confidence >= settings.review_threshold else 'REVIEW'
        defects = ['Rotten tomato detected by the classifier']
    elif normalized_class in {'half ripe', 'half-ripened'}:
        condition = 'Half Ripe'
        quality_score = 50
        decision = 'REVIEW'
        defects = ['Half-ripe tomato requires manual review']
    elif normalized_class in {'ripe', 'riper', 'fresh'}:
        condition = 'Fresh'
        quality_score = 100
        decision = 'ACCEPT' if confidence >= settings.accept_threshold else 'REVIEW'
        defects = (
            []
            if decision == 'ACCEPT'
            else ['Ripe tomato prediction is below the acceptance confidence threshold']
        )
    else:
        raise RuntimeError(f'Tomato classifier returned an unsupported class: {class_name}')

    return {
        'product': 'Tomato',
        'condition': condition,
        'confidence': round(confidence * 100, 1),
        'quality_score': quality_score,
        'grade': 'N/A',
        'decision': decision,
        'defects': defects,
        'details': f'Tomato classifier predicted {class_name} with {confidence:.1%} confidence.',
    }
