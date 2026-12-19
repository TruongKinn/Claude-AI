import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { XnkI18n } from '../i18n/xnk-i18n';
export type FlowTone = 'step' | 'good' | 'bad' | 'end';

/** Vai trò thực hiện một bước; màu dùng chung cho nhãn trong sơ đồ và chú giải. */
export const FLOW_ACTORS: Record<string, { label: string; bg: string; fg: string }> = {
  GD: { label: 'Giám đốc XNK', bg: '#ece5fb', fg: '#4b2e9f' },
  KD: { label: 'Kinh doanh', bg: '#e1eefc', fg: '#1b4f93' },
  KT: { label: 'Kế toán', bg: '#fdf0d5', fg: '#8a5a00' },
  CT: { label: 'Chứng từ', bg: '#dcf3ee', fg: '#0d6b59' },
  LG: { label: 'Logistics', bg: '#e3e8fb', fg: '#2f3f9a' },
  TK: { label: 'Thủ kho', bg: '#f6e8dc', fg: '#8a4a17' },
  QT: { label: 'Quản trị', bg: '#e8ecee', fg: '#35454d' },
  HQ: { label: 'Hải quan (chỉ xem)', bg: '#eef0f1', fg: '#56656c' },
  DT: { label: 'Đối tác', bg: '#e0f4e5', fg: '#1d6b34' },
};

