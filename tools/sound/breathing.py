"""Replacement breathing bus. Source offsets in seconds, peak levels in dBFS
measured with a 90 ms moving RMS window. Time forward only, no looped takes.
"""

import numpy as np
from scipy import signal, ndimage


def perform(release, foley, rate=48000):
    i = lambda t: round(rate * t)
    power = lambda db: 10 ** (0.05 * db)
    layers = np.zeros((i(117 - 91), 2), dtype=float)

    def line(p, t):
        x, y = np.array(p).T
        return np.interp(t, x, y)

    def bp(x, lo, hi):
        return signal.sosfilt(
            signal.butter(2, (lo, hi), "bandpass", fs=rate, output="sos"), x
        )

    def put(
        at,
        src,
        a,
        b,
        level,
        *,
        lo=98,
        hi=8900,
        pan=0.0,
        speed=1.0,
        attack=0.026,
        decay=0.097,
        trim=None,
        body=0.0,
        side=0.065,
    ):
        y = src[i(a) : i(b)].astype(float)
        # Keep close dry air in the centre. Distant ridge noise and score in
        # the original recording remain at the levels of the existing mix.
        air = bp(0.5 * (y[:, 0] + y[:, 1]), lo, hi)
        space = bp(0.5 * (y[:, 0] - y[:, 1]), 360, 5900)
        if body:
            air += bp(air, 170, 960) * body
        if speed != 1.0:
            n = np.arange(0, len(y) - 1, speed)
            air, space = [np.interp(n, np.arange(len(y)), x) for x in (air, space)]
        t = np.arange(len(air)) / rate
        if trim:
            air *= power(line(trim, t))
        taper = (
            np.sin(np.minimum(1, t / attack) * np.pi * 0.5)
            * np.sin(np.minimum(1, t[::-1] / decay) * np.pi * 0.5)
        ) ** 2
        air *= taper
        # Scale the whole performance, retaining the level changes within it.
        ref = np.sqrt(ndimage.uniform_filter1d(air**2, i(0.09)).max())
        stereo = np.column_stack(
            (
                air * np.sqrt(1.0 - pan) + side * space * taper,
                air * np.sqrt(1.0 + pan) - side * space * taper,
            )
        )
        j = i(at - 91)
        layers[j : j + len(air)] += stereo * power(level) / ref

    # Keep one continuous performance. No cycle is used twice. Let the
    # quieter sounds of air in the throat come through between exhales.
    performance = foley.copy()
    mono = performance.mean(1)
    envelope = np.sqrt(
        np.clip(ndimage.uniform_filter1d(mono**2, i(0.053)), 1e-10, None)
    )
    amount = np.clip((20 * np.log10(envelope) + 48) * 0.35, 0, 9)
    performance *= power(-ndimage.uniform_filter1d(amount, i(0.048)))[:, None]
    # Two short efforts against the ice, lost under the last scrape.
    put(
        94.113,
        performance,
        8.48,
        9.98,
        -21.5,
        hi=6800,
        lo=95,
        body=0.40,
        speed=1.0,
        pan=0.013,
        decay=0.18,
    )
    # Shock through the palm. The air catches, then escapes.
    put(
        99.103,
        performance,
        0.114,
        1.389,
        -19.7,
        lo=86,
        hi=7500,
        body=0.52,
        speed=0.968,
        decay=0.155,
    )
    # Catch, take a breath and pull. The last inhale breaks off when the
    # bird crosses. The first ice fracture is left clear.
    put(
        106.135,
        performance,
        10.05,
        10.491,
        -19.35,
        lo=93,
        hi=7020,
        body=0.42,
        pan=-0.012,
        decay=0.065,
    )
    put(
        106.565,
        performance,
        10.636,
        11.551,
        -21.45,
        lo=90,
        hi=7230,
        body=0.41,
        pan=-0.012,
        attack=0.067,
        decay=0.066,
    )
    put(
        107.615,
        performance,
        11.553,
        12.735,
        -20.4,
        lo=93,
        hi=6650,
        speed=0.974,
        body=0.46,
        pan=-0.012,
        trim=[(0, 0), (0.38, 0), (0.77, -4.8), (1.2, -6.8)],
        decay=0.166,
    )
    put(
        109.246,
        performance,
        2.44,
        2.993,
        -23.4,
        hi=6050,
        body=0.43,
        attack=0.059,
        decay=0.114,
    )
    # Recovery on black. Keep a half second of silence, then widen the
    # pauses. The final breath tails off under the last letters of the title.
    put(
        113.026,
        performance,
        3.257,
        4.976,
        -21.0,
        lo=70,
        hi=6700,
        speed=0.944,
        body=0.54,
        attack=0.067,
        decay=0.183,
        trim=[(0, 0), (0.49, 0), (1.09, -2.8), (1.76, -1.5)],
    )
    put(
        115.027,
        performance,
        5.04,
        5.88,
        -23.35,
        lo=80,
        hi=6710,
        speed=0.944,
        body=0.61,
        attack=0.064,
        decay=0.175,
    )
    # A long release of air instead of another abrupt intake.
    put(
        115.647,
        release,
        5.576,
        6.865,
        -27.0,
        lo=115,
        hi=6080,
        speed=1.0,
        body=0.48,
        attack=0.17,
        decay=0.355,
        trim=[(0, -1), (0.48, 1), (0.72, 0.5), (1.2, -4)],
    )
    return layers
