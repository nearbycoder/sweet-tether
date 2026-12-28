# Sweet Tether

**384,400 kilometres of taffy. Start pulling.**

[**Play it in your browser**](https://nearbycoder.github.io/sweet-tether/play/) · [Site and trailer](https://nearbycoder.github.io/sweet-tether/) · [Buy me a coffee](https://buymeacoffee.com/nearbycoder)

[![Odile pulls striped taffy while brass hooks plait strands across the ceiling](docs/media/cover.jpg)](https://nearbycoder.github.io/sweet-tether/)

The last ferry isn't coming. Odile Quince has a sweet shop on the Moon, one kettle, one hook and plenty of sugar, so she starts making a rope.

Sweet Tether is an incremental game with an ending. Stretch the warm taffy, wait for the glint, and throw it over the hook. Every fold doubles the strands. Everything you earn is a real length of taffy. All of it goes into the rope toward Earth, which gets thicker as it grows, and all of it is yours to spend in the shop as well. Reaching the end takes about two hours, and there are orders to fill afterwards.

## Controls

| | Pull | Throw | Shelves | Hatch | Boil | Menu |
| --- | --- | --- | --- | --- | --- | --- |
| Touch or mouse | drag away from the hook | let go | tap the counter | tap | tap | tap |
| Keyboard | hold <kbd>Space</kbd> | let go | <kbd>E</kbd> | <kbd>H</kbd> | <kbd>B</kbd> | <kbd>Esc</kbd> |
| Gamepad | hold <kbd>A</kbd> or the left stick | let go | D-pad | View | View | Menu |

The menu has tap instead of hold, an easier glint, steady heat, automatic pulling, captions, less motion, no flashes, higher contrast, volume for each kind of sound, and a way to copy your save.

## How it is built

- `src/`: the whole simulation, in [Blood](https://blood-lang.org). The taffy is a soft body, and every number, purchase and scene is decided here. It compiles to one small WebAssembly file with no imports.
- `docs/play/js/`: drawing, sound and interface, in plain JavaScript with Three.js. It reads the simulation's memory and never changes it directly.
- `docs/`: exactly what GitHub Pages serves. There is no bundler.
- `tools/models/`: Blender scripts that make every model.
- `studio/`: the trailer and the site's pictures, shot from the running game.

### Build it

You need Blood 0.0.24, a clang and wasm-ld that can target WebAssembly (on macOS, `brew install llvm lld`), and Node 22 or newer.

```sh
npm install
npx playwright install chromium
npm run build    # src/ to docs/play/game.wasm and docs/play/js/layout.js
npm run check    # Blood's tests, types and lint, then play whole campaigns and drive the page
npm run serve    # http://127.0.0.1:4870/sweet-tether/
```

`node tests/playthrough.mjs mouse` plays from the first second to the credits with real mouse events and only the clock hurried. `touch`, `keys` and `pad` work too.

### Shoot the trailer again

```sh
node studio/film.mjs shoot    # every shot, one frame at a time
node studio/film.mjs cut      # join them and mix the sound
```

This needs `ffmpeg`. The shot list is at the top of `studio/film.mjs`. Each effect you hear is one the game asked for on that frame.

## Credits

Made by [nearbycoder](https://github.com/nearbycoder) with Claude. Voices, music, effects and concept paintings were made with OpenAI's audio and image generation. [CREDITS.md](CREDITS.md) has the full list.

Code is [MIT](LICENSE). Original media is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
