import Anthropic from '@anthropic-ai/sdk';
import { Logger, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Injection token for the Claude client. The value is null when AI is turned off. */
export const ANTHROPIC_CLIENT = Symbol('ANTHROPIC_CLIENT');

const ANTHROPIC_API_URL = 'https://api.anthropic.com';

export const anthropicClientProvider: Provider<Anthropic | null> = {
  provide: ANTHROPIC_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Anthropic | null => {
    const logger = new Logger('AnthropicClient');
    const apiKey = config.get<string>('ANTHROPIC_API_KEY')?.trim();
    if (!apiKey) {
      logger.log('ANTHROPIC_API_KEY is not set. The AI assistant is turned off.');
      return null;
    }
    if (/\s/.test(apiKey)) {
      logger.warn(
        'ANTHROPIC_API_KEY contains a space or line break. The AI assistant is turned off.',
      );
      return null;
    }
    // Settings come only from our validated config: a fixed API URL and no
    // authToken, so ANTHROPIC_BASE_URL or ANTHROPIC_AUTH_TOKEN in the process
    // environment are not picked up by the SDK.
    // The SDK retries 408/409/429/5xx and connection errors with backoff.
    return new Anthropic({
      apiKey,
      authToken: null,
      baseURL: ANTHROPIC_API_URL,
      maxRetries: 2,
      timeout: 120_000,
    });
  },
};
