import type { AudioEngine } from '../audio/AudioEngine';

/**
 * Authentic Moving-Coil Analog VU Meter driven by Web Audio AnalyserNode
 */
export class VuMeter {
  private readonly container: HTMLElement;
  private readonly audioEngine: AudioEngine;

  private rootEl!: HTMLDivElement;
  private needleEl!: SVGGElement;
  private peakLedEl!: SVGCircleElement;

  private currentAngle = -44; // Resting unpowered angle
  private isPowered = false;
  private rafId: number | null = null;

  constructor(container: HTMLElement, audioEngine: AudioEngine) {
    this.container = container;
    this.audioEngine = audioEngine;
    this.render();
    this.startLoop();
  }

  public setPowered(powered: boolean): void {
    this.isPowered = powered;
    this.rootEl.classList.toggle('is-powered', powered);
  }

  private render(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'vu-meter-housing';

    // Build VU scale markings from -40deg to +40deg around pivot (90, 96), radius 64
    const marks: Array<{ label: string; angle: number; red?: boolean; major?: boolean }> = [
      { label: '-20', angle: -38, major: true },
      { label: '', angle: -30 },
      { label: '-10', angle: -22, major: true },
      { label: '-7', angle: -13, major: true },
      { label: '-5', angle: -5, major: true },
      { label: '-3', angle: 4, major: true },
      { label: '-1', angle: 12 },
      { label: '0', angle: 18, major: true },
      { label: '+1', angle: 25, red: true },
      { label: '+2', angle: 32, red: true },
      { label: '+3', angle: 39, red: true, major: true },
    ];

    const px = 90;
    const py = 104;
    const rArc = 68;

    const polar = (deg: number, r: number): { x: string; y: string } => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return {
        x: (px + Math.cos(rad) * r).toFixed(2),
        y: (py + Math.sin(rad) * r).toFixed(2),
      };
    };

    const normalStart = polar(-38, rArc);
    const normalEnd = polar(18, rArc);
    const redStart = polar(18, rArc);
    const redEnd = polar(39, rArc);

    let scaleSvg = `
      <path d="M ${normalStart.x} ${normalStart.y} A ${rArc} ${rArc} 0 0 1 ${normalEnd.x} ${normalEnd.y}"
            fill="none" stroke="var(--vu-ink)" stroke-width="1.3" />
      <path d="M ${redStart.x} ${redStart.y} A ${rArc} ${rArc} 0 0 1 ${redEnd.x} ${redEnd.y}"
            fill="none" stroke="#c81e1e" stroke-width="2.6" />
    `;

    for (const m of marks) {
      const inner = polar(m.angle, rArc - (m.major ? 5.5 : 3.5));
      const outer = polar(m.angle, rArc + (m.major ? 3.5 : 2));
      const color = m.red ? '#c81e1e' : 'var(--vu-ink)';
      scaleSvg += `<line x1="${inner.x}" y1="${inner.y}" x2="${outer.x}" y2="${outer.y}" stroke="${color}" stroke-width="${
        m.major ? '1.35' : '0.9'
      }" />`;
      if (m.label) {
        const txtPos = polar(m.angle, rArc + 11);
        scaleSvg += `<text x="${txtPos.x}" y="${txtPos.y}" text-anchor="middle" dominant-baseline="middle" fill="${color}" class="vu-scale-text">${m.label}</text>`;
      }
    }

