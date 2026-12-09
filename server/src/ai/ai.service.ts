import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client';
import { AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { ANTHROPIC_CLIENT } from './anthropic.provider';
import { HISTORY_TOOLS_INSTRUCTIONS, HISTORY_TOOLS_VERSION } from './prompts/history-tools.prompt';
import { PromptDefinition } from './prompts/prompt-definition';
import { RCA_KNOWLEDGE_VERSION } from './prompts/rca-knowledge';
import {
  AiSource,
  AiTool,
  AiToolContext,
  AiToolError,
  toToolParam,
  toolResultText,
} from './tools/ai-tool';

/** Rounds of tool calls before Claude is told to answer with what it has */
const MAX_TOOL_ROUNDS = 4;
const TOOL_LIMIT_MESSAGE = 'Lookup limit reached. Answer now with the information you have.';

export interface AiRunRequest<S extends z.ZodType> {
  prompt: PromptDefinition;
  schema: S;
  userMessage: string;
  rcaId: string;
  /** Read-only tools Claude may call before it answers */
  tools?: AiToolset;
}

export interface AiToolset {
  tools: AiTool[];
  context: AiToolContext;
}

/** One tool call as stored in the interaction log (a type alias, so it is valid JSON input). */
export type AiLookupLog = {
  tool: string;
  input: Prisma.InputJsonValue;
  /** Numbers of the records the tool returned */
  records?: string[];
  /** Error message sent back to Claude instead of a result */
  error?: string;
};

export interface AiRunResult<T> {
  interactionId: string;
  output: T;
  /** Looked-up records the answer relies on, as Claude listed them in sourcesUsed */
  sources: AiSource[];
  /** Every record the tools returned during this run */
  consulted: AiSource[];
}

/** Turns a failed call into an error message for the log and a clean HTTP error for the UI. */
class AiCallFailure extends Error {
  constructor(
    readonly httpError: HttpException,
    readonly logMessage: string,
  ) {
    super(logMessage);
  }
}

/**
 * Calls Claude with a versioned prompt and a JSON schema, validates the result
 * and logs every request in AiInteraction. Suggestions start as PENDING until
 * the user accepts or rejects them.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(ANTHROPIC_CLIENT) private readonly client: Anthropic | null,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly knowledge: AiKnowledgeService,
  ) {}

  get enabled(): boolean {
    return this.client !== null;
  }

  modelFor(prompt: PromptDefinition): string {
    return prompt.modelTier === 'reasoning'
      ? this.config.getOrThrow<string>('AI_MODEL_REASONING')
      : this.config.getOrThrow<string>('AI_MODEL_DEFAULT');
  }

  async run<S extends z.ZodType>(request: AiRunRequest<S>): Promise<AiRunResult<z.infer<S>>> {
    const client = this.client;
    if (!client) {
      throw new ServiceUnavailableException(
        'The AI assistant is not configured. You can continue without it.',
      );
    }
    const { prompt, schema, userMessage, rcaId, tools: toolset } = request;
    const model = this.modelFor(prompt);
    const promptVersion = [
      prompt.version,
      RCA_KNOWLEDGE_VERSION,
      ...(toolset ? [HISTORY_TOOLS_VERSION] : []),
    ].join('+');
    const lookups: AiLookupLog[] = [];
    let sourcesUsed: string[] | null = null;
    const requestLog = (): Prisma.InputJsonValue => ({
      model,
      effort: prompt.effort,
      maxTokens: prompt.maxTokens,
      userMessage,
      ...(toolset && { lookups, sourcesUsed }),
    });
    const startedAt = Date.now();
    const usage = new UsageTotals();

    try {
      const systemKnowledge = await this.knowledge.getSystemText();
      const system: Anthropic.TextBlockParam[] = [
        // Tools and the long fixed block first and cached; feature instructions after the breakpoint.
        { type: 'text', text: systemKnowledge, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: prompt.instructions },
        ...(toolset ? [{ type: 'text' as const, text: HISTORY_TOOLS_INSTRUCTIONS }] : []),
      ];
      const tools = toolset?.tools.map(toToolParam);
      // With tools, Claude also lists the records its answer relies on.
      const outputSchema = toolset ? withSourcesUsed(schema) : schema;
      const consulted = new Map<string, AiSource>();
      const messages: Anthropic.MessageParam[] = [{ role: 'user', content: userMessage }];
      const send = async () =>
        usage.add(
          await client.messages.create({
            model,
            max_tokens: prompt.maxTokens,
            system,
            ...(tools && { tools }),
            messages,
            output_config: { effort: prompt.effort, format: zodOutputFormat(outputSchema) },
          }),
        );

      let message = await send();
      for (let round = 1; toolset && message.stop_reason === 'tool_use'; round += 1) {
        if (round > MAX_TOOL_ROUNDS + 1) {
          throw new AiCallFailure(
            new BadGatewayException(
              'The AI assistant did not finish its lookups. Please try again.',
            ),
            `still calling tools after ${MAX_TOOL_ROUNDS} rounds`,
          );
        }
        messages.push({ role: 'assistant', content: message.content });
        messages.push({
          role: 'user',
          content: await this.runTools(message, toolset, {
            limitReached: round > MAX_TOOL_ROUNDS,
            consulted,
            lookups,
          }),
        });
        message = await send();
      }
      let output: z.infer<S>;
      let sources: AiSource[] = [];
      if (toolset) {
        // The schema above validated this shape; TypeScript cannot follow the generic wrapper.
        const answer = this.validatedOutput(message, withSourcesUsed(schema)) as {
          answer: z.infer<S>;
          sourcesUsed: string[];
        };
        output = answer.answer;
        sourcesUsed = answer.sourcesUsed;
        sources = citedSources(answer.sourcesUsed, consulted);
      } else {
        output = this.validatedOutput(message, schema);
      }

      const interaction = await this.prisma.aiInteraction.create({
        data: {
          rcaId,
          feature: prompt.feature,
          promptVersion,
          model: message.model,
          request: requestLog(),
          response: output as Prisma.InputJsonValue,
          ...usage.fields(),
          latencyMs: Date.now() - startedAt,
          outcome: AiOutcome.PENDING,
        },
        select: { id: true },
      });
      return {
        interactionId: interaction.id,
        output,
        sources,
        consulted: [...consulted.values()],
      };
    } catch (error) {
      const failure = toFailure(error);
      this.logger.warn(`${prompt.feature} failed: ${failure.logMessage}`);
      await this.prisma.aiInteraction.create({
        data: {
          rcaId,
          feature: prompt.feature,
          promptVersion,
          model,
          request: requestLog(),
          errorMessage: failure.logMessage,
          ...(usage.calls > 0 && usage.fields()),
          latencyMs: Date.now() - startedAt,
          outcome: AiOutcome.FAILED,
        },
      });
      throw failure.httpError;
    }
  }

  /**
   * Runs the tool calls of one response together and returns their results in
   * one user message. A failed lookup goes back to Claude as an error result.
   * Every call is added to the lookup log in the order Claude made them.
   */
  private async runTools(
    message: Anthropic.Message,
    toolset: AiToolset,
    round: { limitReached: boolean; consulted: Map<string, AiSource>; lookups: AiLookupLog[] },
  ): Promise<Anthropic.ToolResultBlockParam[]> {
    const calls = message.content.filter((block) => block.type === 'tool_use');
    const outcomes = await Promise.all(
      calls.map(async (call) => {
        const lookup: AiLookupLog = { tool: call.name, input: call.input as Prisma.InputJsonValue };
        const result = (content: string, isError = false) => {
          if (isError) {
            lookup.error = content;
          }
          const block: Anthropic.ToolResultBlockParam = {
            type: 'tool_result',
            tool_use_id: call.id,
            content,
            ...(isError && { is_error: true }),
          };
          return { block, lookup };
        };
        if (round.limitReached) {
          return result(TOOL_LIMIT_MESSAGE, true);
        }
        try {
          const tool = toolset.tools.find((candidate) => candidate.name === call.name);
          if (!tool) {
            throw new AiToolError(`Unknown tool ${call.name}`);
          }
          const { data, sources } = await tool.execute(call.input, toolset.context);
          for (const source of sources) {
            round.consulted.set(source.number.toUpperCase(), source);
          }
          lookup.records = sources.map((source) => source.number);
          return result(toolResultText(data));
        } catch (error) {
          if (error instanceof AiToolError) {
            return result(error.message, true);
          }
          this.logger.warn(
            `${call.name} failed: ${error instanceof Error ? redactSecrets(error.message) : 'unknown error'}`,
          );
          return result('The lookup failed. Continue without it.', true);
        }
      }),
    );
    round.lookups.push(...outcomes.map(({ lookup }) => lookup));
    return outcomes.map(({ block }) => block);
  }

  private validatedOutput<S extends z.ZodType>(message: Anthropic.Message, schema: S): z.infer<S> {
    if (message.stop_reason === 'refusal') {
      throw new AiCallFailure(
        new UnprocessableEntityException('The AI assistant declined this request.'),
        'stop_reason refusal',
      );
    }
    if (message.stop_reason === 'max_tokens') {
      throw new AiCallFailure(
        new BadGatewayException('The AI answer was too long. Please try again.'),
        'stop_reason max_tokens',
      );
    }
    // Validate the JSON answer, so the stored and returned output always matches the schema.
    const parsed = schema.safeParse(parseAnswer(message));
    if (!parsed.success) {
      throw new AiCallFailure(
        new BadGatewayException('The AI answer had an unexpected format. Please try again.'),
        `invalid output: ${parsed.error.message}`,
      );
    }
    return parsed.data;
  }
}

