import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { API_PREFIX, createOpenApiDocument } from './openapi';

/**
 * Writes the OpenAPI spec to server/openapi.json without starting the HTTP
 * server. Preview mode skips provider instantiation, so no database
 * connection is opened.
 */
async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    preview: true,
    logger: false,
  });
  app.setGlobalPrefix(API_PREFIX);

  const outputPath = resolve(__dirname, '..', 'openapi.json');
  writeFileSync(outputPath, `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`);
  await app.close();
}

void exportOpenApi();