    this.rootEl.innerHTML = `
      <div class="vu-meter-bezel">
        <svg viewBox="0 0 180 108" class="w-full h-full select-none">
          <defs>
            <radialGradient id="vuFaceWarm" cx="50%" cy="12%" r="88%">
              <stop offset="0%" stop-color="var(--vu-face-hi)" />
              <stop offset="65%" stop-color="var(--vu-face-mid)" />
              <stop offset="100%" stop-color="var(--vu-face-lo)" />
            </radialGradient>
            <linearGradient id="vuGlassReflect" x1="0%" y1="0%" x2="35%" y2="100%">
              <stop offset="0%" stop-color="rgba(255,255,255,0.22)" />
              <stop offset="42%" stop-color="rgba(255,255,255,0.04)" />
              <stop offset="43%" stop-color="rgba(255,255,255,0)" />
              <stop offset="100%" stop-color="rgba(0,0,0,0.18)" />
            </linearGradient>
            <clipPath id="vuWindowClip">
              <rect x="6" y="6" width="168" height="96" rx="10" />
            </clipPath>
          </defs>

          <g clip-path="url(#vuWindowClip)">
            <!-- Illuminated Face -->
            <rect x="6" y="6" width="168" height="96" fill="url(#vuFaceWarm)" class="vu-face-bg" />

            <!-- Warm Tungsten Lamp Halo (active when powered) -->
            <ellipse cx="90" cy="14" rx="76" ry="38" fill="rgba(255, 196, 86, 0.28)" class="vu-lamp-glow" />

            <!-- Printed VU Legend -->
            <text x="90" y="67" text-anchor="middle" fill="var(--vu-ink)" class="vu-title-text">VU</text>
            <text x="90" y="77" text-anchor="middle" fill="var(--vu-ink-muted)" class="vu-sub-text">OUTPUT LEVEL dB</text>

            <!-- Scale Arc & Ticks -->
            ${scaleSvg}

            <!-- Peak Overload LED -->
            <circle cx="155" cy="22" r="3.4" fill="#3b1212" stroke="rgba(0,0,0,0.45)" stroke-width="0.9" class="vu-peak-led" />
            <text x="155" y="31" text-anchor="middle" fill="var(--vu-ink-muted)" style="font-size: 5.5px; font-weight: 700; letter-spacing: 0.06em;">PEAK</text>

            <!-- Moving Coil Needle Shadow + Needle -->
            <g class="vu-needle" style="transform-origin: 90px 104px; transform: rotate(-44deg);">
              <line x1="91.5" y1="104" x2="91.5" y2="23" stroke="rgba(0,0,0,0.22)" stroke-width="1.6" stroke-linecap="round" />
              <line x1="90" y1="104" x2="90" y2="21" stroke="var(--vu-needle)" stroke-width="1.5" stroke-linecap="round" />
            </g>

            <!-- Bottom Mechanical Pivot Shroud -->
            <circle cx="90" cy="105" r="15" fill="#18181b" stroke="#3f3f46" stroke-width="1.2" />
            <circle cx="90" cy="105" r="5" fill="#52525b" />

            <!-- Inner Shadow & Curved Glass Reflection -->
            <rect x="6" y="6" width="168" height="96" rx="10" fill="url(#vuGlassReflect)" pointer-events="none" />
            <rect x="6.5" y="6.5" width="167" height="95" rx="9.5" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="2.2" pointer-events="none" />
          </g>
        </svg>
      </div>
      <div class="hw-knob-label">OUTPUT VU</div>
    `;

    this.needleEl = this.rootEl.querySelector<SVGGElement>('.vu-needle')!;
    this.peakLedEl = this.rootEl.querySelector<SVGCircleElement>('.vu-peak-led')!;
    this.container.appendChild(this.rootEl);
  }

  private startLoop(): void {
    const tick = (): void => {
      let targetAngle = -44;
      let isPeaking = false;

      if (this.isPowered) {
        const level = this.audioEngine.getOutputLevel();
        if (level < 0.0012) {
          targetAngle = -40.5; // Idle powered resting floor
        } else {
          const db = 20 * Math.log10(Math.max(0.0005, level * 3.1));
          // Map [-26 dB .. +3.5 dB] -> [-40.5 deg .. +40.5 deg]
          const norm = Math.max(0, Math.min(1, (db + 26) / 29.5));
          targetAngle = -40.5 + norm * 81;
          isPeaking = db > -1.2;
        }
      }

      // Realistic moving-coil ballistics: fast attack, damped mechanical decay
      const coeff = targetAngle > this.currentAngle ? 0.36 : 0.085;
      this.currentAngle += (targetAngle - this.currentAngle) * coeff;

      this.needleEl.style.transform = `rotate(${this.currentAngle.toFixed(2)}deg)`;
      if (isPeaking) {
        this.peakLedEl.setAttribute('fill', '#ff3b30');
        this.peakLedEl.style.filter = 'drop-shadow(0 0 4px #ef4444)';
      } else {
        this.peakLedEl.setAttribute('fill', this.isPowered ? '#4c1414' : '#2b1010');
        this.peakLedEl.style.filter = '';
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
