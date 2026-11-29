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
  jwtSecret: required('JWT_SECRET'),
  upstream: {
    identity: required('IDENTITY_URL'),
    account: required('ACCOUNT_URL'),
    transaction: required('TRANSACTION_URL'),
    payment: required('PAYMENT_URL'),
    report: required('REPORT_URL'),
  },
} as const;
