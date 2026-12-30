#!/usr/bin/env python3
"""Pre-generate static MP3 speech assets for 小小学习乐园.

Uses the same neural voices as server.py (edge-tts) so GitHub Pages and offline
PWA installations can play local static MP3 files without depending on Baidu TTS.

Usage:
  .venv/bin/python scripts/generate_audio.py --scope core
  .venv/bin/python scripts/generate_audio.py --scope full
  .venv/bin/python scripts/generate_audio.py --scope core --dry-run
"""

import argparse
import asyncio
import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICES = {
    "zh": ("zh-CN-XiaoxiaoNeural", "-10%"),
    "en": ("en-US-JennyNeural", "-18%"),
}


def manifest_key(lang_key: str, text: str) -> str:
    return f"{lang_key}|{text.strip()}"


def audio_filename(lang_key: str, text: str) -> str:
    voice, rate = VOICES[lang_key]
    payload = json.dumps(
        {"text": text.strip(), "lang": lang_key, "voice": voice, "rate": rate},
        ensure_ascii=False,
        sort_keys=True,
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]
    return f"{lang_key}-{digest}.mp3"


def read_text(rel_path: str) -> str:
    path = ROOT / rel_path
    return path.read_text(encoding="utf-8") if path.exists() else ""


def add_item(items: dict, lang_key: str, text: str) -> None:
    cleaned = str(text or "").strip()
    if not cleaned:
        return
    items[(lang_key, cleaned)] = True


def collect_items(scope: str) -> list[tuple[str, str]]:
    items: dict[tuple[str, str], bool] = {}

    en_src = read_text("english-course.js")
    if en_src:
        for L, word in re.findall(r"\{L:'([A-Z])',\s*l:'[a-z]',\s*word:'([^']+)'", en_src):
            letter_phrase = f"{L}, {L} is in {word}." if L == "X" else f"{L}, {L} is for {word}."
            add_item(items, "en", letter_phrase)
            add_item(items, "en", f"Letter {L}")
            add_item(items, "en", word)
            add_item(items, "zh", f"大写字母 {L} 的小写朋友是哪一个？")
        for word in re.findall(r"\{en:'([^']+)'", en_src):
            add_item(items, "en", word)
        for audio in re.findall(r"audio:'([^']+)'", en_src):
            add_item(items, "en", audio)
        if "const situations = [" in en_src:
            sit_src = en_src.split("const situations = [", 1)[1].split("];", 1)[0]
            for zh_prompt in re.findall(r"zh:'([^']+)'", sit_src):
                add_item(items, "zh", zh_prompt)
        if "const wordFamilies = [" in en_src:
            wf_src = en_src.split("const wordFamilies = [", 1)[1].split("];", 1)[0]
            for arr in re.findall(r"words:\[([^\]]+)\]", wf_src):
                for w in re.findall(r"'([^']+)'", arr):
                    add_item(items, "en", w)
        for phrase in re.findall(r"'([A-Za-z][^']*[.!?])'\s*:'", en_src):
            add_item(items, "en", phrase)
        for w in re.findall(r"\{w:'([a-z]{3})'", en_src):
            add_item(items, "en", w)
        for s in re.findall(r"\{s:'([^']+)'", en_src):
            add_item(items, "en", s)
        if "const miniBooks = [" in en_src:
            mb_src = en_src.split("const miniBooks = [", 1)[1].split("const dailyRoutine =", 1)[0]
            for sent in re.findall(r"\ben:'([^']+)'", mb_src):
                add_item(items, "en", sent)
            for gloss_block in re.findall(r"glossary:\{([^}]+)\}", mb_src, re.S):
                for gloss_word in re.findall(r"\b([a-z]+):'", gloss_block):
                    add_item(items, "en", gloss_word)
        for name in ("Yao", "Yi", "Shuyao", "Shuyi"):
            add_item(items, "en", f"My name is {name}.")

    py_src = read_text("pinyin-course.js")
    if py_src:
        for sound in re.findall(r"sound:'([^']+)'", py_src):
            add_item(items, "zh", sound)

    hl_src = read_text("hanzi-learning.js")
    if hl_src:
        for chars_str in re.findall(r"characters:Array\.from\('([^']+)'\)", hl_src):
            for ch in chars_str:
                add_item(items, "zh", ch)
        for ch, sentence in re.findall(r"([\u4e00-\u9fff]):\['[^']+','([^']+)'\]", hl_src):
            add_item(items, "zh", ch)
            add_item(items, "zh", sentence)

    app_src = read_text("app.js")
    if app_src:
        if "const CN_BOOKS = [" in app_src:
            books_src = app_src.split("const CN_BOOKS = [", 1)[1].split("const BOOK_EXTRA_HANZI", 1)[0]
            for text in re.findall(r"\{e:'[^']+',\s*t:'([^']+)'\}", books_src):
                add_item(items, "zh", text)
        if "const ZT_BANK = [" in app_src:
            zt_src = app_src.split("const ZT_BANK = [", 1)[1].split("];", 1)[0]
            for word in re.findall(r"word:'([^']+)'", zt_src):
                add_item(items, "zh", word)
        if "const TONE_BANK = [" in app_src:
            tone_src = app_src.split("const TONE_BANK = [", 1)[1].split("];", 1)[0]
            for w in re.findall(r"\{w:'([^']+)'", tone_src):
                add_item(items, "zh", w)
        if "const MEASURE_BANK = [" in app_src:
            m_src = app_src.split("const MEASURE_BANK = [", 1)[1].split("];", 1)[0]
            for n, m in re.findall(r"n:'([^']+)',\s*m:'([^']+)'", m_src):
                add_item(items, "zh", f"一{m}{n}")
        for bank_name in ("SENSES_BANK", "BODY_BANK", "NATURE_BANK"):
            marker = f"const {bank_name} = ["
            if marker in app_src:
                blk = app_src.split(marker, 1)[1].split("];", 1)[0]
                for q in re.findall(r"q:'([^']+)'", blk):
                    add_item(items, "zh", q)
                for a in re.findall(r"a:'([^']+)'", blk):
                    add_item(items, "zh", a)

    if scope == "full":
        bank_src = read_text("hanzi-bank.js")
        m_bank = re.search(r"window\.CHAR_BANK\s*=\s*(\[.*\]);", bank_src, re.S)
        if m_bank:
            for entry in json.loads(m_bank.group(1)):
                add_item(items, "zh", entry.get("c", ""))
        cur_src = read_text("hanzi-words-curated.js")
        for ch, arr_str in re.findall(r"'([\u4e00-\u9fff])'\s*:\s*\[([^\]]+)\]", cur_src):
            add_item(items, "zh", ch)
            for w in re.findall(r"'([^']+)'", arr_str):
                add_item(items, "zh", w)

    return sorted(items.keys())


