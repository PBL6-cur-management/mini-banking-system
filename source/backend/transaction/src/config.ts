function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

export const config = {
  port: Number(required('PORT')),
  rabbitmqUrl: required('RABBITMQ_URL'),
  accountUrl: required('ACCOUNT_URL'),
  paymentUrl: required('PAYMENT_URL'),
  db: {
    host: required('DB_HOST'),
    port: Number(required('DB_PORT')),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
  },
} as const;
