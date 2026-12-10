export const USER_ROLES = ['ADMIN', 'MANAGER', 'MEMBER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LEAD_TYPES = ['INDUSTRIAL', 'RETAIL', 'TEAAS'] as const;
export type LeadType = (typeof LEAD_TYPES)[number];

export const LEAD_STAGES = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export * from './calculations';
