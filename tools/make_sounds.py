"""Génère les effets sonores du jeu par synthèse (aucune ressource externe).
Usage : python3 tools/make_sounds.py   ->  assets/sounds/*.wav (mono 22 050 Hz, 16 bits)
"""
import os
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "sounds")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def t(d):
    return np.arange(int(SR * d)) / SR


def band(x, lo, hi, order=4):
    sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def low(x, f, order=4):
    return signal.sosfilt(signal.butter(order, f, btype="low", fs=SR, output="sos"), x)


def high(x, f, order=4):
    return signal.sosfilt(signal.butter(order, f, btype="high", fs=SR, output="sos"), x)


def env(n, attack, decay):
    e = np.ones(n)
    a = max(1, int(attack * SR))
    e[:a] = np.linspace(0, 1, a)
    tt = np.arange(n - a) / SR
    e[a:] = np.exp(-tt / decay)
    return e


def save(name, x, gain=0.9):
    x = x / (np.max(np.abs(x)) + 1e-9) * gain
    # fondu de sortie pour éviter les clics
    f = min(len(x), int(0.01 * SR))
    x[-f:] *= np.linspace(1, 0, f)
    wavfile.write(os.path.join(OUT, name + ".wav"), SR, (x * 32767).astype(np.int16))
    print(name, f"{len(x) / SR:.2f}s")


def thud(d, f0, noise_amt, decay):
    tt = t(d)
    n = len(tt)
    # corps qui tombe : basse fréquence avec légère chute de hauteur + bruit sourd
    freq = f0 * (1 + 0.6 * np.exp(-tt / 0.04))
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(n, 0.003, decay)
    nz = low(rng.standard_normal(n), 900) * env(n, 0.001, decay * 0.5) * noise_amt
    return body + nz


def slap(d=0.18, amt=1.0):
    # frappe de l'ukemi : bruit large bande très court
    n = int(SR * d)
    x = band(rng.standard_normal(n), 600, 5500) * env(n, 0.001, 0.025)
    return x * amt


def pad(x, n):
    return np.concatenate([x, np.zeros(max(0, n - len(x)))])[:n]


# chute lourde (ippon) : impact + claque des bras sur le tatami
n = int(SR * 0.9)
x = pad(thud(0.9, 62, 0.8, 0.16), n) + 0.55 * pad(np.concatenate([np.zeros(int(0.012 * SR)), slap(0.2)]), n)
save("impact_heavy", x)

# chute légère (yuko / pas de score)
n = int(SR * 0.6)
x = pad(thud(0.6, 85, 0.6, 0.09), n) + 0.35 * pad(slap(0.15), n)
save("impact_light", x, 0.75)

# froissement du judogi (saisie)
n = int(SR * 0.32)
x = band(rng.standard_normal(n), 900, 6000) * env(n, 0.02, 0.09)
x *= 1 + 0.6 * np.sin(2 * np.pi * 23 * t(0.32))
save("grip", x, 0.6)

# entrée d'une attaque : souffle + tissu
n = int(SR * 0.45)
x = band(rng.standard_normal(n), 300, 3000) * env(n, 0.06, 0.14)
save("whoosh", x, 0.55)

# blocage : choc sourd court
n = int(SR * 0.3)
x = thud(0.3, 110, 0.9, 0.05)
save("block", x, 0.6)

# ambiance du public (boucle de 8 s) : murmure filtré modulé lentement
d = 8.0
n = int(SR * d)
base = low(rng.standard_normal(n), 700) + 0.4 * band(rng.standard_normal(n), 700, 2500)
mod = 0.7 + 0.3 * np.sin(2 * np.pi * t(d) / d * 2) + 0.15 * np.sin(2 * np.pi * t(d) / d * 5 + 1)
x = base * mod
# raccord de boucle : fondu croisé début/fin
cf = int(0.5 * SR)
x[:cf] = x[:cf] * np.linspace(0, 1, cf) + x[-cf:] * np.linspace(1, 0, cf)
x = x[:-cf]
wavfile.write(os.path.join(OUT, "crowd_loop.wav"), SR, (x / np.max(np.abs(x)) * 0.5 * 32767).astype(np.int16))
print("crowd_loop", f"{len(x) / SR:.2f}s")

# acclamations (ippon) : montée de bruit + applaudissements aléatoires
d = 3.2
n = int(SR * d)
tt = t(d)
roar = band(rng.standard_normal(n), 250, 3500) * np.minimum(1, tt / 0.25) * np.exp(-np.maximum(0, tt - 0.8) / 1.0)
claps = np.zeros(n)
for _ in range(420):
    p = int(rng.uniform(0.05, d - 0.2) * SR)
    c = band(rng.standard_normal(int(0.02 * SR)), 1000, 6000) * env(int(0.02 * SR), 0.0005, 0.004)
    claps[p:p + len(c)] += c * rng.uniform(0.3, 1.0) * np.exp(-max(0, p / SR - 1.0) / 1.2)
save("cheer", roar * 0.8 + claps * 0.9)

# réaction moyenne (waza-ari / yuko)
d = 1.6
n = int(SR * d)
tt = t(d)
x = band(rng.standard_normal(n), 300, 3000) * np.minimum(1, tt / 0.15) * np.exp(-tt / 0.6)
save("ooh", x, 0.6)

# gong (fin de combat) : partiels inharmoniques
d = 3.5
tt = t(d)
x = np.zeros(len(tt))
for f, a, dec in [(110, 1.0, 1.6), (163, 0.6, 1.2), (231, 0.45, 0.9), (348, 0.3, 0.7), (517, 0.2, 0.5)]:
    x += a * np.sin(2 * np.pi * f * tt * (1 + 0.002 * np.sin(2 * np.pi * 3 * tt))) * env(len(tt), 0.004, dec)
save("gong", x, 0.8)

# cloche courte (hajime / osaekomi)
d = 0.9
tt = t(d)
x = sum(a * np.sin(2 * np.pi * f * tt) * env(len(tt), 0.002, dec) for f, a, dec in [(880, 1, 0.3), (1320, 0.5, 0.2), (1760, 0.3, 0.12)])
save("bell", x, 0.45)

# bip (secondes d'osaekomi, fin de temps)
tt = t(0.12)
save("beep", np.sin(2 * np.pi * 1000 * tt) * env(len(tt), 0.005, 0.05), 0.35)

# clic d'interface
tt = t(0.06)
save("click", np.sin(2 * np.pi * 1800 * tt) * env(len(tt), 0.001, 0.012) + 0.3 * high(rng.standard_normal(len(tt)), 3000) * env(len(tt), 0.001, 0.005), 0.4)

# pas (suri-ashi) : frottement doux
n = int(SR * 0.16)
save("step", band(rng.standard_normal(n), 400, 2200) * env(n, 0.01, 0.04), 0.25)
