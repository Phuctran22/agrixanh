"""Local Multi-Task Deep Learning model (EfficientNet-B0) for Apple Ripeness & Quality.

Trained on:
  - Head 1 (Ripeness, 5 classes: 20%, 40%, 60%, 80%, 100%): APPLE RIPENESS LEVELS IMAGE DATASET
  - Head 2 (Quality, 2 classes: bad, good): Apple Fresh/Defect dataset (train/good, train/bad)

Degrades gracefully to None if PyTorch or the trained checkpoint is unavailable.
"""

from __future__ import annotations

from io import BytesIO
import logging
from pathlib import Path
import threading
import time
from typing import Any

from PIL import Image, ImageOps, UnidentifiedImageError

logger = logging.getLogger(__name__)

RIPENESS_CLASSES = ("20%", "40%", "60%", "80%", "100%")
RIPENESS_VALUES = (20.0, 40.0, 60.0, 80.0, 100.0)
QUALITY_CLASSES = ("bad", "good")

RIPENESS_TO_MATURITY: dict[str, tuple[str, str]] = {
    "20%": ("unripe", "Rất xanh / Quả non (20%)"),
    "40%": ("unripe", "Còn xanh / Chưa chín (40%)"),
    "60%": ("harvest_ready", "Chớm chín / Đạt độ thu hoạch (60%)"),
    "80%": ("ripe", "Chín thương phẩm (80%)"),
    "100%": ("ripe", "Chín đỏ tối ưu / Ăn ngay (100%)"),
}

MODELS_DIR = Path(__file__).resolve().parent.parent / "models_ml"
DEFAULT_CHECKPOINT_PATH = MODELS_DIR / "apple_multitask_efficientnet_b0.pt"

_MODEL_LOCK = threading.Lock()
_LOADED_BUNDLE: dict[str, Any] | None = None
_LOAD_ATTEMPTED = False


def build_apple_multitask_net(*, pretrained_backbone: bool = False):
    """Build EfficientNet-B0 shared backbone with Ripeness (5) + Quality (2) heads."""
    import torch.nn as nn
    from torchvision import models

    class AppleMultiTaskNet(nn.Module):
        def __init__(self) -> None:
            super().__init__()
            weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained_backbone else None
            backbone = models.efficientnet_b0(weights=weights)
            in_features = backbone.classifier[1].in_features
            backbone.classifier = nn.Identity()
            self.backbone = backbone
            self.shared_dropout = nn.Dropout(p=0.30)
            self.ripeness_head = nn.Sequential(
                nn.Linear(in_features, 256),
                nn.SiLU(inplace=True),
                nn.Dropout(p=0.20),
                nn.Linear(256, len(RIPENESS_CLASSES)),
            )
            self.quality_head = nn.Sequential(
                nn.Linear(in_features, 128),
                nn.SiLU(inplace=True),
                nn.Dropout(p=0.25),
                nn.Linear(128, len(QUALITY_CLASSES)),
            )

        def forward(self, x):
            feat = self.shared_dropout(self.backbone(x))
            return self.ripeness_head(feat), self.quality_head(feat)

    return AppleMultiTaskNet()


def _eval_transform():
    from torchvision import transforms

    return transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])


def reset_loaded_model() -> None:
    """Clear singleton cache (useful after retraining a new checkpoint)."""
    global _LOADED_BUNDLE, _LOAD_ATTEMPTED
    with _MODEL_LOCK:
        _LOADED_BUNDLE = None
        _LOAD_ATTEMPTED = False


def _ensure_loaded(checkpoint_path: Path = DEFAULT_CHECKPOINT_PATH) -> dict[str, Any] | None:
    global _LOADED_BUNDLE, _LOAD_ATTEMPTED
    with _MODEL_LOCK:
        if _LOAD_ATTEMPTED:
            return _LOADED_BUNDLE
        _LOAD_ATTEMPTED = True
        if not checkpoint_path.exists():
            logger.info("Apple local CNN checkpoint not found at %s", checkpoint_path)
            return None
        try:
            import torch

            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            ckpt = torch.load(checkpoint_path, map_location=device, weights_only=False)
            model = build_apple_multitask_net(pretrained_backbone=False)
            model.load_state_dict(ckpt["model_state_dict"])
            model.to(device)
            model.eval()
            _LOADED_BUNDLE = {
                "model": model,
                "device": device,
                "transform": _eval_transform(),
                "meta": ckpt.get("meta", {}),
            }
            logger.info("Loaded Apple Multi-Task EfficientNet-B0 on %s", device)
            return _LOADED_BUNDLE
        except Exception as exc:
            logger.warning("Failed to load local Apple CNN model (%s): %s", type(exc).__name__, exc)
            _LOADED_BUNDLE = None
            return None


def predict_apple_local_cnn(
    image_bytes: bytes,
    *,
    checkpoint_path: Path = DEFAULT_CHECKPOINT_PATH,
    use_tta: bool = True,
) -> dict[str, Any] | None:
    """Run fast local inference on an apple photo using the trained EfficientNet-B0 model.

    Returns None safely if PyTorch/checkpoint is unavailable or image_bytes is not a valid image.
    """
    if not image_bytes:
        return None
    bundle = _ensure_loaded(checkpoint_path)
    if bundle is None:
        return None
    try:
        with Image.open(BytesIO(image_bytes)) as src:
            rgb = src.convert("RGB")
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        return None

    t0 = time.perf_counter()
    import torch

    model = bundle["model"]
    device = bundle["device"]
    transform = bundle["transform"]

    tensors = [transform(rgb)]
    if use_tta:
        tensors.append(transform(ImageOps.mirror(rgb)))
    batch = torch.stack(tensors, dim=0).to(device)

    with torch.inference_mode():
        rip_logits, qual_logits = model(batch)
        rip_probs = torch.softmax(rip_logits, dim=-1).mean(dim=0).cpu().tolist()
        qual_probs = torch.softmax(qual_logits, dim=-1).mean(dim=0).cpu().tolist()

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    rip_idx = max(range(len(rip_probs)), key=lambda i: rip_probs[i])
    ripeness_level = RIPENESS_CLASSES[rip_idx]
    ripeness_conf = round(float(rip_probs[rip_idx]), 4)
    ripeness_pct = round(sum(p * v for p, v in zip(rip_probs, RIPENESS_VALUES)), 1)
    mapped_stage, mapped_label = RIPENESS_TO_MATURITY[ripeness_level]

    bad_prob = round(float(qual_probs[0]), 4)
    good_prob = round(float(qual_probs[1]), 4)
    quality_label = "good" if good_prob >= 0.5 else "bad"

    return {
        "model_name": bundle["meta"].get("model_name", "EfficientNet-B0 Multi-Task (AgriXanh)"),
        "model_version": bundle["meta"].get("trained_at", "v1"),
        "device": str(device),
        "ripeness_level": ripeness_level,
        "ripeness_pct": ripeness_pct,
        "ripeness_confidence": ripeness_conf,
        "ripeness_probs": {
            cls: round(float(prob) * 100.0, 1)
            for cls, prob in zip(RIPENESS_CLASSES, rip_probs)
        },
        "mapped_maturity_stage": mapped_stage,
        "mapped_maturity_label": mapped_label,
        "quality_label": quality_label,
        "quality_good_prob": round(good_prob * 100.0, 1),
        "quality_bad_prob": round(bad_prob * 100.0, 1),
        "inference_ms": elapsed_ms,
    }
