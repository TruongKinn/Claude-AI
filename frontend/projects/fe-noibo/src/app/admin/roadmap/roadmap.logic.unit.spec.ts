import { describe, expect, it } from 'vitest';
import { RoadmapItem, currentPhaseNo, groupPhases, needsAttention } from './roadmap.logic';

const item = (code: string, patch: Partial<RoadmapItem> = {}): RoadmapItem => ({
  code,
  phaseNo: 1,
  phaseName: 'P1',
  batchNo: 1,
  batchName: 'B1',
  title: code,
  status: 'TODO',
  agent: null,
  note: null,
  updatedAt: '2026-01-01T00:00:00Z',
  ...patch,
});

describe('roadmap logic', () => {
  it('gom theo giai đoạn và đợt, đếm việc xong', () => {
    const phases = groupPhases([
      item('c', { phaseNo: 2 }),
      item('b', { batchNo: 2 }),
      item('a', { status: 'DONE' }),
    ]);
    expect(phases.map((p) => [p.no, p.done, p.total])).toEqual([
      [1, 1, 2],
      [2, 0, 1],
    ]);
    expect(phases[0].batches.map((b) => b.no)).toEqual([1, 2]);
  });

  it('chọn giai đoạn còn việc dở', () => {
    const phases = groupPhases([item('a', { status: 'DONE' }), item('b', { phaseNo: 2 })]);
    expect(currentPhaseNo(phases)).toBe(2);
    expect(currentPhaseNo([])).toBeNull();
  });

  it('việc chờ duyệt đứng trước việc bị chặn', () => {
    const list = needsAttention([
      item('a', { status: 'BLOCKED' }),
      item('b', { status: 'REVIEW' }),
      item('c'),
    ]);
    expect(list.map((i) => i.code)).toEqual(['b', 'a']);
  });
});
