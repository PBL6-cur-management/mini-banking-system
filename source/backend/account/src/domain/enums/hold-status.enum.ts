export const HoldStatus = { ACTIVE: 'ACTIVE', CAPTURED: 'CAPTURED', RELEASED: 'RELEASED' } as const;
export type HoldStatus = (typeof HoldStatus)[keyof typeof HoldStatus];
