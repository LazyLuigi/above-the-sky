# Export an MP4

The exporter renders frames from the scene. The player’s fallback video is never used as an export source. The soundtrack comes from `assets/film.mp3`.

## First export

1. Start `npm run video` from the project root. On macOS this also opens Google Chrome. On other platforms, open [the export page](http://127.0.0.1:8000/video.html) in a browser with WebCodecs and H.264 encoding support.
2. Wait for **Ready**, then choose **Test 5 seconds**. This renders the jet pass from 1:22 to 1:27. Check both picture and sound before starting a full export.
3. For the standard film select **1920 × 1080**, **30 fps**, **Graded** and leave **Cover as first image** unchecked. Click **Render the film**. Keep the tab visible until it reports completion.
4. Save the file if the browser did not open a file picker. **Stop and keep what is done** ends the export early and closes the file.

The full film lasts 117 seconds. At 30 fps it has 3,510 frames. The film clock uses 7,020 ticks at 60 Hz. Output frame rate changes the sampling interval without changing the duration.

## Export choices

| Setting | Effect |
| --- | --- |
| Graded | Enables the film’s Three.js color grade, halo and grain. Use this to reproduce the selected release look. |
| Classic | Disables these three finishing effects. This label is specific to the export menu. |
| Cover | Replaces the first frame with the cover pose. |
| Quick | Samples one instant per frame. Useful for testing motion without shutter integration. |
| Normal | Integrates multiple samples, with up to 16 during the tumble. |

The default output rates at 30 fps are 7, 18, 30 and 55 Mb/s for 720p, 1080p, 1440p and 2160p. The 60 fps target is 1.6 times higher. File size depends on the encoder and the scene. The browser may hold the whole movie in memory when direct file writes are unavailable.

## Reproducible excerpts

Open this URL while the server is running to export the five-second flyby at 720p in one-sample mode.

```text
http://127.0.0.1:8000/video.html?size=720&fps=30&look=graded&cover=0&from=4920&to=5220&quick&auto
```

- `size` accepts 720, 1080, 1440 or 2160. `fps` accepts 30 or 60.
- `look` accepts `graded` or `classic`. Use `cover=0` or `cover=1`.
- With `auto`, `from` and `to` select the start and exclusive end in 60 Hz ticks. Omit them to export the entire film. Remove `quick` for full sampling.
- If sound is missing, check the completion message for audio encoder support. AAC and Opus availability depend on the browser and OS. Reduce the size if a high-resolution encoder cannot start.

See [the exporter](js/video.js) for sampling, color conversion, audio encoding and muxing.
