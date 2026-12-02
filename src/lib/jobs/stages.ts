import { useStore } from '../../store/useStore';
import type { Stage } from './types';

export const DEFAULT_STAGES: Stage[] = [
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'applied', label: 'Applied' },
  { id: 'screen', label: 'OA / Screen' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected', terminal: true },
  { id: 'ghosted', label: 'Ghosted', terminal: true },
  { id: 'withdrawn', label: 'Withdrawn', terminal: true },
];

export const DEFAULT_REMINDER_DAYS = 7;

/** The user's stages (Settings > Job tracker) or the defaults. */
export const getStages = (): Stage[] => {
  const s = useStore.getState().preferences.jobStages;
  return s && s.length ? s : DEFAULT_STAGES;
};

export const getReminderDays = () => useStore.getState().preferences.reminderDays ?? DEFAULT_REMINDER_DAYS;
