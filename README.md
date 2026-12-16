# Studio Guitar — Interactive Web Audio Guitar

An interactive, zero-sample physical-modeling web guitar built with **TypeScript**, **Vite**, **Tailwind CSS**, and the **Web Audio API**. It synthesizes realistic plucked strings in real time using the Karplus-Strong algorithm and routes them through a full guitar amp and effects rack right in the browser.

**Live Demo:** [https://tkesici.github.io/studio-guitar/](https://tkesici.github.io/studio-guitar/)

---

## Features

- **Karplus-Strong String Synthesis:** Polyphonic 6-string physical modeling with pitch-compensated decay, natural string choking, and zero external audio samples.
- **Amp & FX Rack:**
  - **5 Amp Presets:** `Clean`, `Acoustic`, `Crunch`, `High-Gain Metal`, and `Lead`
  - **Signal Chain:** Pre-drive gain, `4x` oversampled asymmetric `WaveShaper` overdrive, mid-scoop peaking EQ, cabinet low-pass simulation, variable Tone filter, feedback Delay, procedural stereo Convolution Reverb, and Master Dynamics Compressor
  - **Palm Mute:** Instant tight damping mode (`[M]`) for percussive riffing
- **15-Fret Interactive Fretboard & Strum Zone:**
  - Click or drag across frets and strings, or drag vertically across the dedicated **Strum Zone** pad
  - **5 Guitar Tunings:** Standard (`E A D G B E`), Drop D, Eb Standard, D Standard, and Drop C
  - **Scale Visualizer:** Minor Pentatonic, Natural Minor, Major (Ionian), Blues, and Harmonic Minor across all 12 root notes, plus optional note-name labels
- **Chord & Power Chord Bank:** 10 Open Chords (`E`, `Em`, `A`, `Am`, `D`, `Dm`, `G`, `C`, `F`, `B7`) and 8 Power Chords (`E5`–`D5`) with instant fretboard voicing.
- **Metronome & Riff Looper:**
  - **4/4 Metronome:** 40–240 BPM range, accented beat-1 click, 4-LED visual beat tracker, and Tap Tempo
  - **Riff Looper:** Record live notes and strums with Palm Mute state preserved, loop seamlessly, and jam over your own backing riff

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `1` – `6` | Pluck individual strings `6 → 1` (Low E to High E) |
| `Space` | Down strum (`String 6 → String 1`) |
| `Shift + Space` | Up strum (`String 1 → String 6`) |
| `M` | Toggle **Palm Mute** on / off |
| `Q W E R T` / `A S D F G` | *(CHORDS mode)* Trigger chords in the active Open / Power Chord bank |
| `Z` – `N` | *(FRETS mode)* Play frets `0`–`5` on String 6 |
| `A` – `L` | *(FRETS mode)* Play frets `0`–`8` on String 5 |
| `Q` – `P` | *(FRETS mode)* Play frets `0`–`9` on String 4 |

> Toggle between **CHORDS** and **FRETS** keyboard modes anytime using the **KB Letters** button in the Chord Bank panel.

---

## Project Structure

```text
studio-guitar/
├── index.html
├── vite.config.ts
├── src/
│   ├── main.ts               # Application bootstrap & module wiring
│   ├── style.css             # Tailwind directives & custom studio hardware styles
│   ├── audio/
│   │   ├── AudioEngine.ts    # Karplus-Strong synthesis & 6-string voice engine
│   │   ├── EffectsRack.ts    # Overdrive, cab EQ, tone, delay, reverb & compressor
│   │   ├── AmpPresets.ts     # Amp tone preset definitions & types
│   │   ├── Metronome.ts      # 4/4 beat scheduler & tap tempo calculator
│   │   └── Looper.ts         # Real-time riff event recorder & loop scheduler
│   ├── theory/
│   │   ├── tunings.ts        # Guitar tunings & MIDI pitch helpers
│   │   ├── scales.ts         # Scale interval definitions
│   │   └── chords.ts         # Open & power chord voicings
│   └── ui/
│       ├── Fretboard.ts      # 15-fret neck renderer, animations & strum pad
│       ├── RackControls.ts   # Amp controls, chord bank, metronome & looper UI
│       └── KeyBindings.ts    # Computer keyboard playability & audio unlock
└── .github/workflows/
    └── deploy.yml            # Automatic GitHub Pages build & deployment
```

---

## Local Setup & Development

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or newer
- `npm` v9 or newer

### Installation

```bash
git clone https://github.com/tkesici/studio-guitar.git
cd studio-guitar
npm install
```

### Start Development Server

```bash
npm run dev
```

### Production Build & Preview

```bash
npm run build
npm run preview
```

---

## License

Released under the [MIT License](./LICENSE).
