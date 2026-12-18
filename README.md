# Studio Guitar — Boutique Amp & Physical Modeling Guitar

An interactive, zero-sample physical-modeling web electric guitar and boutique amplifier plugin built with **TypeScript**, **Vite**, **Tailwind CSS**, and the **Web Audio API**. It synthesizes realistic plucked strings in real time using the Karplus-Strong algorithm and routes them through a skeuomorphic guitar amp, live Analog VU Meter, and stompbox pedalboard right in the browser.

**Live Demo:** [https://tkesici.github.io/studio-guitar/](https://tkesici.github.io/studio-guitar/)

---

## Features

- **3 Switchable Boutique Hardware Finishes:**
  - **Plexi Gold *(Default)*:** Textured black Tolex cabinet, brushed brass faceplate, illuminated red square mains rocker switch, bound rosewood neck with mother-of-pearl trapezoid inlays, Cherry Sunburst flamed maple body, and open-coil Zebra humbuckers.
  - **Silver Boutique:** Walnut wood side cheeks, woven silverface grill cloth, brushed titanium/silver faceplate, tobacco sunburst body with tortoiseshell pickguard, chrome-covered humbuckers, and tactile vintage ivory chord keys.
  - **Dark Archetype:** 19" matte black anodized aluminum rack unit, black-and-bronze rotary knobs, ebony fretboard, and satin charcoal carved archtop body with dual black open-coil humbuckers.
- **Karplus-Strong String Synthesis:** Polyphonic 6-string physical modeling with pitch-compensated decay, natural string choking, and zero external audio samples.
- **Tactile Boutique Amp & FX Rack:**
  - **3D Rotary Potentiometers:** Drag vertically (`Shift` for fine precision), scroll with the mouse wheel, or double-click to reset (`GAIN`, `TONE`, `REVERB`, `DELAY`, `MIX`, `MASTER`).
  - **Live Moving-Coil Analog VU Meter:** Driven in real time by a Web Audio `AnalyserNode` with warm incandescent backlight and peak overload LED.
  - **Mechanical Hardware Switches:** Mains `POWER` switch, chrome bat-handle `PALM MUTE` toggle (`[M]`), and 5 turned-metal channel switches (`Clean`, `Acoustic`, `Crunch`, `Metal`, `Lead`).
- **Continuous 15-Fret Neck & Pickup Strumming:**
  - Logarithmically tapered 15-fret neck seamlessly joined to a sculpted electric guitar body cutaway, dual humbucker pickups, and Tune-O-Matic bridge.
  - Click or drag across frets on the neck, or swipe vertically directly over the **humbucker pickups** to strum the strings naturally.
  - **5 Tunings & 5 Scale Overlays** with minimal, non-intrusive inlays and optional laser-etched note names.
- **Hardware Pedalboard, Metronome & Riff Looper:**
  - **Chord Footswitch Bank:** 10 Open Chords and 8 Power Chords with jewel status LEDs.
  - **Metronome Stompbox:** 40–240 BPM rotary speed knob, 7-segment LED display, 4 beat LEDs, and 3PDT metal `TAP` & `START` footswitches.
  - **Riff Looper Stompbox:** Record live notes and strums with Palm Mute state preserved, loop seamlessly, and jam over your own backing riff.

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

---

## Project Structure

```text
studio-guitar/
├── index.html
├── vite.config.ts
├── src/
│   ├── main.ts               # Application bootstrap & module wiring
│   ├── style.css             # 3 hardware skin themes & skeuomorphic studio styling
│   ├── audio/
│   │   ├── AudioEngine.ts    # Karplus-Strong synthesis, power control & 6-string voices
│   │   ├── EffectsRack.ts    # Overdrive, cab EQ, tone, delay, reverb, compressor & VU analyser
│   │   ├── AmpPresets.ts     # Amp tone preset definitions & types
│   │   ├── Metronome.ts      # 4/4 beat scheduler & tap tempo calculator
│   │   └── Looper.ts         # Real-time riff event recorder & loop scheduler
│   ├── theory/
│   │   ├── tunings.ts        # Guitar tunings & MIDI pitch helpers
│   │   ├── scales.ts         # Scale interval definitions
│   │   └── chords.ts         # Open & power chord voicings
│   └── ui/
│       ├── Fretboard.ts      # Tapered 15-fret neck, sculpted guitar body & pickup strumming
│       ├── RackControls.ts   # Skin switcher, amp controls, chord pedals, metronome & looper
│       ├── RotaryKnob.ts     # 3D interactive rotary potentiometer control
│       ├── VuMeter.ts        # Real-time ballistic moving-coil Analog VU Meter
│       └── KeyBindings.ts    # Computer keyboard playability & audio unlock
└── .github/workflows/
    └── deploy.yml            # Automatic GitHub Pages build & deployment
```

---

## Local Setup & Development

```bash
git clone https://github.com/tkesici/studio-guitar.git
cd studio-guitar
npm install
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
