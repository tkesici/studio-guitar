import type { AudioEngine } from '../audio/AudioEngine';

/**
 * Vintage Round Molded-Bakelite Moving-Coil Analog VU Meter
 */
export class VuMeter {
  private readonly container: HTMLElement;
  private readonly audioEngine: AudioEngine;

  private rootEl!: HTMLDivElement;
  private needleEl!: SVGGElement;
  private peakLedEl!: SVGCircleElement;

  private currentAngle = -42;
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

    const marks: Array<{ label: string; angle: number; red?: boolean; major?: boolean }> = [
      { label: '20', angle: -38, major: true },
      { label: '10', angle: -23, major: true },
      { label: '7', angle: -13 },
      { label: '5', angle: -4, major: true },
      { label: '3', angle: 6 },
      { label: '0', angle: 17, major: true },
      { label: '1', angle: 25, red: true },
      { label: '2', angle: 32, red: true },
      { label: '3', angle: 39, red: true, major: true },
    ];

    const px = 60;
    const py = 86;
    const rArc = 46;

    const polar = (deg: number, r: number): { x: string; y: string } => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return {
        x: (px + Math.cos(rad) * r).toFixed(2),
        y: (py + Math.sin(rad) * r).toFixed(2),
      };
    };

    const normalStart = polar(-38, rArc);
    const normalEnd = polar(17, rArc);
    const redStart = polar(17, rArc);
    const redEnd = polar(39, rArc);

    let scaleSvg = `
      <path d="M ${normalStart.x} ${normalStart.y} A ${rArc} ${rArc} 0 0 1 ${normalEnd.x} ${normalEnd.y}"
            fill="none" stroke="var(--vu-ink)" stroke-width="1.2" />
      <path d="M ${redStart.x} ${redStart.y} A ${rArc} ${rArc} 0 0 1 ${redEnd.x} ${redEnd.y}"
            fill="none" stroke="#c81e1e" stroke-width="2.4" />
    `;

    for (const m of marks) {
      const inner = polar(m.angle, rArc - (m.major ? 4.2 : 2.5));
      const outer = polar(m.angle, rArc + (m.major ? 3 : 1.8));
      const color = m.red ? '#c81e1e' : 'var(--vu-ink)';
      scaleSvg += `<line x1="${inner.x}" y1="${inner.y}" x2="${outer.x}" y2="${outer.y}" stroke="${color}" stroke-width="${
        m.major ? '1.25' : '0.85'
      }" />`;
      if (m.label) {
        const txtPos = polar(m.angle, rArc + 8.5);
        scaleSvg += `<text x="${txtPos.x}" y="${txtPos.y}" text-anchor="middle" dominant-baseline="middle" fill="${color}" class="vu-scale-text">${m.label}</text>`;
      }
    }

    this.rootEl.innerHTML = `
      <div class="vu-round-bezel">
        <svg viewBox="0 0 120 120" class="w-full h-full select-none">
          <defs>
            <radialGradient id="vuRoundFace" cx="50%" cy="32%" r="65%">
              <stop offset="0%" stop-color="var(--vu-face-hi)" />
              <stop offset="68%" stop-color="var(--vu-face-mid)" />
              <stop offset="100%" stop-color="var(--vu-face-lo)" />
            </radialGradient>
            <linearGradient id="vuBakeliteRim" x1="15%" y1="5%" x2="85%" y2="95%">
              <stop offset="0%" stop-color="#4b4d52" />
              <stop offset="30%" stop-color="#1e1f23" />
              <stop offset="75%" stop-color="#0d0e10" />
              <stop offset="100%" stop-color="#2a2b30" />
            </linearGradient>
            <linearGradient id="vuRoundGlass" x1="15%" y1="0%" x2="70%" y2="100%">
              <stop offset="0%" stop-color="rgba(255,255,255,0.32)" />
              <stop offset="36%" stop-color="rgba(255,255,255,0.06)" />
              <stop offset="38%" stop-color="rgba(255,255,255,0)" />
              <stop offset="100%" stop-color="rgba(0,0,0,0.25)" />
            </linearGradient>
            <clipPath id="vuRoundClip">
              <circle cx="60" cy="60" r="46.5" />
            </clipPath>
          </defs>

          <!-- Outer Molded Bakelite Circular Bezel -->
          <circle cx="60" cy="60" r="56" fill="url(#vuBakeliteRim)" stroke="#08080a" stroke-width="1.5" />
          <circle cx="60" cy="60" r="49.5" fill="#09090b" stroke="rgba(255,255,255,0.12)" stroke-width="0.9" />

          <!-- Recessed Circular Dial Window -->
          <g clip-path="url(#vuRoundClip)">
            <circle cx="60" cy="60" r="47" fill="url(#vuRoundFace)" class="vu-face-bg" />

            <!-- Warm Amber Lamp Glow from Top -->
            <ellipse cx="60" cy="24" rx="44" ry="26" fill="rgba(255, 190, 72, 0.34)" class="vu-lamp-glow" />

            <!-- Printed VU Legend -->
            <text x="60" y="65" text-anchor="middle" fill="var(--vu-ink)" class="vu-title-text">VU</text>

            <!-- Scale Arc -->
            ${scaleSvg}

            <!-- Peak LED -->
            <circle cx="88" cy="58" r="2.7" fill="#3b1212" stroke="rgba(0,0,0,0.45)" stroke-width="0.7" class="vu-peak-led" />

            <!-- Moving Coil Needle + Shadow -->
            <g class="vu-needle" style="transform-origin: 60px 86px; transform: rotate(-42deg);">
              <line x1="61.3" y1="86" x2="61.3" y2="28" stroke="rgba(0,0,0,0.22)" stroke-width="1.4" stroke-linecap="round" />
              <line x1="60" y1="86" x2="60" y2="26.5" stroke="var(--vu-needle)" stroke-width="1.35" stroke-linecap="round" />
            </g>

            <!-- Lower Bakelite Movement Shroud -->
            <path d="M 22,94 Q 60,74 98,94 L 106,112 L 14,112 Z" fill="#17171a" stroke="#2e2f34" stroke-width="1" />
            <circle cx="60" cy="94" r="4.2" fill="#3f3f46" stroke="#18181b" stroke-width="1" />
            <line x1="57.5" y1="94" x2="62.5" y2="94" stroke="#18181b" stroke-width="1" />

            <!-- Curved Glass Glare & Inner Rim Shadow -->
            <circle cx="60" cy="60" r="46.5" fill="url(#vuRoundGlass)" pointer-events="none" />
            <circle cx="60" cy="60" r="46.5" fill="none" stroke="rgba(0,0,0,0.58)" stroke-width="3.2" pointer-events="none" />
          </g>
        </svg>
      </div>
      <div class="hw-knob-label">OUTPUT LEVEL</div>
    `;

    this.needleEl = this.rootEl.querySelector<SVGGElement>('.vu-needle')!;
    this.peakLedEl = this.rootEl.querySelector<SVGCircleElement>('.vu-peak-led')!;
    this.container.appendChild(this.rootEl);
  }

  private startLoop(): void {
    const tick = (): void => {
      let targetAngle = -42;
      let isPeaking = false;

      if (this.isPowered) {
        const level = this.audioEngine.getOutputLevel();
        if (level < 0.0012) {
          targetAngle = -38.5;
        } else {
          const db = 20 * Math.log10(Math.max(0.0005, level * 3.1));
          const norm = Math.max(0, Math.min(1, (db + 26) / 29.5));
          targetAngle = -38.5 + norm * 78;
          isPeaking = db > -1.2;
        }
      }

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
