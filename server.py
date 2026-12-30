#!/usr/bin/env python3
"""Static server with cached neural text-to-speech for 小小学习乐园."""

import argparse
import asyncio
import hashlib
import json
import os
import re
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from edge_tts import Communicate


ROOT = Path(__file__).resolve().parent
CACHE_DIR = ROOT / ".tts-cache"
VOICES = {
    "zh": ("zh-CN-XiaoxiaoNeural", "-10%"),
    "en": ("en-US-JennyNeural", "-18%"),
}
MAX_TEXT_LENGTH = 500
_generation_lock = threading.Lock()


def speech_config(lang):
    language = (lang or "zh-CN").lower()
    key = "en" if language.startswith("en") else "zh"
    return key, *VOICES[key]


def cache_key(text, lang, rate):
    payload = json.dumps({"text": text, "lang": lang.lower(), "rate": rate},
                         ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def save_speech(text, voice, rate, destination):
    await Communicate(text, voice=voice, rate=rate).save(str(destination))


def ensure_audio(text, lang):
    language, voice, rate = speech_config(lang)
    key = cache_key(text, language, rate)
    target = CACHE_DIR / (key + ".mp3")
    if target.exists() and target.stat().st_size > 0:
        return target

    # Edge TTS/aiohttp 在首次导入时不是完全线程安全的，且页面一次只需朗读一句。
    # 串行合成也能避免多个标签页同时触发在线请求。
    with _generation_lock:
        if target.exists() and target.stat().st_size > 0:
            return target
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        temp = CACHE_DIR / (key + ".tmp-" + str(threading.get_ident()))
        try:
            asyncio.run(save_speech(text, voice, rate, temp))
            if not temp.exists() or temp.stat().st_size == 0:
                raise RuntimeError("语音服务没有返回音频")
            os.replace(str(temp), str(target))
        finally:
            try:
                temp.unlink()
            except FileNotFoundError:
                pass
    return target


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        super().end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/tts":
            self.handle_tts(parsed)
            return
        if parsed.path == "/api/health":
            self.send_json(HTTPStatus.OK, {"ok": True, "tts": True})
            return
        super().do_GET()

    def translate_path(self, path):
        resolved = Path(super().translate_path(path)).resolve()
        blocked = (
            ROOT / ".git", ROOT / ".venv", ROOT / ".tts-cache",
            ROOT / "tests", ROOT / "server.py",
        )
        if any(resolved == item or item in resolved.parents for item in blocked):
            return str(ROOT / "__not_found__")
        return str(resolved)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_tts(self, parsed):
        query = parse_qs(parsed.query)
        text = (query.get("text") or [""])[0].strip()
        lang = (query.get("lang") or ["zh-CN"])[0]
        if not text:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "缺少朗读文本"})
            return
        if len(text) > MAX_TEXT_LENGTH:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "朗读文本过长"})
            return
        if not re.match(r"^[a-zA-Z]{2}(?:-[a-zA-Z]{2})?$", lang):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "不支持的语言"})
            return
        try:
            audio_path = ensure_audio(text, lang)
        except Exception as exc:
            self.log_error("TTS generation failed: %s", exc)
            self.send_json(HTTPStatus.BAD_GATEWAY, {"error": "在线语音暂时不可用"})
            return

        size = audio_path.stat().st_size
        start, end = 0, size - 1
        status = HTTPStatus.OK
        range_header = self.headers.get("Range")
        if range_header:
            match = re.match(r"bytes=(\d*)-(\d*)$", range_header.strip())
            if match:
                first, last = match.groups()
                if first:
                    start = int(first)
                    end = int(last) if last else end
                elif last:
                    start = max(0, size - int(last))
                start = max(0, min(start, size - 1))
                end = max(start, min(end, size - 1))
                status = HTTPStatus.PARTIAL_CONTENT
                self.send_response(status)
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            else:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        else:
            self.send_response(status)
        length = end - start + 1
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        self.end_headers()
        with audio_path.open("rb") as audio_file:
            audio_file.seek(start)
            self.wfile.write(audio_file.read(length))


def main():
    parser = argparse.ArgumentParser(description="启动小小学习乐园")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), AppHandler)
    print(f"小小学习乐园已启动：http://{args.host}:{args.port}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
