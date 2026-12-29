# Above the Sky

A first-person mountain film by [LazyLuigi](https://x.com/theLazyLuigi), rendered in your browser with Three.js. Three jets cross the ridge. An ice axe slips. The snow beneath your boots starts moving.

![A view from the climb in Above the Sky](cover.jpg)

The film runs for **1 minute 57 seconds**. Drag to turn your head as the action unfolds. The route and the fall are choreographed. The last sequence contains sudden camera rolls, loud impacts and flashes of white.

[Run locally](#run-locally) · [Controls](#controls) · [How it works](#how-it-works) · [Source guide](docs/breakdown.md) · [Export an MP4](VIDEO.md) · [Credits](THIRD-PARTY.md)

## Run locally

Use Node.js 18 or later from the repository root. The browser libraries ship with the project. There is no install or build step.

```sh
npm start
```

Open [the climb](http://127.0.0.1:8000/) or [jump straight to the flyby](http://127.0.0.1:8000/?ending). The second link starts at 1:19.5, just before the jets arrive. Once the scene loads, playback begins automatically. Tap once to enable audio.

- **Python alternative** — Run `python3 -m http.server 8000 --bind 127.0.0.1` from the same directory.
- **Phone** — Run `npm run phone` on a trusted network. Open the LAN address printed by the server on a device connected to the same Wi-Fi. Stop the server with Ctrl+C.
- **Port in use** — On macOS or Linux, run `PORT=8001 npm start` and use port 8001 in the links above.

## Controls

| Input | Result |
| --- | --- |
| Tap or click | Enable sound and open the quality selector during playback |
| Drag on the scene | Look around within the shot, then ease back to the directed view |
| Space | Pause or resume playback |
| Tap the end screen | Replay from the chosen starting point |

The live player uses WebGL 2. It adjusts resolution and vapor quality to suit the device. If 3D initialization fails or the browser repeatedly runs out of memory, the player switches to a 720p video. Head movement is available only in the live scene.

## How it works

The opening was inspired by [the GPT-Ada climb shared by Greg Brockman](https://x.com/gdb/status/2136195685477486879). The first challenge was carrying the final head turn into a longer walk without a visible cut. The second was making a pair of gloved hands look desperate.

| Moment | What to watch | Where to start |
| --- | --- | --- |
| 0:30 | A strip of triangles bridges two snow grids. The material transition spans a wider region. | [Ridge stitch](js/ridge.js) · [Foot placement](js/walk.js) |
| 1:22 | The jets slow down on screen. Vapor ages according to when each jet passed the current point. | [Flight timing](js/jets.js) · [Volume shader](js/vapor.js) |
| 1:24 | The ice axe cuts a groove with a raised rim. Each slab carries its part of the track downhill. | [Axe trail](js/axe-trail.js) · [Fracture](js/slab.js) |
| 1:34 | Four timed reaches meet a moving slope. Wrist forces, arm length and snow failure decide when the gloves slip. | [Body solver](js/rescue-body.js) · [Finger tracks](js/snow-shelf.js) |
| 1:40 | A guided 13-point rig carries the camera through a roll. The hands brace for impact. | [Tumble](js/tumble.js) · [Camera](js/fall.js) |
| 1:51 | The ice moves with the hands until they let go. Sound carries the last impact after the cut to black. | [Ledge](js/ledge.js) · [Sound design](tools/sound/README.md) |

See the [source guide](docs/breakdown.md) for individual effects and the [production notes](docs/production.md) for timing, assumptions and file formats.

## Develop and verify

- Run `npm test` to check the simulation, asset inventory and local server.
- Run `npm run video` to start the [MP4 exporter](VIDEO.md). The exporter can integrate several shutter samples per frame. The live player draws one instant per frame.
- For static hosting, keep the relative layout of `index.html`, `cover.jpg`, `js/`, `assets/` and `vendor/`. Include the license files and credits with the distribution. No server-side rendering is required.
- If the page stays on the loading screen, check that the URL starts with `http://` or `https://`. Opening the HTML file directly can prevent module and asset loading.

## License and credits

The project code is available under the [GNU General Public License, version 3 only](LICENSE). See [credits and asset provenance](THIRD-PARTY.md) for the Sandur aircraft, bundled libraries, fonts, sound and the status of the reference imagery.