/**
 * The structured answer is the last text block. Text before a tool call is not
 * part of it, so the blocks are not parsed one by one.
 */
function parseAnswer(message: Anthropic.Message): unknown {
  const answer = message.content.filter((block) => block.type === 'text').at(-1);
  if (!answer) {
    return undefined;
  }
  try {
    return JSON.parse(answer.text);
  } catch {
    return undefined;
  }
}

function withSourcesUsed<S extends z.ZodType>(schema: S) {
  return z.object({ answer: schema, sourcesUsed: z.array(z.string()) });
}

/**
 * Maps the record numbers Claude cited to records the tools really returned.
 * A number Claude did not look up in this run is dropped.
 */
export function citedSources(numbers: string[], consulted: Map<string, AiSource>): AiSource[] {
  const cited = new Map<string, AiSource>();
  for (const number of numbers) {
    const key = number.trim().toUpperCase();
    const source = consulted.get(key);
    if (source) {
      cited.set(key, source);
    }
  }
  return [...cited.values()];
}

/** Token usage summed over all requests of one AI run (one per tool round). */
class UsageTotals {
  calls = 0;
  private input = 0;
  private output = 0;
  private cacheRead = 0;
  private cacheCreation = 0;

  add(message: Anthropic.Message): Anthropic.Message {
    this.calls += 1;
    this.input += message.usage.input_tokens;
    this.output += message.usage.output_tokens;
    this.cacheRead += message.usage.cache_read_input_tokens ?? 0;
    this.cacheCreation += message.usage.cache_creation_input_tokens ?? 0;
    return message;
  }

