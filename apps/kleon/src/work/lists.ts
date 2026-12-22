// The server's own lists, so a menu never offers what the server refuses.
export { DEFAULT_SLA, ENGLISH_LEVELS, MOVABLE, OPEN_STAGES, QUESTION_TYPES, STAGES } from '../../../../supabase/functions/company/kleon/model.ts';
export const CHANNELS = ['telegram', 'sms', 'email'] as const;
export const SOURCES = ['telegram', 'hh.uz', 'olx', 'instagram', 'friend', 'walk-in', 'poster'] as const;
export const CURRENCIES = ['UZS', 'USD', 'EUR', 'RUB', 'KZT'] as const;
export const COSTS = ['advert', 'agency', 'referral', 'event', 'tools', 'travel', 'other'] as const;
export const MODES = ['onsite', 'video', 'phone'] as const;
export const PERIODS = ['month', 'shift', 'hour', 'year'] as const;
