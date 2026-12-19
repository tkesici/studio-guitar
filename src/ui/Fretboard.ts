import type { AmpParams, PresetKey } from '../audio/AmpPresets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { ChordBankKey } from '../theory/chords';
import { SCALES, type ScaleKey } from '../theory/scales';
import {
  INLAY_FRETS,
  NOTE_NAMES,
  NUM_FRETS,
  TUNINGS,
  midiToNoteName,
  midiToPitchClass,
  type SixStringsTuple,
  type TuningKey,
} from '../theory/tunings';

export type KeyboardMode = 'chords' | 'frets';
export type StudioTheme = 'silverface' | 'plexi' | 'archetype';

export interface StudioState {
  theme: StudioTheme;
  tuning: TuningKey;
  scale: ScaleKey;
  rootNote: number;
  showNotes: boolean;
  palmMute: boolean;
  preset: PresetKey;
  chordTab: ChordBankKey;
  activeChordName: string | null;
  kbMode: KeyboardMode;
  showKeyHints: boolean;
  /** Current fretted position per string (index 0 = string 1 high E, index 5 = string 6 low E) */
  fretted: SixStringsTuple;
  amp: AmpParams;
}

/**
 * Logarithmic fret spacing (Nut=8px + Frets 1..15 tapering authentically)
 */
const NECK_FRET_COLUMNS =
  '10px 1.38fr 1.30fr 1.23fr 1.17fr 1.11fr 1.05fr 1.00fr 0.95fr 0.90fr 0.86fr 0.82fr 0.78fr 0.74fr 0.71fr 0.68fr';

export class Fretboard {
  private readonly state: StudioState;
  private readonly audioEngine: AudioEngine;
  private isPointerDownOnNeck = false;
  private lastDraggedString = -1;
  private isStrumDragging = false;
  private lastStrumStringIdx = -1;

  constructor(state: StudioState, audioEngine: AudioEngine) {
    this.state = state;
    this.audioEngine = audioEngine;
  }

  public init(): void {
    this.buildFretboard();
    this.bindStaticStrumButtons();

    window.addEventListener('pointerup', () => {
      this.isPointerDownOnNeck = false;
      this.lastDraggedString = -1;
    });
  }

