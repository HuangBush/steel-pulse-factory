#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成音色对比样本：同一段口播，用不同 edge-tts 音色各出一版，方便直接试听挑人。
用法：python tools/capture/voice-test.py --outdir .tmp/capture/voice-test
"""
import argparse
import asyncio
import os

import edge_tts

LINES = [
    "这周末闲着没事，我用 AI 做了一款游戏出来。",
    "说真的，以前只敢想想的梦想，现在真能做出来了。",
    "游戏已经上线，链接在评论区，点开就能玩，电脑手机都行。",
]

VOICES = [
    ("A-xiaoyi-young-lively", "zh-CN-XiaoyiNeural"),
    ("B-yunxi-young-sunshine", "zh-CN-YunxiNeural"),
    ("C-xiaoxiao-warm", "zh-CN-XiaoxiaoNeural"),
    ("D-yunjian-passion", "zh-CN-YunjianNeural"),
]


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=".tmp/capture/voice-test")
    ap.add_argument("--rate", default="+34%")
    args = ap.parse_args()
    os.makedirs(args.outdir, exist_ok=True)
    for name, voice in VOICES:
        for i, t in enumerate(LINES):
            p = os.path.join(args.outdir, "%s_%d.mp3" % (name, i))
            await edge_tts.Communicate(t, voice, rate=args.rate).save(p)
        print("[voice-test] " + name + "  " + voice)


if __name__ == "__main__":
    asyncio.run(main())
