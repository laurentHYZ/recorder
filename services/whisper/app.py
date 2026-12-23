"""
Whisper sidecar for Recorder.

One endpoint: POST /transcribe with a multipart file field `audio` (and an
optional `language` form field). Returns {"text": ..., "language": ...}.

Audio is decoded by ffmpeg to 16 kHz mono float32 before transcription — that
sidesteps PyAV version drift inside faster-whisper and accepts whatever the
browser happens to produce (webm/opus, mp4/aac, ogg).
"""

import os
import subprocess
import tempfile

import numpy as np
from faster_whisper import WhisperModel
from flask import Flask, jsonify, request

MODEL_NAME = os.environ.get("WHISPER_MODEL", "small")
DEVICE = os.environ.get("WHISPER_DEVICE", "cpu")
COMPUTE_TYPE = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
BEAM_SIZE = int(os.environ.get("WHISPER_BEAM_SIZE", "1"))
SAMPLE_RATE = 16_000
# When set, /transcribe requires this token in X-Whisper-Token. The app is
# reachable from the internet, so it must not be usable by anyone else.
TOKEN = os.environ.get("WHISPER_TOKEN", "").strip()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 200 * 1024 * 1024

model = WhisperModel(MODEL_NAME, device=DEVICE, compute_type=COMPUTE_TYPE)


def decode(raw_path: str) -> np.ndarray:
    cmd = [
        "ffmpeg", "-nostdin", "-v", "error",
        "-i", raw_path,
        "-f", "f32le", "-ac", "1", "-ar", str(SAMPLE_RATE), "-acodec", "pcm_f32le",
        "pipe:1",
    ]
    out = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
    return np.frombuffer(out.stdout, dtype=np.float32)


@app.get("/")
@app.get("/health")
def health():
    return jsonify(ok=True, model=MODEL_NAME, device=DEVICE)


@app.post("/transcribe")
def transcribe():
    if TOKEN and request.headers.get("X-Whisper-Token") != TOKEN:
        return jsonify(error="unauthorized"), 401

    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return jsonify(error="missing audio file"), 400

    language = (request.form.get("language") or "").strip() or None
    # Optional bias text: helps with domain vocabulary (prices, "euros", "devis").
    prompt = (request.form.get("prompt") or "").strip() or None

    with tempfile.NamedTemporaryFile(suffix=".bin") as tmp:
        upload.save(tmp.name)
        try:
            audio = decode(tmp.name)
        except subprocess.CalledProcessError as err:
            return jsonify(error=f"could not decode audio: {err.stderr.decode()[-300:]}"), 422

    if audio.size < SAMPLE_RATE // 4:  # under 0.25 s — nothing to transcribe
        return jsonify(text="", language=language), 200

    segments, info = model.transcribe(
        audio,
        language=language,
        vad_filter=True,
        beam_size=BEAM_SIZE,
        condition_on_previous_text=False,
        initial_prompt=prompt,
    )
    text = " ".join(segment.text.strip() for segment in segments).strip()

    return jsonify(text=text, language=getattr(info, "language", None))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))
