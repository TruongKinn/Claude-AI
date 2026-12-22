export const NODE_WIDTH = 184;
export const NODE_HEIGHT = 72;
const GAP_X = 40;
const GAP_Y = 16;
const PADDING = 8;

export interface LayoutInput {
  id: string;
  after: readonly string[];
}

export interface PlacedNode {
  id: string;
  column: number;
  x: number;
  y: number;
}

export interface PlacedEdge {
  from: string;
  to: string;
  path: string;
}

export interface WorkflowLayout {
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  width: number;
  height: number;
}

/** Cột = độ sâu dài nhất từ gốc; các bước cùng cột xếp dọc theo thứ tự khai báo. */
export function layoutWorkflow(input: readonly LayoutInput[]): WorkflowLayout {
  const byId = new Map(input.map((n) => [n.id, n]));
  const columns = new Map<string, number>();
  const columnOf = (id: string, visiting: Set<string>): number => {
    const known = columns.get(id);
    if (known !== undefined) return known;
    visiting.add(id);
    let column = 0;
    for (const previous of byId.get(id)?.after ?? []) {
      // Bỏ qua phụ thuộc lạ hoặc vòng: định nghĩa đã công bố không có, nhưng vẽ không được treo.
      if (byId.has(previous) && !visiting.has(previous)) {
        column = Math.max(column, columnOf(previous, visiting) + 1);
      }
    }
    visiting.delete(id);
    columns.set(id, column);
    return column;
  };

  const rows = new Map<number, number>();
  const nodes = input.map((n) => {
    const column = columnOf(n.id, new Set());
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return {
      id: n.id,
      column,
      x: PADDING + column * (NODE_WIDTH + GAP_X),
      y: PADDING + row * (NODE_HEIGHT + GAP_Y),
    };
  });

  const placed = new Map(nodes.map((n) => [n.id, n]));
  const edges: PlacedEdge[] = [];
  for (const n of input) {
    for (const previous of n.after) {
      const from = placed.get(previous);
      const to = placed.get(n.id);
      if (!from || !to) continue;
      const x1 = from.x + NODE_WIDTH;
      const y1 = from.y + NODE_HEIGHT / 2;
      const y2 = to.y + NODE_HEIGHT / 2;
      const mid = to.x - GAP_X / 2;
      edges.push({ from: previous, to: n.id, path: `M${x1},${y1} H${mid} V${y2} H${to.x}` });
    }
  }

  return {
    nodes,
    edges,
    width: nodes.reduce((w, n) => Math.max(w, n.x + NODE_WIDTH + PADDING), 0),
    height: nodes.reduce((h, n) => Math.max(h, n.y + NODE_HEIGHT + PADDING), 0),
  };
}
