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
  rabbitmqMgmtUrl: process.env.RABBITMQ_MGMT_URL ?? 'http://rabbitmq:15672',
  rabbitmqUser: process.env.RABBITMQ_USER ?? 'minibank',
  rabbitmqPass: process.env.RABBITMQ_PASS ?? 'minibank_pass',
  upstream: {
    identity: required('IDENTITY_URL'),
    account: required('ACCOUNT_URL'),
    transaction: required('TRANSACTION_URL'),
    payment: required('PAYMENT_URL'),
    report: required('REPORT_URL'),
  },
} as const;
