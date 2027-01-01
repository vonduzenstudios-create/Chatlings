import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { SLOTS, type Clip, type FigureLook } from '../../../src/shared';
import { createFigure, type Figure } from '../../../src/models/figure';
import { physiqueOf, taller } from '../../../src/models/people/physique';
import { onArrival } from '../../../src/models/fine/shelf';
import { quickTiles } from '../../../src/models/fine/tiles';

quickTiles();

export interface Look extends FigureLook {
  /** Whose look this is. */
  id: number;
  asleep: boolean;
  /** What they do with themselves while awake. */
  clip: Clip;
  /** Turned away, to show what is on their back. */
  away: boolean;
  /** Seen from near, to show the face. */
  close: boolean;
}

const FRONT = -0.38;
const HOP_SECONDS = 0.32;
/** People are about 1.7 tall. Doubled, they fill the patch of grass. */
const SCALE = 2;
/** What the camera fits in: the whole figure with room above for a tall hat or a fishing rod, or a head with any hair. */
const WHOLE = { tall: 5.2, wide: 5.5, middle: 1.95 };
const HEAD = { tall: 2.5, wide: 2.4, middle: 2.8 };

/** Shows one character on a patch of grass, which the visitor can turn by dragging. */
export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(24, 1, 0.1, 60);
  private sun = new DirectionalLight('#fff3dc', 2.6);
  private sky = new HemisphereLight('#e6f6ff', '#7d9a5e', 1.9);
  private grass = new MeshStandardMaterial({ color: '#86b765', flatShading: true, roughness: 1 });

  private figure: Figure | null = null;
  private look: Look | null = null;
  private turn = FRONT;
  private spin = 0;
  /** Where they are turning to by themselves, until someone drags them. */
  private turnTo: number | null = null;
  private dragX: number | null = null;
  private hopStarted = -1;
  /** From the whole figure (0) to the face (1). */
  private near = 0;
  /** How much taller than most they are. The camera goes along with it. */
  private extra = 0;
  private onScreen = true;
  private stillTime = 0;
  private frame = 0;
  private lastTime = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)');
  private cleanups: (() => void)[] = [];
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const ground = new Mesh(new CylinderGeometry(1.6, 1.7, 0.22, 28), this.grass);
    ground.position.y = -0.11;
    ground.receiveShadow = true;
    this.sun.position.set(-3.5, 7, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -3, right: 3, top: 5.6, bottom: -2, near: 1, far: 18 });
    this.sun.shadow.normalBias = 0.03;
    // Lights the face under a wide brim.
    const fill = new DirectionalLight('#ffffff', 0.8);
    fill.position.set(1.5, 1, 8);
    this.scene.add(ground, this.sun, this.sky, fill);

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry?.isIntersecting ?? true;
      this.wake();
    });
    seen.observe(canvas);
    this.cleanups.push(() => resize.disconnect(), () => seen.disconnect());

    this.listen(canvas, 'pointerdown', (e) => {
      this.dragX = e.clientX;
      this.spin = 0;
      this.turnTo = null;
      canvas.setPointerCapture(e.pointerId);
    });
    this.listen(canvas, 'pointermove', (e) => {
      if (this.dragX === null) return;
      this.spin = (e.clientX - this.dragX) * 0.011;
      this.turn += this.spin;
      this.dragX = e.clientX;
      this.wake();
    });
    const release = () => {
      this.dragX = null;
      this.wake();
    };
    this.listen(canvas, 'pointerup', release);
    this.listen(canvas, 'pointercancel', release);

    const wake = () => this.wake();
    this.still.addEventListener('change', wake);
    this.cleanups.push(() => this.still.removeEventListener('change', wake));
    // Without motion nothing else would draw them once their model has arrived.
    this.cleanups.push(onArrival(() => this.wake()));
    this.resize();
  }

  show(look: Look): void {
    const before = this.look;
    this.look = look;
    if (!this.figure || before?.id !== look.id) {
      if (this.figure) this.scene.remove(this.figure.object);
      this.figure?.dispose();
      this.figure = createFigure(look.appearance, look.gear);
      this.figure.object.scale.setScalar(SCALE);
      this.scene.add(this.figure.object);
      this.extra = this.extraOf(look);
      this.aim();
      this.figure.carry(look.tool);
      this.figure.load(look.pack);
      this.setNight(look.asleep);
      if (!look.asleep) this.figure.play(look.clip);
    } else {
      const changed = SLOTS.filter((slot) => before.gear[slot] !== look.gear[slot]);
      for (const slot of changed) this.figure.wear(slot, look.gear[slot]);
      const restyled = JSON.stringify(before.appearance) !== JSON.stringify(look.appearance);
      if (restyled) this.figure.restyle(look.appearance);
      if (changed.length > 0 || restyled) this.hopStarted = performance.now();
      if (before.tool !== look.tool) this.figure.carry(look.tool);
      if (before.pack !== look.pack) this.figure.load(look.pack);
      if (before.asleep !== look.asleep) this.setNight(look.asleep);
      if (!look.asleep && (before.asleep || before.clip !== look.clip)) this.figure.play(look.clip);
    }
    if ((before?.away ?? false) !== look.away) {
      this.spin = 0;
      this.turnTo = look.away ? FRONT + Math.PI : FRONT;
      // Whole turns someone dragged them through don't need unwinding.
      this.turn -= Math.round((this.turn - this.turnTo) / (2 * Math.PI)) * 2 * Math.PI;
      if (this.still.matches) this.turn = this.turnTo;
    }
    if (this.still.matches) this.settle();
    this.wake();
  }

  /** Without motion there are no frames to finish nodding off in, so skip to the end of it. */
  private settle(): void {
    for (let i = 0; i < 10; i++) this.figure?.pose((this.stillTime += 0.1));
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.figure?.dispose();
    for (const cleanup of this.cleanups) cleanup();
    this.renderer.dispose();
  }

  private setNight(night: boolean): void {
    this.figure?.setAsleep(night);
    this.sun.color = new Color(night ? '#9db8e8' : '#fff3dc');
    this.sun.intensity = night ? 1.3 : 2.6;
    this.sky.intensity = night ? 1.1 : 1.9;
  }

  private listen<K extends 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel'>(
    target: HTMLCanvasElement,
    type: K,
    handler: (e: PointerEvent) => void,
  ): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.aim();
    this.draw(performance.now());
  }

  private extraOf(look: Look): number { return SCALE * taller(physiqueOf(look.appearance)); }

  private aim(): void {
    const between = (part: keyof typeof WHOLE) => WHOLE[part] + (HEAD[part] - WHOLE[part]) * this.near;
    // A face is always as large. Short people look short in the whole picture, and it makes room for tall ones.
    const more = Math.max(0, this.extra) * (1 - this.near), tall = between('tall') + more, wide = between('wide'), middle = between('middle') + more / 2 + this.extra * this.near;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const distance = Math.max(tall / 2 / half, wide / 2 / (half * this.camera.aspect));
    this.camera.position.set(0, middle + distance * 0.14, distance);
    this.camera.lookAt(0, middle, 0);
    this.camera.updateProjectionMatrix();
  }

  private wake(): void {
    if (this.frame === 0) this.frame = requestAnimationFrame((t) => this.step(t));
  }

  private step(now: number): void {
    this.frame = 0;
    this.draw(now);
    const settling = this.dragX === null && Math.abs(this.spin) > 0.0005;
    // The browser already pauses animation frames in a hidden tab.
    if (this.onScreen && (!this.still.matches || settling)) this.wake();
  }

  private draw(now: number): void {
    if (!this.figure) return;
    const elapsed = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.turnTo !== null) this.turn += (this.turnTo - this.turn) * (1 - Math.exp(-7 * elapsed));
    else if (this.dragX === null) {
      this.turn += this.spin;
      this.spin = this.still.matches ? 0 : this.spin * Math.exp(-5 * elapsed);
    }
    const near = this.look?.close ? 1 : 0, extra = this.look ? this.extraOf(this.look) : 0;
    if (this.extra !== extra) {
      this.extra = this.still.matches || Math.abs(extra - this.extra) < 0.002 ? extra : this.extra + (extra - this.extra) * (1 - Math.exp(-8 * elapsed));
      this.aim();
    }
    if (this.near !== near) {
      this.near = this.still.matches || Math.abs(near - this.near) < 0.002 ? near : this.near + (near - this.near) * (1 - Math.exp(-8 * elapsed));
      this.aim();
    }
    const hop = (now - this.hopStarted) / 1000 / HOP_SECONDS;
    const hopping = !this.still.matches && this.hopStarted >= 0 && hop < 1;
    this.figure.object.position.y = hopping ? Math.sin(hop * Math.PI) * 0.16 : 0;
    this.figure.object.rotation.y = this.turn;
    this.figure.pose(this.still.matches ? this.stillTime : now / 1000);
    this.renderer.render(this.scene, this.camera);
  }
}
