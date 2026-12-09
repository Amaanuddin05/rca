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
import { PromptDefinition } from './prompts/prompt-definition';
import { RCA_KNOWLEDGE_VERSION } from './prompts/rca-knowledge';

export interface AiRunRequest<S extends z.ZodType> {
  prompt: PromptDefinition;
  schema: S;
  userMessage: string;
  rcaId: string;
}

export interface AiRunResult<T> {
  interactionId: string;
  output: T;
}

/** Turns a failed call into an error message for the log and a clean HTTP error for the UI. */
class AiCallFailure extends Error {
  constructor(
    readonly httpError: HttpException,
    readonly logMessage: string,
    readonly response?: Anthropic.Message,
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
    if (!this.client) {
      throw new ServiceUnavailableException(
        'The AI assistant is not configured. You can continue without it.',
      );
    }
    const { prompt, schema, userMessage, rcaId } = request;
    const model = this.modelFor(prompt);
    const promptVersion = `${prompt.version}+${RCA_KNOWLEDGE_VERSION}`;
    const requestLog: Prisma.InputJsonValue = {
      model,
      effort: prompt.effort,
      maxTokens: prompt.maxTokens,
      userMessage,
    };
    const startedAt = Date.now();

    try {
      const systemKnowledge = await this.knowledge.getSystemText();
      const message = await this.client.messages.create({
        model,
        max_tokens: prompt.maxTokens,
        system: [
          // Long fixed block first and cached; feature instructions after the breakpoint.
          { type: 'text', text: systemKnowledge, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: prompt.instructions },
        ],
        messages: [{ role: 'user', content: userMessage }],
        output_config: { effort: prompt.effort, format: zodOutputFormat(schema) },
      });
      const output = this.validatedOutput(message, schema);

      const interaction = await this.prisma.aiInteraction.create({
        data: {
          rcaId,
          feature: prompt.feature,
          promptVersion,
          model: message.model,
          request: requestLog,
          response: output as Prisma.InputJsonValue,
          ...usageFields(message),
          latencyMs: Date.now() - startedAt,
          outcome: AiOutcome.PENDING,
        },
        select: { id: true },
      });
      return { interactionId: interaction.id, output };
    } catch (error) {
      const failure = toFailure(error);
      this.logger.warn(`${prompt.feature} failed: ${failure.logMessage}`);
      await this.prisma.aiInteraction.create({
        data: {
          rcaId,
          feature: prompt.feature,
          promptVersion,
          model,
          request: requestLog,
          errorMessage: failure.logMessage,
          ...(failure.response && usageFields(failure.response)),
          latencyMs: Date.now() - startedAt,
          outcome: AiOutcome.FAILED,
        },
      });
      throw failure.httpError;
    }
  }

  private validatedOutput<S extends z.ZodType>(message: Anthropic.Message, schema: S): z.infer<S> {
    if (message.stop_reason === 'refusal') {
      throw new AiCallFailure(
        new UnprocessableEntityException('The AI assistant declined this request.'),
        'stop_reason refusal',
        message,
      );
    }
    if (message.stop_reason === 'max_tokens') {
      throw new AiCallFailure(
        new BadGatewayException('The AI answer was too long. Please try again.'),
        'stop_reason max_tokens',
        message,
      );
    }
    // Validate the JSON answer, so the stored and returned output always matches the schema.
    const parsed = schema.safeParse(parseAnswer(message));
    if (!parsed.success) {
      throw new AiCallFailure(
        new BadGatewayException('The AI answer had an unexpected format. Please try again.'),
        `invalid output: ${parsed.error.message}`,
        message,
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

function usageFields(message: Anthropic.Message) {
  return {
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheCreationTokens: message.usage.cache_creation_input_tokens ?? 0,
  };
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
