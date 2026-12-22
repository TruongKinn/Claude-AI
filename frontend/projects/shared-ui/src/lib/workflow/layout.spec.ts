import { describe, expect, it } from 'vitest';
import { NODE_HEIGHT, NODE_WIDTH, layoutWorkflow } from './layout';

const nodes = [
  { id: 'a', after: [] },
  { id: 'booking', after: ['a'] },
  { id: 'docs', after: ['a'] },
  { id: 'review', after: ['docs'] },
  { id: 'customs', after: ['booking', 'review'] },
];

describe('layoutWorkflow', () => {
  const layout = layoutWorkflow(nodes);
  const at = (id: string) => layout.nodes.find((n) => n.id === id)!;

  it('places each node one column after its deepest predecessor', () => {
    expect(['a', 'booking', 'docs', 'review', 'customs'].map((id) => at(id).column)).toEqual([0, 1, 1, 2, 3]);
  });

  it('stacks parallel nodes of a column on different rows', () => {
    expect(at('booking').y).not.toBe(at('docs').y);
    expect(at('booking').x).toBe(at('docs').x);
  });

  it('never overlaps two boxes and keeps them inside the canvas', () => {
    for (const p of layout.nodes) {
      expect(p.x + NODE_WIDTH).toBeLessThanOrEqual(layout.width);
      expect(p.y + NODE_HEIGHT).toBeLessThanOrEqual(layout.height);
      for (const q of layout.nodes) {
        if (p !== q) {
          expect(Math.abs(p.x - q.x) >= NODE_WIDTH || Math.abs(p.y - q.y) >= NODE_HEIGHT).toBe(true);
        }
      }
    }
  });

  it('draws one edge per dependency', () => {
    expect(layout.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ['a>booking', 'a>docs', 'booking>customs', 'docs>review', 'review>customs'].sort(),
    );
  });

  it('survives a dependency on an unknown node and an empty list', () => {
    expect(layoutWorkflow([{ id: 'x', after: ['ghost'] }]).edges).toEqual([]);
    expect(layoutWorkflow([]).nodes).toEqual([]);
  });
});
