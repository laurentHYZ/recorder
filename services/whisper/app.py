"""
Whisper sidecar for Recorder.

One endpoint: POST /transcribe with a multipart file field `audio` (and an
optional `language` form field). Returns {"text": ..., "language": ...}.

Runs faster-whisper on CPU with int8 quantization: a 30 s note takes a few
seconds on a normal VPS core, and the model stays warm between requests.
"""

import os
import tempfile

from faster_whisper import WhisperModel
from flask import Flask, jsonify, request
from werkzeug.utils import secure_filename

MODEL_NAME = os.environ.get("WHISPER_MODEL", "small")
DEVICE = os.environ.get("WHISPER_DEVICE", "cpu")
COMPUTE_TYPE = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
BEAM_SIZE = int(os.environ.get("WHISPER_BEAM_SIZE", "1"))

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 200 * 1024 * 1024

model = WhisperModel(MODEL_NAME, device=DEVICE, compute_type=COMPUTE_TYPE)


@app.get("/health")
def health():
    return jsonify(ok=True, model=MODEL_NAME, device=DEVICE)


@app.post("/transcribe")
def transcribe():
    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return jsonify(error="missing audio file"), 400

    language = (request.form.get("language") or "").strip() or None

    with tempfile.NamedTemporaryFile(suffix=os.path.splitext(secure_filename(upload.filename))[1] or ".webm") as tmp:
        upload.save(tmp.name)
        segments, info = model.transcribe(
            tmp.name,
            language=language,
            vad_filter=True,
            beam_size=BEAM_SIZE,
            condition_on_previous_text=False,
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()

    return jsonify(text=text, language=getattr(info, "language", None))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))
