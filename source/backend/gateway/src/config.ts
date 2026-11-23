function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

export const config = {
  port: Number(required('PORT')),
  corsOrigins: required('CORS_ORIGINS').split(','),
} as const;
