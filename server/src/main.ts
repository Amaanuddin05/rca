import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { API_PREFIX, createOpenApiDocument } from './openapi';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: configService.getOrThrow<string>('CLIENT_ORIGIN') });
  app.enableShutdownHooks();

  SwaggerModule.setup(`${API_PREFIX}/docs`, app, createOpenApiDocument(app));

  await app.listen(configService.getOrThrow<number>('PORT'));
}

void bootstrap();
