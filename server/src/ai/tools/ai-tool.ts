import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

export const AI_SOURCE_KINDS = ['WORK_ORDER', 'RCA'] as const;
export type AiSourceKind = (typeof AI_SOURCE_KINDS)[number];

/** A record from the maintenance history that a tool returned to Claude. */
export interface AiSource {
  kind: AiSourceKind;
  id: string;
  /** WO-1042 or RCA-0001 */
  number: string;
  title: string;
  /** Asset of the work order; its page lists the full history */
  assetId: string;
}

/** The RCA the AI is working on. Tools never return it, its facts are already in the prompt. */
export interface AiToolContext {
  rcaId: string;
  workOrderId: string;
  assetClassId: string;
}

export interface AiToolResult {
  /** Sent to Claude as the tool result: text as is, anything else as JSON */
  data: unknown;
  /** Every history record contained in data */
  sources: AiSource[];
}

/**
 * Raised by a tool for a problem Claude can fix itself, such as an unknown
 * number. The message goes back to Claude as an error result.
 */
export class AiToolError extends Error {}

/**
 * A read-only tool Claude can call. The shape (name, description, JSON Schema
 * input) is the one MCP uses, so the same tools can later be registered on the
 * app's MCP server unchanged.
 */
export interface AiTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodObject;
  /** Validates the raw input from Claude, then runs the tool */
  execute(input: unknown, context: AiToolContext): Promise<AiToolResult>;
}

export interface AiToolSpec<S extends z.ZodObject> {
  name: string;
  description: string;
  input: S;
  run(input: z.infer<S>, context: AiToolContext): Promise<AiToolResult>;
}

export function defineTool<S extends z.ZodObject>(spec: AiToolSpec<S>): AiTool {
  return {
    name: spec.name,
    description: spec.description,
    inputSchema: spec.input,
    execute(input, context) {
      const parsed = spec.input.safeParse(input);
      if (!parsed.success) {
        return Promise.reject(new AiToolError(`Invalid input: ${z.prettifyError(parsed.error)}`));
      }
      return spec.run(parsed.data, context);
    },
  };
}

/** The tool as the Messages API expects it. */
export function toToolParam(tool: AiTool): Anthropic.Tool {
  // JSON Schema of the input; the $schema dialect key is not part of a tool definition.
  const schema = z.toJSONSchema(tool.inputSchema);
  delete schema.$schema;
  return {
    name: tool.name,
    description: tool.description,
    input_schema: { ...schema, type: 'object' },
  };
}

/** Tool result content: text is sent unchanged, anything else as JSON. */
export function toolResultText(data: unknown): string {
  return typeof data === 'string' ? data : JSON.stringify(data);
}
