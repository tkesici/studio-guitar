export interface RotaryKnobOptions {
  container: HTMLElement;
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  defaultValue?: number;
  step?: number;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;

export class RotaryKnob {
  private readonly opts: Required<Omit<RotaryKnobOptions, 'container'>> & { container: HTMLElement };
  private value: number;
  private defaultValue: number;

  private rootEl!: HTMLDivElement;
  private rotorEl!: SVGGElement;
  private readoutEl!: HTMLSpanElement;
  private readoutTimer: ReturnType<typeof setTimeout> | null = null;

  private isDragging = false;
  private dragStartY = 0;
  private dragStartVal = 0;

  constructor(options: RotaryKnobOptions) {
    this.value = options.value;
    this.defaultValue = options.defaultValue ?? options.value;
    this.opts = {
      ...options,
      defaultValue: this.defaultValue,
      step: options.step ?? 1,
      formatValue:
        options.formatValue ??
        ((v: number) => `${(((v - options.min) / (options.max - options.min)) * 10).toFixed(1)}`),
    };

    this.render();
    this.bindEvents();
    this.updateVisual(false);
  }

  public getValue(): number {
    return this.value;
  }

  public setValue(nextVal: number, setAsDefault = false): void {
    this.value = this.clamp(nextVal);
    if (setAsDefault) {
      this.defaultValue = this.value;
    }
    this.updateVisual(false);
  }

  private clamp(v: number): number {
    const stepped = Math.round(v / this.opts.step) * this.opts.step;
    return Math.max(this.opts.min, Math.min(this.opts.max, stepped));
  }

  private valueToAngle(val: number): number {
    const norm = (val - this.opts.min) / (this.opts.max - this.opts.min);
    return MIN_ANGLE + norm * (MAX_ANGLE - MIN_ANGLE);
  }

  private render(): void {
    const uid = this.opts.id;
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'hw-knob-unit';
    this.rootEl.id = `knob-${uid}`;

    // Build 0..10 scale ticks & numbers around the dial (-135deg to +135deg, where 0deg is straight UP 12 o'clock)
    let ticksSvg = '';
    const cx = 56;
    const cy = 56;
    const totalSubTicks = 20;
    for (let i = 0; i <= totalSubTicks; i++) {
      const ratio = i / totalSubTicks;
      const deg = MIN_ANGLE + ratio * (MAX_ANGLE - MIN_ANGLE);
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = i % 2 === 0;
      const rInner = isMajor ? 37.5 : 39;
      const rOuter = isMajor ? 42.5 : 41.5;
      const x1 = (cx + Math.cos(rad) * rInner).toFixed(2);
      const y1 = (cy + Math.sin(rad) * rInner).toFixed(2);
      const x2 = (cx + Math.cos(rad) * rOuter).toFixed(2);
      const y2 = (cy + Math.sin(rad) * rOuter).toFixed(2);

      ticksSvg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="knob-tick ${
        isMajor ? 'knob-tick-major' : 'knob-tick-minor'
      }" />`;

      if (isMajor) {
        const dialNum = i / 2; // 0..10
        const rText = 49.2;
        const tx = (cx + Math.cos(rad) * rText).toFixed(2);
        const ty = (cy + Math.sin(rad) * rText + 2.4).toFixed(2);
        ticksSvg += `<text x="${tx}" y="${ty}" text-anchor="middle" class="knob-scale-num">${dialNum}</text>`;
      }
    }

    // Build fine knurling ridges on the rotating skirt
    let knurlSvg = '';
    const knurlCount = 24;
    for (let k = 0; k < knurlCount; k++) {
      const kDeg = (k / knurlCount) * 360;
      const kRad = ((kDeg - 90) * Math.PI) / 180;
      const kx1 = (cx + Math.cos(kRad) * 29.5).toFixed(2);
      const ky1 = (cy + Math.sin(kRad) * 29.5).toFixed(2);
      const kx2 = (cx + Math.cos(kRad) * 33.8).toFixed(2);
      const ky2 = (cy + Math.sin(kRad) * 33.8).toFixed(2);
      knurlSvg += `<line x1="${kx1}" y1="${ky1}" x2="${kx2}" y2="${ky2}" class="knob-knurl-tooth" />`;
    }

    this.rootEl.innerHTML = `
      <div
        class="hw-knob-dial"
        role="slider"
        tabindex="0"
        aria-label="${this.opts.label}"
        aria-valuemin="${this.opts.min}"
        aria-valuemax="${this.opts.max}"
        aria-valuenow="${this.value}"
        title="${this.opts.label} — Drag up/down or scroll. Double-click to reset."
      >
        <svg viewBox="0 0 112 112" class="w-full h-full overflow-visible select-none">
          <defs>
            <filter id="knobShadow-${uid}" x="-25%" y="-25%" width="160%" height="160%">
              <feDropShadow dx="0" dy="5" stdDeviation="4.5" flood-color="#000000" flood-opacity="0.68" />
              <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-color="#000000" flood-opacity="0.85" />
            </filter>
            <linearGradient id="knobSkirtGrad-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="var(--knob-skirt-hi)" />
              <stop offset="50%" stop-color="var(--knob-skirt-mid)" />
              <stop offset="100%" stop-color="var(--knob-skirt-lo)" />
            </linearGradient>
            <linearGradient id="knobCapGrad-${uid}" x1="15%" y1="5%" x2="85%" y2="95%">
              <stop offset="0%" stop-color="var(--knob-cap-hi)" />
              <stop offset="48%" stop-color="var(--knob-cap-mid)" />
              <stop offset="100%" stop-color="var(--knob-cap-lo)" />
            </linearGradient>
            <linearGradient id="knobSpecGrad-${uid}" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stop-color="rgba(255,255,255,0.34)" />
              <stop offset="38%" stop-color="rgba(255,255,255,0.03)" />
              <stop offset="100%" stop-color="rgba(0,0,0,0.22)" />
            </linearGradient>
          </defs>

          <!-- Static faceplate scale ticks & 0..10 markings -->
          <g class="knob-ticks-layer">
            ${ticksSvg}
          </g>

          <!-- Static 3D Base Shadow & Outer Skirt -->
          <g filter="url(#knobShadow-${uid})">
            <circle cx="56" cy="56" r="34.2" fill="url(#knobSkirtGrad-${uid})" stroke="var(--knob-skirt-rim)" stroke-width="1.2" />
          </g>

          <!-- Rotating Knurl + Pointer Group -->
          <g class="knob-rotor" style="transform-origin: 56px 56px;">
            ${knurlSvg}
            <!-- Chamfered Metallic Ring -->
            <circle cx="56" cy="56" r="24.5" fill="none" stroke="var(--knob-ring-color)" stroke-width="1.8" opacity="0.92" />
            <!-- Center Cap Base -->
            <circle cx="56" cy="56" r="22.8" fill="url(#knobCapGrad-${uid})" />
            <!-- Pointer Indicator Line -->
            <line
              x1="56"
              y1="50"
              x2="56"
              y2="34.2"
              stroke="var(--knob-pointer-color)"
              stroke-width="2.7"
              stroke-linecap="round"
            />
            <line
              x1="56"
              y1="33.2"
              x2="56"
              y2="24.5"
              stroke="var(--knob-pointer-tip)"
              stroke-width="2.3"
              stroke-linecap="round"
            />
          </g>

          <!-- Static Top-Down Specular Sheen (does not rotate so lighting feels physically real) -->
          <circle cx="56" cy="56" r="22.8" fill="url(#knobSpecGrad-${uid})" pointer-events="none" />
          <circle cx="56" cy="56" r="22.8" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="0.7" pointer-events="none" />
        </svg>
        <span class="hw-knob-readout" aria-live="off"></span>
      </div>
      <div class="hw-knob-label">${this.opts.label}</div>
    `;

    this.rotorEl = this.rootEl.querySelector<SVGGElement>('.knob-rotor')!;
    this.readoutEl = this.rootEl.querySelector<HTMLSpanElement>('.hw-knob-readout')!;
    this.opts.container.appendChild(this.rootEl);
  }

  private bindEvents(): void {
    const dial = this.rootEl.querySelector<HTMLDivElement>('.hw-knob-dial')!;

    dial.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      this.isDragging = true;
      this.dragStartY = e.clientY;
      this.dragStartVal = this.value;
      this.rootEl.classList.add('is-turning');
      this.showReadoutBriefly();
    });

    dial.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dy = this.dragStartY - e.clientY;
      const sensitivity = e.shiftKey ? 380 : 145;
      const range = this.opts.max - this.opts.min;
      const next = this.clamp(this.dragStartVal + (dy / sensitivity) * range);
      if (next !== this.value) {
        this.value = next;
        this.updateVisual(true);
        this.opts.onChange(this.value);
      }
    });

    const stopDrag = (): void => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.rootEl.classList.remove('is-turning');
    };

    dial.addEventListener('pointerup', stopDrag);
    dial.addEventListener('pointercancel', stopDrag);

    dial.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const dir = e.deltaY < 0 ? 1 : -1;
        const range = this.opts.max - this.opts.min;
        const delta = Math.max(this.opts.step, Math.round((range / 35) * (e.shiftKey ? 0.3 : 1)));
        const next = this.clamp(this.value + dir * delta);
        if (next !== this.value) {
          this.value = next;
          this.updateVisual(true);
          this.opts.onChange(this.value);
        } else {
          this.showReadoutBriefly();
        }
      },
      { passive: false }
    );

    dial.addEventListener('dblclick', (e: MouseEvent) => {
      e.preventDefault();
      if (this.value !== this.defaultValue) {
        this.value = this.defaultValue;
        this.updateVisual(true);
        this.opts.onChange(this.value);
      } else {
        this.showReadoutBriefly();
      }
    });

    dial.addEventListener('keydown', (e: KeyboardEvent) => {
      let delta = 0;
      const stepSize = Math.max(this.opts.step, Math.round((this.opts.max - this.opts.min) / 25));
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = stepSize;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -stepSize;
      if (delta !== 0) {
        e.preventDefault();
        const next = this.clamp(this.value + delta);
        if (next !== this.value) {
          this.value = next;
          this.updateVisual(true);
          this.opts.onChange(this.value);
        }
      }
    });
  }

  private showReadoutBriefly(): void {
    this.readoutEl.classList.add('is-visible');
    if (this.readoutTimer !== null) {
      clearTimeout(this.readoutTimer);
    }
    this.readoutTimer = setTimeout(() => {
      if (!this.isDragging) {
        this.readoutEl.classList.remove('is-visible');
      }
    }, 1100);
  }

  private updateVisual(flashReadout: boolean): void {
    const angle = this.valueToAngle(this.value);
    this.rotorEl.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    this.readoutEl.textContent = this.opts.formatValue(this.value);

    const dial = this.rootEl.querySelector<HTMLDivElement>('.hw-knob-dial');
    if (dial) {
      dial.setAttribute('aria-valuenow', String(this.value));
    }

    if (flashReadout) {
      this.showReadoutBriefly();
    }
  }
}
