"""
Módulo 1.3: Motor Local de Transcrição de Voz (Speech-to-Text 100% Offline)
---------------------------------------------------------------------------
Usa `faster-whisper` (CTranslate2 quantizado em int8) rodando localmente em CPU/GPU
para transcrever áudios gravados em qualquer navegador moderno (`MediaRecorder`:
WebM/Opus no Chrome/Brave/Edge, Ogg/Opus no Firefox, MP4/AAC no Safari) sem tocar
na chave de API da LLM configurada pelo usuário.
"""

from __future__ import annotations
import io
import os
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Any, Dict, Optional

from agent.schemas import DATA_DIR, get_config

WHISPER_MODELS_DIR = DATA_DIR / "whisper_models"
DEFAULT_WHISPER_MODEL = "small"

HAS_FASTER_WHISPER = False
try:
    import numpy as np  # type: ignore
    from faster_whisper import WhisperModel  # type: ignore
    from faster_whisper.audio import decode_audio  # type: ignore

    HAS_FASTER_WHISPER = True
except Exception:
    HAS_FASTER_WHISPER = False


class SpeechTranscriptionError(Exception):
    """Erro amigável durante decodificação ou transcrição local de áudio."""


_MODEL_LOCK = threading.Lock()
_MODEL_INSTANCE: Any = None
_MODEL_LOADED_NAME: Optional[str] = None


def get_configured_whisper_model() -> str:
    env_model = os.environ.get("CVFORGE_WHISPER_MODEL", "").strip()
    if env_model:
        return env_model
    cfg = get_config()
    return str(cfg.get("whisper_model") or DEFAULT_WHISPER_MODEL).strip() or DEFAULT_WHISPER_MODEL


def _is_model_cached(model_name: str) -> bool:
    if not WHISPER_MODELS_DIR.is_dir():
        return False
    safe_slug = f"models--Systran--faster-whisper-{model_name}"
    candidate = WHISPER_MODELS_DIR / safe_slug / "snapshots"
    if candidate.is_dir():
        for snap in candidate.iterdir():
            if (snap / "model.bin").is_file():
                return True
    return False


def get_speech_status() -> Dict[str, Any]:
    model_name = get_configured_whisper_model()
    return {
        "available": HAS_FASTER_WHISPER,
        "engine": "faster-whisper" if HAS_FASTER_WHISPER else "unavailable",
        "model": model_name,
        "model_cached": _is_model_cached(model_name),
    }


def _load_whisper_model(model_name: str) -> Any:
    global _MODEL_INSTANCE, _MODEL_LOADED_NAME

    if not HAS_FASTER_WHISPER:
        raise SpeechTranscriptionError(
            "O motor offline faster-whisper não está instalado neste ambiente Python. "
            "Inicie pelo script ./run_cvforge.sh (ou instale com .venv/bin/pip install faster-whisper)."
        )

    with _MODEL_LOCK:
        if _MODEL_INSTANCE is not None and _MODEL_LOADED_NAME == model_name:
            return _MODEL_INSTANCE

        WHISPER_MODELS_DIR.mkdir(parents=True, exist_ok=True)
        cached = _is_model_cached(model_name)
        cpu_threads = max(2, min(8, (os.cpu_count() or 4)))

        model = None
        if cached:
            try:
                model = WhisperModel(
                    model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=cpu_threads,
                    download_root=str(WHISPER_MODELS_DIR),
                    local_files_only=True,
                )
            except Exception:
                model = None

        if model is None:
            try:
                model = WhisperModel(
                    model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=cpu_threads,
                    download_root=str(WHISPER_MODELS_DIR),
                    local_files_only=False,
                )
            except Exception as exc:
                raise SpeechTranscriptionError(
                    f"Não foi possível carregar/baixar o modelo Whisper '{model_name}': {exc}"
                ) from exc

        _MODEL_INSTANCE = model
        _MODEL_LOADED_NAME = model_name
        return _MODEL_INSTANCE


