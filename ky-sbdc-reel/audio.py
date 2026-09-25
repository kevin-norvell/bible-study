"""Synthesizes the reel's soundtrack (120 BPM, cuts on the beat). Usage: python3 audio.py out.wav"""
import sys, wave
import numpy as np

SR, DUR = 48000, 15.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)
sendL = np.zeros(N); sendR = np.zeros(N)
duck = np.ones(N)  # sidechain envelope from kicks


def tt(d):
    return np.arange(int(d * SR)) / SR


def place(sig, t, g=1.0, pan=0.0, send=0.0):
    i = int(t * SR)
    if i >= N or i + len(sig) <= 0:
        return
    j = min(N, i + len(sig))
    s = sig[: j - i]
    gl, gr = g * np.cos((pan + 1) * np.pi / 4) * 1.414, g * np.sin((pan + 1) * np.pi / 4) * 1.414
    L[i:j] += s * gl; R[i:j] += s * gr
    if send:
        sendL[i:j] += s * gl * send; sendR[i:j] += s * gr * send


def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if lo: m *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: m *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, len(x))


def noise(d):
    return rng.standard_normal(int(d * SR))


# ---------- instruments ----------
def kick(big=False):
    t = tt(0.6 if big else 0.42)
    f = 42 + 120 * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * (4.5 if big else 7.5))
    s += fft_filter(rng.standard_normal(len(t)), lo=1500) * np.exp(-t * 260) * 0.35
    return np.tanh(s * 1.6)


def hat(open_=False):
    t = tt(0.25 if open_ else 0.07)
    return fft_filter(rng.standard_normal(len(t)), lo=7000) * np.exp(-t * (18 if open_ else 75))


def clap():
    t = tt(0.3)
    n = fft_filter(noise(0.3), lo=900, hi=5000)
    env = np.exp(-t * 22)
    for d in (0.0, 0.011, 0.022):
        env += 0.6 * np.exp(-np.maximum(t - d, 0) * 140) * (t >= d)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.4
    return n * env * 0.5 + body


def boom(d=2.5):
    t = tt(d)
    f = 30 + 60 * np.exp(-t * 6)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    crash = fft_filter(noise(d), lo=300) * np.exp(-t * 3.5) * 0.35
    return s + crash


def whoosh(d, lo=300, hi=6000, peak=0.8):
    """Filtered noise with a sweeping band, swelling to a peak at `peak` of its length."""
    n = int(d * SR); out = np.zeros(n); hop = 1024; win = np.hanning(2048)
    src = rng.standard_normal(n + 2048)
    for k in range(0, n, hop):
        seg = src[k:k + 2048] * win
        p = min(1, k / n / peak)
        c = lo * (hi / lo) ** p
        X = np.fft.rfft(seg); f = np.fft.rfftfreq(2048, 1 / SR)
        X *= np.exp(-((np.log2(np.maximum(f, 20) / c)) ** 2) / 1.2)
        y = np.fft.irfft(X, 2048)
        e = min(n, k + 2048)
        out[k:e] += y[: e - k]
    x = np.arange(n) / n
    env = np.where(x < peak, (x / peak) ** 2.2, np.exp(-(x - peak) / (1 - peak) * 4))
    return out * env / (np.abs(out).max() + 1e-9)


def blip(freq, d=0.18):
    t = tt(d)
    return (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t)) * np.exp(-t * 28) * np.minimum(1, t * 800)


def tick():
    t = tt(0.02)
    return fft_filter(noise(0.02), lo=2500) * np.exp(-t * 400)


def pad_voice(freq, d):
    t = tt(d)
    s = sum(np.sin(2 * np.pi * freq * (1 + det) * t + ph) for det, ph in ((0, 0), (0.004, 1.1), (-0.0035, 2.3)))
    s += 0.25 * np.sin(2 * np.pi * freq * 2 * t)
    env = np.minimum(1, t / 0.25) * np.minimum(1, (d - t) / 0.35).clip(0)
    return s * env / 3.5


def bass_note(freq, d=0.25):
    t = tt(d)
    s = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t) + 0.15 * np.sin(6 * np.pi * freq * t)
    return np.tanh(s * 1.4) * np.exp(-t * 6) * np.minimum(1, t * 400)


def bell(freq, d=2.5):
    t = tt(d)
    s = np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 3) + 0.25 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * 6)
    return s * np.exp(-t * 2.2) * np.minimum(1, t * 600)


hz = lambda m: 440 * 2 ** ((m - 69) / 12)

# ---------- arrangement ----------
# Intro: streak whoosh + three word slams
place(whoosh(0.5, 200, 8000, 0.85), 0.0, 0.35, pan=-0.3)
for t, big in ((0.5, True), (1.0, False), (1.5, False)):
    place(kick(big), t, 0.95)
    place(clap(), t, 0.35, send=0.5)
