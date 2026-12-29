# Credits and asset provenance

Copyright © 2026 LazyLuigi (@theLazyLuigi).

The project code is distributed under [GPL-3.0-only](LICENSE). The [original MIT notice](licenses/MIT-original.txt) is retained for the earlier code. The bundled components below keep their own notices.

## Film and aircraft

The opening climb was inspired by [the GPT-Ada simulation shared by Greg Brockman](https://x.com/gdb/status/2136195685477486879). The camera and lighting were calibrated against that footage. The sequel extends the walk and adds the flight, avalanche, fall and ledge sequence.

The Kría fighter model, material maps and parts of its shader are adapted from [Sandur](https://github.com/LazyLuigi/sandur), copyright © 2026 LazyLuigi, under GPL-3.0-only. These include `assets/fighter.json`, `assets/fighter_a.webp`, `assets/fighter_b.webp`, the reduced maps in `assets/p/` and the aircraft shader in `js/jets.js`.

LazyLuigi supplied the music. The final mix includes generated Foley for footsteps, metal, ice, fabric, wings and the landing. The player and exporter use the same finished soundtrack. See the [mix notes](tools/sound/README.md).

## Reference imagery

Some earlier mountain textures used frames from the reference video. The redistribution status of the corresponding imagery in this cut, including mountain maps and media showing them, is unconfirmed. Keep this build private pending verification or replacement. The code license does not grant rights to the external footage.

## Bundled software and fonts

| Component | Location | License |
| --- | --- | --- |
| Three.js r187 | `vendor/three.module.js`, `vendor/three.core.js` | [MIT](vendor/LICENSE-three.txt) |
| mp4-muxer 5.2.2 | `vendor/mp4-muxer.mjs` | [MIT](vendor/LICENSE-mp4-muxer.txt) |
| Barlow and Barlow Condensed | WOFF2 subsets embedded in `index.html` and `video.html` | [SIL Open Font License 1.1](licenses/OFL-Barlow.txt) |
