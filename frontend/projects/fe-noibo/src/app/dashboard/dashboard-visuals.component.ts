import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  DONUT_RADIUS,
  donutSegments,
  type ChartBar,
  type ChartTone,
} from './dashboard-charts.logic';
import { gaugeOf, gaugeTone, stackSegments } from './dashboard-visuals.logic';

/** Màu theo tông trạng thái, lấy từ token của trang Tổng quan (không mã hóa cứng). */
const TONE_COLOR: Record<ChartTone, string> = {
  pending: 'var(--dash-amber)',
  approved: 'var(--dash-green)',
  rejected: 'var(--dash-red)',
  cancelled: 'var(--dash-gray)',
};

export function toneColor(tone: ChartTone): string {
  return TONE_COLOR[tone];
}

const GAUGE_ARC_LENGTH = Math.PI * 80;

// ---------------------------------------------------------------------------
// Cột đứng: đơn hàng theo giai đoạn quy trình.
// ---------------------------------------------------------------------------
@Component({
  selector: 'xnk-columns-chart',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .cols {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      gap: 2px;
      height: 210px;
    }
    .cols > li {
      flex: 1 1 0;
      min-width: 0;
      display: flex;
    }
    .col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 4px 2px 0;
      border-radius: 8px;
      color: var(--dash-text);
      text-decoration: none;
    }
    .col:hover {
      background: var(--dash-hover);
    }
    .col:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .col__value {
      height: 20px;
      line-height: 20px;
      font-size: var(--xnk-text-sm);
      font-weight: 600;
    }
    .col__track {
      position: relative;
      flex: 1;
      width: 100%;
      max-width: 48px;
      margin: 6px 0;
      border-radius: 8px 8px 4px 4px;
      background: var(--dash-hover);
      overflow: hidden;
    }
    .col__fill {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      border-radius: 8px 8px 4px 4px;
      transform-origin: bottom center;
      animation: rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    .col__label {
      height: 2.6em;
      font-size: 11px;
      line-height: 1.3;
      color: var(--dash-muted);
      text-align: center;
      overflow-wrap: anywhere;
      hyphens: auto;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    @keyframes rise {
      from {
        transform: scaleY(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .col__fill {
        animation: none;
      }
    }
  `,
  template: `
    <ol class="cols" role="list">
      @for (b of bars(); track b.key) {
        <li>
          <a
            class="col"
            [routerLink]="b.link?.route"
            [queryParams]="b.link?.query"
            [attr.aria-label]="b.aria"
          >
            <span class="col__value xnk-num">{{ b.valueText }}</span>
            <span class="col__track" aria-hidden="true">
              <span
                class="col__fill"
                [style.height.%]="b.percent"
                [style.background]="colorOf(b.tone)"
              ></span>
            </span>
            <span class="col__label">{{ b.label }}</span>
          </a>
        </li>
      }
    </ol>
  `,
})
export class ColumnsChartComponent {
  readonly bars = input.required<readonly ChartBar[]>();
  colorOf = toneColor;
}

// ---------------------------------------------------------------------------
// Donut: hợp đồng, tỷ trọng từng trạng thái trên toàn bộ.
// ---------------------------------------------------------------------------
const LEGEND_CSS = `
  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 4px 16px;
  }
  .legend__row {
    display: grid;
    grid-template-columns: 10px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 5px 8px;
    margin: 0 -8px;
    border-radius: 6px;
    color: var(--dash-text);
    text-decoration: none;
  }
  .legend__row:hover {
    background: var(--dash-hover);
  }
  .legend__row:focus-visible {
    outline: 2px solid var(--dash-accent);
    outline-offset: 2px;
  }
  .legend__dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  .legend__text {
    font-size: var(--xnk-text-sm);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .legend__value {
    font-size: var(--xnk-text-sm);
    font-weight: 600;
    white-space: nowrap;
  }
  .legend__value small {
    color: var(--dash-muted);
    font-weight: 400;
    margin-left: 4px;
  }
`;

@Component({
  selector: 'xnk-donut-chart',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .split {
      display: grid;
      grid-template-columns: minmax(120px, 150px) minmax(0, 1fr);
      align-items: center;
      gap: 20px;
    }
    .donut {
      position: relative;
      width: 100%;
      aspect-ratio: 1;
    }
    .donut svg {
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
      overflow: visible;
      animation: spin-in 1s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes spin-in {
      from {
        opacity: 0;
        transform: rotate(-270deg) scale(0.6);
      }
      to {
        opacity: 1;
        transform: rotate(-90deg) scale(1);
      }
    }
    .ring-track,
    .ring {
      fill: none;
      stroke-width: 12;
    }
    .ring-track {
      stroke: var(--dash-track);
    }
    .donut__center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .donut__total {
      font-size: 26px;
      font-weight: 600;
      line-height: 1.1;
    }
    .donut__label {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    @media (max-width: 520px) {
      .split {
        grid-template-columns: 1fr;
      }
      .donut {
        max-width: 160px;
        margin: 0 auto;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .donut svg {
        animation: none;
      }
    }
    ${LEGEND_CSS}
  `,
  template: `
    <div class="split">
      <div class="donut" role="img" [attr.aria-label]="centerLabel()">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle class="ring-track" cx="50" cy="50" [attr.r]="radius" />
          @for (s of segments(); track s.key) {
            <circle
              class="ring"
              cx="50"
              cy="50"
              [attr.r]="radius"
              [style.stroke]="colorOf(s.tone)"
              [attr.stroke-dasharray]="s.dash"
              [attr.stroke-dashoffset]="s.offset"
            />
          }
        </svg>
        <div class="donut__center">
          <span class="donut__total xnk-num">{{ total() }}</span>
          <span class="donut__label">{{ centerLabel() }}</span>
        </div>
      </div>
      <ul class="legend" role="list">
        @for (s of segments(); track s.key) {
          <li>
            <a
              class="legend__row"
              [routerLink]="s.link?.route"
              [queryParams]="s.link?.query"
              [attr.aria-label]="s.aria"
            >
              <span
                class="legend__dot"
                [style.background]="colorOf(s.tone)"
                aria-hidden="true"
              ></span>
              <span class="legend__text">{{ s.label }}</span>
              <span class="legend__value xnk-num"
                >{{ s.valueText }}<small>{{ s.share }}%</small></span
              >
            </a>
          </li>
        }
      </ul>
    </div>
  `,
})
export class DonutChartComponent {
  readonly bars = input.required<readonly ChartBar[]>();
  readonly centerLabel = input.required<string>();
  readonly radius = DONUT_RADIUS;
  readonly segments = computed(() => donutSegments(this.bars()));
  readonly total = computed(() => this.bars().reduce((sum, b) => sum + b.value, 0));
  colorOf = toneColor;
}

// ---------------------------------------------------------------------------
// Thanh 100% xếp chồng: chứng từ theo trạng thái.
// ---------------------------------------------------------------------------
@Component({
  selector: 'xnk-stacked-bar-chart',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .track {
      position: relative;
      height: 30px;
      margin-bottom: 16px;
      border-radius: 8px;
      background: var(--dash-track);
      overflow: hidden;
    }
    .seg {
      position: absolute;
      top: 0;
      bottom: 0;
      /* Viền mặt nền 2px tách các đoạn liền nhau. */
      box-shadow: 0 0 0 2px var(--dash-card);
      transform-origin: left center;
      animation: grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes grow-x {
      from {
        transform: scaleX(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .seg {
        animation: none;
      }
    }
    ${LEGEND_CSS}
  `,
  template: `
    <div class="track" aria-hidden="true">
      @for (s of segments(); track s.key) {
        @if (s.width > 0) {
          <span
            class="seg"
            [style.left.%]="s.left"
            [style.width.%]="s.width"
            [style.background]="colorOf(s.tone)"
          ></span>
        }
      }
    </div>
    <ul class="legend" role="list">
      @for (s of segments(); track s.key) {
        <li>
          <a
            class="legend__row"
            [routerLink]="s.link?.route"
            [queryParams]="s.link?.query"
            [attr.aria-label]="s.aria"
          >
            <span
              class="legend__dot"
              [style.background]="colorOf(s.tone)"
              aria-hidden="true"
            ></span>
            <span class="legend__text">{{ s.label }}</span>
            <span class="legend__value xnk-num"
              >{{ s.valueText }}<small>{{ round(s.share) }}%</small></span
            >
          </a>
        </li>
      }
    </ul>
  `,
})
export class StackedBarChartComponent {
  readonly bars = input.required<readonly ChartBar[]>();
  readonly segments = computed(() => stackSegments(this.bars()));
  readonly round = Math.round;
  colorOf = toneColor;
}

// ---------------------------------------------------------------------------
// Chuỗi giai đoạn: lô hàng đang đi theo thứ tự.
// ---------------------------------------------------------------------------
@Component({
  selector: 'xnk-pipeline-chart',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .pipe {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
      gap: 8px;
    }
    .stage {
      position: relative;
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 12px 10px 10px;
      border: 1px solid var(--dash-rule);
      border-top: 3px solid var(--dash-track);
      border-radius: 10px;
      background: var(--dash-card);
      color: var(--dash-text);
      text-decoration: none;
    }
    .stage:hover {
      border-color: var(--dash-accent);
    }
    .stage:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .stage--idle {
      opacity: 0.55;
    }
    .stage__step {
      font-size: 11px;
      color: var(--dash-muted);
    }
    .stage__count {
      font-size: 26px;
      font-weight: 600;
      line-height: 1.1;
    }
    .stage__label {
      min-height: 2.6em;
      font-size: 12px;
      line-height: 1.3;
      color: var(--dash-muted);
    }
    .stage__rail {
      margin-top: auto;
      height: 4px;
      border-radius: 2px;
      background: var(--dash-track);
      overflow: hidden;
    }
    .stage__fill {
      display: block;
      height: 100%;
      border-radius: 2px;
      transform-origin: left center;
      animation: grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes grow-x {
      from {
        transform: scaleX(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .stage__fill {
        animation: none;
      }
    }
  `,
  template: `
    <ol class="pipe" role="list">
      @for (b of bars(); track b.key; let i = $index) {
        <li>
          <a
            class="stage"
            [class.stage--idle]="b.value === 0"
            [style.border-top-color]="colorOf(b.tone)"
            [routerLink]="b.link?.route"
            [queryParams]="b.link?.query"
            [attr.aria-label]="b.aria"
          >
            <span class="stage__step">{{ i + 1 }}</span>
            <span class="stage__count xnk-num">{{ b.valueText }}</span>
            <span class="stage__label">{{ b.label }}</span>
            <span class="stage__rail" aria-hidden="true">
              <span
                class="stage__fill"
                [style.width.%]="b.percent"
                [style.background]="colorOf(b.tone)"
              ></span>
            </span>
          </a>
        </li>
      }
    </ol>
  `,
})
export class PipelineChartComponent {
  readonly bars = input.required<readonly ChartBar[]>();
  colorOf = toneColor;
}

// ---------------------------------------------------------------------------
// Đồng hồ: tỷ lệ job định kỳ đang ổn định.
// ---------------------------------------------------------------------------
@Component({
  selector: 'xnk-gauge-chart',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .gauge {
      position: relative;
      max-width: 260px;
      margin: 0 auto;
    }
    .gauge svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    .gauge__track,
    .gauge__fill {
      fill: none;
      stroke-width: 16;
      stroke-linecap: butt;
    }
    .gauge__track {
      stroke: var(--dash-track);
    }
    .gauge__fill {
      transition: stroke-dasharray 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .gauge__center {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      pointer-events: none;
    }
    .gauge__value {
      font-size: 30px;
      font-weight: 600;
      line-height: 1.1;
    }
    .gauge__caption {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .chips {
      list-style: none;
      margin: 14px 0 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px;
      border: 1px solid var(--dash-rule);
      border-radius: 999px;
      color: var(--dash-text);
      font-size: var(--xnk-text-sm);
      text-decoration: none;
    }
    .chip:hover {
      background: var(--dash-hover);
    }
    .chip:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .chip__dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }
    @media (prefers-reduced-motion: reduce) {
      .gauge__fill {
        transition: none;
      }
    }
  `,
  template: `
    <div class="gauge" role="img" [attr.aria-label]="caption() + ': ' + view().percent + '%'">
      <svg viewBox="0 0 200 110" aria-hidden="true">
        <path class="gauge__track" d="M 20 100 A 80 80 0 0 1 180 100" />
        <path
          class="gauge__fill"
          d="M 20 100 A 80 80 0 0 1 180 100"
          [style.stroke]="colorOf(tone())"
          [attr.stroke-dasharray]="dash()"
        />
      </svg>
      <div class="gauge__center">
        <span class="gauge__value xnk-num">{{ view().percent }}%</span>
        <span class="gauge__caption">{{ caption() }}</span>
      </div>
    </div>
    <ul class="chips" role="list">
      @for (b of bars(); track b.key) {
        <li>
          <a
            class="chip"
            [routerLink]="b.link?.route"
            [queryParams]="b.link?.query"
            [attr.aria-label]="b.aria"
          >
            <span class="chip__dot" [style.background]="colorOf(b.tone)" aria-hidden="true"></span>
            {{ b.label }} <strong class="xnk-num">{{ b.valueText }}</strong>
          </a>
        </li>
      }
    </ul>
  `,
})
export class GaugeChartComponent {
  readonly bars = input.required<readonly ChartBar[]>();
  readonly caption = input.required<string>();
  readonly view = computed(() => gaugeOf(this.bars()));
  readonly tone = computed(() => gaugeTone(this.view().percent));
  readonly dash = computed(
    () => `${(this.view().percent / 100) * GAUGE_ARC_LENGTH} ${GAUGE_ARC_LENGTH}`,
  );
  colorOf = toneColor;
}