export interface FlowNode {
  id: string;
  x: number;
  y: number;
  title: string;
  /** Dòng phụ: điều kiện hoặc kết quả của bước. */
  note?: string;
  /** Mã vai trò (khóa của FLOW_ACTORS) được phép thao tác ở bước này. */
  actors?: string[];
  tone?: FlowTone;
  w?: number;
  h?: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

interface Box extends FlowNode {
  w: number;
  h: number;
  chips: { label: string; bg: string; fg: string }[];
}

interface Line {
  d: string;
  label: string;
  lx: number;
  ly: number;
  lw: number;
}

const DEFAULT_W = 244;
const H_WITH_ACTORS = 128;
const H_PLAIN = 88;

/** Nối hai nút bằng đường gấp khúc: sang phải, xuống/lên cùng cột, hoặc quay lại. */
function route(a: Box, b: Box): { d: string; lx: number; ly: number } {
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  if (b.x >= a.x + a.w + 10) {
    const x1 = a.x + a.w;
    const x2 = b.x;
    if (Math.abs(acy - bcy) < 2) {
      return { d: `M${x1},${acy} L${x2},${bcy}`, lx: (x1 + x2) / 2, ly: acy };
    }
    const mx = (x1 + x2) / 2;
    return { d: `M${x1},${acy} L${mx},${acy} L${mx},${bcy} L${x2},${bcy}`, lx: mx, ly: (acy + bcy) / 2 };
  }
  if (Math.abs(acx - bcx) < 2) {
    if (b.y > a.y) {
      return { d: `M${acx},${a.y + a.h} L${acx},${b.y}`, lx: acx, ly: (a.y + a.h + b.y) / 2 };
    }
    return { d: `M${acx},${a.y} L${acx},${b.y + b.h}`, lx: acx, ly: (a.y + b.y + b.h) / 2 };
  }
  if (b.y > a.y + a.h / 2) {
    const my = (a.y + a.h + b.y) / 2;
    return { d: `M${acx},${a.y + a.h} L${acx},${my} L${bcx},${my} L${bcx},${b.y}`, lx: (acx + bcx) / 2, ly: my };
  }
  if (b.y + b.h < a.y) {
    const my = (a.y + b.y + b.h) / 2;
    return { d: `M${acx},${a.y} L${acx},${my} L${bcx},${my} L${bcx},${b.y + b.h}`, lx: (acx + bcx) / 2, ly: my };
  }
  const yb = Math.max(a.y + a.h, b.y + b.h) + 28;
  return { d: `M${acx},${a.y + a.h} L${acx},${yb} L${bcx},${yb} L${bcx},${b.y + b.h}`, lx: (acx + bcx) / 2, ly: yb };
}

/** Vẽ sơ đồ luồng (nút, mũi tên, nhãn vai trò) bằng SVG nội tuyến. Dữ liệu truyền qua nodes và edges. */
@Component({
  selector: 'xnk-flow-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      overflow-x: auto;
      padding: 6px 4px 10px;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      min-width: 720px;
    }
    .edge {
      fill: none;
      stroke: #9bb3ab;
      stroke-width: 1.8;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .pill {
      fill: #ffffff;
      stroke: #cfdad6;
      stroke-width: 1;
    }
    .pill-text {
      font-size: 12px;
      font-weight: 500;
      fill: #2c423a;
      text-anchor: middle;
      dominant-baseline: central;
    }
    .node {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 12px 14px 11px 16px;
      border: 1px solid #d6e0dc;
      border-left: 5px solid #8aa39b;
      border-radius: 10px;
      background: var(--xnk-paper);
      box-shadow: 0 1px 2px rgba(20, 33, 29, 0.07), 0 4px 10px rgba(20, 33, 29, 0.05);
      font-family: inherit;
      overflow: hidden;
    }
    .node.good {
      border-left-color: #2e9e72;
      background: var(--xnk-paper);
    }
    .node.bad {
      border-left-color: #d4574c;
      background: var(--xnk-status-rejected-bg);
    }
    .node.end {
      border-left-color: #a2adaa;
      background: var(--xnk-paper);
    }
    .t {
      font-size: 14.5px;
      font-weight: 650;
      color: var(--xnk-text);
      line-height: 1.25;
    }
    .n {
      font-size: 12px;
      color: var(--xnk-text-muted);
      line-height: 1.4;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: auto;
    }
    .chip {
      padding: 1px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1.55;
      white-space: nowrap;
    }
  `,
  template: `
    <svg [attr.viewBox]="'0 0 ' + size().w + ' ' + size().h" role="img" [attr.aria-label]="i18n.t(label())">
      <defs>
        <marker id="xnk-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#9bb3ab" />
        </marker>
      </defs>
      @for (line of lines(); track $index) {
        <path class="edge" [attr.d]="line.d" marker-end="url(#xnk-arrow)" />
      }
      @for (box of boxes(); track box.id) {
        <foreignObject [attr.x]="box.x" [attr.y]="box.y" [attr.width]="box.w" [attr.height]="box.h">
          <div xmlns="http://www.w3.org/1999/xhtml" [class]="'node ' + (box.tone ?? 'step')">
            <div class="t">{{ box.title }}</div>
            @if (box.note) {
              <div class="n">{{ box.note }}</div>
            }
            @if (box.chips.length) {
              <div class="chips">
                @for (c of box.chips; track c.label) {
                  <span class="chip" [style.background]="c.bg" [style.color]="c.fg">{{ i18n.t(c.label) }}</span>
                }
              </div>
            }
          </div>
        </foreignObject>
      }
      @for (line of lines(); track $index) {
        @if (line.label) {
          <rect class="pill" [attr.x]="line.lx - line.lw / 2" [attr.y]="line.ly - 10" [attr.width]="line.lw" height="20" rx="10" />
          <text class="pill-text" [attr.x]="line.lx" [attr.y]="line.ly">{{ line.label }}</text>
        }
      }
    </svg>
  `,
})
export class XnkFlowDiagramComponent {
  readonly nodes = input.required<readonly FlowNode[]>();
  readonly edges = input<readonly FlowEdge[]>([]);
  protected readonly i18n = inject(XnkI18n);
  readonly label = input<string>('Sơ đồ luồng');

  protected readonly boxes = computed<Box[]>(() =>
    this.nodes().map((n) => {
      const chips = (n.actors ?? []).map((k) => FLOW_ACTORS[k]).filter((a) => !!a);
      return { ...n, w: n.w ?? DEFAULT_W, h: n.h ?? (chips.length ? H_WITH_ACTORS : H_PLAIN), chips };
    }),
  );

  protected readonly lines = computed<Line[]>(() => {
    const byId = new Map(this.boxes().map((b) => [b.id, b]));
    const out: Line[] = [];
    for (const e of this.edges()) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (a && b) {
        const label = e.label ?? '';
        out.push({ ...route(a, b), label, lw: label ? label.length * 7 + 22 : 0 });
      }
    }
    return out;
  });

  protected readonly size = computed(() => {
    const boxes = this.boxes();
    return {
      w: Math.max(...boxes.map((b) => b.x + b.w)) + 20,
      h: Math.max(...boxes.map((b) => b.y + b.h)) + 40,
    };
  });
}
