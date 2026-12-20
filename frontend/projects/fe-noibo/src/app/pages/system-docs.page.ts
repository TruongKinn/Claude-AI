import { ChangeDetectionStrategy, Component, signal, inject } from '@angular/core';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../shared/list-page.styles';
import { NzTableModule } from 'ng-zorro-antd/table';

type DocTab = 'ui' | 'system' | 'run';

const DOC_STYLES = `
  .tabs {
    display: flex;
    gap: var(--xnk-space-1);
    border-bottom: 1px solid var(--xnk-rule);
    margin-bottom: var(--xnk-space-6);
  }
  .tab {
    font: inherit;
    font-weight: 500;
    color: var(--xnk-text-muted);
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    padding: var(--xnk-space-2) var(--xnk-space-3);
    margin-bottom: -1px;
    cursor: pointer;
  }
  .tab:hover { color: var(--xnk-text); }
  .tab[aria-selected='true'] {
    color: var(--xnk-text);
    border-bottom-color: var(--xnk-ink);
    font-weight: 600;
  }
  .doc { display: grid; gap: var(--xnk-space-4); max-width: 1000px; }
  .block {
    background: var(--xnk-paper);
    border: 1px solid var(--xnk-rule);
    border-radius: 8px;
    padding: var(--xnk-space-4) var(--xnk-space-6);
  }
  .block h2 { margin: 0 0 var(--xnk-space-1); font-size: var(--xnk-text-md); font-weight: 600; }
  .block > p.lead { margin: 0 0 var(--xnk-space-3); color: var(--xnk-text-muted); }
  .block h3 { margin: var(--xnk-space-4) 0 var(--xnk-space-2); font-size: var(--xnk-text-base); font-weight: 600; }
  .block p { margin: 0 0 var(--xnk-space-2); line-height: 1.6; }
  .block ul, .block ol { margin: 0; padding-left: 20px; line-height: 1.7; }
  .block table { font-size: var(--xnk-text-sm); }
  .block td code, .block li code, .block p code {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: var(--xnk-text-sm);
    background: var(--xnk-mist);
    border: 1px solid var(--xnk-rule);
    border-radius: 4px;
    padding: 0 4px;
  }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--xnk-space-3); }
  .card {
    border: 1px solid var(--xnk-rule);
    border-radius: 8px;
    padding: var(--xnk-space-3) var(--xnk-space-4);
  }
  .card .tag {
    display: block;
    font-size: var(--xnk-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--xnk-harbor);
    margin-bottom: 2px;
  }
  .card h4 { margin: 0 0 2px; font-size: var(--xnk-text-base); font-weight: 600; }
  .card p { margin: 0; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .flow {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: var(--xnk-space-2);
    margin: var(--xnk-space-2) 0;
  }
  .flow-node {
    flex: 1 1 160px;
    border: 1px solid var(--xnk-rule);
    border-radius: 8px;
    padding: var(--xnk-space-2) var(--xnk-space-3);
    background: var(--xnk-mist);
    font-size: var(--xnk-text-sm);
  }
  .flow-node b { display: block; font-weight: 600; }
  .flow-node span { color: var(--xnk-text-muted); }
  .flow-node--accent { border-color: var(--xnk-harbor); background: var(--xnk-status-approved-bg); }
  .flow-arrow { align-self: center; color: var(--xnk-text-muted); }
  .steps { list-style: none; padding: 0; margin: 0; counter-reset: step; }
  .steps li {
    counter-increment: step;
    position: relative;
    padding: var(--xnk-space-2) var(--xnk-space-3) var(--xnk-space-2) 44px;
    border: 1px solid var(--xnk-rule);
    border-radius: 8px;
    margin-bottom: var(--xnk-space-2);
  }
  .steps li::before {
    content: counter(step);
    position: absolute;
    left: 10px;
    top: 9px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--xnk-harbor);
    color: var(--xnk-paper);
    font-size: var(--xnk-text-xs);
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .steps li b { display: block; font-weight: 600; }
  .steps li span { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .note {
    border-left: 3px solid var(--xnk-buoy);
    background: var(--xnk-status-pending-bg);
    color: var(--xnk-text);
    padding: var(--xnk-space-2) var(--xnk-space-3);
    border-radius: 6px;
    margin: var(--xnk-space-3) 0 0;
    font-size: var(--xnk-text-sm);
  }
  .note strong { color: var(--xnk-buoy); }
  .code {
    background: var(--xnk-ink);
    color: #e5e7eb;
    border-radius: 8px;
    padding: var(--xnk-space-3) var(--xnk-space-4);
    overflow-x: auto;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: var(--xnk-text-sm);
    line-height: 1.6;
    margin: var(--xnk-space-2) 0 0;
    white-space: pre;
  }
  .graph { width: 100%; height: auto; display: block; background: var(--xnk-mist); border: 1px solid var(--xnk-rule); border-radius: 8px; }
  .g-box { fill: var(--xnk-paper); stroke: var(--xnk-rule); stroke-width: 1.5; }
  .g-box--fe { stroke: var(--xnk-harbor); stroke-width: 2; }
  .g-box--auth { stroke: var(--xnk-buoy); stroke-width: 2; }
  .g-box--gw { fill: var(--xnk-status-approved-bg); stroke: var(--xnk-harbor); stroke-width: 2; }
  .g-box--svc { stroke: var(--xnk-ink); }
  .g-box--infra { fill: var(--xnk-paper); stroke: var(--xnk-text-muted); stroke-dasharray: 0; }
  .g-title { fill: var(--xnk-text); font-size: 13px; font-weight: 600; font-family: inherit; }
  .g-sub { fill: var(--xnk-text-muted); font-size: 11px; font-family: inherit; }
  .g-label { fill: var(--xnk-text-muted); font-size: 11px; font-family: inherit; }
  .g-edge { fill: none; stroke: var(--xnk-text-muted); stroke-width: 1.3; opacity: 0.75; }
  .g-dash { stroke-dasharray: 5 4; }
  .g-dash--auth { stroke: var(--xnk-buoy); stroke-dasharray: 5 4; fill: none; stroke-width: 1.3; }
  .g-arrow { fill: var(--xnk-text-muted); }
  .graph-legend { display: flex; flex-wrap: wrap; gap: var(--xnk-space-4); margin: var(--xnk-space-3) 0 0; font-size: var(--xnk-text-sm); color: var(--xnk-text-muted); }
  .lg::before { content: ''; display: inline-block; width: 22px; border-top: 2px solid var(--xnk-text-muted); vertical-align: middle; margin-right: 6px; }
  .lg-dash::before { border-top-style: dashed; }
  .lg-auth::before { border-top-style: dashed; border-top-color: var(--xnk-buoy); }
  .f-lane { fill: var(--xnk-text-muted); font-size: 11px; font-weight: 600; letter-spacing: 0.04em; font-family: inherit; }
  .f-edge { fill: none; stroke: var(--xnk-text-muted); stroke-width: 1.5; }
  .f-dot { stroke-width: 2; }
  .f-ok { fill: var(--xnk-harbor); stroke: var(--xnk-harbor); }
  .f-warn { fill: var(--xnk-buoy); stroke: var(--xnk-buoy); }
  .f-bad { fill: var(--xnk-status-rejected-fg); stroke: var(--xnk-status-rejected-fg); }
  .f-def { fill: var(--xnk-paper); stroke: var(--xnk-text-muted); }
  .f-check { fill: none; stroke: var(--xnk-paper); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .f-idle { fill: var(--xnk-text-muted); }
  .f-title { fill: var(--xnk-text); font-size: 12px; font-weight: 600; font-family: inherit; }
  .f-sub { fill: var(--xnk-text-muted); font-size: 11px; font-family: inherit; }
  .f-node { cursor: default; }
  .lg-node { position: relative; padding-left: 18px; }
  .lg-node::before { content: ''; position: absolute; left: 0; top: 50%; transform: translateY(-50%); width: 11px; height: 11px; border-radius: 50%; }
  .lg-ok::before { background: var(--xnk-harbor); }
  .lg-warn::before { background: var(--xnk-buoy); }
  .lg-bad::before { background: var(--xnk-status-rejected-fg); }
  .lg-def::before { background: var(--xnk-paper); border: 1.5px solid var(--xnk-text-muted); box-sizing: border-box; }
  .source { color: var(--xnk-text-muted); font-size: var(--xnk-text-xs); margin: 0; }
  @media (max-width: 720px) {
    .block { padding: var(--xnk-space-4); }
  }
`;

type FlowStatus = 'ok' | 'warn' | 'bad' | 'def';

interface FlowNode {
  id: string;
  x: number;
  y: number;
  /** Nhãn nằm phía trên hay phía dưới nút: chọn phía không có đường nối đi vào/ra. */
  pos: 'above' | 'below';
  title: string;
  l1: string;
  l2: string;
  status: FlowStatus;
  tip: string;
}

interface FlowEdge {
  from: string;
  to: string;
}

const FLOW_R = 15;

