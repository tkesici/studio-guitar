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
  private skirtRotorEl!: HTMLDivElement;
  private pointerRotorEl!: HTMLDivElement;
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

    // Precision radial tick arc (-135deg to +135deg, 28 ticks just like Boutique Audio Labs hardware)
    let ticksSvg = '';
    const cx = 50;
    const cy = 50;
    const totalTicks = 28;
    for (let i = 0; i <= totalTicks; i++) {
      const ratio = i / totalTicks;
      const deg = MIN_ANGLE + ratio * (MAX_ANGLE - MIN_ANGLE);
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = i % 4 === 0;
      const rInner = isMajor ? 36.2 : 37.8;
      const rOuter = isMajor ? 43.2 : 41.8;
      const x1 = (cx + Math.cos(rad) * rInner).toFixed(2);
      const y1 = (cy + Math.sin(rad) * rInner).toFixed(2);
      const x2 = (cx + Math.cos(rad) * rOuter).toFixed(2);
      const y2 = (cy + Math.sin(rad) * rOuter).toFixed(2);

      ticksSvg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="knob-tick ${
        isMajor ? 'knob-tick-major' : 'knob-tick-minor'
      }" />`;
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
        title="${this.opts.label} — Drag vertically or scroll. Double-click to reset."
      >
        <!-- Crisp SVG Radial Faceplate Ticks -->
        <svg viewBox="0 0 100 100" class="absolute inset-0 w-full h-full pointer-events-none select-none">
          ${ticksSvg}
        </svg>

        <!-- 3D Physical Knob Body (world-space drop shadow stays fixed while skirt & pointer rotate) -->
        <div class="knob-3d-body">
          <div class="knob-fluted-skirt"></div>
          <div class="knob-spun-cap">
            <div class="knob-pointer-rotor">
              <span class="knob-pointer-mark"></span>
            </div>
          </div>
        </div>

        <span class="hw-knob-readout" aria-live="off"></span>
      </div>
      <div class="hw-knob-label">${this.opts.label}</div>
    `;

    this.skirtRotorEl = this.rootEl.querySelector<HTMLDivElement>('.knob-fluted-skirt')!;
    this.pointerRotorEl = this.rootEl.querySelector<HTMLDivElement>('.knob-pointer-rotor')!;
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
    const rot = `rotate(${angle.toFixed(2)}deg)`;
    this.skirtRotorEl.style.transform = rot;
    this.pointerRotorEl.style.transform = rot;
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