place(boom(2.0), 0.5, 0.55, send=0.4)
place(pad_voice(hz(45), 2.0), 0.5, 0.35)       # low A drone under the intro
place(whoosh(0.5, 150, 9000, 0.8), 1.8, 0.55, send=0.3)  # iris zoom

# Groove from the map onward
BARS = [(2.5, 'Am'), (4.5, 'F'), (6.5, 'C'), (8.5, 'G'), (10.5, 'Am'), (12.5, 'F')]
CH = {'Am': [57, 60, 64], 'F': [53, 57, 60], 'C': [60, 64, 67], 'G': [55, 59, 62]}
ROOT = {'Am': 33, 'F': 29, 'C': 36, 'G': 31}
for i, (t0, ch) in enumerate(BARS):
    d = 2.0 if t0 < 12.5 else 0.3
    for m in CH[ch]:
        place(pad_voice(hz(m), d + 0.3), t0, 0.16, pan=(m % 5 - 2) * 0.2, send=0.6)
    for k in range(int(d / 0.25)):
        n = ROOT[ch] + (12 if k % 2 else 0)
        place(bass_note(hz(n)), t0 + k * 0.25, 0.30)

beat = 2.5
while beat < 12.75 - 1e-6:
    place(kick(), beat, 0.9)
    i = int(beat * SR); j = min(N, i + int(0.25 * SR))
    duck[i:j] = np.minimum(duck[i:j], 1 - 0.55 * np.exp(-np.arange(j - i) / SR * 14))
    if (beat - 2.5) % 1.0 == 0.5:
        place(clap(), beat, 0.42, send=0.35)
    place(hat(), beat + 0.25, 0.22, pan=0.3)
    if beat >= 9.5:  # 16ths build
        place(hat(), beat + 0.125, 0.12, pan=-0.3); place(hat(), beat + 0.375, 0.12, pan=-0.3)
    beat += 0.5
place(kick(), 2.25, 0.6)

# Transition whooshes land on each cut
for t_end in (5.0, 6.5, 8.0, 9.5, 11.0):
    place(whoosh(0.4, 250, 7000, 0.82), t_end - 0.36, 0.42, pan=0.4 if t_end % 1 else -0.4, send=0.25)

# Pin pops: rising pentatonic arpeggio
pent = [69, 72, 74, 76, 79]
for i in range(17):
    m = pent[i % 5] + 12 * (i // 5)
    place(blip(hz(min(m, 100))), 2.9 + i * 0.035, 0.10, pan=-0.6 + 1.2 * i / 16, send=0.4)

# Counter ticks, decelerating with the odometers
def ticks(t0, t1, n, g=0.12):
    for k in range(1, n + 1):
        p = 1 - (1 - k / n) ** 0.25  # inverse of outQuart
        place(tick(), t0 + (t1 - t0) * p * 0.98, g, pan=0.2)
ticks(2.6, 3.6, 17)
for s0 in (5.0, 6.5, 8.0, 9.5):
    ticks(s0 + 0.05, s0 + 0.85, 22)

# Service words: hits + riser into the end card
for t in (11.0, 11.5, 12.0):
    place(clap(), t, 0.4, send=0.5)
place(boom(1.2), 11.0, 0.35, send=0.3)
t = tt(1.75)
riser = np.sin(2 * np.pi * np.cumsum(200 + 1400 * (t / t[-1]) ** 2) / SR) * (t / t[-1]) ** 2 * 0.12
riser += whoosh(1.75, 400, 9000, 0.99) * 0.35
place(riser, 11.0, 1.0, send=0.3)

# End card: big hit, resolve to C major, chime on the rule
place(kick(True), 12.8, 1.0)
place(boom(2.2), 12.8, 0.8, send=0.5)
for m in (48, 60, 64, 67, 72):
    place(pad_voice(hz(m), 2.2), 12.8, 0.2, pan=(m % 5 - 2) * 0.2, send=0.7)
place(bass_note(hz(36), 1.8), 12.8, 0.4)
place(bell(hz(84)), 13.3, 0.18, send=0.8)
place(bell(hz(88)), 13.62, 0.12, pan=0.3, send=0.8)

# ---------- mix ----------
L *= duck ** 0.35; R *= duck ** 0.35
ir_t = tt(2.2)
irL = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 3.0)
irR = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 3.0)
def conv(x, ir):
    n = len(x) + len(ir)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
    return y / np.sqrt(np.sum(ir ** 2)) * 0.05
L += conv(sendL, irL); R += conv(sendR, irR)
mix = np.stack([L, R], 1)
mix = np.tanh(mix * 0.9)
mix /= np.abs(mix).max() / 0.89
fade = np.ones(N); fl = int(0.35 * SR); fade[-fl:] = np.linspace(1, 0, fl) ** 1.5
mix *= fade[:, None]
print('rms dBFS', 20 * np.log10(np.sqrt(np.mean(mix ** 2))))

with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