  fields() {
    return {
      inputTokens: this.input,
      outputTokens: this.output,
      cacheReadTokens: this.cacheRead,
      cacheCreationTokens: this.cacheCreation,
    };
  }
}

function toFailure(error: unknown): AiCallFailure {
  if (error instanceof AiCallFailure) {
    return error;
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AiCallFailure(
      new HttpException(
        'The AI assistant is busy. Please try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
      'rate limited (429)',
    );
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return new AiCallFailure(
      new ServiceUnavailableException('The AI assistant is not configured correctly.'),
      'authentication failed (401)',
    );
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AiCallFailure(
      new ServiceUnavailableException('The AI assistant could not be reached. Please try again.'),
      `connection error: ${redactSecrets(error.message)}`,
    );
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new AiCallFailure(
      new ServiceUnavailableException('The AI assistant is temporarily unavailable.'),
      `server error (${error.status})`,
    );
  }
  if (error instanceof Anthropic.APIError) {
    return new AiCallFailure(
      new BadGatewayException('The AI request was rejected.'),
      `API error (${error.status ?? 'unknown'}): ${redactSecrets(error.message)}`,
    );
  }
  return new AiCallFailure(
    new BadGatewayException('The AI assistant returned an unusable answer.'),
    error instanceof Error ? `${error.name}: ${redactSecrets(error.message)}` : 'unknown error',
  );
}

/**
 * Error texts from HTTP libraries can echo request headers. Remove anything
 * that looks like a credential before it reaches a log or the database.
 */
export function redactSecrets(text: string): string {
  return text
    .replace(/"[^"]*"/g, '"[redacted]"')
    .replace(/sk-ant-[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/(Bearer|x-api-key:?)\s+\S+/gi, '$1 [redacted]')
    .replace(/\s+/g, ' ')
    .slice(0, 500);
}
