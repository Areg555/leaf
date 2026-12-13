"""Local English narration. Keep the model warm but never store a reader's text or audio."""
from functools import lru_cache
from importlib.util import find_spec
from io import BytesIO
from pathlib import Path
from threading import Lock
import re
import wave

from flask import Response, abort, request
from request_headers import client_header

MODEL = Path(__file__).resolve().parent / 'instance' / 'kokoro-multi-lang-v1_0'
# Speaker IDs in the sherpa-onnx Kokoro v1.0 release.
VOICES = {'George': 26, 'Heart': 3, 'Emma': 21, 'Michael': 16}
_generation = Lock()


def model_installed(directory=MODEL):
    return ((directory / 'espeak-ng-data').is_dir()
            and all((directory / name).is_file() for name in ('model.onnx', 'voices.bin', 'tokens.txt')))


def available():
    return (find_spec('sherpa_onnx') is not None and find_spec('numpy') is not None
            and model_installed())


@lru_cache(maxsize=1)
def _engine():
    import sherpa_onnx as so

    kokoro = so.OfflineTtsKokoroModelConfig(
        model=str(MODEL / 'model.onnx'), voices=str(MODEL / 'voices.bin'),
        tokens=str(MODEL / 'tokens.txt'), data_dir=str(MODEL / 'espeak-ng-data'),
        lang='en',
    )
    config = so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4))
    if not config.validate():
        raise RuntimeError('Incomplete narrator model')
    return so.OfflineTts(config)


def render(text, voice, paragraph):
    import numpy as np

    # Keep the punctuation that gives questions, asides, and dialogue their cadence.
    text = re.sub(r'\s+', ' ', text).strip().replace('…', '...').replace('—', ' — ')
    text = text.translate(str.maketrans({'“': '', '”': '', '"': '', '’': "'", '‘': "'"}))
    if not any(c.isalnum() for c in text):
        raise ValueError('Nothing to read')
    if text.isupper() and len(text.split()) > 1:
        text = text.capitalize()
    speech = _engine().generate(text, sid=VOICES[voice], speed=0.96)
    samples = speech.samples
    rate = speech.sample_rate
    active = np.flatnonzero(np.abs(samples) > 0.003)
    if not len(active):
        raise ValueError('No audible speech')
    # Keep a little breath around the words and a longer beat at paragraph boundaries.
    start = max(0, active[0] - int(rate * 0.05))
    end = active[-1] + int(rate * 0.09)
    pcm = (np.clip(samples[start:end], -1, 1) * 32767).astype('<i2')
    pause = 0.44 if paragraph else 0.20 if text.endswith(('.', '?', '!', '”', '"')) else 0.06
    output = BytesIO()
    with wave.open(output, 'wb') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(pcm.tobytes() + bytes(2 * int(rate * pause)))
    return output.getvalue()


def narrate():
    if request.remote_addr not in ('127.0.0.1', '::1') or client_header('Request') != '1':
        abort(403)
    if not available():
        abort(503, 'Story voices are unavailable.')
    request.max_content_length = 4096
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400)
    text, voice, paragraph = data.get('text'), data.get('voice'), data.get('paragraph', False)
    if (not isinstance(text, str) or not text.strip() or len(text) > 300 or '\x00' in text
            or not isinstance(voice, str) or voice not in VOICES or type(paragraph) is not bool):
        abort(400, 'Invalid narration request.')
    if not _generation.acquire(timeout=8):
        abort(503, 'The narrator is busy.')
    try:
        return Response(render(text, voice, paragraph), mimetype='audio/wav')
    except (ImportError, OSError, RuntimeError, ValueError):
        abort(503, 'Could not narrate this passage.')
    finally:
        _generation.release()