/** Khoảng cách dòng nhãn so với tâm nút: trên (âm) và dưới (dương). */
const LABEL_ABOVE = [-50, -36, -22];
const LABEL_BELOW = [30, 46, 60];

const FLOW_NODES: FlowNode[] = [
  {
    id: 'a1',
    x: 70,
    y: 110,
    pos: 'above',
    title: 'Trình duyệt',
    l1: 'Angular gắn Bearer',
    l2: 'token vào mỗi yêu cầu',
    status: 'ok',
    tip: 'Sau khi đăng nhập PKCE, authInterceptor gắn token vào mọi yêu cầu /api/*',
  },
  {
    id: 'a2',
    x: 220,
    y: 110,
    pos: 'above',
    title: 'Nginx',
    l1: 'TLS, limit_req 20 r/s',
    l2: 'định tuyến /api/<service>',
    status: 'ok',
    tip: 'Giữ nguyên đường dẫn, chặn /internal, giới hạn theo IP',
  },
  {
    id: 'a3',
    x: 370,
    y: 110,
    pos: 'above',
    title: 'Service Spring Boot',
    l1: 'Kiểm tra JWT (JWKS)',
    l2: 'rồi kiểm tra quyền',
    status: 'ok',
    tip: 'Resource server chọn issuer theo claim iss; quyền lấy từ access-context, không nằm trong token',
  },
  {
    id: 'a4',
    x: 520,
    y: 110,
    pos: 'above',
    title: 'access-context',
    l1: 'Đệm Redis 3 phút',
    l2: 'hết hạn thì hỏi master',
    status: 'ok',
    tip: 'GET /internal/users/{sub}/access-context ở master; nếu master không phản hồi, dùng đệm tối đa 10 phút rồi từ chối',
  },
  {
    id: 'a5',
    x: 670,
    y: 110,
    pos: 'above',
    title: 'PostgreSQL',
    l1: 'Schema của service',
    l2: 'ghi trong giao dịch',
    status: 'ok',
    tip: 'Mỗi service có role và schema riêng; truy cập schema khác bị từ chối ở tầng DB',
  },
  {
    id: 'a6',
    x: 820,
    y: 110,
    pos: 'above',
    title: 'Phản hồi',
    l1: 'JSON hoặc problem details',
    l2: 'POST cần Idempotency-Key',
    status: 'ok',
    tip: 'Lỗi theo chuẩn problem details; các POST tạo mới bắt buộc Idempotency-Key',
  },

  {
    id: 'b1',
    x: 370,
    y: 250,
    pos: 'below',
    title: 'Ghi nghiệp vụ',
    l1: '+ outbox_event',
    l2: 'cùng một giao dịch',
    status: 'ok',
    tip: 'Bảng nghiệp vụ và outbox_event được ghi trong một transaction, nên không mất sự kiện',
  },
  {
    id: 'b2',
    x: 520,
    y: 250,
    pos: 'below',
    title: 'Outbox relay',
    l1: 'FOR UPDATE SKIP',
    l2: 'LOCKED, gửi lên Kafka',
    status: 'ok',
    tip: 'OutboxScheduler đọc outbox, gửi Kafka rồi đánh dấu đã gửi; độ trễ thường vài trăm mili giây',
  },
  {
    id: 'b3',
    x: 670,
    y: 250,
    pos: 'below',
    title: 'Kafka topic .v1',
    l1: 'Khóa = aggregateId',
    l2: 'giữ sự kiện 7 ngày',
    status: 'ok',
    tip: 'Thứ tự được đảm bảo trong cùng một aggregateId; topic xnk.<service>.v1',
  },
  {
    id: 'b4',
    x: 820,
    y: 250,
    pos: 'above',
    title: 'Consumer',
    l1: 'processed_event',
    l2: 'xử lý trùng an toàn',
    status: 'ok',
    tip: 'Ghi processed_event cùng transaction với tác động, nên xử lý lại không sai số liệu',
  },
  {
    id: 'b5',
    x: 970,
    y: 250,
    pos: 'below',
    title: 'Cập nhật',
    l1: 'bản sao, công nợ',
    l2: 'chỉ mục, thông báo',
    status: 'ok',
    tip: 'Platform cập nhật OpenSearch và gửi thông báo WebSocket, email theo tùy chọn người dùng',
  },

  {
    id: 'd1',
    x: 820,
    y: 360,
    pos: 'below',
    title: 'Thử lại',
    l1: '1s · 5s · 30s · 2m',
    l2: 'rồi chuyển sang DLT',
    status: 'warn',
    tip: 'Bốn lần thử lại trước khi đưa bản ghi sang <topic>.<group>.dlt',
  },
  {
    id: 'd2',
    x: 670,
    y: 360,
    pos: 'below',
    title: 'Hết lần thử',
    l1: 'chuyển sang',
    l2: '<topic>.<group>.dlt',
    status: 'bad',
    tip: 'Xử lý theo sổ tay vận hành, mục 1 (topic *.dlt)',
  },

  {
    id: 'c1',
    x: 370,
    y: 460,
    pos: 'below',
    title: 'ShedLock',
    l1: 'khóa trong PostgreSQL',
    l2: 'một instance chạy',
    status: 'def',
    tip: 'Khóa phân tán để job theo lịch chỉ chạy trên một instance tại một thời điểm',
  },
  {
    id: 'c2',
    x: 520,
    y: 460,
    pos: 'below',
    title: 'Đồng bộ tỷ giá',
    l1: 'finance, 09:00 hằng ngày',
    l2: 'Asia/Ho_Chi_Minh',
    status: 'ok',
    tip: 'ExchangeRateSyncJob, lịch 09:00 theo múi giờ Việt Nam',
  },
  {
    id: 'c3',
    x: 670,
    y: 460,
    pos: 'below',
    title: 'Đánh giá lại công nợ',
    l1: 'finance, 01:00 hằng ngày',
    l2: 'công nợ ngoại tệ',
    status: 'ok',
    tip: 'ArApRevaluationJob, lịch 01:00 hằng ngày',
  },
  {
    id: 'c4',
    x: 820,
    y: 460,
    pos: 'below',
    title: 'Quét tệp chờ',
    l1: 'logistics, mỗi 5 giây',
    l2: 'khóa tối đa 5 phút',
    status: 'ok',
    tip: 'Quét tệp PENDING qua ClamAV; chỉ chuyển CLEAN mới được nộp chứng từ',
  },
];

const FLOW_EDGES: FlowEdge[] = [
  { from: 'a1', to: 'a2' },
  { from: 'a2', to: 'a3' },
  { from: 'a3', to: 'a4' },
  { from: 'a4', to: 'a5' },
  { from: 'a5', to: 'a6' },
  { from: 'a3', to: 'b1' },
  { from: 'b1', to: 'b2' },
  { from: 'b2', to: 'b3' },
  { from: 'b3', to: 'b4' },
  { from: 'b4', to: 'b5' },
  { from: 'b4', to: 'd1' },
  { from: 'd1', to: 'd2' },
  { from: 'c1', to: 'c2' },
  { from: 'c2', to: 'c3' },
  { from: 'c3', to: 'c4' },
];

function flowNodeById(id: string): FlowNode {
  const node = FLOW_NODES.find((n) => n.id === id);
  if (!node) {
    throw new Error(`Thiếu nút ${id} trong sơ đồ luồng`);
  }
  return node;
}

/** Đường nối thẳng giữa hai nút cùng hàng hoặc cùng cột, dừng ngoài bán kính nút. */
function flowPath(a: FlowNode, b: FlowNode): string {
  if (a.y === b.y) {
    const s = b.x > a.x ? 1 : -1;
    return `M${a.x + s * FLOW_R},${a.y} L${b.x - s * FLOW_R},${b.y}`;
  }
  const s = b.y > a.y ? 1 : -1;
  return `M${a.x},${a.y + s * FLOW_R} L${b.x},${b.y - s * FLOW_R}`;
}

/**
 * Tài liệu hệ thống cho quản trị viên (QUAN_TRI, user:manage): hai tab, một cho giao diện và một cho toàn hệ thống.
 * Nội dung mirror từ docs/ui-overview.html và README.md ở thư mục gốc repo; sửa tài liệu gốc thì cập nhật cả ở đây.
 */
