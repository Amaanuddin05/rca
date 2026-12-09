import Anthropic from '@anthropic-ai/sdk';
import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { AiFeature, AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiService, redactSecrets } from './ai.service';
import { PromptDefinition } from './prompts/prompt-definition';

const prompt: PromptDefinition = {
  feature: AiFeature.MANAGER_SUMMARY,
  version: 'test@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 1000,
  instructions: 'Summarise.',
};
const schema = z.object({ headline: z.string(), summary: z.string() });

function message(overrides: Record<string, unknown>) {
  return {
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    usage: {
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 2000,
      cache_creation_input_tokens: 0,
    },
    content: [answer({ headline: 'AHU-03 tripped', summary: 'Belt check missing.' })],
    ...overrides,
  };
}

function answer(value: unknown) {
  return { type: 'text', text: JSON.stringify(value) };
}

describe('AiService', () => {
  const create = jest.fn().mockResolvedValue({ id: 'interaction-1' });
  const prisma = { aiInteraction: { create } } as unknown as PrismaService;
  const knowledge = {
    getSystemText: jest.fn().mockResolvedValue('knowledge'),
  } as unknown as AiKnowledgeService;
  const config = {
    getOrThrow: (key: string) =>
      key === 'AI_MODEL_DEFAULT' ? 'claude-sonnet-5-5' : 'claude-opus-5-5',
  } as unknown as ConfigService;
  const send = jest.fn();
  const client = { messages: { create: send } } as unknown as Anthropic;
  const service = new AiService(client, config, prisma, knowledge);
  const run = () => service.run({ prompt, schema, userMessage: 'context', rcaId: 'rca-1' });
  const sentRequest = () =>
    (send.mock.calls as [Anthropic.MessageCreateParamsNonStreaming][])[0][0];
  const loggedData = () => (create.mock.calls as [{ data: Record<string, unknown> }][])[0][0].data;

  beforeEach(() => {
    create.mockClear();
    send.mockReset();
  });

  it('sends a cached knowledge block and logs a pending interaction with usage', async () => {
    send.mockResolvedValue(message({}));

    const result = await run();

    expect(result).toEqual({
      interactionId: 'interaction-1',
      output: { headline: 'AHU-03 tripped', summary: 'Belt check missing.' },
    });
    const request = sentRequest();
    expect(request.model).toBe('claude-sonnet-5-5');
    expect((request.system as Anthropic.TextBlockParam[])[0]).toEqual({
      type: 'text',
      text: 'knowledge',
      cache_control: { type: 'ephemeral' },
    });
    expect(request.output_config?.effort).toBe('low');
    expect(loggedData()).toMatchObject({
      outcome: AiOutcome.PENDING,
      promptVersion: 'test@1+kb-1',
      cacheReadTokens: 2000,
    });
  });

  it('logs a refusal as failed and returns 422', async () => {
    send.mockResolvedValue(message({ stop_reason: 'refusal', content: [] }));

    await expect(run()).rejects.toMatchObject({ status: HttpStatus.UNPROCESSABLE_ENTITY });
    expect(loggedData()).toMatchObject({
      outcome: AiOutcome.FAILED,
      errorMessage: 'stop_reason refusal',
    });
  });

  it('rejects output that does not match the schema', async () => {
    send.mockResolvedValue(message({ content: [answer({ headline: 42 })] }));

    await expect(run()).rejects.toMatchObject({ status: HttpStatus.BAD_GATEWAY });
    expect(loggedData().outcome).toBe(AiOutcome.FAILED);
  });

  it('rejects an answer that is not JSON', async () => {
    send.mockResolvedValue(message({ content: [{ type: 'text', text: 'Sure, here it is' }] }));

    await expect(run()).rejects.toMatchObject({ status: HttpStatus.BAD_GATEWAY });
  });

  it('maps rate limits to 429 so the UI can ask the user to retry', async () => {
    send.mockRejectedValue(
      new Anthropic.RateLimitError(429, undefined, 'rate limited', new Headers()),
    );

    await expect(run()).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(loggedData().errorMessage).toBe('rate limited (429)');
  });

  it('returns 503 without calling Claude when no API key is set', async () => {
    const disabled = new AiService(null, config, prisma, knowledge);

    await expect(
      disabled.run({ prompt, schema, userMessage: 'context', rcaId: 'rca-1' }),
    ).rejects.toMatchObject({ status: HttpStatus.SERVICE_UNAVAILABLE });
    expect(create).not.toHaveBeenCalled();
  });

  it('never logs credentials echoed in an error message', async () => {
    send.mockRejectedValue(
      new TypeError(
        ['Headers.append: "Bearer sk-ant-secret-123', 'TAIL456" is an invalid value.'].join('\n'),
      ),
    );

    await expect(run()).rejects.toMatchObject({ status: HttpStatus.BAD_GATEWAY });
    const logged = String(loggedData().errorMessage);
    expect(logged).not.toContain('sk-ant');
    expect(logged).not.toContain('TAIL456');
  });
});

describe('redactSecrets', () => {
  it('removes API keys and bearer tokens', () => {
    expect(redactSecrets('x-api-key: sk-ant-abc_DEF-1 and Bearer abc.def')).toBe(
      'x-api-key: [redacted] and Bearer [redacted]',
    );
  });
});
