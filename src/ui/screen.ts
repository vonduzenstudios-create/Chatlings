import type { StreamSource, StreamState, StreamUi } from '../shared';
import './styles.css';
import { el } from './dom';
import { DEFAULT_LAYOUT, PANEL_IDS, STAGE, type Layout, type PanelId, type Rect } from './layout';
import { AltLabelPanel } from './panels/altLabel';
import { BossBar } from './panels/bossBar';
import { BrawlPanel } from './panels/brawl';
import { CaptionPanel } from './panels/caption';
import { DuelPanel } from './panels/duel';
import { EventsPanel, openEvent } from './panels/events';
import { JoinPanel } from './panels/join';
import { NameTags } from './panels/nameTags';
import { ProjectPanel } from './panels/project';
import { TickerPanel } from './panels/ticker';
import { TitlePanel } from './panels/title';
import { WeatherPanel } from './panels/weather';

/** Text panels don't need redrawing on every frame. Name tags and the ticker do. */
const PANELS_EVERY_MS = 200;
const FONTS = [500, 600, 700].map((weight) => `${weight} 32px 'Barlow Semi Condensed'`);

/** The whole 1920 × 1080 picture, scaled to fit whatever window it is in. */
export class StreamScreen implements StreamUi {
  readonly mainView = el('div', 'slot');
  readonly altView = el('div', 'slot');
  readonly stage = el('div', 'tpl-stage');

  private layout: Layout = DEFAULT_LAYOUT;
  private last = performance.now();
  private sincePanels = Infinity;
  /** Tags and ticker lines are measured once, so they wait for the real lettering. */
  private measurable = false;
  private readonly panels: Record<PanelId, HTMLElement>;
  private readonly tags: NameTags;
  private readonly caption: CaptionPanel;
  private readonly alt: AltLabelPanel;
  private readonly events: EventsPanel;
  private readonly ticker: TickerPanel;
  private readonly title: TitlePanel;
  private readonly weather: WeatherPanel;
  private readonly project: ProjectPanel;
  private readonly brawl: BrawlPanel;
  private readonly boss: BossBar;
  private readonly duel: DuelPanel;

  constructor(private readonly root: HTMLElement, source: StreamSource) {
    const tagLayer = el('div', 'slot tags');
    // Later panels sit on top of earlier ones.
    this.panels = {
      main: el('section', 'panel p-main', this.mainView, tagLayer),
      alt: el('section', 'panel p-alt', this.altView),
      events: el('section', 'panel p-events'),
      join: el('section', 'panel p-join'),
      weather: el('section', 'panel p-weather'),
      project: el('section', 'panel p-project'),
      caption: el('section', 'panel p-caption'),
      ticker: el('section', 'panel p-ticker'),
    };
    this.stage.append(...Object.values(this.panels));
    root.classList.add('tpl-root');
    root.replaceChildren(this.stage);

    this.tags = new NameTags(tagLayer);
    this.weather = new WeatherPanel(this.panels.weather);
    this.project = new ProjectPanel(this.panels.project);
    this.caption = new CaptionPanel(this.panels.caption);
    this.alt = new AltLabelPanel(this.panels.alt);
    this.events = new EventsPanel(this.panels.events);
    new JoinPanel(this.panels.join);
    this.ticker = new TickerPanel(this.panels.ticker, () => source.nextTickerLine());

    this.brawl = new BrawlPanel(this.panels.main);
    this.boss = new BossBar(this.panels.main);
    this.duel = new DuelPanel(this.panels.main);
    this.title = new TitlePanel(this.panels.main);

    this.setLayout(DEFAULT_LAYOUT);
    this.fitStage();
    window.addEventListener('resize', () => this.fitStage());
    void Promise.allSettled(FONTS.map((f) => document.fonts.load(f))).then(() => (this.measurable = true));
  }

  update(state: StreamState): void {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;

    this.sincePanels += dt;
    if (this.sincePanels >= PANELS_EVERY_MS) {
      this.sincePanels = 0;
      this.weather.update(state);
      this.project.update(state);
      this.caption.update(state.main, now);
      this.alt.update(state.alt);
      this.events.update(state);
      const duel = this.duel.update(state.board?.duel);
      this.stage.classList.toggle('has-boss', this.boss.update(duel ? null : state.board?.bar ?? state.foe) || duel);
      this.stage.classList.toggle('has-title', this.title.update(state.title));
    }
    // Every frame, because a health bar has to drop when the blow lands.
    this.stage.classList.toggle('has-call', this.brawl.update(state.brawl, dt));
    this.stage.classList.toggle('has-brawl', state.brawl !== null);
    if (!this.measurable) return;
    this.tags.frame(state.main.shot, state.main.tags, [...this.captionArea(), ...this.brawlArea(), ...this.weatherArea(), ...this.projectArea()], dt);
    this.ticker.frame(openEvent(state)?.name ?? null, dt);
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    for (const id of PANEL_IDS) {
      const { x, y, w, h } = layout[id];
      Object.assign(this.panels[id].style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    }
  }

  /** Where the caption card lies on the main camera: at the bottom left of its panel. */
  private captionArea(): Rect[] {
    const { size } = this.caption;
    const { caption, main } = this.layout;
    return size ? [{ x: caption.x - main.x, y: caption.y + caption.h - size.h - main.y, ...size }] : [];
  }

  private weatherArea(): Rect[] {
    const { width: w } = this.weather;
    const { weather, main } = this.layout;
    return w && !this.barHeight() ? [{ x: weather.x - main.x, y: weather.y - main.y, w, h: weather.h }] : [];
  }

  private projectArea(): Rect[] {
    const { size } = this.project;
    const { project, main } = this.layout;
    return size && !this.barHeight() ? [{ x: project.x - main.x, y: project.y - main.y, ...size }] : [];
  }

  /** How far down the bars along the top of the main camera reach: a fight, a beast, or two sides against each other. */
  private barHeight(): number { return Math.max(this.brawl.height, this.boss.height, this.duel.height); }


  private brawlArea(): Rect[] {
    const h = this.barHeight();
    return h ? [{ x: 0, y: 0, w: this.layout.main.w, h }] : [];
  }

  /** At 1920 × 1080, as in OBS, the stage is drawn 1:1. */
  private fitStage(): void {
    const { clientWidth: w, clientHeight: h } = this.root;
    const scale = Math.min(w / STAGE.w, h / STAGE.h) || 1;
    const x = (w - STAGE.w * scale) / 2;
    const y = (h - STAGE.h * scale) / 2;
    this.stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }
}
