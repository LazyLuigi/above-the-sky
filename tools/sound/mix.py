"""Rebuild the final sound mix from a previous stereo master and eight isolated takes.
The player already ships with the finished mix. See README.md for the input layout.
"""

from pathlib import Path
import argparse
import subprocess
import numpy as np
from scipy import signal, ndimage
from breathing import perform


def render(inputs, destination):
    prior = inputs / "previous"
    takes = inputs / "takes"
    destination.mkdir(parents=True, exist_ok=True)
    out = destination / "film.mp3"
    if out.exists() or (destination / "master.wav").exists():
        raise FileExistsError(
            "Use a new output directory to avoid replacing an existing mix."
        )
    R = 48000
    i = lambda t: round(t * R)
    amp = lambda db: 10.0 ** (db * 0.05)
    db = lambda x: 20 * np.log10(x + 1e-12)

    def load(f):
        if not f.is_file():
            raise FileNotFoundError(
                f"Missing mix input: {f}. See tools/sound/README.md."
            )
        b = subprocess.check_output(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(f),
                "-ac",
                "2",
                "-ar",
                str(R),
                "-f",
                "f32le",
                "-",
            ]
        )
        return np.frombuffer(b, dtype="<f4").reshape(-1, 2).astype(float)

    def take(duration, folder=takes):
        a = folder / f"{duration}s.wav"
        return load(a)

    mix = load(prior / "master.wav")
    assert mix.shape == (i(117), 2)
    # Leave the approved breathing on a protected bus throughout. Re-insert
    # at unity after editing the effects to prevent muffling the performance.
    breath = perform(take(15.5, prior), take(13, prior), R)
    mix[i(91) :] -= breath
    land, boot, ice, wing, pick, cloth = [
        take(d) for d in (4.2, 11.3, 7.8, 4.6, 5.4, 6.3)
    ]
    rng = np.random.default_rng(128062)

    def filt(x, lo, hi, zero=False):
        coeff = signal.butter(2, [lo, hi], fs=R, btype="bandpass", output="sos")
        return (signal.sosfiltfilt if zero else signal.sosfilt)(coeff, x, axis=0)

    def ref(x):
        return np.sqrt(
            np.max(ndimage.uniform_filter1d(x * x, i(0.05), axis=0, mode="constant"))
        )

    def env(t, pts):
        return np.interp(t, *np.asarray(pts).T)

    def eq(a, b, lo, hi, gain, ramp=0.065):
        # Phase-coherent de-emphasis on a limited frequency and time range.
        x = mix[i(a) : i(b)]
        part = filt(x, lo, hi, True) if lo else x.copy()
        t = np.arange(len(x)) / R
        w = np.sin(np.pi * 0.5 * np.minimum(1, np.minimum(t, t[::-1]) / ramp)) ** 2
        x += part * ((amp(gain) - 1) * w[:, None])

    def cue(
        at,
        src,
        a,
        b,
        level,
        pan=0,
        rate=1,
        lo=80,
        hi=8400,
        attack=0.006,
        tail=0.058,
        curve=None,
        spread=0.36,
    ):
        x = src[i(a) : i(b)]
        if rate != 1:
            x = signal.resample_poly(x, 1000, round(rate * 1000), axis=0)
        x = filt(x, lo, hi)
        t = np.arange(len(x)) / R
        x *= (
            np.sin(np.pi * 0.5 * np.minimum(1, np.minimum(t / attack, t[::-1] / tail)))[
                :, None
            ]
            ** 2
        )
        if curve:
            x *= amp(env(t, curve))[:, None]
        mono = x.mean(axis=1, keepdims=True)
        s = ref(mono)
        assert s > 1.0e-6
        stereo = (mono + spread * (x - mono)) * amp(level) / s
        # Equal power panning even for moving near-field sources.
        p = np.repeat(pan, len(t)) if np.isscalar(pan) else env(t, pan)
        stereo *= np.sqrt(np.column_stack([1 - p, 1 + p]))
        j = i(at)
        mix[max(0, j) : j + len(x)] += stereo[max(0, -j) :]

    # The start of the film has the grips, music and breaths printed together.
    # Tuck a compact, low boot layer under the actual crunch, with a different
    # amount of compression for each contact. Avoid doubling the bright spikes.
    feet = [
        30.949,
        31.988,
        32.935,
        33.713,
        34.559,
        35.414,
        36.284,
        37.123,
        37.906,
        38.690,
        39.384,
        40.217,
        40.952,
        41.785,
        42.484,
        43.352,
        44.137,
        45.214,
        46.174,
        47.257,
        48.041,
        48.938,
        49.504,
        50.404,
        51.023,
        51.983,
        52.536,
        53.594,
        54.119,
        55.061,
        55.605,
        56.394,
        56.953,
        57.635,
    ]
    sources = [0.32, 1.19, 2.05, 2.96, 4.07, 6.24, 8.06]
    for times, base in [
        (
            [
                0.09,
                0.812,
                1.711,
                2.42,
                5.89,
                8.38,
                9.24,
                10.48,
                11.12,
                11.87,
                12.86,
                13.61,
                14.53,
                16.02,
            ],
            -27.8,
        ),
        (feet, -25.1),
    ]:
        for n, t in enumerate(times):
            idx = (n * 3 + n // 7) % len(sources)
            s = sources[idx]
            speed = rng.uniform(0.78, 0.97)
            vol = base + rng.uniform(-1.6, 1.0)
            cue(
                t + 0.039 - 0.074 / speed,
                boot,
                s - 0.074,
                s + 0.245,
                vol + 1.4,
                (-1) ** n * 0.105,
                speed,
                68,
                555,
                tail=0.12,
            )
            if idx in [0, 2, 4, 6]:
                cue(
                    t + 0.061,
                    boot,
                    s + 0.04,
                    s + 0.355,
                    vol - 9.0,
                    (-1) ** n * 0.18,
                    speed,
                    420,
                    3200,
                    tail=0.111,
                )
            if n > 1 and base > -27:
                eq(t - 0.015, t + 0.28, 2450, 6600, -1.45, 0.055)
    # The last step plants the pick. The eagle's two nearer calls have sharp
    # peaks around 2.7 kHz, keep their harmonics and the quiet space between.
    cue(58.434, boot, 0.245, 0.643, -25, 0.32, 0.94, 105, 2150)
    for a, b, cut in [
        (63.56, 64.49, -1.65),
        (65.06, 65.94, -1.6),
        (68.70, 69.65, -3.15),
        (69.96, 70.96, -2.85),
    ]:
        eq(a, b, 2090, 3640, cut, 0.105)
    # The shock front still hits at 83.375. A single metallic bite follows
    # the first real collision, then a soft scrape trails right as it recedes.
    cue(84.808, boot, 0.245, 0.655, -21.5, 0.23, 0.853, 101, 2670)
    cue(
        84.832,
        pick,
        2.655,
        2.83,
        -22.3,
        0.26,
        0.671,
        545,
        6800,
        attack=0.003,
        tail=0.061,
    )
    cue(84.911, ice, 1.128, 1.614, -29.0, 0.31, 1.02, 480, 4900)
    cue(
        89.58,
        boot,
        9.717,
        10.448,
        -25.5,
        [(0, 0.16), (0.88, 0.52)],
        0.78,
        500,
        6300,
        attack=0.031,
        tail=0.133,
    )
    cue(90.809, ice, 3.713, 4.508, -28, 0.54, 0.833, 384, 4450, attack=0.01, tail=0.23)
    cue(90.842, pick, 3.021, 3.593, -32, 0.56, 0.681, 346, 4600, tail=0.26)

    # Add a brittle tearing edge and the longer tail of falling snow while
    # keeping the scale in the source avalanche. Shorten the gunshot-like crack.
    eq(93.069, 93.31, 280, 7700, -3.8, 0.028)
    cue(91.706, ice, 0.077, 0.583, -27, -0.32, 0.93, 285, 4700)
    cue(92.28, ice, 1.102, 1.71, -28, 0.25, 0.94, 205, 3400)
    cue(
        93.006,
        ice,
        2.076,
        3.87,
        -22,
        [(0, -0.21), (0.68, 0.35), (1.72, -0.16)],
        0.829,
        163,
        5350,
        tail=0.32,
        curve=[(0, 0), (0.38, 0), (0.88, -4), (1.35, -10), (2.0, -17)],
    )
    # Gloves scrape the crust, with a sleeve movement just ahead of each bite.
    for n, (t, p, s, c) in enumerate(
        [
            (94.12, 0.74, 0.32, 0.92),
            (94.47, -0.74, 2.05, 1.94),
            (94.79, 0.74, 2.96, 3.10),
            (95.15, -0.74, 4.07, 3.48),
        ]
    ):
        eq(t - 0.04, t + 0.28, 1700, 6900, -2.8, 0.036)
        cue(
            t - 0.129,
            cloth,
            c,
            c + 0.245,
            -31 + n * 0.68,
            p * 0.58,
            1.07,
            182,
            5500,
            attack=0.022,
            tail=0.052,
        )
        cue(
            t - 0.041,
            boot,
            s - 0.053,
            s + 0.237,
            -24 + n * 0.53,
            p,
            0.99 + 0.035 * n,
            151,
            4711,
            tail=0.104,
        )
    # Keep the listener inside the hood, away from the open wind on the buried
    # side. Sleeves move across the head on both rolls. Avoid extra body blows.
    for t, p, gain in [
        (96.50, -0.59, -24.3),
        (97.86, -0.66, -28.0),
        (98.39, 0.6, -26.2),
        (102.65, 0.53, -24.4),
        (103.76, -0.55, -27.0),
        (104.38, -0.53, -26.6),
    ]:
        c = rng.choice([0.57, 1.80, 3.26, 4.34, 5.11])
        cue(
            t - 0.1,
            cloth,
            c,
            c + 0.47,
            gain,
            p,
            rng.uniform(0.88, 1.12),
            123,
            4320,
            attack=0.038,
            tail=0.09,
        )
    for a, b in [(96.74, 98.23), (102.32, 102.74), (104.70, 105.30)]:
        eq(a, b, 1490, 13600, -3.5, 0.135)
    for t, pan, src, lv in [
        (95.95, 0.49, 2.04, -24),
        (96.61, -0.37, 6.24, -20.4),
        (102.17, -0.18, 8.06, -21.5),
        (104.642, -0.31, 1.19, -21.0),
    ]:
        cue(
            t - 0.051,
            boot,
            src - 0.046,
            src + 0.34,
            lv,
            pan,
            0.668,
            95,
            3070,
            tail=0.13,
        )
    cue(99.335, cloth, 0.52, 1.13, -32.8, -0.52, 1.2, 180, 4110)
    cue(
        100.38,
        cloth,
        3.10,
        4.18,
        -33,
        [(0, 0.6), (0.6, -0.49), (0.99, -0.2)],
        1.015,
        187,
        5380,
        tail=0.23,
    )
    cue(101.264, cloth, 1.60, 2.30, -32.4, [(0, -0.47), (0.54, 0.55)], 0.92, 178, 5290)
    # Ledge, jacket settling under tension, then feather beats over right ear.
    cue(105.661, boot, 2.904, 3.341, -23, 0.63, 0.95, 127, 5410)
    cue(105.971, boot, 4.009, 4.427, -22.3, -0.67, 0.88, 131, 5820)
    cue(106.03, cloth, 4.29, 5.31, -27.5, -0.14, 0.94, 166, 4550, tail=0.18)
    eq(108.57, 109.48, 0, 0, -3.6, 0.19)
    cue(
        108.49,
        wing,
        0.51,
        2.76,
        -23.3,
        [(0, -0.55), (0.39, -0.18), (0.584, 0.62), (1.30, 0.9)],
        1.846,
        87,
        3300,
        attack=0.053,
        tail=0.245,
        curve=[(0, -8), (0.46, 0), (0.6, 0), (1.1, -5)],
    )
    cue(
        108.53,
        wing,
        0.63,
        2.24,
        -30,
        [(0, -0.57), (0.49, 0.66), (0.93, 0.87)],
        1.676,
        490,
        7170,
        attack=0.046,
        tail=0.22,
    )
    # Natural brittle pressure cracks replace some of the regularly spaced ticks.
    eq(109.74, 111.22, 280, 7110, -6.6, 0.057)
    cue(109.69, ice, 0.082, 0.587, -29.3, 0.51, 0.846, 259, 5250)
    cue(110.017, ice, 1.042, 1.77, -26.5, 0.14, 0.881, 212, 6020)
    cue(
        110.288,
        ice,
        1.775,
        3.736,
        -20.8,
        [(0, 0.54), (0.43, -0.33), (0.76, -0.55), (1.32, 0.58), (2.3, 0.16)],
        0.745,
        146,
        5340,
        tail=0.256,
        curve=[(0, -6), (0.42, -3), (0.77, 0), (0.98, -3), (1.41, -9), (2.45, -23)],
    )
    cue(111.244, cloth, 5.31, 6.26, -28, 0.33, 1.115, 197, 4400, tail=0.17)

    # Camera cuts to black on frame 3376. A thin crust breaks under the back,
    # then the wider body of the coat compresses the deep powder. All three
    # low layers arrive within a single shoulder-to-hip impact, with mono bass.
    black = 3376 / 30
    eq(112.481, 112.557, 0, 0, -4.0, 0.035)
    cue(
        black - 0.055,
        land,
        0.448,
        1.47,
        -16.2,
        0.025,
        0.805,
        44,
        5570,
        attack=0.011,
        tail=0.21,
        spread=0.44,
    )
    cue(
        black - 0.113,
        land,
        0.458,
        0.915,
        -17.35,
        0,
        0.555,
        32,
        175,
        attack=0.025,
        tail=0.23,
        spread=0.0,
    )
    cue(
        black - 0.021,
        boot,
        6.195,
        6.564,
        -20.0,
        -0.07,
        0.759,
        102,
        1080,
        attack=0.015,
        tail=0.193,
    )
    # Deep, sliding compression. Reuse a portion of the buried roll to carry
    # pressure between the initial hit and settling, without a second transient.
    cue(
        black + 0.018,
        mix,
        104.858,
        105.171,
        -21.6,
        0,
        0.79,
        45,
        380,
        attack=0.124,
        tail=0.251,
        spread=0.16,
    )
    # A short crunchy front is still audible on small speakers. Dull the high
    # frequencies as the hood is covered. No long reverberation in deep powder.
    cue(black - 0.049, boot, 1.132, 1.58, -21.45, 0.09, 0.931, 350, 7380, tail=0.181)
    cue(
        black - 0.014,
        ice,
        3.376,
        3.814,
        -23.25,
        -0.27,
        0.727,
        484,
        5280,
        tail=0.23,
        curve=[(0, 0), (0.13, -2), (0.27, -9), (0.6, -18)],
    )
    cue(
        black + 0.014,
        boot,
        9.779,
        10.437,
        -26.85,
        0.25,
        1.12,
        199,
        3190,
        attack=0.023,
        tail=0.244,
        curve=[(0, 1), (0.21, -1), (0.39, -6)],
    )
    cue(
        black + 0.08,
        land,
        0.657,
        1.777,
        -31.0,
        -0.35,
        1.27,
        153,
        2760,
        attack=0.057,
        tail=0.313,
        curve=[(0, 0), (0.19, -1), (0.41, -11), (0.89, -17)],
    )
    # A few grains come back down around the hood, lower than the breathing.
    cue(
        black + 0.23,
        ice,
        3.815,
        5.067,
        -42.0,
        0.39,
        1.003,
        404,
        2680,
        attack=0.075,
        tail=0.317,
        curve=[(0, 0), (0.15, -3), (0.64, -9), (1.2, -11)],
    )
    eq(114.6, 115.07, 0, 0, -11.0, 0.054)
    cue(114.51, cloth, 3.24, 4.14, -42, -0.25, 1.02, 128, 1720, tail=0.25)
    mix[i(91) :] += breath
    # Linked lookahead peak protection, check against the untouched respiration.
    prev = load(prior / "master.wav")

    def guard(x):
        for start in range(0, len(x), i(9)):
            end = min(len(x), start + i(9))
            l = max(start - i(0.2), 0)
            r = min(end + i(0.2), len(x))
            over = signal.resample_poly(x[l:r].astype("f"), 4, 1, axis=0)
            pk = np.max(np.abs(over.reshape(-1, 4 * 48 * 2)), axis=1)
            gain = np.minimum(
                1, amp(-1.58) / np.maximum(1e-10, ndimage.maximum_filter1d(pk, 17))
            )
            gain = ndimage.gaussian_filter1d(
                ndimage.minimum_filter1d(gain, 65, origin=24), 7.0
            )
            x[start:end] *= np.interp(
                np.arange(start - l, end - l) / 48, np.arange(len(gain)), gain
            )[:, None]
            if gain.min() < 0.999:
                print("limiter", start / R, round(db(gain.min()), 2))

    guard(mix)
    assert np.max(np.abs(mix)) < 0.988 and np.isfinite(mix).all()

    def info(a, b):
        s = slice(i(a), i(b))

        def rms(x):
            return round(db(np.mean(x**2) ** 0.5), 1)

        print(
            a,
            b,
            "old",
            rms(prev[s]),
            "new",
            rms(mix[s]),
            "delta signal",
            rms(prev[s] - mix[s]),
            "peak",
            round(db(np.max(abs(mix[s]))), 2),
        )

    for a, b in [
        (0, 30),
        (31, 58),
        (68.8, 69.6),
        (83.3, 83.8),
        (84.84, 85.10),
        (89.6, 90.34),
        (93.1, 93.5),
        (94.1, 95.59),
        (106.1, 108.25),
        (108.75, 109.33),
        (109.8, 110.95),
        (111.05, 111.5),
        (112.25, 112.52),
        (112.53, 112.72),
        (112.72, 112.89),
        (112.89, 113.03),
        (113.03, 116.8),
    ]:
        info(a, b)
    master = destination / "master.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ac",
            "2",
            "-ar",
            str(R),
            "-i",
            "-",
            "-map_metadata",
            "-1",
            "-c:a",
            "pcm_s24le",
            str(master),
        ],
        input=mix.astype("<f4").tobytes(),
        check=True,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-i",
            str(master),
            "-map_metadata",
            "-1",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "256k",
            "-write_xing",
            "1",
            str(out),
        ],
        check=True,
    )
    assert load(out).shape == mix.shape


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    render(args.inputs, args.destination)
