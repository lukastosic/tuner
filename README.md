# Guitar Tuner

A browser-based acoustic guitar tuner — no installs, no dependencies. Uses the Web Audio API and autocorrelation pitch detection to show you in real time how far each string is from its target pitch.

## Features

- **Needle gauge** — swings left (flat) or right (sharp); turns green when within ±5 cents
- **Standard EADGBE tuning** — E2 · A2 · D3 · G3 · B3 · E4
- **Auto string detection** — snaps to nearest string automatically, or manually select
- **Live readout** — detected Hz, target Hz, and cents offset
- Pure HTML/CSS/JS — zero dependencies, works offline after first load

## Live Demo

[https://lukastosic.github.io/tuner](https://lukastosic.github.io/tuner)

## Usage

1. Open the link above (or serve `index.html` locally)
2. Click **Start** and grant microphone permission
3. Pluck a string — tune until the needle centers and turns green
4. Optionally click a string button to lock to that string

## Local Development

```bash
python3 -m http.server 8765
# open http://localhost:8765
```

## License

MIT
