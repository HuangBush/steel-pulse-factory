#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《钢铁脉冲》宣传片 · 旁白合成
用 edge-tts 生成中文语音（mp3），逐行输出 + manifest.json。

用法：
  python tools/capture/tts.py --script tools/capture/sample.json --outdir .tmp/capture/voice
"""
import argparse
import asyncio
import json
import os
import sys

import edge_tts


async def synth_line(line, outdir, default_voice, default_rate):
    lid = line["id"]
    text = line["text"]
    voice = line.get("voice", default_voice)
    rate = line.get("rate", default_rate)
    volume = line.get("volume", "+0%")
    pitch = line.get("pitch", "+0Hz")
    out = os.path.join(outdir, lid + ".mp3")
    comm = edge_tts.Communicate(text, voice, rate=rate, volume=volume, pitch=pitch)
    await comm.save(out)
    return {
        "id": lid,
        "file": out,
        "bytes": os.path.getsize(out),
        "text": text,
        "voice": voice,
    }


def main():
    ap = argparse.ArgumentParser(description="生成中文旁白")
    ap.add_argument("--script", required=True, help="剧本 JSON（含 narration 数组）")
    ap.add_argument("--outdir", required=True, help="输出目录")
    ap.add_argument("--voice", default="", help="默认音色，如 zh-CN-YunxiNeural")
    ap.add_argument("--rate", default="", help="默认语速，如 +6%")
    args = ap.parse_args()

    with open(args.script, "r", encoding="utf-8") as f:
        data = json.load(f)

    narration = data.get("narration") or []
    vconf = data.get("voice") or {}
    default_voice = args.voice or vconf.get("name") or "zh-CN-YunxiNeural"
    default_rate = args.rate or vconf.get("rate") or "+0%"

    os.makedirs(args.outdir, exist_ok=True)

    async def run():
        results = []
        for line in narration:
            r = await synth_line(line, args.outdir, default_voice, default_rate)
            print("[tts] " + r["id"] + "  " + str(r["bytes"]) + "B  " + line["text"][:28], flush=True)
            results.append(r)
        return results

    results = asyncio.run(run())

    manifest = os.path.join(args.outdir, "manifest.json")
    with open(manifest, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(json.dumps({"ok": True, "manifest": manifest, "count": len(results)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
