import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const API_PREFIX = 'api';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('RCA API')
    .setDescription('Work orders, root cause analysis and AI assistance')
    .setVersion('1.0')
    .build();
  return SwaggerModule.createDocument(app, config);
}
