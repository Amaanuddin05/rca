import { z } from 'zod';
import { AiToolError, defineTool, toToolParam, toolResultText } from './ai-tool';

const context = { rcaId: 'rca-1', workOrderId: 'wo-1', assetClassId: 'class-1' };
const run = jest.fn().mockResolvedValue({ data: { ok: true }, sources: [] });
const tool = defineTool({
  name: 'get_example',
  description: 'Example tool',
  input: z.strictObject({ number: z.string().describe('Record number'), limit: z.number().int() }),
  run,
});

describe('defineTool', () => {
  beforeEach(() => run.mockClear());

  it('runs with validated input', async () => {
    await expect(tool.execute({ number: 'WO-1', limit: 3 }, context)).resolves.toEqual({
      data: { ok: true },
      sources: [],
    });
    expect(run).toHaveBeenCalledWith({ number: 'WO-1', limit: 3 }, context);
  });

  it('rejects invalid input with an error Claude can read', async () => {
    await expect(tool.execute({ number: 7 }, context)).rejects.toBeInstanceOf(AiToolError);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('toToolParam', () => {
  it('builds an MCP-style JSON Schema without the $schema key', () => {
    const param = toToolParam(tool);
    expect(param.name).toBe('get_example');
    expect(param.input_schema).toMatchObject({
      type: 'object',
      properties: {
        number: { type: 'string', description: 'Record number' },
        limit: { type: 'integer' },
      },
      required: ['number', 'limit'],
      additionalProperties: false,
    });
    expect(param.input_schema).not.toHaveProperty('$schema');
  });
});

describe('toolResultText', () => {
  it('keeps text and serialises objects', () => {
    expect(toolResultText('plain')).toBe('plain');
    expect(toolResultText({ a: 1 })).toBe('{"a":1}');
  });
});
