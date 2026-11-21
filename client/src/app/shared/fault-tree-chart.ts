import { Component, computed, input } from '@angular/core';
import { PrimeTemplate, TreeNode } from 'primeng/api';
import { OrganizationChart } from 'primeng/organizationchart';
import { Tag } from 'primeng/tag';
import { FaultTreeNodeDto } from '../core/api';
import { FAULT_TREE_NODE_TYPE } from './labels';

/** Turns the flat list of fault tree events into the nested tree PrimeNG charts expect. */
export function buildFaultTree(nodes: FaultTreeNodeDto[]): TreeNode<FaultTreeNodeDto>[] {
  const toTreeNode = (node: FaultTreeNodeDto): TreeNode<FaultTreeNodeDto> => ({
    key: node.id,
    data: node,
    expanded: true,
    children: nodes.filter((child) => child.parentId === node.id).map(toTreeNode),
  });
  return nodes.filter((node) => node.parentId === null).map(toTreeNode);
}

/** Read-only fault tree, drawn top-down with its gates, as in the workspace. */
@Component({
  selector: 'app-fault-tree-chart',
  imports: [OrganizationChart, PrimeTemplate, Tag],
  template: `
    @if (tree().length > 0) {
      <div class="overflow-x-auto">
        <p-organizationchart [value]="tree()">
          <ng-template let-treeNode pTemplate="default">
            @let node = eventOf(treeNode);
            <div class="flex max-w-56 flex-col items-center gap-2 text-center">
              <div class="flex flex-wrap justify-center gap-1">
                <p-tag
                  [value]="typeLabels[node.type]"
                  [severity]="node.type === 'BASIC' ? 'secondary' : 'info'"
                />
                @if (node.gate) {
                  <p-tag [value]="node.gate" severity="warn" icon="pi pi-share-alt" />
                }
                @if (node.isRootCause) {
                  <p-tag value="Root cause" severity="success" icon="pi pi-flag" />
                }
              </div>
              <div class="font-medium">{{ node.label }}</div>
              @if (node.evidence) {
                <small class="text-muted-color">{{ node.evidence }}</small>
              }
            </div>
          </ng-template>
        </p-organizationchart>
      </div>
      <p class="m-0 mt-2 text-sm text-muted-color">
        OR: any one event below is enough. AND: all events below must happen together.
      </p>
    } @else {
      <p class="m-0 text-muted-color">No fault tree recorded.</p>
    }
  `,
})
export class FaultTreeChart {
  readonly nodes = input.required<FaultTreeNodeDto[]>();

  protected readonly typeLabels = FAULT_TREE_NODE_TYPE;
  protected readonly tree = computed(() => buildFaultTree(this.nodes()));

  protected eventOf(treeNode: TreeNode<FaultTreeNodeDto>): FaultTreeNodeDto {
    return treeNode.data as FaultTreeNodeDto;
  }
}
