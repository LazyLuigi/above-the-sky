# Sound design

The browser reads the finished `assets/film.mp3`. These optional production scripts show how the final mix was made. They are independent of playback, tests and MP4 export.

[breathing.py](breathing.py) builds the breathing track from 1:31 to the end. [mix.py](mix.py) separates that performance from the previous stereo mix, edits the effects, then adds it back before peak protection. The take of the coat landing in snow starts just before the cut to black at frame 3,376 of the 30 fps film. The following breath is the last narrative cue.

## Reproduce the mix with your own stems

The previous master and original isolated takes are studio inputs and are not included. The final MP3 cannot substitute for them. The script expects a 117-second stereo master and the following WAV files. The filenames indicate source durations in seconds.

| Input directory | Files and roles |
| --- | --- |
| `previous/` | `master.wav` for the previous mix, `15.5s.wav` for the exhale, `13s.wav` for breathing Foley |
| `takes/` | `4.2s.wav` for landing, `11.3s.wav` for boots, `7.8s.wav` for ice, `4.6s.wav` for wings, `5.4s.wav` for metal, `6.3s.wav` for fabric |

Use Python 3 with NumPy and SciPy, plus FFmpeg with libmp3lame on your path. From the repository root, place the two input directories under `../stems/` and run

```sh
python3 tools/sound/mix.py ../stems ../mix-output
```

The script writes `master.wav` and `film.mp3` in the output directory. It refuses to overwrite an existing mix. When using different takes, retime the source offsets and adjust the gains before listening.
