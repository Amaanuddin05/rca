import { FaultTreeNodeDto } from '../core/api';

export interface FaultTreeLine {
  depth: number;
  node: FaultTreeNodeDto;
}

/** Flattens the fault tree depth-first for read-only display. */
export function formatFaultTree(nodes: FaultTreeNodeDto[]): FaultTreeLine[] {
  const lines: FaultTreeLine[] = [];
  const walk = (parentId: string | null, depth: number): void => {
    for (const node of nodes.filter((candidate) => candidate.parentId === parentId)) {
      lines.push({ depth, node });
      walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines;
}