@Component({
  selector: 'xnk-system-docs-page',
  imports: [NzTableModule, TopbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [LIST_PAGE_STYLES, DOC_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'Tài liệu hệ thống']" />

    <h1 class="page-title" i18n>{{ i18n.t('Tài liệu hệ thống') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Công nghệ, cách các phần liên kết với nhau và cách vận hành. Dành cho quản trị viên.') }}
    </p>

    <div class="tabs" role="tablist" [attr.aria-label]="i18n.t('Chọn tài liệu')">
      <button
        type="button"
        role="tab"
        class="tab"
        id="tab-ui"
        aria-controls="panel-doc"
        [attr.aria-selected]="tab() === 'ui'"
        (click)="tab.set('ui')"
        i18n
      >
        {{ i18n.t('Giao diện (UI)') }}
      </button>
      <button
        type="button"
        role="tab"
        class="tab"
        id="tab-system"
        aria-controls="panel-doc"
        [attr.aria-selected]="tab() === 'system'"
        (click)="tab.set('system')"
        i18n
      >
        {{ i18n.t('Hệ thống') }}
      </button>
      <button
        type="button"
        role="tab"
        class="tab"
        id="tab-run"
        aria-controls="panel-doc"
        [attr.aria-selected]="tab() === 'run'"
        (click)="tab.set('run')"
        i18n
      >
        {{ i18n.t('Chạy local (CMD)') }}
      </button>
    </div>

    <div
      id="panel-doc"
      role="tabpanel"
      class="doc"
      [attr.aria-labelledby]="
        tab() === 'ui' ? 'tab-ui' : tab() === 'system' ? 'tab-system' : 'tab-run'
      "
    >
      @if (tab() === 'ui') {
        <section class="block">
          <h2 i18n>{{ i18n.t('1. Tổng quan') }}</h2>
          <p class="lead" i18n>
            Giao diện gồm hai ứng dụng Angular độc lập, dùng chung một thư viện giao diện và một
            client API sinh tự động.
          </p>
          <div class="cards">
            <div class="card">
              <span class="tag">{{ i18n.t('Ứng dụng') }}</span>
              <h4>fe-noibo</h4>
              <p>
                Cổng nhân viên nội bộ (noibo.localhost): hợp đồng, đơn hàng, chứng từ, lô hàng, kho,
                công nợ, danh mục, quản trị.
              </p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Ứng dụng') }}</span>
              <h4>fe-doitac</h4>
              <p>
                {{ i18n.t('Cổng đối tác (doitac.localhost): chỉ xem đơn hàng và chứng từ của chính đối tác.') }}
              </p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Thư viện') }}</span>
              <h4>shared-ui</h4>
              <p>
                Layout, đăng nhập PKCE, interceptor HTTP, bảng, form modal, quyền truy cập và theme
                chung.
              </p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Thư viện') }}</span>
              <h4>api-client</h4>
              <p>{{ i18n.t('Mã TypeScript sinh từ OpenAPI của các service. Không sửa tay.') }}</p>
            </div>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('2. Sơ đồ liên kết') }}</h2>
          <p class="lead" i18n>
            Trình duyệt chỉ nói chuyện với Nginx. Nginx định tuyến tới Angular, Keycloak và các
            service backend.
          </p>
          <div class="flow">
            <div class="flow-node"><b>{{ i18n.t('Trình duyệt') }}</b><span>{{ i18n.t('Nhân viên và đối tác') }}</span></div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node flow-node--accent">
              <b>Nginx</b><span>{{ i18n.t('TLS, giới hạn tần suất, chặn /internal') }}</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node">
              <b>{{ i18n.t('Dịch vụ Spring Boot') }}</b
              ><span>{{ i18n.t(docText.t0) }}</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node">
              <b>{{ i18n.t('Hạ tầng') }}</b><span>PostgreSQL, Redis, Kafka, OpenSearch, MinIO, ClamAV</span>
            </div>
          </div>
          <div class="flow">
            <div class="flow-node">
              <b>Angular (fe-noibo, fe-doitac)</b
              ><span>{{ i18n.t('Gọi /api/* và WebSocket qua Nginx, không gọi thẳng service') }}</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">⇄</span>
            <div class="flow-node">
              <b>Keycloak 26.4</b
              ><span>{{ i18n.t('Hai realm: xnk-internal, xnk-partner. Đăng nhập OIDC PKCE bằng redirect') }}</span>
            </div>
          </div>
          <h3 i18n>{{ i18n.t('Cách các phần liên kết') }}</h3>
          <ul>
            <li i18n>
              {{ i18n.t('Mọi lời gọi là') }} <code>/api/&lt;service&gt;/...</code> qua Nginx, nên cùng một origin và
              không cần CORS.
            </li>
            <li i18n>
              {{ i18n.t('Lớp') }} <code>api-client</code> {{ i18n.t('(sinh từ OpenAPI) và các') }} <code>*.api.ts</code> trong từng
              màn hình là nơi duy nhất gọi <code>HttpClient</code>.
            </li>
            <li i18n>
              {{ i18n.t('Đăng nhập đi qua Keycloak bằng redirect. Sau khi có token,') }}
              <code>authInterceptor</code> {{ i18n.t('gắn Bearer vào mọi yêu cầu.') }}
            </li>
            <li i18n>{{ i18n.t('Thông báo realtime đi qua WebSocket của platform-service.') }}</li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('3. Công nghệ') }}</h2>
          <p class="lead" i18n>{{ i18n.t('Phiên bản lấy từ package.json và angular.json.') }}</p>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Lớp') }}</th>
                  <th>{{ i18n.t('Công nghệ') }}</th>
                  <th>{{ i18n.t('Dùng để làm gì') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Framework</td>
                  <td>Angular 22, Angular CLI</td>
                  <td>{{ i18n.t('Ứng dụng một trang, router, form, HttpClient, build bằng @angular/build') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Ngôn ngữ') }}</td>
                  <td>TypeScript 6</td>
                  <td>{{ i18n.t('Kiểu cho DTO từ backend và mã giao diện') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Thành phần') }}</td>
                  <td>ng-zorro-antd 22</td>
                  <td>
                    Button, input, select, table, modal, drawer, date-picker, tag, timeline,
                    pagination
                  </td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Nền tảng UI') }}</td>
                  <td>@angular/cdk</td>
                  <td>{{ i18n.t('Overlay và primitive cho ng-zorro') }}</td>
                </tr>
                <tr>
                  <td>Reactive</td>
                  <td>RxJS 7.8, rxjs-interop</td>
                  <td>{{ i18n.t('Luồng dữ liệu, toSignal, hủy đăng ký khi rời trang') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Định kiểu') }}</td>
                  <td>{{ i18n.t('SCSS và CSS variables') }}</td>
                  <td>{{ i18n.t('Theme chung ở shared-ui/src/styles/_theme.scss') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Chữ') }}</td>
                  <td>Be Vietnam Pro (@fontsource)</td>
                  <td>{{ i18n.t('Font nạp cục bộ, hỗ trợ tiếng Việt') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Đa ngôn ngữ') }}</td>
                  <td>@angular/localize (vi, en), ng-zorro i18n</td>
                  <td>{{ i18n.t('Build theo ngôn ngữ, đường dẫn /vi/ và /en/') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Menu bên') }}</td>
                  <td>metisMenu 3, jQuery 4</td>
                  <td>{{ i18n.t('Menu thanh bên trong shared-ui') }}</td>
                </tr>
                <tr>
                  <td>Client API</td>
                  <td>OpenAPI Generator 7.28 (typescript-angular)</td>
                  <td>{{ i18n.t('Sinh projects/api-client từ contracts/openapi') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Đăng nhập') }}</td>
                  <td>OIDC Authorization Code + PKCE (S256)</td>
                  <td>{{ i18n.t('Cài trong shared-ui/src/lib/auth') }}</td>
                </tr>
                <tr>
                  <td>Realtime</td>
                  <td>{{ i18n.t('WebSocket và khung STOMP') }}</td>
                  <td>{{ i18n.t('Nhận thông báo') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Kiểm thử') }}</td>
                  <td>Vitest 5, Playwright 1.66</td>
                  <td>{{ i18n.t('Unit test logic và service; e2e theo user story') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Định dạng') }}</td>
                  <td>Prettier 3</td>
                  <td>{{ i18n.t('Cấu hình trong .prettierrc và .editorconfig') }}</td>
                </tr>
                <tr>
                  <td>Dev server</td>
                  <td>Angular dev-server, proxy.conf.json</td>
                  <td>{{ i18n.t(docText.t1) }}</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('4. Hai ứng dụng') }}</h2>
          <p class="lead" i18n>{{ i18n.t('Cùng khung kỹ thuật, khác realm, menu và quyền hiển thị.') }}</p>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th></th>
                  <th>fe-noibo</th>
                  <th>fe-doitac</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ i18n.t('Đối tượng') }}</td>
                  <td>{{ i18n.t('Nhân viên trong tổ chức') }}</td>
                  <td>{{ i18n.t('Nhà cung cấp, khách hàng nước ngoài') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Máy chủ ảo') }}</td>
                  <td>noibo.localhost</td>
                  <td>doitac.localhost</td>
                </tr>
                <tr>
                  <td>Realm Keycloak</td>
                  <td>xnk-internal (client fe-noibo)</td>
                  <td>xnk-partner</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Ngôn ngữ mặc định') }}</td>
                  <td>{{ i18n.t('Tiếng Việt') }}</td>
                  <td>{{ i18n.t('Tiếng Anh') }}</td>
                </tr>
                <tr>
                  <td>Menu</td>
                  <td>{{ i18n.t('Nhóm: Nghiệp vụ, Quản lý, Danh mục, Quản trị') }}</td>
                  <td>{{ i18n.t('Tổng quan, Đơn hàng, Chứng từ') }}</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n>{{ i18n.t('cổng đối tác không có quản trị, danh mục, duyệt hay công nợ nội bộ.') }}</span>
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('5. Luồng một màn hình') }}</h2>
          <p class="lead" i18n>{{ i18n.t('Ví dụ: mở màn Hợp đồng trong fe-noibo.') }}</p>
          <ol class="steps">
            <li>
              <b i18n>{{ i18n.t('Router kiểm tra đăng nhập') }}</b
              ><span i18n
                >authGuard giữ người dùng ở lại nếu chưa có phiên; nếu chưa đăng nhập thì chuyển
                sang Keycloak.</span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Router kiểm tra quyền') }}</b
              ><span i18n
                >permissionGuard đọc data.permissions (ví dụ contract:read). Thiếu quyền thì chuyển
                tới trang không có quyền.</span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Tải lười module') }}</b
              ><span i18n>{{ i18n.t('loadComponent chỉ tải màn hình khi cần, bundle ban đầu nhỏ.') }}</span>
            </li>
            <li>
              <b i18n>{{ i18n.t('Component gọi service') }}</b
              ><span i18n>{{ i18n.t('Component gọi service của màn hình, không gọi HttpClient trực tiếp.') }}</span>
            </li>
            <li>
              <b i18n>{{ i18n.t('Interceptor xử lý yêu cầu') }}</b
              ><span i18n>{{ i18n.t('problemDetails, idempotency key, thử lại khi 429, rồi gắn token.') }}</span>
            </li>
            <li>
              <b i18n>{{ i18n.t('Nginx và service') }}</b
              ><span i18n
                >Nginx chuyển nguyên đường dẫn /api/trade/... tới trade-service. Backend kiểm tra
                JWT và quyền thật, trả 403 nếu thiếu.</span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Hiển thị') }}</b
              ><span i18n>{{ i18n.t('Dữ liệu vào signal hoặc observable, bảng hiển thị kết quả.') }}</span>
            </li>
          </ol>
          <p class="note">
            <strong i18n>{{ i18n.t('Quy tắc:') }}</strong>
            <span i18n
              >quyền trong giao diện chỉ để ẩn hoặc chặn điều hướng. Kiểm tra thật nằm ở
              backend.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('6. Đăng nhập và quyền') }}</h2>
          <div class="cards">
            <div class="card">
              <span class="tag">{{ i18n.t('Đăng nhập') }}</span>
              <h4>Authorization Code + PKCE</h4>
              <p>
                Ứng dụng tạo code_verifier, gửi code_challenge (S256), đổi mã lấy token. Không lưu
                client secret trong trình duyệt.
              </p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Phân quyền') }}</span>
              <h4>{{ i18n.t('Token chỉ mang danh tính') }}</h4>
              <p>
                JWT chứa sub và realm role. Quyền, chi nhánh và phạm vi lấy từ master-service qua
                access-context.
              </p>
            </div>
          </div>
          <ul>
            <li i18n>
              Callback nằm ở /callback theo base href; đường dẫn phải khớp redirect URI đã đăng ký
              trong realm.
            </li>
            <li i18n>{{ i18n.t('Địa chỉ Keycloak lấy từ thẻ meta xnk-auth-base trong index.html.') }}</li>
            <li i18n>
              Khi thêm màn hình mới, khai báo data.permissions bằng mã trong
              access/permission-codes.ts.
            </li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('7. Dữ liệu và chế độ mẫu') }}</h2>
          <p class="lead" i18n>
            {{ i18n.t('Mỗi lớp dữ liệu có hai cài đặt: gọi API thật, hoặc dữ liệu mẫu trong bộ nhớ.') }}
          </p>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Thẻ meta trong index.html') }}</th>
                  <th>{{ i18n.t('Giá trị') }}</th>
                  <th>{{ i18n.t('Tác dụng') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>xnk-data-source</code></td>
                  <td>{{ i18n.t('api (mặc định)') }}</td>
                  <td>{{ i18n.t('Gọi backend qua api-client') }}</td>
                </tr>
                <tr>
                  <td><code>xnk-data-source</code></td>
                  <td>fixture</td>
                  <td>{{ i18n.t('Dữ liệu mẫu trong bộ nhớ, chạy không cần backend') }}</td>
                </tr>
                <tr>
                  <td><code>xnk-auth-base</code></td>
                  <td>URL Keycloak</td>
                  <td>{{ i18n.t('Điểm đăng nhập OIDC') }}</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('8. Bản đồ màn hình') }}</h2>
          <p class="lead" i18n>{{ i18n.t('Lấy từ app.routes.ts của từng ứng dụng.') }}</p>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Khu vực') }}</th>
                  <th>{{ i18n.t('Đường dẫn') }}</th>
                  <th>{{ i18n.t('Quyền chính') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ i18n.t('Tổng quan') }}</td>
                  <td><code>/</code></td>
                  <td>{{ i18n.t('Đăng nhập') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Chứng từ, lô hàng, kho') }}</td>
                  <td><code>/documents</code>, <code>/shipments</code>, <code>/inventory</code></td>
                  <td>document:read, shipment:read, stock:read</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Hợp đồng') }}</td>
                  <td>
                    <code>/contracts</code>, <code>/contracts/new</code>, <code>/contracts/:id</code>
                  </td>
                  <td>contract:read, create, update</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Đơn hàng') }}</td>
                  <td>
                    <code>/orders</code>, <code>/orders/import</code>, <code>/orders/:id</code>
                  </td>
                  <td>order:read, create, update, import</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Công nợ, tỷ giá, mã HS, báo cáo') }}</td>
                  <td>
                    <code>/ledger</code>, <code>/exchange-rates</code>, <code>/hs-codes</code>,
                    <code>/reports</code>
                  </td>
                  <td>{{ i18n.t('Theo từng màn') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Tìm kiếm') }}</td>
                  <td><code>/search</code></td>
                  <td>{{ i18n.t('Theo phạm vi') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Danh mục') }}</td>
                  <td><code>/partners</code>, <code>/branches</code>, <code>/products</code></td>
                  <td>partner:read, product:read</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Quản trị') }}</td>
                  <td>
                    <code>/scheduled-jobs</code>, <code>/security</code>, <code>/users</code>,
                    <code>/help</code>
                  </td>
                  <td>user:manage, user:read</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('9. Quy ước giao diện') }}</h2>
          <div class="cards">
            <div class="card">
              <span class="tag">{{ i18n.t('Chính') }}</span>
              <h4>{{ i18n.t('Mực') }}</h4>
              <p>{{ i18n.t('Nút chính, mục đang chọn, chữ.') }}</p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Thành công') }}</span>
              <h4>{{ i18n.t('Xanh cảng') }}</h4>
              <p>{{ i18n.t('Đã duyệt, liên kết, focus.') }}</p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Chú ý') }}</span>
              <h4>{{ i18n.t('Hổ phách') }}</h4>
              <p>{{ i18n.t('Chờ duyệt, cần chú ý.') }}</p>
            </div>
            <div class="card">
              <span class="tag">{{ i18n.t('Lỗi') }}</span>
              <h4>{{ i18n.t('Đỏ') }}</h4>
              <p>{{ i18n.t('Từ chối, lỗi.') }}</p>
            </div>
          </div>
          <p class="note">
            <strong i18n>{{ i18n.t('Trạng thái luôn có chữ đi kèm màu.') }}</strong>
            <span i18n>{{ i18n.t('Không dùng màu một mình để báo trạng thái.') }}</span>
          </p>
          <ul>
            <li i18n>{{ i18n.t('Khoảng cách theo bội số 4, cỡ chữ theo thang --xnk-text-*.') }}</li>
            <li i18n>{{ i18n.t('Đổi màu, font, khoảng cách ở _theme.scss, không hard-code trong component.') }}</li>
            <li i18n>{{ i18n.t('Logic thuần tách vào file *.logic.ts để kiểm thử bằng Vitest.') }}</li>
            <li i18n>{{ i18n.t('Mọi chữ hiển thị đi qua i18n.') }}</li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('10. Chạy và kiểm thử') }}</h2>
          <p class="lead" i18n>{{ i18n.t('Chạy từ thư mục frontend.') }}</p>
          <pre class="code">
npm ci
npx ng serve fe-noibo --port 4200</pre>
          <pre class="code">
npx vitest run          # unit test
npx playwright test     # e2e
npx ng build fe-noibo   # build production</pre>
          <pre class="code">npm run generate:api-client</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Không sửa tay') }}</strong>
            <span i18n>{{ i18n.t('projects/api-client. Sửa contract OpenAPI rồi sinh lại.') }}</span>
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('11. Cấu trúc thư mục') }}</h2>
          <pre class="code">
frontend/
├── angular.json            cấu hình các project và builder
├── e2e/                    luồng đầu cuối theo user story
└── projects/
    ├── shared-ui/          layout, auth, interceptor, table, form modal, theme
    ├── api-client/         mã sinh từ OpenAPI (không sửa tay)
    ├── fe-noibo/           ứng dụng nhân viên
    │   ├── src/app/app.routes.ts
    │   ├── src/app/nav.ts
    │   └── proxy.conf.json
    └── fe-doitac/          ứng dụng đối tác</pre>
        </section>
      }

      @if (tab() === 'system') {
        <section class="block">
          <h2 i18n>{{ i18n.t('Sơ đồ kết nối các service') }}</h2>
          <p class="lead" i18n>
            Mỗi hộp là một service hoặc hạ tầng, kèm công nghệ chính. Đường liền là gọi hoặc ghi
            trực tiếp, đường đứt là đệm hoặc đăng nhập.
          </p>
          <svg
            class="graph"
            viewBox="0 0 1000 545"
            role="img"
            [attr.aria-label]="i18n.t('Sơ đồ kết nối: trình duyệt qua Nginx tới năm service Spring Boot, và các service tới PostgreSQL, Kafka, Redis, OpenSearch, MinIO, ClamAV, SMTP')"
          >
            <defs>
              <marker
                id="g-arr"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" class="g-arrow" />
              </marker>
            </defs>

            <!-- Trình duyệt và Keycloak -->
            <rect x="20" y="40" width="180" height="60" rx="8" class="g-box g-box--fe" />
            <text x="110" y="64" class="g-title" text-anchor="middle">fe-noibo · Angular 22</text>
            <text x="110" y="84" class="g-sub" text-anchor="middle">
              noibo.localhost · ng-zorro
            </text>

            <rect x="20" y="130" width="180" height="60" rx="8" class="g-box g-box--fe" />
            <text x="110" y="154" class="g-title" text-anchor="middle">fe-doitac · Angular 22</text>
            <text x="110" y="174" class="g-sub" text-anchor="middle">
              doitac.localhost · ng-zorro
            </text>

            <rect x="780" y="40" width="200" height="60" rx="8" class="g-box g-box--auth" />
            <text x="880" y="64" class="g-title" text-anchor="middle">Keycloak 26.4</text>
            <text x="880" y="84" class="g-sub" text-anchor="middle">
              realm xnk-internal · xnk-partner
            </text>

            <!-- Nginx -->
            <rect x="410" y="140" width="180" height="70" rx="8" class="g-box g-box--gw" />
            <text x="500" y="164" class="g-title" text-anchor="middle">Nginx</text>
            <text x="500" y="184" class="g-sub" text-anchor="middle">TLS · limit_req 20 r/s</text>
            <text x="500" y="200" class="g-sub" text-anchor="middle">{{ i18n.t('chặn /internal') }}</text>

            <path d="M200,70 L410,165" class="g-edge" marker-end="url(#g-arr)" />
            <path d="M200,160 L410,180" class="g-edge" marker-end="url(#g-arr)" />
            <text x="290" y="108" class="g-label">HTTPS</text>
            <path d="M820,100 L590,150" class="g-edge g-dash--auth" />
            <text x="700" y="118" class="g-label">{{ i18n.t('OIDC PKCE (đăng nhập)') }}</text>

            <!-- Năm service -->
            <rect x="30" y="290" width="170" height="110" rx="8" class="g-box g-box--svc" />
            <text x="115" y="314" class="g-title" text-anchor="middle">master-service · :8081</text>
            <text x="115" y="334" class="g-sub" text-anchor="middle">
              Spring Boot · JPA · Flyway
            </text>
            <text x="115" y="352" class="g-sub" text-anchor="middle">{{ i18n.t('Đối tác, danh mục, quyền') }}</text>
            <text x="115" y="370" class="g-sub" text-anchor="middle">{{ i18n.t('User đồng bộ từ Keycloak') }}</text>

            <rect x="222" y="290" width="170" height="110" rx="8" class="g-box g-box--svc" />
            <text x="307" y="314" class="g-title" text-anchor="middle">trade-service · :8082</text>
            <text x="307" y="334" class="g-sub" text-anchor="middle">Spring Boot · JPA · POI</text>
            <text x="307" y="352" class="g-sub" text-anchor="middle">{{ i18n.t('Hợp đồng, đơn hàng') }}</text>
            <text x="307" y="370" class="g-sub" text-anchor="middle">{{ i18n.t('Nhập đơn từ XLSX') }}</text>

            <rect x="414" y="290" width="170" height="110" rx="8" class="g-box g-box--svc" />
            <text x="499" y="314" class="g-title" text-anchor="middle">
              logistics-service · :8083
            </text>
            <text x="499" y="334" class="g-sub" text-anchor="middle">
              Spring Boot · JPA · Flyway
            </text>
            <text x="499" y="352" class="g-sub" text-anchor="middle">{{ i18n.t('Chứng từ, lô hàng, kho') }}</text>
            <text x="499" y="370" class="g-sub" text-anchor="middle">{{ i18n.t('Quét tệp bằng ClamAV') }}</text>

            <rect x="606" y="290" width="170" height="110" rx="8" class="g-box g-box--svc" />
            <text x="691" y="314" class="g-title" text-anchor="middle">
              finance-service · :8084
            </text>
            <text x="691" y="334" class="g-sub" text-anchor="middle">
              Spring Boot · JPA · ShedLock
            </text>
            <text x="691" y="352" class="g-sub" text-anchor="middle">{{ i18n.t('Công nợ, thuế, tỷ giá') }}</text>
            <text x="691" y="370" class="g-sub" text-anchor="middle">{{ i18n.t('Job định kỳ') }}</text>

            <rect x="798" y="290" width="170" height="110" rx="8" class="g-box g-box--svc" />
            <text x="883" y="314" class="g-title" text-anchor="middle">
              platform-service · :8085
            </text>
            <text x="883" y="334" class="g-sub" text-anchor="middle">Spring Boot · WebSocket</text>
            <text x="883" y="352" class="g-sub" text-anchor="middle">
              {{ i18n.t('Thông báo, audit, tìm kiếm') }}
            </text>
            <text x="883" y="370" class="g-sub" text-anchor="middle">{{ i18n.t('Gửi email qua SMTP') }}</text>

            <!-- Nginx đến các service -->
            <path d="M500,210 L115,290" class="g-edge" marker-end="url(#g-arr)" />
            <path d="M500,210 L307,290" class="g-edge" marker-end="url(#g-arr)" />
            <path d="M500,210 L499,290" class="g-edge" marker-end="url(#g-arr)" />
            <path d="M500,210 L691,290" class="g-edge" marker-end="url(#g-arr)" />
            <path d="M500,210 L883,290" class="g-edge" marker-end="url(#g-arr)" />
            <text x="640" y="246" class="g-label">
              {{ i18n.t(docText.t2) }}
            </text>
            <text x="790" y="268" class="g-label">WebSocket /api/platform/v1/ws</text>

            <!-- Hạ tầng -->
            <rect x="40" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="102" y="492" class="g-title" text-anchor="middle">PostgreSQL</text>
            <text x="102" y="510" class="g-sub" text-anchor="middle">schema theo service</text>

            <rect x="176" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="238" y="492" class="g-title" text-anchor="middle">Kafka (KRaft)</text>
            <text x="238" y="510" class="g-sub" text-anchor="middle">outbox, topic .v1</text>

            <rect x="312" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="374" y="492" class="g-title" text-anchor="middle">Redis</text>
            <text x="374" y="510" class="g-sub" text-anchor="middle">{{ i18n.t('đệm quyền, giới hạn') }}</text>

            <rect x="448" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="510" y="492" class="g-title" text-anchor="middle">OpenSearch</text>
            <text x="510" y="510" class="g-sub" text-anchor="middle">{{ i18n.t('chỉ mục tìm kiếm') }}</text>

            <rect x="584" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="646" y="492" class="g-title" text-anchor="middle">MinIO</text>
            <text x="646" y="510" class="g-sub" text-anchor="middle">{{ i18n.t('tệp chứng từ') }}</text>

            <rect x="720" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="782" y="492" class="g-title" text-anchor="middle">ClamAV</text>
            <text x="782" y="510" class="g-sub" text-anchor="middle">{{ i18n.t('quét mã độc') }}</text>

            <rect x="856" y="470" width="124" height="54" rx="8" class="g-box g-box--infra" />
            <text x="918" y="492" class="g-title" text-anchor="middle">SMTP</text>
            <text x="918" y="510" class="g-sub" text-anchor="middle">{{ i18n.t('email thông báo') }}</text>

            <!-- Service đến hạ tầng: PostgreSQL và Kafka -->
            <path d="M115,400 L102,470" class="g-edge" />
            <path d="M307,400 L102,470" class="g-edge" />
            <path d="M499,400 L102,470" class="g-edge" />
            <path d="M691,400 L102,470" class="g-edge" />
            <path d="M883,400 L102,470" class="g-edge" />

            <path d="M115,400 L238,470" class="g-edge" />
            <path d="M307,400 L238,470" class="g-edge" />
            <path d="M499,400 L238,470" class="g-edge" />
            <path d="M691,400 L238,470" class="g-edge" />
            <path d="M883,400 L238,470" class="g-edge" />

            <!-- Redis: đệm, đứt -->
            <path d="M115,400 L374,470" class="g-edge g-dash" />
            <path d="M307,400 L374,470" class="g-edge g-dash" />
            <path d="M499,400 L374,470" class="g-edge g-dash" />
            <path d="M691,400 L374,470" class="g-edge g-dash" />
            <path d="M883,400 L374,470" class="g-edge g-dash" />

            <!-- Công nghệ riêng -->
            <path d="M883,400 L510,470" class="g-edge" />
            <path d="M499,400 L646,470" class="g-edge" />
            <path d="M499,400 L782,470" class="g-edge" />
            <path d="M883,400 L918,470" class="g-edge" />
          </svg>

          <div class="graph-legend" aria-hidden="true">
            <span class="lg lg-solid">{{ i18n.t('Gọi hoặc ghi trực tiếp') }}</span>
            <span class="lg lg-dash">{{ i18n.t('Đệm (Redis)') }}</span>
            <span class="lg lg-auth">{{ i18n.t('Đăng nhập OIDC') }}</span>
          </div>

          <h3 i18n>{{ i18n.t('Luồng sự kiện Kafka') }}</h3>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th scope="col" i18n>Topic</th>
                  <th scope="col" i18n>{{ i18n.t('Nhà phát') }}</th>
                  <th scope="col" i18n>{{ i18n.t('Nơi tiêu thụ') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>xnk.master.v1</code></td>
                  <td>master</td>
                  <td i18n>{{ i18n.t('trade, logistics, finance (bản sao tham chiếu)') }}</td>
                </tr>
                <tr>
                  <td><code>xnk.trade.v1</code></td>
                  <td>trade</td>
                  <td i18n>{{ i18n.t('logistics, finance, platform (ví dụ order.approved)') }}</td>
                </tr>
                <tr>
                  <td><code>xnk.logistics.v1</code></td>
                  <td>logistics</td>
                  <td i18n>{{ i18n.t('trade, finance (trạng thái lô hàng), platform') }}</td>
                </tr>
                <tr>
                  <td><code>xnk.finance.v1</code></td>
                  <td>finance</td>
                  <td i18n>{{ i18n.t('platform (thanh toán, tỷ giá)') }}</td>
                </tr>
                <tr>
                  <td><code>xnk.audit.v1</code></td>
                  <td i18n>{{ i18n.t('Cả năm service') }}</td>
                  <td i18n>{{ i18n.t('platform ghi vào audit_log') }}</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('Luồng chạy của hệ thống') }}</h2>
          <p class="lead" i18n>
            Ba luồng chạy song song: yêu cầu đồng bộ từ trình duyệt, sự kiện bất đồng bộ qua Kafka,
            và job theo lịch. Di chuột vào từng bước để xem chi tiết.
          </p>
          <svg
            class="graph"
            viewBox="0 0 1040 540"
            role="img"
            [attr.aria-label]="i18n.t('Luồng chạy: yêu cầu HTTP qua Nginx tới service, ghi outbox, Kafka, consumer, thử lại rồi DLT, và job theo lịch')"
          >
            <defs>
              <marker
                id="f-arr"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" class="g-arrow" />
              </marker>
            </defs>

            <text x="10" y="28" class="f-lane">{{ i18n.t('ĐỒNG BỘ (HTTP)') }}</text>
            <text x="10" y="240" class="f-lane">SỰ KIỆN (KAFKA)</text>
            <text x="10" y="445" class="f-lane">JOB THEO LỊCH</text>

            @for (p of flowPaths; track $index) {
              <path [attr.d]="p.d" class="f-edge" marker-end="url(#f-arr)" />
            }

            @for (n of flowNodes; track n.id) {
              <g class="f-node" [attr.transform]="'translate(' + n.x + ',' + n.y + ')'">
                <title>{{ i18n.t(n.tip) }}</title>
                <circle r="15" [attr.class]="'f-dot f-' + n.status" />
                @if (n.status === 'def') {
                  <circle r="4" class="f-idle" />
                } @else {
                  <path d="M-5,0 L-1.5,3.5 L5,-4" class="f-check" />
                }
                <text [attr.y]="labelY(n, 0)" class="f-title" text-anchor="middle">
                  {{ i18n.t(n.title) }}
                </text>
                <text [attr.y]="labelY(n, 1)" class="f-sub" text-anchor="middle">{{ i18n.t(n.l1) }}</text>
                <text [attr.y]="labelY(n, 2)" class="f-sub" text-anchor="middle">{{ i18n.t(n.l2) }}</text>
              </g>
            }
          </svg>

          <div class="graph-legend" aria-hidden="true">
            <span class="lg-node lg-ok">{{ i18n.t('thành công') }}</span>
            <span class="lg-node lg-warn">{{ i18n.t('đang thử lại') }}</span>
            <span class="lg-node lg-bad">{{ i18n.t('lỗi, vào DLT') }}</span>
            <span class="lg-node lg-def">{{ i18n.t('chưa xảy ra trong luồng này') }}</span>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('1. Kiến trúc tổng quan') }}</h2>
          <p class="lead" i18n>
            Hệ thống gồm năm service backend theo nhóm nghiệp vụ, hai ứng dụng Angular và hạ tầng
            dùng chung.
          </p>
          <div class="flow">
            <div class="flow-node">
              <b>{{ i18n.t('Trình duyệt') }}</b><span>noibo.localhost, doitac.localhost</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node flow-node--accent">
              <b>Nginx</b><span>{{ i18n.t(docText.t3) }}</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node">
              <b>5 service</b><span>master, trade, logistics, finance, platform</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-node">
              <b>{{ i18n.t('Hạ tầng') }}</b><span>PostgreSQL, Redis, Kafka, OpenSearch, MinIO, ClamAV</span>
            </div>
          </div>
          <ul>
            <li i18n>
              {{ i18n.t('Mỗi service là một ứng dụng Spring Boot riêng, có schema PostgreSQL và role DB riêng.') }}
            </li>
            <li i18n>
              Các service không đọc chéo schema. Bản sao dữ liệu tham chiếu được cập nhật qua sự
              kiện Kafka.
            </li>
            <li i18n>
              Ghi nghiệp vụ và outbox nằm trong cùng một transaction. Consumer ghi processed_event
              để xử lý trùng an toàn.
            </li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('2. Các service backend') }}</h2>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>{{ i18n.t('Cổng') }}</th>
                  <th>Schema</th>
                  <th>{{ i18n.t('Trách nhiệm chính') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>master-service</code></td>
                  <td>8081</td>
                  <td>master</td>
                  <td>{{ i18n.t('Người dùng, role, phạm vi, đối tác, chi nhánh, sản phẩm, mã HS, biểu thuế') }}</td>
                </tr>
                <tr>
                  <td><code>trade-service</code></td>
                  <td>8082</td>
                  <td>trade</td>
                  <td>{{ i18n.t('Hợp đồng, Incoterms, đơn hàng nhập và xuất, nhập đơn từ XLSX') }}</td>
                </tr>
                <tr>
                  <td><code>logistics-service</code></td>
                  <td>8083</td>
                  <td>logistics</td>
                  <td>{{ i18n.t('Chứng từ có quy trình duyệt, lô hàng, container, kho, quét mã độc tệp') }}</td>
                </tr>
                <tr>
                  <td><code>finance-service</code></td>
                  <td>8084</td>
                  <td>finance</td>
                  <td>
                    {{ i18n.t('Công nợ, thuế ước tính, tỷ giá, đối chiếu thanh toán, đánh giá lại ngoại tệ') }}
                  </td>
                </tr>
                <tr>
                  <td><code>platform-service</code></td>
                  <td>8085</td>
                  <td>platform</td>
                  <td>
                    {{ i18n.t('Tìm kiếm (OpenSearch), thông báo realtime và email, audit_log, dựng lại chỉ mục') }}
                  </td>
                </tr>
                <tr>
                  <td><code>xnk-common</code></td>
                  <td>{{ i18n.t('(thư viện)') }}</td>
                  <td>{{ i18n.t('(không)') }}</td>
                  <td>{{ i18n.t('Bảo mật, phân quyền, outbox, lỗi Kafka, job nền, giới hạn tần suất') }}</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
          <p class="note">
            <strong i18n>{{ i18n.t('Ví dụ sự kiện:') }}</strong>
            <span i18n
              >order.approved do trade-service phát; logistics, finance và platform tiêu thụ để cập
              nhật bản sao, công nợ, chỉ mục và thông báo.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('3. Công nghệ backend') }}</h2>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Thành phần') }}</th>
                  <th>{{ i18n.t('Công nghệ') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Runtime</td>
                  <td>Java 21 (Temurin), Maven Wrapper</td>
                </tr>
                <tr>
                  <td>Framework</td>
                  <td>Spring Boot 4.1.0, Spring MVC, Bean Validation</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Bảo mật') }}</td>
                  <td>{{ i18n.t('Spring Security OAuth2 Resource Server, nhiều issuer (hai realm)') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Dữ liệu') }}</td>
                  <td>Spring Data JPA, PostgreSQL, Flyway</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Đệm và giới hạn') }}</td>
                  <td>{{ i18n.t('Redis (cache quyền, pub/sub, khóa), Bucket4j, Resilience4j') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Sự kiện') }}</td>
                  <td>{{ i18n.t('Spring Kafka, outbox polling với FOR UPDATE SKIP LOCKED') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Job theo lịch') }}</td>
                  <td>{{ i18n.t('ShedLock (khóa trong PostgreSQL)') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Tệp') }}</td>
                  <td>{{ i18n.t('MinIO, ClamAV, kiểm tra magic bytes, URL ký trước') }}</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Tìm kiếm') }}</td>
                  <td>OpenSearch</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Realtime và email') }}</td>
                  <td>WebSocket STOMP, Spring Mail (SMTP)</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Tài liệu API') }}</td>
                  <td>springdoc-openapi</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Quan sát') }}</td>
                  <td>Actuator, Micrometer (Prometheus), OpenTelemetry, log JSON</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Kiểm thử') }}</td>
                  <td>JUnit 5, Testcontainers (PostgreSQL, Kafka), ArchUnit</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('4. Hạ tầng phát triển') }}</h2>
          <p class="lead" i18n>
            {{ i18n.t('File deploy/docker-compose.yml dựng các thành phần sau. Cổng chỉ bind vào 127.0.0.1.') }}
          </p>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Thành phần') }}</th>
                  <th>{{ i18n.t('Ảnh hoặc phiên bản') }}</th>
                  <th>{{ i18n.t('Cổng') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>PostgreSQL</td>
                  <td>postgres:19</td>
                  <td>5432</td>
                </tr>
                <tr>
                  <td>Redis</td>
                  <td>redis:8-alpine</td>
                  <td>6379</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Kafka (KRaft, một nút)') }}</td>
                  <td>apache/kafka:4.1.0</td>
                  <td>29092</td>
                </tr>
                <tr>
                  <td>{{ i18n.t('OpenSearch (chỉ phát triển)') }}</td>
                  <td>opensearch:2.19.2</td>
                  <td>9200</td>
                </tr>
                <tr>
                  <td>MinIO</td>
                  <td>{{ i18n.t('đặt qua MINIO_IMAGE trong deploy/.env') }}</td>
                  <td>9000, 9001</td>
                </tr>
                <tr>
                  <td>Keycloak</td>
                  <td>quay.io/keycloak/keycloak:26.4.0</td>
                  <td>8080</td>
                </tr>
                <tr>
                  <td>ClamAV, MailHog</td>
                  <td>xem file compose</td>
                  <td>theo .env</td>
                </tr>
              </tbody>
            </nz-table>
          </div>
          <p class="note">
            <strong i18n>{{ i18n.t('Quan sát:') }}</strong>
            <span i18n
              >Prometheus, Grafana, Loki và Alloy nằm trong
              deploy/docker-compose.observability.yml.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('5. Đăng nhập và phân quyền') }}</h2>
          <ul>
            <li i18n>
              Hai realm Keycloak: xnk-internal cho nhân viên, xnk-partner cho đối tác. Tách realm để
              không lộ danh bạ nhân viên.
            </li>
            <li i18n>{{ i18n.t('Giao diện dùng OIDC Authorization Code + PKCE (S256).') }}</li>
            <li i18n>
              {{ i18n.t('JWT chỉ mang sub và realm role. Quyền, role và phạm vi không nằm trong token.') }}
            </li>
            <li i18n>
              Mỗi service lấy access-context từ master-service, đệm trong Redis 3 phút. Nhận
              user.scope_changed thì xóa đệm.
            </li>
            <li i18n>
              Nếu master-service không phản hồi, service dùng đệm cũ tối đa 10 phút rồi từ chối
              (fail closed).
            </li>
          </ul>
          <p class="note">
            <strong i18n>{{ i18n.t('Quy tắc:') }}</strong>
            <span i18n
              >giao diện chỉ ẩn hoặc chặn điều hướng theo quyền. Backend luôn là nơi kiểm tra thật
              và trả 403.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('6. Cấu trúc repo') }}</h2>
          <pre class="code">
backend/     Maven multi-module: xnk-common, master, trade, logistics, finance, platform
frontend/    Angular workspace: fe-noibo, fe-doitac, shared-ui, api-client
deploy/      docker-compose, Nginx, Keycloak realm, Prometheus, Grafana, Loki, sao lưu
docs/        kiến trúc, cài đặt môi trường, sổ tay vận hành, tài liệu giao diện
specs/       đặc tả, kế hoạch, hợp đồng API và sự kiện, nhiệm vụ
tests/perf/  kiểm thử hiệu năng
scripts/     check-prereqs.ps1 (kiểm tra công cụ trên Windows)</pre>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('7. Khởi động nhanh') }}</h2>
          <ol class="steps">
            <li>
              <b i18n>{{ i18n.t('Kiểm tra công cụ') }}</b
              ><span class="code-inline"
                ><code
                  >powershell -ExecutionPolicy Bypass -File scripts\\check-prereqs.ps1</code
                ></span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Tạo deploy/.env và khởi động hạ tầng') }}</b
              ><span
                ><code>copy deploy\\.env.example deploy\\.env</code>, đặt mật khẩu thật, thêm
                MINIO_IMAGE và các secret (xem README), rồi
                <code>docker compose -f deploy/docker-compose.yml up -d</code>. Sau khi Keycloak
                healthy, chạy <code>node deploy/keycloak/bootstrap-service-clients.mjs</code></span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Chạy backend') }}</b
              ><span
                ><code>cd backend</code>, đặt DB_PASSWORD, REDIS_PASSWORD và
                KAFKA_BOOTSTRAP_SERVERS=localhost:29092 cùng biến riêng của service (bảng trong
                README). Đóng gói bằng
                <code>.\\mvnw.cmd -pl master-service -am package -DskipTests</code>{{ i18n.t(', rồi chạy') }}
                <code>java -jar master-service\\target\\master-service-0.1.0-SNAPSHOT.jar</code>.
                Chạy master trước. Không dùng spring-boot:run từ thư mục gốc, Maven sẽ báo lỗi không
                tìm thấy main class</span
              >
            </li>
            <li>
              <b i18n>{{ i18n.t('Chạy giao diện') }}</b
              ><span
                ><code>cd frontend</code>, <code>npm ci</code>,
                <code>npx ng serve fe-noibo --port 4200</code>. Đăng nhập chỉ hợp lệ qua
                https://noibo.localhost (cần Nginx và TLS), không qua localhost:4200</span
              >
            </li>
          </ol>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n
              >broker tắt tự tạo topic. Service kafka-init trong compose tạo các topic nghiệp vụ.
              Thiếu topic thì xem sổ tay vận hành, mục 1.1.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('8. Kiểm thử và CI') }}</h2>
          <div class="table-wrap">
            <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th>{{ i18n.t('Phạm vi') }}</th>
                  <th>{{ i18n.t('Lệnh') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ i18n.t('Backend (cần Docker)') }}</td>
                  <td><code>sh ./mvnw -B -ntp verify</code></td>
                </tr>
                <tr>
                  <td>Frontend unit</td>
                  <td><code>npx vitest run</code></td>
                </tr>
                <tr>
                  <td>Frontend e2e</td>
                  <td><code>npx playwright test</code></td>
                </tr>
                <tr>
                  <td>{{ i18n.t('Build giao diện') }}</td>
                  <td><code>npx ng build fe-noibo</code></td>
                </tr>
              </tbody>
            </nz-table>
          </div>
          <ul>
            <li i18n>
              <code>ci.yml</code>: build và test backend, lint, test, build frontend, kiểm tra cấu
              hình deploy.
            </li>
            <li i18n>
              <code>security.yml</code>{{ i18n.t(': OWASP Dependency-Check cho backend, chặn lỗi từ CVSS 7.') }}
            </li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('9. Tài liệu liên quan') }}</h2>
          <ul>
            <li>
              <code>docs/architecture.md</code>,
              <span i18n>{{ i18n.t('kiến trúc, sự kiện Kafka, luồng dữ liệu') }}</span>
            </li>
            <li><code>docs/dev-setup.md</code>, <span i18n>{{ i18n.t('cài đặt môi trường Windows') }}</span></li>
            <li>
              <code>docs/runbook.md</code>,
              <span i18n>{{ i18n.t('sổ tay vận hành (topic *.dlt, tái lập chỉ mục, sao lưu)') }}</span>
            </li>
            <li><code>deploy/README.md</code>, <span i18n>{{ i18n.t('hạ tầng và triển khai') }}</span></li>
            <li>
              <code>specs/001-xnk-trade-management/</code>,
              <span i18n>{{ i18n.t('đặc tả, kế hoạch, hợp đồng, nhiệm vụ') }}</span>
            </li>
          </ul>
          <p class="source" i18n>{{ i18n.t('Nguồn: README.md và docs/ui-overview.html ở thư mục gốc repo.') }}</p>
        </section>
      }

      @if (tab() === 'run') {
        <section class="block">
          <h2 i18n>{{ i18n.t('1. Chuẩn bị một lần') }}</h2>
          <p class="lead" i18n>
            {{ i18n.t('Chạy các lệnh trong Command Prompt (cmd). Đổi đường dẫn repo cho khớp máy của bạn.') }}
          </p>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI
copy deploy\\.env.example deploy\\.env</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n
              >mở deploy\\.env, thay mọi CHANGE_ME_* bằng giá trị thật và điền MINIO_IMAGE (repo
              chưa có tag MinIO đã xác minh). Không commit file này. Giá trị không được chứa các ký
              tự &amp;, ^ hoặc % vì lệnh set trong cmd sẽ lỗi.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('2. Khởi động hạ tầng Docker') }}</h2>
          <pre class="code">
docker compose -f deploy\\docker-compose.yml up -d
docker compose -f deploy\\docker-compose.yml ps</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n
              >đợi các container healthy. Keycloak mất khoảng một phút, ClamAV lâu hơn vì tải cơ sở
              dữ liệu chữ ký.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('3. Đồng bộ client Keycloak (một lần, khi Keycloak healthy)') }}</h2>
          <pre class="code">
for /f "usebackq eol=# tokens=1,* delims==" %a in ("deploy\\.env") do set "%a=%b"
node deploy\\keycloak\\bootstrap-service-clients.mjs</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n
              >dòng for nạp biến từ deploy\\.env vào cửa sổ hiện tại. Mỗi cửa sổ cmd mới phải chạy
              lại dòng này. Chạy bootstrap nhiều lần không gây hại.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('4. Chạy backend (mỗi service một cửa sổ cmd)') }}</h2>
          <p class="lead" i18n>
            Chạy master-service trước. Mỗi khối dưới đây là một cửa sổ cmd riêng, tự nạp biến từ
            deploy\\.env rồi đặt DB_PASSWORD và KAFKA_BOOTSTRAP_SERVERS. Kafka phải là
            localhost:29092, không phải 9092 mặc định.
          </p>
          <h3 i18n>{{ i18n.t('master-service (cổng 8081)') }}</h3>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\backend
for /f "usebackq eol=# tokens=1,* delims==" %a in ("..\\deploy\\.env") do set "%a=%b"
set "DB_PASSWORD=%XNK_DB_PASSWORD_MASTER%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
mvnw.cmd -pl master-service -am package -DskipTests
java -jar master-service\\target\\master-service-0.1.0-SNAPSHOT.jar</pre>
          <h3 i18n>{{ i18n.t('trade-service (cổng 8082)') }}</h3>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\backend
for /f "usebackq eol=# tokens=1,* delims==" %a in ("..\\deploy\\.env") do set "%a=%b"
set "DB_PASSWORD=%XNK_DB_PASSWORD_TRADE%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
mvnw.cmd -pl trade-service -am package -DskipTests
java -jar trade-service\\target\\trade-service-0.1.0-SNAPSHOT.jar</pre>
          <h3 i18n>{{ i18n.t('logistics-service (cổng 8083)') }}</h3>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\backend
for /f "usebackq eol=# tokens=1,* delims==" %a in ("..\\deploy\\.env") do set "%a=%b"
set "DB_PASSWORD=%XNK_DB_PASSWORD_LOGISTICS%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
set "MINIO_ACCESS_KEY=%MINIO_ROOT_USER%"
set "MINIO_SECRET_KEY=%MINIO_ROOT_PASSWORD%"
mvnw.cmd -pl logistics-service -am package -DskipTests
java -jar logistics-service\\target\\logistics-service-0.1.0-SNAPSHOT.jar</pre>
          <h3 i18n>{{ i18n.t('finance-service (cổng 8084)') }}</h3>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\backend
for /f "usebackq eol=# tokens=1,* delims==" %a in ("..\\deploy\\.env") do set "%a=%b"
set "DB_PASSWORD=%XNK_DB_PASSWORD_FINANCE%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
mvnw.cmd -pl finance-service -am package -DskipTests
java -jar finance-service\\target\\finance-service-0.1.0-SNAPSHOT.jar</pre>
          <h3 i18n>{{ i18n.t('platform-service (cổng 8085)') }}</h3>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\backend
for /f "usebackq eol=# tokens=1,* delims==" %a in ("..\\deploy\\.env") do set "%a=%b"
set "DB_PASSWORD=%XNK_DB_PASSWORD_PLATFORM%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
set "MINIO_ACCESS_KEY=%MINIO_ROOT_USER%"
set "MINIO_SECRET_KEY=%MINIO_ROOT_PASSWORD%"
mvnw.cmd -pl platform-service -am package -DskipTests
java -jar platform-service\\target\\platform-service-0.1.0-SNAPSHOT.jar</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Dữ liệu mẫu:') }}</strong>
            <span i18n
              >chỉ khi cần, chạy master-service với profile seed (SEED_USER_PASSWORD đã có trong
              .env):</span
            >
          </p>
          <pre class="code">
java -jar master-service\\target\\master-service-0.1.0-SNAPSHOT.jar --spring.profiles.active=seed</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Kiểm tra:') }}</strong>
            <span i18n
              >{{ i18n.t('mỗi service trả về status UP tại /actuator/health, đổi cổng theo service.') }}</span
            >
          </p>
          <pre class="code">curl http://localhost:8081/actuator/health</pre>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('5. Chạy giao diện') }}</h2>
          <pre class="code">
cd /d D:\\AI-AGENT\\Claude-AI\\Claude-AI\\frontend
npm ci
npx ng serve fe-noibo --port 4200</pre>
          <p class="note">
            <strong i18n>{{ i18n.t('Lưu ý:') }}</strong>
            <span i18n
              >cổng đối tác: npx ng serve fe-doitac --port 4201. Đăng nhập ở localhost:4200 bị
              Keycloak từ chối, vì realm chỉ cho redirect về https://noibo.localhost. Cần Nginx có
              TLS và tệp hosts, và Nginx hiện chưa có trong compose.</span
            >
          </p>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('6. Dừng hệ thống') }}</h2>
          <ul>
            <li i18n>{{ i18n.t('Dừng một service: nhấn Ctrl+C trong cửa sổ cmd của service đó.') }}</li>
            <li i18n>
              {{ i18n.t('Dừng hạ tầng, giữ dữ liệu:') }}
              <code>docker compose -f deploy\\docker-compose.yml down</code>{{ i18n.t('. Thêm') }} <code>-v</code>
              {{ i18n.t('sẽ xóa cả dữ liệu.') }}
            </li>
          </ul>
        </section>

        <section class="block">
          <h2 i18n>{{ i18n.t('7. Lỗi thường gặp') }}</h2>
          <ul>
            <li i18n>
              {{ i18n.t('Service không kết nối được Kafka: kiểm tra KAFKA_BOOTSTRAP_SERVERS là localhost:29092.') }}
            </li>
            <li i18n>
              Thiếu biến hoặc sai mật khẩu DB: cửa sổ đó chưa chạy dòng for nạp biến, hoặc
              DB_PASSWORD sai.
            </li>
            <li i18n>
              {{ i18n.t('Redis từ chối kết nối: thiếu REDIS_PASSWORD. Dòng for nạp biến đã đưa giá trị này vào.') }}
            </li>
            <li i18n>
              {{ i18n.t('Màn hình báo lỗi tải, quyền không hiện: Keycloak chưa được bootstrap (mục 3).') }}
            </li>
            <li i18n>
              Lệnh spring-boot:run từ thư mục gốc backend không chạy được, dùng package rồi java
              -jar như trên.
            </li>
          </ul>
        </section>
      }
    </div>
  `,
})
export class SystemDocsPageComponent {
  protected readonly i18n = inject(XnkI18n);
  protected readonly docText = {
    t0: '/api/<service> · :8081 đến :8085 · WebSocket /api/platform/v1/ws',
    t1: 'Chuyển /api/<service> sang localhost:8081 đến 8085',
    t2: '/api/<service>/... giữ nguyên đường dẫn',
    t3: 'TLS, limit_req, định tuyến /api/<service>',
  };
  readonly tab = signal<DocTab>('ui');
  readonly flowNodes = FLOW_NODES;
  readonly labelY = (n: FlowNode, line: number): number =>
    n.pos === 'above' ? LABEL_ABOVE[line] : LABEL_BELOW[line];
  readonly flowPaths = FLOW_EDGES.map((e) => ({
    d: flowPath(flowNodeById(e.from), flowNodeById(e.to)),
  }));
}
