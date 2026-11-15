import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsTimeZone,
  IsString,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

class EnvironmentVariables {
  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsOptional()
  @IsUrl({ require_tld: false })
  CLIENT_ORIGIN: string = 'http://localhost:4200';

  /** Claude API key. Without it the app runs and the AI assistant is turned off. */
  @IsOptional()
  @IsString()
  ANTHROPIC_API_KEY?: string;

  /** Model for most assistant steps */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  AI_MODEL_DEFAULT: string = 'claude-sonnet-5-5';

  /** Model for steps that need deeper reasoning, such as the quality check */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  AI_MODEL_REASONING: string = 'claude-opus-5-5';

  /** IANA time zone of the site. Times in AI prompts are given in this zone. */
  @IsOptional()
  @IsTimeZone()
  SITE_TIME_ZONE: string = 'Asia/Kolkata';
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }
  return validatedConfig;
}
