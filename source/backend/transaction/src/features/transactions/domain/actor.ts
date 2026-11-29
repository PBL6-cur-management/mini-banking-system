export const Actor = { REQUEST: 'REQUEST', RECOVERY_JOB: 'RECOVERY_JOB' } as const;
export type Actor = (typeof Actor)[keyof typeof Actor];
