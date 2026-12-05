import sys
from types import ModuleType, SimpleNamespace

from PIL import Image

from services import inspection_service
from services import model_manager as model_manager_module
from services import model1_service, model2_service
from services.model_manager import ModelManager, model_manager


class TomatoClassifier:
    names = {0: 'half_ripe', 1: 'riper', 2: 'rotten'}

    def __init__(self, class_id=1, confidence=0.9):
        self.predict_kwargs = None
        self.class_id = class_id
        self.confidence = confidence

    def predict(self, **kwargs):
        self.predict_kwargs = kwargs
        probabilities = SimpleNamespace(top1=self.class_id, top1conf=self.confidence)
        return [SimpleNamespace(probs=probabilities)]


class ListValues(list):
    def tolist(self):
        return list(self)


class TomatoDetector:
    names = {0: 'tomato', 1: 'person'}

    def __init__(self, scores=(0.9, 0.2)):
        self.predict_kwargs = None
        self.scores = scores

    def predict(self, **kwargs):
        self.predict_kwargs = kwargs
        boxes = SimpleNamespace(
            xyxy=ListValues([[1.0, 2.0, 10.0, 12.0], [3.0, 4.0, 8.0, 9.0]]),
            conf=ListValues(self.scores),
            cls=ListValues([0, 0]),
        )
        return [SimpleNamespace(boxes=boxes)]


def test_model_manager_loads_only_tomato_checkpoints(tmp_path, monkeypatch):
    classifier_path = tmp_path / 'classifier.pt'
    detector_path = tmp_path / 'detector.pt'
    classifier_path.touch()
    detector_path.touch()
    calls = []

    def load_yolo(path, task):
        calls.append((path, task))
        names = {0: 'half_ripe', 1: 'riper', 2: 'rotten'} if task == 'classify' else {0: 'tomato'}
        return SimpleNamespace(names=names)

    monkeypatch.setattr(
        model_manager_module,
        'settings',
        SimpleNamespace(
            tomato_classifier_path=str(classifier_path),
            tomato_detector_path=str(detector_path),
        ),
    )
    ultralytics = ModuleType('ultralytics')
    ultralytics.YOLO = load_yolo
    monkeypatch.setitem(sys.modules, 'ultralytics', ultralytics)
    manager = ModelManager()

    manager.load()

    assert calls == [(str(classifier_path), 'classify'), (str(detector_path), 'detect')]
    assert manager.status == {'tomato_classifier': 'loaded', 'tomato_detector': 'loaded'}


def test_ripe_tomato_is_accepted_when_confident(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato.png'
    Image.new('RGB', (32, 32), 'green').save(image_path)
    model = TomatoClassifier()
    monkeypatch.setattr(model_manager, 'tomato_classifier', model)

    result = model1_service.predict(image_path)

    assert result['product'] == 'Tomato'
    assert result['condition'] == 'Fresh'
    assert result['decision'] == 'ACCEPT'
    assert model.predict_kwargs == {
        'source': str(image_path),
        'device': 'cpu',
        'verbose': False,
    }


def test_half_ripe_tomato_requires_manual_review(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato.png'
    Image.new('RGB', (32, 32), 'green').save(image_path)
    monkeypatch.setattr(model_manager, 'tomato_classifier', TomatoClassifier(class_id=0))

    result = model1_service.predict(image_path)

    assert result['condition'] == 'Half Ripe'
    assert result['decision'] == 'REVIEW'
    assert result['quality_score'] == 50


def test_low_confidence_ripe_tomato_requires_review(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato.png'
    Image.new('RGB', (32, 32), 'green').save(image_path)
    monkeypatch.setattr(model_manager, 'tomato_classifier', TomatoClassifier(confidence=0.7))

    result = model1_service.predict(image_path)

    assert result['condition'] == 'Fresh'
    assert result['decision'] == 'REVIEW'
    assert result['defects']


def test_rotten_tomato_is_rejected_when_confident(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato.png'
    Image.new('RGB', (32, 32), 'red').save(image_path)
    monkeypatch.setattr(model_manager, 'tomato_classifier', TomatoClassifier(class_id=2))

    result = model1_service.predict(image_path)

    assert result['condition'] == 'Rotten'
    assert result['decision'] == 'REJECT'
    assert result['quality_score'] == 0


def test_batch_inspection_returns_tomato_detector_boxes(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato-batch.png'
    Image.new('RGB', (32, 32), 'red').save(image_path)
    model = TomatoDetector()
    monkeypatch.setattr(model_manager, 'tomato_detector', model)

    result = model2_service.predict(image_path)

    assert result['product'] == 'Tomato'
    assert result['decision'] == 'REVIEW'
    assert result['items'] == [{
        'class_id': 0,
        'label': 'tomato',
        'confidence': 90.0,
        'x': 1.0,
        'y': 2.0,
        'width': 9.0,
        'height': 10.0,
    }]
    assert 'Tomato detector returned 1 detection(s)' in result['details']
    assert model.predict_kwargs == {
        'source': str(image_path),
        'classes': [0],
        'conf': 0.01,
        'iou': 0.45,
        'imgsz': 640,
        'device': 'cpu',
        'verbose': False,
    }


def test_batch_inspection_reports_low_confidence_tomato_candidates(tmp_path, monkeypatch):
    image_path = tmp_path / 'tomato-batch.png'
    Image.new('RGB', (32, 32), 'brown').save(image_path)
    monkeypatch.setattr(model_manager, 'tomato_detector', TomatoDetector(scores=(0.2, 0.1)))

    result = model2_service.predict(image_path)

    assert result['items'] == []
    assert result['condition'] == '0 tomato object(s) detected'
    assert 'highest tomato candidate scored 20.0%' in result['details']


def test_inspection_type_routes_to_only_its_model(tmp_path, monkeypatch):
    image_path = tmp_path / 'image.png'
    monkeypatch.setattr(inspection_service, 'predict_freshness', lambda _: {'model': 'tomato'})
    monkeypatch.setattr(inspection_service, 'predict_defects', lambda _: {'model': 'tomato batch'})

    assert inspection_service.inspect_image(image_path, 'single') == {'model': 'tomato'}
    assert inspection_service.inspect_image(image_path, 'box') == {'model': 'tomato batch'}
