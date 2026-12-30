/** Logic thuần của màn hình Tiến độ dự án (không phụ thuộc Angular). */

export type RoadmapStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'BLOCKED' | 'DONE';

export interface RoadmapItem {
  code: string;
  phaseNo: number;
  phaseName: string;
  batchNo: number;
  batchName: string;
  title: string;
  status: RoadmapStatus;
  agent: string | null;
  note: string | null;
  updatedAt: string;
  services: string[];
  criteria: string | null;
  files: string | null;
}

export const STATUS_LABELS: Readonly<Record<RoadmapStatus, string>> = {
  TODO: 'Chưa làm',
  IN_PROGRESS: 'Đang làm',
  REVIEW: 'Chờ duyệt',
  BLOCKED: 'Bị chặn',
  DONE: 'Xong',
};

export const STATUSES = Object.keys(STATUS_LABELS) as RoadmapStatus[];

export interface Batch {
  no: number;
  name: string;
  items: RoadmapItem[];
}

export interface Phase {
  no: number;
  name: string;
  done: number;
  total: number;
  batches: Batch[];
}

/** Gom việc theo giai đoạn rồi theo đợt, sắp theo số thứ tự. Giữ thứ tự việc như backend trả về. */
export function groupPhases(items: readonly RoadmapItem[]): Phase[] {
  const phases = new Map<number, Phase>();
  for (const item of items) {
    let phase = phases.get(item.phaseNo);
    if (!phase) {
      phase = { no: item.phaseNo, name: item.phaseName, done: 0, total: 0, batches: [] };
      phases.set(item.phaseNo, phase);
    }
    let batch = phase.batches.find((b) => b.no === item.batchNo);
    if (!batch) {
      batch = { no: item.batchNo, name: item.batchName, items: [] };
      phase.batches.push(batch);
    }
    batch.items.push(item);
    phase.total++;
    if (item.status === 'DONE') phase.done++;
  }
  const result = [...phases.values()].sort((a, b) => a.no - b.no);
  for (const phase of result) phase.batches.sort((a, b) => a.no - b.no);
  return result;
}

/** Giai đoạn đang làm: giai đoạn đầu tiên còn việc chưa xong; xong hết thì lấy giai đoạn cuối. */
export function currentPhaseNo(phases: readonly Phase[]): number | null {
  return (phases.find((p) => p.done < p.total) ?? phases.at(-1))?.no ?? null;
}

/** Việc cần người quản lý xử lý: chờ duyệt trước, rồi bị chặn. */
export function needsAttention(items: readonly RoadmapItem[]): RoadmapItem[] {
  return [
    ...items.filter((i) => i.status === 'REVIEW'),
    ...items.filter((i) => i.status === 'BLOCKED'),
  ];
}

export const SERVICES = [
  'master',
  'trade',
  'logistics',
  'finance',
  'platform',
  'frontend',
] as const;

export interface ServiceSummary {
  name: string;
  done: number;
  total: number;
  /** Việc đang làm, chờ duyệt hoặc bị chặn. */
  active: RoadmapItem[];
}

export function serviceSummaries(items: readonly RoadmapItem[]): ServiceSummary[] {
  return SERVICES.map((name) => {
    const own = items.filter((i) => i.services.includes(name));
    return {
      name,
      total: own.length,
      done: own.filter((i) => i.status === 'DONE').length,
      active: own.filter((i) => i.status !== 'TODO' && i.status !== 'DONE'),
    };
  });
}

export function matches(
  item: RoadmapItem,
  status: RoadmapStatus | null,
  service: string | null,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  return (
    (!status || item.status === status) &&
    (!service || item.services.includes(service)) &&
    (!q || `${item.code} ${item.title}`.toLowerCase().includes(q))
  );
}

/** Prompt giao cả đợt cho agent. */
export function batchPrompt(batch: Batch): string {
  const open = batch.items.filter((i) => i.status !== 'DONE').map((i) => i.code);
  return [
    `Làm "${batch.name}" trong docs/roadmap.json, theo mục Roadmap của CLAUDE.md.`,
    `Việc chưa xong: ${open.join(', ') || 'không còn'}.`,
    'Viết test trước, chạy build và test, rồi nộp duyệt kèm bằng chứng và dừng lại.',
  ].join('\n');
}
