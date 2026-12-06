#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《钢铁脉冲》宣传片流水线 · 程序化 BGM 合成
生成一段原创硬节拍电子底垫（无版权风险），结构按成片剪辑点切段：
intro → drop → drop2(最亮) → drop → drop3(最重) → build → outro。

用法：
  python tools/capture/bgm-gen.py --out .tmp/capture/bgm/hype.wav --duration 51.4
"""
import argparse
import math
import os

import numpy as np

SR = 44100
BPM = 132.0
SPB = 60.0 / BPM          # 每拍秒数
SPBAR = SPB * 4           # 每小节
STEP = SPB / 4            # 16 分音符

# 段落：起止秒 → 强度标签（对齐成片剪辑点）
SECTIONS = [
    (0.0, 3.2, "intro"),
    (3.2, 8.8, "drop"),
    (8.8, 20.6, "drop2"),
    (20.6, 30.6, "drop"),
    (30.6, 38.8, "drop3"),
    (38.8, 46.8, "build"),
    (46.8, 999.0, "outro"),
]

# A 小调：Am - F - C - G，每和弦两小节
ROOTS = [55.00, 55.00, 87.31, 87.31, 130.81, 130.81, 98.00, 98.00]
CHORDS = [
    [220.00, 261.63, 329.63],   # Am
    [220.00, 261.63, 329.63],
    [174.61, 220.00, 261.63],   # F
    [174.61, 220.00, 261.63],
    [261.63, 329.63, 392.00],   # C
    [261.63, 329.63, 392.00],
    [196.00, 246.94, 293.66],   # G
    [196.00, 246.94, 293.66],
]

rng = np.random.default_rng(20261207)


def sec_at(t):
    for s, e, tag in SECTIONS:
        if s <= t < e:
            return tag
    return "intro"


def env_ad(n, attack=0.002, decay=8.0):
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / attack)
    return a * np.exp(-t * decay)


def kick(dur=0.34):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 170.0 * np.exp(-t * 30.0) + 44.0
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env_ad(n, 0.001, 9.5)


def snare(dur=0.22):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    body = np.sin(2 * np.pi * 185.0 * t) * np.exp(-t * 34.0)
    hp = np.diff(noise, prepend=0.0) * 0.55
    return (hp + body * 0.5) * env_ad(n, 0.001, 20.0)


def hat(dur=0.055, decay=58.0, gain=0.30):
    n = int(dur * SR)
    noise = rng.standard_normal(n)
    hp = np.diff(noise, prepend=0.0)
    return hp * env_ad(n, 0.0008, decay) * gain


def tom(freq, dur=0.28, gain=0.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = freq * (1.0 + 0.7 * np.exp(-t * 16.0))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env_ad(n, 0.001, 11.0) * gain


def saw(freq, dur, gain=0.3, detune=0.006, vib=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k, dt in enumerate((-detune, 0.0, detune)):
        f = freq * (1.0 + dt)
        if vib:
            f = f * (1.0 + vib * np.sin(2 * np.pi * 5.5 * t))
        ph = f * t
        s = 2.0 * (ph - np.floor(ph + 0.5))
        out += s
    out /= 3.0
    # 简易低通（一阶滑动平均）
    kern = 6
    out = np.convolve(out, np.ones(kern) / kern, mode="same")
    fade = np.minimum(1.0, t / 0.006) * np.exp(-t * 2.0)
    return out * fade * gain


def riser(dur, gain=0.16):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    hp = np.diff(noise, prepend=0.0)
    sweep = np.sin(2 * np.pi * (300 + 2600 * (t / dur) ** 2) * t)
    shape = (t / dur) ** 2.2
    return (hp * 0.35 + sweep * 0.65) * shape * gain


def impact(dur=1.5, gain=0.85):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 120.0 * np.exp(-t * 5.0) + 28.0
    ph = 2 * np.pi * np.cumsum(f) / SR
    boom = np.sin(ph) * np.exp(-t * 4.2)
    nz = rng.standard_normal(n) * np.exp(-t * 11.0) * 0.25
    return (boom + nz) * gain


def clap(dur=0.18):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    hp = np.diff(noise, prepend=0.0)
    env = np.exp(-t * 26.0)
    return hp * env * 0.30


def add(buf, sig, at):
    i = int(at * SR)
    if i < 0:
        sig = sig[-i:]
        i = 0
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[:j - i]


def main():
    global BPM, SPB, SPBAR, STEP

    ap = argparse.ArgumentParser(description="合成宣传片 BGM")
    ap.add_argument("--out", default=".tmp/capture/bgm/hype.wav")
    ap.add_argument("--duration", type=float, default=51.4)
    ap.add_argument("--bpm", type=float, default=BPM)
    args = ap.parse_args()

    BPM = args.bpm
    SPB = 60.0 / BPM
    SPBAR = SPB * 4
    STEP = SPB / 4

    total = int(args.duration * SR)
    music = np.zeros(total)
    drums = np.zeros(total)
    bass = np.zeros(total)
    lead = np.zeros(total)
    fx = np.zeros(total)

    steps = int(args.duration / STEP) + 2
    for i in range(steps):
        t = i * STEP
        if t >= args.duration:
            break
        beat = i % 16                      # 16 分网格内的小节位置
        bar = i // 16
        sec = sec_at(t)
        chord = CHORDS[bar % len(CHORDS)]
        root = ROOTS[bar % len(ROOTS)]

        # ---- 底鼓 ----
        if sec in ("drop", "drop2", "drop3"):
            if beat % 4 == 0:
                add(drums, kick(), t)
            if sec == "drop3" and beat % 8 == 6:
                add(drums, kick(0.22) * 0.7, t)
        elif sec == "build":
            if beat % 4 == 0:
                add(drums, kick(), t)
        elif sec == "outro":
            if beat % 8 == 0:
                add(drums, kick(), t)

        # ---- 军鼓 / 拍手 ----
        if sec in ("drop", "drop2", "drop3"):
            if beat % 8 == 4:
                add(drums, snare(), t)
        elif sec == "build":
            if beat % 8 == 4:
                add(drums, snare(0.16) * 0.6, t)

        # ---- 踩镲 ----
        if sec != "intro":
            if beat % 2 == 0:
                add(drums, hat(), t)
            if sec in ("drop2", "drop3") and beat % 2 == 1:
                add(drums, hat(0.13, 16.0, 0.20), t)
        else:
            if beat % 4 == 2:
                add(drums, hat(0.05, 60.0, 0.16), t)

        # ---- 低音 ----
        if sec in ("drop", "drop2", "drop3"):
            if beat % 2 == 0:
                add(bass, saw(root, SPB * 0.62, gain=0.42), t)
            elif beat % 4 == 2:
                add(bass, saw(root * 1.5, SPB * 0.22, gain=0.20), t)
        elif sec == "build":
            if beat % 4 == 0:
                add(bass, saw(root, SPB * 0.5, gain=0.26), t)

        # ---- 琶音 / 主音 ----
        if sec == "drop2":
            if beat % 2 == 0:
                n = chord[(beat // 2) % len(chord)]
                add(lead, saw(n * 2.0, SPB * 0.44, gain=0.17, detune=0.010, vib=0.004), t)
        elif sec == "drop3":
            if beat % 2 == 0:
                n = chord[(beat // 2) % len(chord)]
                add(lead, saw(n * 2.0, SPB * 0.44, gain=0.15, detune=0.009), t)
        elif sec == "drop":
            if beat % 4 == 0:
                n = chord[(beat // 4) % len(chord)]
                add(lead, saw(n * 2.0, SPB * 0.8, gain=0.10), t)
        elif sec == "build":
            if beat % 4 == 0:
                n = chord[(beat // 4) % len(chord)]
                add(lead, saw(n * 2.0, SPB * 0.7, gain=0.09), t)

        # ---- 段落切换：riser + impact ----
        nxt = None
        for s, e, tag in SECTIONS:
            if s > t + 1e-6 and (nxt is None or s < nxt[0]):
                nxt = (s, e, tag)
        if nxt and nxt[0] - t <= SPB * 2.0 and beat % 4 == 0:
            add(fx, riser(max(0.12, nxt[0] - t)), t)

    # 段落起点的重拍冲击
    for s, e, tag in SECTIONS:
        if s <= 0.01:
            continue
        if tag in ("drop", "drop2", "drop3"):
            add(fx, impact(1.4, 0.8), s)
        elif tag == "outro":
            add(fx, impact(1.9, 0.95), s)

    # 鼓组填充：drop3 段落末尾的滚奏
    add(fx, tom(190.0, 0.22, 0.5), 37.4)
    add(fx, tom(165.0, 0.22, 0.5), 37.7)
    add(fx, tom(140.0, 0.26, 0.55), 38.0)

    mix = music + drums * 0.95 + bass * 0.80 + lead * 0.85 + fx
    # 轻微立体声：主音偏右、踩镲偏左
    left = mix + (lead * 0.18)
    right = mix - (drums * 0.10)
    out = np.stack([left, right], axis=1)

    # 整体淡入淡出
    fade_in = int(0.04 * SR)
    fade_out = int(1.2 * SR)
    out[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    out[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]

    # 限幅，避免爆音
    peak = np.max(np.abs(out))
    if peak > 0.92:
        out = out * (0.92 / peak)

    pcm = (out * 32767).astype(np.int16)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    import wave
    with wave.open(args.out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print('[bgm] ' + args.out + '  ' + str(args.duration) + 's  ' +
          str(int(os.path.getsize(args.out) / 1024)) + 'KB  peak=' + str(round(float(peak), 3)))


if __name__ == "__main__":
    main()
