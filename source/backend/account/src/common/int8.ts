import { types } from 'pg';

const INT8_OID = 20;

types.setTypeParser(INT8_OID, (value: string): number => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`int8 out of safe range: ${value}`);
  return parsed;
});
