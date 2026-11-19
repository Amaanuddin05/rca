import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PrimeTemplate, TreeNode } from 'primeng/api';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { OrganizationChart } from 'primeng/organizationchart';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Observable, concat, last } from 'rxjs';
import {
  AiAssistantService,
  FaultTreeEventSuggestionDto,
  FaultTreeEventsSuggestionDto,
  FaultTreeGate,
  FaultTreeNodeDto,
  FaultTreeNodeType,
  RcaAnalysisService,
  RcaDetailDto,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { FAULT_TREE_NODE_TYPE } from '../../../shared/labels';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

interface NodeForm {
  id: string | null;
  parentId: string | null;
  type: FaultTreeNodeType;
  gate: FaultTreeGate | null;
  label: string;
  evidence: string;
  isRootCause: boolean;
}

type SelectableEvents = Omit<FaultTreeEventsSuggestionDto, 'events'> & {
  events: (FaultTreeEventSuggestionDto & { selected: boolean })[];
};

/** Fault Tree Analysis (IEC 61025): top event broken down through AND/OR gates. */
@Component({
  selector: 'app-fault-tree-section',
  imports: [
    FieldHelp,
    FormsModule,
    PrimeTemplate,
    OrganizationChart,
    Button,
    Checkbox,
    Dialog,
    InputText,
    Message,
    SelectButton,
    Tag,
    Textarea,
    AiButton,
    AiSuggestionCard,
  ],
  templateUrl: './fault-tree-section.html',
})
export class FaultTreeSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly analysisApi = inject(RcaAnalysisService);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly typeLabels = FAULT_TREE_NODE_TYPE;
  protected readonly gateOptions = [
    { label: 'OR – any one event is enough', value: FaultTreeGate.Or },
    { label: 'AND – all events together', value: FaultTreeGate.And },
  ];
  protected readonly childTypeOptions = [
    { label: 'Intermediate', value: FaultTreeNodeType.Intermediate },
    { label: 'Basic', value: FaultTreeNodeType.Basic },
  ];

  protected readonly tree = computed<TreeNode<FaultTreeNodeDto>[]>(() =>
    buildTree(this.store.rca()?.faultTreeNodes ?? []),
  );
  protected readonly hasTopEvent = computed(() =>
    (this.store.rca()?.faultTreeNodes ?? []).some((node) => node.parentId === null),
  );

  protected readonly form = signal<NodeForm | null>(null);
  protected readonly askingFor = signal<string | null>(null);
  protected readonly suggestion = signal<AiDraft<SelectableEvents> | null>(null);

  protected eventOf(treeNode: TreeNode<FaultTreeNodeDto>): FaultTreeNodeDto {
    return treeNode.data as FaultTreeNodeDto;
  }

  protected openTopEvent(): void {
    this.form.set({
      id: null,
      parentId: null,
      type: FaultTreeNodeType.TopEvent,
      gate: FaultTreeGate.Or,
      label: this.store.rca()?.title ?? '',
      evidence: '',
      isRootCause: false,
    });
  }

  protected openChild(parent: FaultTreeNodeDto): void {
    this.form.set({
      id: null,
      parentId: parent.id,
      type: FaultTreeNodeType.Basic,
      gate: null,
      label: '',
      evidence: '',
      isRootCause: false,
    });
  }

  protected openEdit(node: FaultTreeNodeDto): void {
    this.form.set({ ...node, evidence: node.evidence ?? '' });
  }

  protected saveForm(form: NodeForm): void {
    const gate = form.type === FaultTreeNodeType.Basic ? null : (form.gate ?? FaultTreeGate.Or);
    const body = {
      type: form.type,
      gate,
      label: form.label.trim(),
      evidence: form.evidence.trim() || null,
      isRootCause: form.isRootCause,
    };
    const id = this.store.requireId();
    const request: Observable<RcaDetailDto> = form.id
      ? this.analysisApi.updateFaultTreeNode({ id, nodeId: form.id, updateFaultTreeNodeDto: body })
      : this.analysisApi.addFaultTreeNode({
          id,
          createFaultTreeNodeDto: { ...body, parentId: form.parentId },
        });
    this.store
      .save(request, form.id ? 'Event updated' : 'Event added')
      .subscribe(() => this.form.set(null));
  }

  protected remove(node: FaultTreeNodeDto): void {
    this.store
      .save(
        this.analysisApi.deleteFaultTreeNode({ id: this.store.requireId(), nodeId: node.id }),
        'Event and its sub-events removed',
      )
      .subscribe();
  }

  protected askAi(node: FaultTreeNodeDto): void {
    this.askingFor.set(node.id);
    this.aiApi
      .suggestFaultTreeEvents({
        id: this.store.requireId(),
        faultTreeEventsRequestDto: { parentNodeId: node.id },
      })
      .subscribe({
        next: ({ interactionId, suggestion }) => {
          this.suggestion.set(
            createAiDraft(interactionId, {
              ...suggestion,
              events: suggestion.events.map((event) => ({ ...event, selected: true })),
            }),
          );
          this.askingFor.set(null);
        },
        error: () => this.askingFor.set(null),
      });
  }

  /** Number of events already directly below an event. */
  protected childCount(nodeId: string): number {
    return (this.store.rca()?.faultTreeNodes ?? []).filter((node) => node.parentId === nodeId)
      .length;
  }

  protected currentGate(nodeId: string): FaultTreeGate | null {
    return this.store.rca()?.faultTreeNodes.find((node) => node.id === nodeId)?.gate ?? null;
  }

  protected parentLabel(parentId: string): string {
    return this.store.rca()?.faultTreeNodes.find((node) => node.id === parentId)?.label ?? '';
  }

  /** Applies the gate to the parent event, then adds the selected child events. */
  protected accept(draft: AiDraft<SelectableEvents>): void {
    const id = this.store.requireId();
    const { parentNodeId, gate, events } = draft.edit;
    // An event that already has events below it keeps its gate: changing it would
    // silently change the meaning of the existing branch.
    const keepGate = this.childCount(parentNodeId) > 0;
    const requests: Observable<RcaDetailDto>[] = [
      ...(keepGate
        ? []
        : [
            this.analysisApi.updateFaultTreeNode({
              id,
              nodeId: parentNodeId,
              updateFaultTreeNodeDto: { gate },
            }),
          ]),
      ...events
        .filter((event) => event.selected && event.label.trim())
        .map((event) =>
          this.analysisApi.addFaultTreeNode({
            id,
            createFaultTreeNodeDto: {
              parentId: parentNodeId,
              type: event.type,
              gate: event.type === FaultTreeNodeType.Basic ? null : FaultTreeGate.Or,
              label: event.label.trim(),
              evidence: `To check: ${event.evidenceToCheck}`,
            },
          }),
        ),
    ];
    this.store.save(concat(...requests).pipe(last()), 'Fault tree updated').subscribe();
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
  }

  protected discard(draft: AiDraft<SelectableEvents>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}

function buildTree(nodes: FaultTreeNodeDto[]): TreeNode<FaultTreeNodeDto>[] {
  const toTreeNode = (node: FaultTreeNodeDto): TreeNode<FaultTreeNodeDto> => ({
    key: node.id,
    data: node,
    expanded: true,
    children: nodes.filter((child) => child.parentId === node.id).map(toTreeNode),
  });
  return nodes.filter((node) => node.parentId === null).map(toTreeNode);
}