async def synthesize_all(
    items: list[tuple[str, str]],
    out_dir: Path,
    manifest_path: Path,
    concurrency: int,
) -> dict[str, str]:
    try:
        from edge_tts import Communicate
    except ImportError as exc:
        raise SystemExit(
            "未安装 edge-tts，请使用项目虚拟环境运行：.venv/bin/python scripts/generate_audio.py"
        ) from exc

    out_dir.mkdir(parents=True, exist_ok=True)
    rel_prefix = out_dir.relative_to(ROOT).as_posix()
    semaphore = asyncio.Semaphore(max(1, concurrency))
    manifest: dict[str, str] = {}
    generated = 0
    skipped = 0
    failed: list[tuple[str, str, str]] = []

    async def worker(lang_key: str, text: str) -> None:
        nonlocal generated, skipped
        fname = audio_filename(lang_key, text)
        target = out_dir / fname
        rel_url = f"{rel_prefix}/{fname}"
        if target.exists() and target.stat().st_size > 0:
            manifest[manifest_key(lang_key, text)] = rel_url
            skipped += 1
            return

        voice, rate = VOICES[lang_key]
        async with semaphore:
            for attempt in range(3):
                temp = out_dir / f"{fname}.tmp-{attempt}"
                try:
                    await Communicate(text, voice=voice, rate=rate).save(str(temp))
                    if temp.exists() and temp.stat().st_size > 0:
                        os.replace(str(temp), str(target))
                        manifest[manifest_key(lang_key, text)] = rel_url
                        generated += 1
                        if (generated + skipped) % 25 == 0:
                            print(
                                f"进度: {generated + skipped}/{len(items)} "
                                f"(新生成 {generated} · 已跳过 {skipped})",
                                flush=True,
                            )
                        return
                except Exception as exc:
                    if attempt == 2:
                        failed.append((lang_key, text, str(exc)))
                    await asyncio.sleep(0.8 * (attempt + 1))
                finally:
                    try:
                        temp.unlink()
                    except FileNotFoundError:
                        pass

    await asyncio.gather(*(worker(lang, text) for lang, text in items))

    ordered = dict(sorted(manifest.items()))
    js_body = (
        "/* 离线静态音频清单：由 scripts/generate_audio.py 自动生成，请勿手工修改。 */\n"
        "window.OFFLINE_AUDIO_MANIFEST = "
        + json.dumps(ordered, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    tmp_manifest = manifest_path.with_suffix(".js.tmp")
    tmp_manifest.write_text(js_body, encoding="utf-8")
    os.replace(str(tmp_manifest), str(manifest_path))

    total_bytes = sum(
        (ROOT / rel_path).stat().st_size
        for rel_path in ordered.values()
        if (ROOT / rel_path).exists()
    )
    print(
        f"完成！共写入 {len(ordered)} 条音频映射（新生成 {generated}，复用 {skipped}，失败 {len(failed)}），"
        f"总计 {total_bytes / (1024 * 1024):.2f} MB。"
    )
    if failed:
        print("以下条目合成失败（可重新运行脚本断点续传）：")
        for lang, text, err in failed[:10]:
            print(f"  [{lang}] {text}: {err}")
    return ordered


def main() -> int:
    parser = argparse.ArgumentParser(description="为小小学习乐园预生成静态离线 MP3 语音")
    parser.add_argument(
        "--scope",
        choices=("core", "full"),
        default="core",
        help="core=英语全套+拼音+14本中文绘本+主题汉字+科学题库；full=追加全部汉字与词库",
    )
    parser.add_argument("--out-dir", default="assets/audio", help="音频输出目录（相对项目根）")
    parser.add_argument("--manifest", default="audio-manifest.js", help="清单 JS 输出路径")
    parser.add_argument("--concurrency", type=int, default=4, help="并发合成数（建议 2-6）")
    parser.add_argument("--dry-run", action="store_true", help="仅统计待生成条目，不访问网络")
    args = parser.parse_args()

    items = collect_items(args.scope)
    zh_count = sum(1 for lang, _ in items if lang == "zh")
    en_count = sum(1 for lang, _ in items if lang == "en")
    print(f"扫描范围 [{args.scope}]：共提取 {len(items)} 条语音（中文 {zh_count} 条，英文 {en_count} 条）")
    if args.dry_run:
        print("示例条目：", items[:8])
        return 0

    asyncio.run(
        synthesize_all(
            items=items,
            out_dir=(ROOT / args.out_dir).resolve(),
            manifest_path=(ROOT / args.manifest).resolve(),
            concurrency=args.concurrency,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