def _decode_browser_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> Any:
    """
    Decodifica áudio vindo de qualquer navegador (WebM/Opus, Ogg/Opus, MP4/AAC, WAV)
    para um array float32 mono em 16 kHz.
    Usa PyAV em memória primeiro e mantém fallback via ffmpeg caso o container WebM
    do MediaRecorder venha sem cabeçalho de duração.
    """
    try:
        audio = decode_audio(io.BytesIO(audio_bytes), sampling_rate=16000)
        if audio is not None and len(audio) > 0:
            return audio
    except Exception:
        pass

    ffmpeg_exe = shutil.which("ffmpeg")
    if not ffmpeg_exe:
        raise SpeechTranscriptionError(
            "Não foi possível decodificar o áudio enviado pelo navegador."
        )

    ext = ".webm"
    low_mime = (mime_type or "").lower()
    if "ogg" in low_mime:
        ext = ".ogg"
    elif "mp4" in low_mime or "m4a" in low_mime or "aac" in low_mime:
        ext = ".m4a"
    elif "wav" in low_mime:
        ext = ".wav"

    with tempfile.NamedTemporaryFile(suffix=ext, delete=True) as tmp:
        tmp.write(audio_bytes)
        tmp.flush()
        proc = subprocess.run(
            [
                ffmpeg_exe,
                "-nostdin",
                "-loglevel",
                "error",
                "-i",
                tmp.name,
                "-ar",
                "16000",
                "-ac",
                "1",
                "-f",
                "s16le",
                "-",
            ],
            capture_output=True,
            timeout=20,
        )
        if proc.returncode != 0 or not proc.stdout:
            raise SpeechTranscriptionError(
                "Falha ao processar o formato de áudio gravado."
            )
        pcm = np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768.0
        return pcm


def transcribe_audio_bytes(
    audio_bytes: bytes,
    mime_type: str = "audio/webm",
    language: Optional[str] = "pt",
) -> Dict[str, Any]:
    """Transcreve bytes de áudio localmente usando faster-whisper."""
    if not audio_bytes or len(audio_bytes) < 256:
        return {"text": "", "language": language or "pt", "duration": 0.0}

    model_name = get_configured_whisper_model()
    model = _load_whisper_model(model_name)
    audio_array = _decode_browser_audio(audio_bytes, mime_type=mime_type)

    duration_sec = float(len(audio_array)) / 16000.0
    if duration_sec < 0.2:
        return {"text": "", "language": language or "pt", "duration": duration_sec}

    rms = float(np.sqrt(np.mean(np.square(audio_array)))) if len(audio_array) else 0.0
    if rms < 1e-4:
        return {"text": "", "language": language or "pt", "duration": duration_sec}

    lang_arg = (language or "").strip() or None
    if lang_arg and "-" in lang_arg:
        lang_arg = lang_arg.split("-")[0].lower()

    tech_prompt = (
        "Conversa sobre currículo, carreira e engenharia de software: "
        "Python, JavaScript, TypeScript, React, Node.js, FastAPI, PostgreSQL, "
        "Redis, Docker, Kubernetes, AWS, Git, GitHub Actions, CI/CD, API REST, SQL."
    )

    try:
        segments, info = model.transcribe(
            audio_array,
            language=lang_arg,
            beam_size=5,
            temperature=0.0,
            condition_on_previous_text=False,
            no_speech_threshold=0.6,
            vad_filter=True,
            vad_parameters={
                "min_silence_duration_ms": 400,
                "speech_pad_ms": 250,
            },
            initial_prompt=tech_prompt,
        )
        parts = [seg.text.strip() for seg in segments if seg.text and seg.text.strip()]
    except Exception:
        segments, info = model.transcribe(
            audio_array,
            language=lang_arg,
            beam_size=5,
            temperature=0.0,
            condition_on_previous_text=False,
            no_speech_threshold=0.6,
            vad_filter=False,
        )
        parts = [seg.text.strip() for seg in segments if seg.text and seg.text.strip()]

    transcript = " ".join(parts).strip()
    detected_lang = getattr(info, "language", None) or lang_arg or "pt"
    return {
        "text": transcript,
        "language": detected_lang,
        "duration": round(duration_sec, 2),
        "model": model_name,
    }


if __name__ == "__main__":
    target_model = get_configured_whisper_model()
    _load_whisper_model(target_model)
    print(f"Modelo Whisper '{target_model}' pronto em {WHISPER_MODELS_DIR}")