  public buildFretboard(): void {
    const fretboardWrapper = document.getElementById('fretboardWrapper');
    if (!fretboardWrapper) return;

    fretboardWrapper.innerHTML = '';

    // Main Horizontal Guitar Stage (height 256px; slender 108px neck centered at top=74px; full-size 620px body on right)
    const stageRow = document.createElement('div');
    stageRow.className = 'guitar-instrument-row';

    // 1. Discreet Left Tuning Margin (x = 0..28px) + Carved Maple/Mahogany Headstock Transition (x = 28..64px)
    const tuningStrip = document.createElement('div');
    tuningStrip.className = 'guitar-tuning-margin';
    for (let s = 0; s < 6; s++) {
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.id = `strLabel-${s}`;
      badge.className = 'string-nut-badge';
      badge.title = 'Click to pluck open string';
      badge.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.state.fretted[s] = 0;
        this.state.activeChordName = null;
        this.updateVisuals();
        this.audioEngine.pluckString(s, 0);
      });
      tuningStrip.appendChild(badge);
    }
    stageRow.appendChild(tuningStrip);

    const headstockSvgWrap = document.createElement('div');
    headstockSvgWrap.className = 'guitar-headstock-flare pointer-events-none';
    headstockSvgWrap.innerHTML = this.renderHeadstockFlareSvg();
    stageRow.appendChild(headstockSvgWrap);

    // 2. Full-Size Double-Cutaway Electric Guitar Body on Right (width=620px, right=0, overflowing top/bottom behind amp & bar!)
    const bodyCutaway = document.createElement('div');
    bodyCutaway.className = 'guitar-body-cutaway';
    bodyCutaway.innerHTML = this.renderGuitarBodySvg();
    stageRow.appendChild(bodyCutaway);

    // 3. Subtle Fret Numbers Floating Above Neck Edge (Frets 3, 5, 7, 9, 12, 15)
    const fretNumsBar = document.createElement('div');
    fretNumsBar.className = 'guitar-fret-numbers pointer-events-none';
    fretNumsBar.style.gridTemplateColumns = NECK_FRET_COLUMNS;
    fretNumsBar.appendChild(document.createElement('div')); // Nut slot
    for (let f = 1; f <= NUM_FRETS; f++) {
      const numEl = document.createElement('div');
      const isInlay = INLAY_FRETS.includes(f);
      numEl.className = `text-center ${isInlay ? 'fret-num-inlay' : 'opacity-25'}`;
      numEl.textContent = isInlay ? String(f) : '·';
      fretNumsBar.appendChild(numEl);
    }
    stageRow.appendChild(fretNumsBar);

    // 4. Slender Authentic 15-Fret Rosewood / Ebony Guitar Neck (left=64px, right=368px, top=74px, height=108px)
    const neckOuter = document.createElement('div');
    neckOuter.className = 'guitar-neck-outer';

    const neckWood = document.createElement('div');
    neckWood.className = 'guitar-neck-wood';

    // Mother-of-Pearl / Abalone Inlays Layer
    const inlayGrid = document.createElement('div');
    inlayGrid.className = 'absolute inset-0 grid pointer-events-none z-[5]';
    inlayGrid.style.gridTemplateColumns = NECK_FRET_COLUMNS;
    inlayGrid.appendChild(document.createElement('div')); // Nut

    for (let f = 1; f <= NUM_FRETS; f++) {
      const cell = document.createElement('div');
      cell.className = 'relative flex items-center justify-center h-full';
      if (INLAY_FRETS.includes(f)) {
        const trapHeights: Record<number, string> = {
          3: '64%',
          5: '60%',
          7: '56%',
          9: '52%',
          12: '70%',
          15: '48%',
        };
        if (f === 12) {
          cell.innerHTML = `
            <div class="inlay-dots-only flex flex-col justify-between h-[56%]">
              <div class="pearl-dot-inlay"></div>
              <div class="pearl-dot-inlay"></div>
            </div>
            <div class="inlay-trapezoid-only pearl-trapezoid-inlay" style="height: ${trapHeights[f]};"></div>
          `;
        } else {
          cell.innerHTML = `
            <div class="inlay-dots-only flex items-center justify-center">
              <div class="pearl-dot-inlay"></div>
            </div>
            <div class="inlay-trapezoid-only pearl-trapezoid-inlay" style="height: ${trapHeights[f]};"></div>
          `;
        }
      }
      inlayGrid.appendChild(cell);
    }
    neckWood.appendChild(inlayGrid);

    // Bone Nut + Thin Realistic Nickel-Silver Fret Wires
    const fretWireGrid = document.createElement('div');
    fretWireGrid.className = 'absolute inset-0 grid pointer-events-none z-[8]';
    fretWireGrid.style.gridTemplateColumns = NECK_FRET_COLUMNS;

    const nutBar = document.createElement('div');
    nutBar.className = 'guitar-bone-nut';
    fretWireGrid.appendChild(nutBar);

    for (let f = 1; f <= NUM_FRETS; f++) {
      const wireSlot = document.createElement('div');
      wireSlot.className = 'relative h-full';
      const wire = document.createElement('div');
      wire.className = 'fret-wire-3d';
      wireSlot.appendChild(wire);
      fretWireGrid.appendChild(wireSlot);
    }
    neckWood.appendChild(fretWireGrid);

    // 6 Interactive String Rows across Neck (6 * 18px = 108px)
    const stringRowsWrap = document.createElement('div');
    stringRowsWrap.className = 'relative z-20 flex flex-col h-full';

    for (let s = 0; s < 6; s++) {
      const row = document.createElement('div');
      row.className = 'guitar-neck-row grid items-center';
      row.style.gridTemplateColumns = NECK_FRET_COLUMNS;
      row.dataset.string = String(s);

      // Column 0: Nut (Fret 0)
      row.appendChild(this.createFretCell(s, 0));

      // Columns 1..15: Frets 1..15
      for (let f = 1; f <= NUM_FRETS; f++) {
        row.appendChild(this.createFretCell(s, f));
      }

      stringRowsWrap.appendChild(row);
    }
    neckWood.appendChild(stringRowsWrap);
    neckOuter.appendChild(neckWood);
    stageRow.appendChild(neckOuter);

    // 5. Continuous 6 Taut Metallic Guitar Strings (Headstock -> Nut -> 15 Frets -> Humbuckers -> 6 Chrome Bridge Saddles!)
    const continuousStringsLayer = document.createElement('div');
    continuousStringsLayer.className = 'continuous-strings-layer pointer-events-none';
    const stringThicknesses = [1.0, 1.25, 1.5, 1.85, 2.2, 2.65];
    for (let s = 0; s < 6; s++) {
      const slot = document.createElement('div');
      slot.className = 'continuous-string-slot';
      const line = document.createElement('div');
      line.id = `stringLine-${s}`;
      line.className = `guitar-string ${s >= 3 ? 'string-wound' : 'string-plain'}`;
      line.style.height = `${stringThicknesses[s]}px`;
      slot.appendChild(line);
      continuousStringsLayer.appendChild(slot);
    }
    stageRow.appendChild(continuousStringsLayer);

    // 6. Interactive Pickup Strum Zone Directly Over the Humbuckers & Pickguard
    const strumPad = document.createElement('div');
    strumPad.id = 'strumPad';
    strumPad.className = 'pickup-strum-zone';
    strumPad.title = 'Swipe vertically or click across the pickups to strum';
    strumPad.innerHTML = `
      <div id="strumPickCursor" class="hidden pickup-pick-cursor"></div>
    `;
    stageRow.appendChild(strumPad);

    fretboardWrapper.appendChild(stageRow);

    this.bindPickupStrumPad(strumPad);
    this.updateVisuals();
  }

  private renderHeadstockFlareSvg(): string {
    return `
      <svg viewBox="0 0 42 256" preserveAspectRatio="none" class="w-full h-full select-none">
        <defs>
          <linearGradient id="headstockMaple" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#c68b53" />
            <stop offset="28%" stop-color="#a86d38" />
            <stop offset="72%" stop-color="#8b5526" />
            <stop offset="100%" stop-color="#5e3615" />
          </linearGradient>
          <linearGradient id="headstockDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#2c2623" />
            <stop offset="50%" stop-color="#1b1715" />
            <stop offset="100%" stop-color="#0f0d0c" />
          </linearGradient>
        </defs>
        <!-- Carved Headstock Neck Transition Scoop -->
        <path
          d="M 0,56 C 18,62 28,74 42,74 L 42,182 C 28,182 16,192 0,202 Z"
          class="headstock-wood-fill"
        />
        <!-- Walnut Truss-Rod Plug / Scoop Shadow -->
        <path
          d="M 10,118 C 24,118 36,121 42,123 L 42,133 C 36,135 24,138 10,138 C 4,138 4,118 10,118 Z"
          fill="rgba(28, 14, 6, 0.72)"
        />
        <path
          d="M 0,56 C 18,62 28,74 42,74"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          stroke-width="1.2"
        />
      </svg>
    `;
  }

  private renderGuitarBodySvg(): string {
    // Exact Y centers of the 6 strings inside the 256px stage (neck top=74, 6 * 18px rows)
    const stringYs = [83, 101, 119, 137, 155, 173];

    // Full-size Double-Cutaway Strat/Boutique Guitar Body Contour:
    // - Upper horn reaches x=52, y=22 (past Fret 12!) and swells to y=-26 under the Amp Head shadow
    // - Neck pocket cradles the neck from x=138..252 at y=74..182
    // - Lower cutaway scoops to y=228 and curls into a lower horn at x=122, y=222 before sweeping to y=288
    const bodyPath = `
      M 252,74
      L 142,74
      C 96,74 66,54 50,30
      C 42,17 53,4 74,5
      C 122,7 195,-24 278,-24
      C 356,-24 412,-4 468,-8
      C 528,-12 576,-28 630,-30
      L 630,288
      C 555,292 465,274 388,278
      C 305,282 214,292 152,262
      C 124,248 112,226 124,214
      C 134,205 154,215 176,223
      C 208,234 238,220 242,194
      L 244,182
      L 252,182 Z
    `;

    // Sculpted Multi-Ply Pickguard Contour wrapping cleanly around Neck Heel, Dual Humbuckers & Bridge (revealing rich sunburst wood on upper horn!)
    const pickguardPath = `
      M 252,73
      L 216,73
      C 196,73 186,52 192,34
      C 197,20 218,16 246,22
      C 295,33 365,26 428,32
      C 476,36 502,52 508,68
      L 508,188
      C 500,214 456,232 394,236
      C 324,240 258,230 228,214
      C 238,204 246,194 252,183 Z
    `;

    return `
      <svg viewBox="0 0 620 256" preserveAspectRatio="none" class="w-full h-full select-none pointer-events-none">
        <defs>
          <!-- SILVERFACE: Rich 3-Tone Tobacco Sunburst -->
          <radialGradient id="bodySilverBurst" cx="62%" cy="52%" r="58%">
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="28%" stop-color="#d97706" />
            <stop offset="56%" stop-color="#7c2d12" />
            <stop offset="82%" stop-color="#270e05" />
            <stop offset="96%" stop-color="#0d0502" />
            <stop offset="100%" stop-color="#050201" />
          </radialGradient>

          <!-- PLEXI: Deep Heritage Cherry Flamed Sunburst -->
          <radialGradient id="bodyPlexiBurst" cx="62%" cy="50%" r="58%">
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="32%" stop-color="#c2410c" />
            <stop offset="65%" stop-color="#7f1d1d" />
            <stop offset="88%" stop-color="#31080a" />
            <stop offset="100%" stop-color="#140304" />
          </radialGradient>

          <!-- ARCHETYPE: Sleek Satin Charcoal Carved Top -->
          <radialGradient id="bodyArchetypeSatin" cx="58%" cy="48%" r="62%">
            <stop offset="0%" stop-color="#3a3e46" />
            <stop offset="46%" stop-color="#23262c" />
            <stop offset="82%" stop-color="#14161a" />
            <stop offset="100%" stop-color="#0a0b0d" />
          </radialGradient>

          <!-- Organic Mottled Tortoiseshell Pickguard Texture via feTurbulence -->
          <filter id="tortoiseShellTexture" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="turbulence" baseFrequency="0.038 0.052" numOctaves="4" seed="11" result="noise" />
            <feColorMatrix
              in="noise"
              type="matrix"
              values="
                0.75 0    0    0 0.16
                0.28 0.12 0    0 0.03
                0.05 0    0.04 0 0.01
                0    0    0    1 0"
              result="colored"
            />
            <feComposite in="colored" in2="SourceGraphic" operator="in" />
          </filter>

          <!-- Subtle Flamed Maple / Wood Grain Fibers -->
          <pattern id="flameMapleStripes" width="11" height="256" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="5.5" height="256" fill="rgba(255,220,140,0.055)" />
            <rect x="5.5" y="0" width="5.5" height="256" fill="rgba(0,0,0,0.075)" />
          </pattern>

          <!-- Polyester Lacquer 3D Contour Lighting -->
          <linearGradient id="lacquerContour" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="rgba(0,0,0,0.52)" />
            <stop offset="14%" stop-color="rgba(255,255,255,0.16)" />
            <stop offset="32%" stop-color="rgba(255,255,255,0.02)" />
            <stop offset="76%" stop-color="rgba(0,0,0,0.05)" />
            <stop offset="92%" stop-color="rgba(255,255,255,0.1)" />
            <stop offset="100%" stop-color="rgba(0,0,0,0.62)" />
          </linearGradient>

          <!-- Brushed Nickel / Chrome Humbucker Cover -->
          <linearGradient id="nickelCoverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e7e5e0" />
            <stop offset="24%" stop-color="#ffffff" />
            <stop offset="52%" stop-color="#a8a59e" />
            <stop offset="78%" stop-color="#dedcd6" />
            <stop offset="100%" stop-color="#686660" />
          </linearGradient>

          <linearGradient id="chromeBridgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#6b7280" />
            <stop offset="18%" stop-color="#f3f4f6" />
            <stop offset="50%" stop-color="#9ca3af" />
            <stop offset="82%" stop-color="#ffffff" />
            <stop offset="100%" stop-color="#4b5563" />
          </linearGradient>

          <filter id="bodyCastShadow" x="-12%" y="-12%" width="125%" height="125%">
            <feDropShadow dx="-12" dy="10" stdDeviation="12" flood-color="#000000" flood-opacity="0.88" />
          </filter>

          <filter id="hwDropShadow" x="-20%" y="-20%" width="145%" height="145%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.2" flood-color="#000000" flood-opacity="0.72" />
          </filter>
        </defs>

        <!-- MAIN DOUBLE-CUTAWAY ELECTRIC GUITAR BODY -->
        <g filter="url(#bodyCastShadow)">
          <path d="${bodyPath}" class="guitar-body-fill" />
          <path d="${bodyPath}" fill="url(#flameMapleStripes)" class="body-flame-overlay" />
          <path d="${bodyPath}" fill="url(#lacquerContour)" />

          <!-- Contoured Lacquer Rim Highlight & Binding -->
          <path d="${bodyPath}" fill="none" class="guitar-body-binding" stroke-width="2.6" />
          <!-- Realistic Glossy Specular Reflection Curves on Upper & Lower Horns -->
          <path
            d="M 56,24 C 66,48 96,65 138,67"
            fill="none"
            stroke="rgba(255,255,255,0.34)"
            stroke-width="2.2"
            stroke-linecap="round"
          />
          <path
            d="M 130,224 C 138,244 168,256 210,265"
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            stroke-width="2.4"
            stroke-linecap="round"
          />
        </g>

        <!-- 3-PLY MOTTLED TORTOISESHELL PICKGUARD (Visible on Silverface Boutique, matching Image 1!) -->
        <g class="body-pickguard-layer" filter="url(#hwDropShadow)">
          <!-- Cream Outer 3-Ply Bevel -->
          <path d="${pickguardPath}" fill="#2b0c06" stroke="#dfd5c2" stroke-width="2.4" />
          <!-- Organic Procedural Tortoiseshell Marbling -->
          <path d="${pickguardPath}" fill="#5c1a0c" filter="url(#tortoiseShellTexture)" opacity="0.95" />
          <!-- Gloss Pickguard Sheen & Inner Black Ply Line -->
          <path d="${pickguardPath}" fill="url(#lacquerContour)" opacity="0.42" />
          <path d="${pickguardPath}" fill="none" stroke="rgba(15,10,8,0.75)" stroke-width="0.9" />
          <!-- Chrome Countersunk Pickguard Screws -->
          ${[
            [205, 30],
            [282, 31],
            [395, 33],
            [490, 52],
            [488, 202],
            [365, 230],
            [244, 211],
          ]
            .map(
              ([sx, sy]) => `
            <circle cx="${sx}" cy="${sy}" r="2.3" fill="#e4e4e7" stroke="#27272a" stroke-width="0.7" />
            <line x1="${sx - 1.3}" y1="${sy}" x2="${sx + 1.3}" y2="${sy}" stroke="#52525b" stroke-width="0.7" />
          `
            )
            .join('')}
        </g>

        <!-- NECK HUMBUCKER PICKUP (x=278..344, y=67..189) -->
        ${this.renderHumbuckerSvg(278, 67, stringYs, 'neck')}

        <!-- BRIDGE HUMBUCKER PICKUP (x=414..480, y=67..189) -->
        ${this.renderHumbuckerSvg(414, 67, stringYs, 'bridge')}

        <!-- AUTHENTIC 6-SADDLE CHROME HARDTAIL BRIDGE (x=514..574, y=68..188) -->
        <g filter="url(#hwDropShadow)">
          <!-- Machined Chrome Bridge Baseplate -->
          <rect
            x="514"
            y="68"
            width="58"
            height="120"
            rx="4"
            fill="url(#chromeBridgeGrad)"
            stroke="#27272a"
            stroke-width="1.2"
          />
          <!-- Inner Recessed Saddle Tray -->
          <rect
            x="518"
            y="73"
            width="46"
            height="110"
            rx="2"
            fill="rgba(39,39,42,0.32)"
            stroke="rgba(255,255,255,0.45)"
            stroke-width="0.8"
          />

          <!-- 6 Individual Cast Chrome Block Saddles + Intonation Screws & Springs -->
          ${stringYs
            .map((sy, idx) => {
              const saddleOffset = (idx % 3) * 2.2;
              const sx = 521 + saddleOffset;
              return `
                <!-- Block Saddle -->
                <rect
                  x="${sx}"
                  y="${sy - 7}"
                  width="24"
                  height="14"
                  rx="2"
                  fill="url(#nickelCoverGrad)"
                  stroke="#3f3f46"
                  stroke-width="0.95"
                />
                <!-- Height Allen Screws on Saddle -->
                <circle cx="${sx + 5}" cy="${sy - 4}" r="1.2" fill="#27272a" />
                <circle cx="${sx + 5}" cy="${sy + 4}" r="1.2" fill="#27272a" />
                <!-- String Witness Groove -->
                <line x1="${sx}" y1="${sy}" x2="${sx + 18}" y2="${sy}" stroke="#18181b" stroke-width="1.1" />
                <!-- Intonation Screw & Spring to Rear Wall -->
                <line x1="${sx + 24}" y1="${sy}" x2="572" y2="${sy}" stroke="#d4d4d8" stroke-width="1.8" stroke-dasharray="2 1.4" />
                <circle cx="572" cy="${sy}" r="2.1" fill="#e4e4e7" stroke="#27272a" stroke-width="0.7" />
              `;
            })
            .join('')}
        </g>
      </svg>
    `;
  }

  private renderHumbuckerSvg(
    x: number,
    y: number,
    poleYs: number[],
    position: 'neck' | 'bridge'
  ): string {
    const screwX = position === 'neck' ? x + 19 : x + 47;
    const slugX = position === 'neck' ? x + 47 : x + 19;

    const poleScrews = poleYs
      .map(
        (py) => `
        <circle cx="${screwX}" cy="${py}" r="3.1" fill="#d4d4d8" stroke="#3f3f46" stroke-width="0.85" />
        <line x1="${screwX - 2}" y1="${py}" x2="${screwX + 2}" y2="${py}" stroke="#52525b" stroke-width="0.85" />
      `
      )
      .join('');

    const poleSlugs = poleYs
      .map(
        (py) => `
        <circle cx="${slugX}" cy="${py}" r="2.9" fill="#a1a1aa" stroke="#18181b" stroke-width="0.8" />
      `
      )
      .join('');

    return `
      <g filter="url(#hwDropShadow)">
        <!-- Pickup Mounting Ring (Subtle bezel on Silverface, Cream on Plexi, Black on Archetype) -->
        <rect x="${x}" y="${y}" width="66" height="122" rx="5" class="pickup-ring" stroke-width="1.1" />
        <circle cx="${x + 33}" cy="${y + 3.8}" r="1.7" fill="#a1a1aa" />
        <circle cx="${x + 33}" cy="${y + 118.2}" r="1.7" fill="#a1a1aa" />

        <!-- Inner Pickup Cavity -->
        <rect x="${x + 4.5}" y="${y + 7}" width="57" height="108" rx="4.5" fill="#09090b" />

        <!-- Open-Coil Bobbins (Zebra on Plexi, Black on Archetype) -->
        <g class="pickup-open-coils">
          <rect x="${x + 6}" y="${y + 8.5}" width="26" height="105" rx="6" class="pickup-bobbin-left" />
          <rect x="${x + 34}" y="${y + 8.5}" width="26" height="105" rx="6" class="pickup-bobbin-right" />
          ${poleScrews}
          ${poleSlugs}
        </g>

        <!-- Brushed Nickel-Chrome Humbucker Cover (Silverface Boutique — matching Image 1!) -->
        <g class="pickup-chrome-cover">
          <rect
            x="${x + 5}"
            y="${y + 7.5}"
            width="56"
            height="107"
            rx="6"
            fill="url(#nickelCoverGrad)"
            stroke="#52525b"
            stroke-width="1.1"
          />
          <rect
            x="${x + 8}"
            y="${y + 10.5}"
            width="50"
            height="101"
            rx="4"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            stroke-width="0.8"
          />
          ${poleScrews}
        </g>
      </g>
    `;
  }

  private createFretCell(stringIdx: number, fretNum: number): HTMLDivElement {
    const cell = document.createElement('div');
    cell.id = `fret-${stringIdx}-${fretNum}`;
    cell.dataset.string = String(stringIdx);
    cell.dataset.fret = String(fretNum);
    cell.className = 'relative h-full flex items-center justify-center cursor-pointer z-20 group';

    const marker = document.createElement('div');
    marker.className = 'fret-marker pointer-events-none';
    cell.appendChild(marker);

    cell.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.isPointerDownOnNeck = true;
      this.lastDraggedString = stringIdx;
      this.state.fretted[stringIdx] = fretNum;
      this.state.activeChordName = null;
      this.updateVisuals();
      this.audioEngine.pluckString(stringIdx, fretNum);
    });

    cell.addEventListener('pointerenter', () => {
      if (this.isPointerDownOnNeck && this.lastDraggedString !== stringIdx) {
        this.lastDraggedString = stringIdx;
        this.state.fretted[stringIdx] = fretNum;
        this.updateVisuals();
        this.audioEngine.pluckString(stringIdx, fretNum, 0.78);
      }
    });

    return cell;
  }

  private bindPickupStrumPad(strumPad: HTMLElement): void {
    const strumCursor = strumPad.querySelector<HTMLElement>('#strumPickCursor');

    const handleStrumPointer = (e: PointerEvent): void => {
      const rect = strumPad.getBoundingClientRect();
      const relX = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      if (strumCursor) {
        strumCursor.style.left = `${relX * 100}%`;
        strumCursor.style.top = `${relY * 100}%`;
      }

      const sIdx = Math.min(5, Math.max(0, Math.floor(relY * 6)));
      if (sIdx !== this.lastStrumStringIdx) {
        this.lastStrumStringIdx = sIdx;
        const fret = this.state.fretted[sIdx];
        if (fret >= 0) {
          this.audioEngine.pluckString(sIdx, fret, 0.86);
        }
      }
    };

    strumPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      strumPad.setPointerCapture(e.pointerId);
      this.isStrumDragging = true;
      this.lastStrumStringIdx = -1;
      strumCursor?.classList.remove('hidden');
      handleStrumPointer(e);
    });

    strumPad.addEventListener('pointermove', (e) => {
      if (!this.isStrumDragging) return;
      handleStrumPointer(e);
    });

    const endStrumDrag = (): void => {
      this.isStrumDragging = false;
      this.lastStrumStringIdx = -1;
      strumCursor?.classList.add('hidden');
    };

    strumPad.addEventListener('pointerup', endStrumDrag);
    strumPad.addEventListener('pointercancel', endStrumDrag);
  }

  private bindStaticStrumButtons(): void {
    document.getElementById('btnDownStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'down');
    });

    document.getElementById('btnUpStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'up');
    });
  }

  public updateVisuals(): void {
    const tuningMidi = TUNINGS[this.state.tuning];
    const scaleIntervals = SCALES[this.state.scale] || [];

    for (let s = 0; s < 6; s++) {
      const lbl = document.getElementById(`strLabel-${s}`);
      if (lbl) {
        const openName = midiToPitchClass(tuningMidi[s]);
        const isMuted = this.state.fretted[s] === -1;
        lbl.innerHTML = isMuted
          ? `<span class="nut-badge-mute">×</span>`
          : `<span class="nut-badge-note">${openName}</span>`;
        lbl.classList.toggle('is-muted', isMuted);
      }

      for (let f = 0; f <= NUM_FRETS; f++) {
        const cell = document.getElementById(`fret-${s}-${f}`);
        if (!cell) continue;
        const marker = cell.querySelector<HTMLDivElement>('.fret-marker');
        if (!marker) continue;

        const midi = tuningMidi[s] + f;
        const pitchClass = midi % 12;
        const noteName = NOTE_NAMES[pitchClass];

        const isFretted = this.state.fretted[s] === f && f > 0;
        const isOpenActive = this.state.fretted[s] === 0 && f === 0;
        const interval = (pitchClass - this.state.rootNote + 12) % 12;
        const inScale = scaleIntervals.includes(interval);
        const isRoot = inScale && interval === 0;

        marker.className = 'fret-marker pointer-events-none';
        marker.textContent = '';

        if (isFretted) {
          marker.classList.add('marker-fretted');
          marker.textContent = this.state.showNotes ? noteName : '';
        } else if (isOpenActive && this.state.activeChordName) {
          marker.classList.add('marker-open-ring');
        } else if (isRoot) {
          marker.classList.add('marker-scale-root');
          if (this.state.showNotes) marker.textContent = noteName;
        } else if (inScale) {
          marker.classList.add('marker-scale-tone');
          if (this.state.showNotes) marker.textContent = noteName;
        } else if (this.state.showNotes) {
          marker.classList.add('marker-etched-note');
          marker.textContent = noteName;
        }
      }
    }

    document.querySelectorAll<HTMLButtonElement>('.chord-btn').forEach((btn) => {
      const isMatch = btn.dataset.chord === this.state.activeChordName;
      btn.classList.toggle('is-active', isMatch);
    });
  }

  public triggerStringVisual(stringIdx: number, fret: number, midiNote: number): void {
    const line = document.getElementById(`stringLine-${stringIdx}`);
    if (line) {
      line.classList.remove('vibrating');
      void line.offsetWidth;
      line.classList.add('vibrating');
    }

    const cell = document.getElementById(`fret-${stringIdx}-${fret}`);
    if (cell) {
      const marker = cell.querySelector<HTMLDivElement>('.fret-marker');
      if (marker) {
        marker.classList.add('is-struck');
        setTimeout(() => {
          marker.classList.remove('is-struck');
        }, 160);
      }
    }

    const readout = document.getElementById('activeReadout');
    if (readout) {
      const noteStr = midiToNoteName(midiNote);
      readout.textContent = this.state.activeChordName
        ? `${this.state.activeChordName} · ${noteStr}`
        : `${noteStr}  S${stringIdx + 1}:F${fret}`;
    }
  }
}
