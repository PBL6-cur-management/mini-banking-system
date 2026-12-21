import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { HttpErrorFilter } from './common/http-error.filter';
import { PUBLIC_PREFIX } from './common/public-prefix';
import { REQUEST_ID_HEADER, requestId } from './common/request-id.middleware';
import { toValidationError } from './common/validation-error.factory';
import { config } from './config';
import { StructuredLogger } from './common/structured-logger';

const IDEMPOTENT_REPLAYED_HEADER = 'idempotent-replayed';
const CONTENT_DISPOSITION_HEADER = 'content-disposition';

async function bootstrap(): Promise<void> {
  // A body parser would consume the stream before the proxy can forward it.
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: new StructuredLogger('api-gateway') });
  // Trust the single Ingress hop (OCI NLB is L4 passthrough) so login rate limiting tracks real client IPs.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.enableCors({
    origin: config.corsOrigins,
    exposedHeaders: [REQUEST_ID_HEADER, IDEMPOTENT_REPLAYED_HEADER, CONTENT_DISPOSITION_HEADER],
  });
  app.setGlobalPrefix(PUBLIC_PREFIX);
  app.use(requestId);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: toValidationError,
    }),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  app.enableShutdownHooks();
  await app.listen(config.port);
}

void bootstrap();
