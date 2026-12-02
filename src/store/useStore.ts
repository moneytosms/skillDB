import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { toast } from 'sonner';
import type { Stage } from '../lib/jobs/types';
import {
  db,
  deletePdf,
  loadAll,
  MAX_BACKUPS,
  saveApiKeys,
  saveBackups,
  savePdf,
  savePreferences,
  saveProfile,
  saveResumes,
  saveVaultMeta,
  sortResumes,
  toKeyItems,
} from '../lib/db';
import {
  createVault,
  getSessionKey,
  isEncrypted,
  openKey,
  sealKey,
  setSessionKey,
  unlockVault as deriveVaultKey,
  type VaultMeta,
} from '../lib/vault';
import type { Theme } from '../lib/theme';
import { PROVIDER_IDS, type ProviderId } from '../lib/ai/providerIds';
import type { RotationPolicy } from '../lib/ai/rotation';
import type { Route, Task } from '../lib/ai/routing';
import type { RenderOptions } from '../lib/render/options';
import { normalizeProfile } from '../lib/profile';

export type Bullet = {
  id: string;
  text: string;
  skills: string[];
  metric?: string;
};

export type Experience = {
  id: string;
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bullets: Bullet[];
};

export type Project = {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  link?: string;
};

export type Education = {
  id: string;
  institution: string;
  degree: string;
  startDate: string;
  endDate: string;
  current: boolean;
  cgpa?: string;
  percentage?: string;
};

export type Skill = {
  id: string;
  category: string;
  items: string[];
};

export type MiscItem = {
  id: string;
  type: string; // e.g., Volunteer, Award, Certification
  title: string;
  subtitle: string;
  date: string;
  description: string;
};

export type PersonalInfo = {
  name: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  github: string;
  leetcode: string;
  codeforces: string;
  summary: string;
};

export type ProfileData = {
  personalInfo: PersonalInfo;
  experience: Experience[];
  projects: Project[];
  education: Education[];
  skills: Skill[];
  miscellaneous: MiscItem[];
};

export type ApiKeyItem = {
  id: string;
  name: string;
  key: string;
  enabled?: boolean; // missing means enabled
};

export type ApiKeyList = string | ApiKeyItem[];

export type ApiKeys = Record<ProviderId, ApiKeyList>;

export const emptyApiKeys = (): ApiKeys => Object.fromEntries(PROVIDER_IDS.map((id) => [id, ''])) as ApiKeys;

export type AppPreferences = {
  theme: Theme;
  aiProvider: ProviderId;
  aiModel: string;
  baseURLs?: Partial<Record<ProviderId, string>>;
  rotation?: Partial<Record<ProviderId, RotationPolicy>>;
  monthlyTokenBudget?: number; // per key, soft warning only
  routes?: Partial<Record<Task, Route>>;
  favoriteModels?: string[]; // `provider:model`
  recentModels?: string[];
  displayName: string;
  pageSize: 'A4' | 'Letter';
  dateFormat: 'MMM yyyy' | 'MM/yyyy' | 'yyyy-MM';
  jobStages?: Stage[]; // Settings > Job tracker; default DEFAULT_STAGES (src/lib/jobs/stages.ts)
  reminderDays?: number; // stale badge threshold, default 7
  jobsView?: 'board' | 'table' | 'calendar' | 'stats';
  prompts?: Partial<Record<string, string>>; // user overrides keyed by PromptId (src/lib/ai/prompts.ts)
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'system',
  aiProvider: 'gemini',
  aiModel: 'gemini-flash-latest',
  displayName: '',
  pageSize: 'A4',
  dateFormat: 'MMM yyyy',
};

export type GeneratedResume = {
  id: string;
  jobDescription: string;
  content: string; // JSON string of tailored profile
  createdAt: string;
  template?: string;
  options?: RenderOptions;
  jobId?: string; // Job this resume was tailored for
};

export type ProfileBackup = {
  id: string;
  timestamp: string;
  profile: ProfileData;
};

export type ImportExtras = { resumes?: GeneratedResume[]; preferences?: Partial<AppPreferences>; apiKeys?: ApiKeys };

/** Not persisted as a whole: meta goes to the settings table, the derived key stays in memory. */
export type VaultState = { meta: VaultMeta | null; unlocked: boolean };

interface State {
  profile: ProfileData;
  apiKeys: ApiKeys;
  resumes: GeneratedResume[];
  preferences: AppPreferences;
  backups: ProfileBackup[];
  vault: VaultState;
  unlockPromptOpen: boolean;
  
  // Actions
  updatePersonalInfo: (data: Partial<PersonalInfo>) => void;
  
  addExperience: (exp: Omit<Experience, 'id'>) => void;
  updateExperience: (id: string, exp: Partial<Experience>) => void;
  deleteExperience: (id: string) => void;
  moveExperience: (id: string, direction: 'up' | 'down') => void;

  addProject: (proj: Omit<Project, 'id'>) => void;
  updateProject: (id: string, proj: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  moveProject: (id: string, direction: 'up' | 'down') => void;

  addEducation: (edu: Omit<Education, 'id'>) => void;
  updateEducation: (id: string, edu: Partial<Education>) => void;
  deleteEducation: (id: string) => void;
  moveEducation: (id: string, direction: 'up' | 'down') => void;

  addSkill: (skill: Omit<Skill, 'id'>) => void;
  updateSkill: (id: string, skill: Partial<Skill>) => void;
  deleteSkill: (id: string) => void;
  moveSkill: (id: string, direction: 'up' | 'down') => void;

  addMiscItem: (item: Omit<MiscItem, 'id'>) => void;
  updateMiscItem: (id: string, item: Partial<MiscItem>) => void;
  deleteMiscItem: (id: string) => void;
  moveMiscItem: (id: string, direction: 'up' | 'down') => void;

  updateApiKeys: (keys: Partial<ApiKeys>) => void;
  saveResume: (resume: Omit<GeneratedResume, 'id' | 'createdAt'>) => string;
  recordPdf: (id: string, pdf: Uint8Array, options: RenderOptions) => void;
  setResumeOptions: (id: string, options: RenderOptions) => void;
  deleteResume: (id: string) => void;

  /** Snapshots the current profile first; returns the snapshot id (for Undo). */
  applyImportResult: (profile: ProfileData, extras?: ImportExtras) => string;
  updatePreferences: (prefs: Partial<AppPreferences>) => void;
  
  createBackup: () => string;
  restoreBackup: (id: string) => void;
  deleteBackup: (id: string) => void;
  resetStore: () => void;
  hydrate: () => Promise<void>;

  enableVault: (passphrase: string, iterations?: number) => Promise<void>;
  unlockVault: (passphrase: string) => Promise<void>;
  lockVault: () => Promise<void>;
  changeVaultPassphrase: (current: string, next: string) => Promise<void>;
  disableVault: (passphrase: string) => Promise<void>;
}

const mapKeys = async (apiKeys: ApiKeys, fn: (key: string) => Promise<string>): Promise<ApiKeys> => {
  const entries = await Promise.all(
    (Object.keys(apiKeys) as ProviderId[]).map(async (id) => {
      const items = await Promise.all(toKeyItems(apiKeys[id]).map(async (item) => ({ ...item, key: await fn(item.key) })));
      return [id, items] as const;
    }),
  );
  return Object.fromEntries(entries) as ApiKeys;
};

/** Sealed (`enc:`) keys opened with `key`; plaintext ones left as is. */
const openAll = (apiKeys: ApiKeys, key: CryptoKey) => mapKeys(apiKeys, (k) => (isEncrypted(k) ? openKey(key, k) : Promise.resolve(k)));

const defaultPersonalInfo: PersonalInfo = {
  name: '',
  email: '',
  phone: '',
  location: '',
  website: '',
  linkedin: '',
  github: '',
  leetcode: '',
  codeforces: '',
  summary: '',
};

const moveItem = <T extends { id: string }>(array: T[], id: string, direction: 'up' | 'down'): T[] => {
  const idx = array.findIndex(i => i.id === id);
  if (idx < 0) return array;
  if (direction === 'up' && idx > 0) {
    const newArr = [...array];
    [newArr[idx - 1], newArr[idx]] = [newArr[idx], newArr[idx - 1]];
    return newArr;
  }
  if (direction === 'down' && idx < array.length - 1) {
    const newArr = [...array];
    [newArr[idx + 1], newArr[idx]] = [newArr[idx], newArr[idx + 1]];
    return newArr;
  }
  return array;
};

export const useStore = create<State>()(
    (set, get) => ({
      profile: {
        personalInfo: defaultPersonalInfo,
        experience: [],
        projects: [],
        education: [],
        skills: [],
        miscellaneous: [],
      },
      apiKeys: emptyApiKeys(),
      preferences: DEFAULT_PREFERENCES,
      resumes: [],
      backups: [],
      vault: { meta: null, unlocked: false },
      unlockPromptOpen: false,

      updatePersonalInfo: (data) =>
        set((state) => ({
          profile: {
            ...state.profile,
            personalInfo: { ...state.profile.personalInfo, ...data },
          },
        })),

      addExperience: (exp) =>
        set((state) => ({
          profile: {
            ...state.profile,
            experience: [...state.profile.experience, { ...exp, id: uuidv4() }],
          },
        })),
      updateExperience: (id, exp) =>
        set((state) => ({
          profile: {
            ...state.profile,
            experience: state.profile.experience.map((e) => (e.id === id ? { ...e, ...exp } : e)),
          },
        })),
      deleteExperience: (id) =>
        set((state) => ({
          profile: {
            ...state.profile,
            experience: state.profile.experience.filter((e) => e.id !== id),
          },
        })),
      moveExperience: (id, direction) =>
        set((state) => ({
          profile: {
            ...state.profile,
            experience: moveItem(state.profile.experience, id, direction),
          },
        })),

      addProject: (proj) =>
        set((state) => ({
          profile: {
            ...state.profile,
            projects: [...state.profile.projects, { ...proj, id: uuidv4() }],
          },
        })),
      updateProject: (id, proj) =>
        set((state) => ({
          profile: {
            ...state.profile,
            projects: state.profile.projects.map((p) => (p.id === id ? { ...p, ...proj } : p)),
          },
        })),
      deleteProject: (id) =>
        set((state) => ({
          profile: {
            ...state.profile,
            projects: state.profile.projects.filter((p) => p.id !== id),
          },
        })),
      moveProject: (id, direction) =>
        set((state) => ({
          profile: {
            ...state.profile,
            projects: moveItem(state.profile.projects, id, direction),
          },
        })),

      addEducation: (edu) =>
        set((state) => ({
          profile: {
            ...state.profile,
            education: [...state.profile.education, { ...edu, id: uuidv4() }],
          },
        })),
      updateEducation: (id, edu) =>
        set((state) => ({
          profile: {
            ...state.profile,
            education: state.profile.education.map((e) => (e.id === id ? { ...e, ...edu } : e)),
          },
        })),
      deleteEducation: (id) =>
        set((state) => ({
          profile: {
            ...state.profile,
            education: state.profile.education.filter((e) => e.id !== id),
          },
        })),
      moveEducation: (id, direction) =>
        set((state) => ({
          profile: {
            ...state.profile,
            education: moveItem(state.profile.education, id, direction),
          },
        })),

      addSkill: (skill) =>
        set((state) => ({
          profile: {
            ...state.profile,
            skills: [...state.profile.skills, { ...skill, id: uuidv4() }],
          },
        })),
      updateSkill: (id, skill) =>
        set((state) => ({
          profile: {
            ...state.profile,
            skills: state.profile.skills.map((s) => (s.id === id ? { ...s, ...skill } : s)),
          },
        })),
      deleteSkill: (id) =>
        set((state) => ({
          profile: {
            ...state.profile,
            skills: state.profile.skills.filter((s) => s.id !== id),
          },
        })),
      moveSkill: (id, direction) =>
        set((state) => ({
          profile: {
            ...state.profile,
            skills: moveItem(state.profile.skills, id, direction),
          },
        })),

      addMiscItem: (item) =>
        set((state) => ({
          profile: {
            ...state.profile,
            miscellaneous: [...state.profile.miscellaneous, { ...item, id: uuidv4() }],
          },
        })),
      updateMiscItem: (id, item) =>
        set((state) => ({
          profile: {
            ...state.profile,
            miscellaneous: state.profile.miscellaneous.map((m) => (m.id === id ? { ...m, ...item } : m)),
          },
        })),
      deleteMiscItem: (id) =>
        set((state) => ({
          profile: {
            ...state.profile,
            miscellaneous: state.profile.miscellaneous.filter((m) => m.id !== id),
          },
        })),
      moveMiscItem: (id, direction) =>
        set((state) => ({
          profile: {
            ...state.profile,
            miscellaneous: moveItem(state.profile.miscellaneous, id, direction),
          },
        })),

      updateApiKeys: (keys) => {
        if (isVaultLocked()) {
          toast.error('Unlock the vault to edit keys');
          return;
        }
        set((state) => ({
          apiKeys: { ...state.apiKeys, ...keys },
        }));
      },

      updatePreferences: (prefs) => 
        set((state) => {
          return { preferences: { ...state.preferences, ...prefs } };
        }),

      saveResume: (resume) => {
        const id = uuidv4();
        set((state) => ({
          resumes: [
            { ...resume, id, createdAt: new Date().toISOString() },
            ...state.resumes,
          ],
        }));
        return id;
      },
      recordPdf: (id, pdf, options) => {
        set((state) => ({
          resumes: state.resumes.map((r) => (r.id === id ? { ...r, template: options.template, options } : r)),
        }));
        enqueue(() => savePdf(id, pdf));
      },
      setResumeOptions: (id, options) =>
        set((state) => ({
          resumes: state.resumes.map((r) => (r.id === id ? { ...r, template: options.template, options } : r)),
        })),
      deleteResume: (id) => {
        set((state) => ({
          resumes: state.resumes.filter((r) => r.id !== id),
        }));
        enqueue(() => deletePdf(id));
      },

      applyImportResult: (profile, extras = {}) => {
        const backupId = get().createBackup();
        const keysBlocked = !!extras.apiKeys && isVaultLocked();
        if (keysBlocked) toast.error('Unlock the vault to import keys');
        set((state) => {
          const incoming = extras.resumes ?? [];
          const ids = new Set(incoming.map((r) => r.id));
          return {
            profile,
            resumes: extras.resumes ? sortResumes([...incoming, ...state.resumes.filter((r) => !ids.has(r.id))]) : state.resumes,
            preferences: extras.preferences ? { ...state.preferences, ...extras.preferences } : state.preferences,
            apiKeys: (!keysBlocked && extras.apiKeys) || state.apiKeys,
          };
        });
        return backupId;
      },

      createBackup: () => {
        const id = uuidv4();
        set((state) => {
          const newBackup: ProfileBackup = {
            id,
            timestamp: new Date().toISOString(),
            profile: JSON.parse(JSON.stringify(state.profile))
          };
          const newBackups = [newBackup, ...(state.backups || [])].slice(0, MAX_BACKUPS);
          return { backups: newBackups };
        });
        return id;
      },
        
      restoreBackup: (id: string) => 
        set((state) => {
          const backup = (state.backups || []).find(b => b.id === id);
          if (backup) {
            return { profile: normalizeProfile(JSON.parse(JSON.stringify(backup.profile))) };
          }
          return state;
        }),
        
      deleteBackup: (id: string) =>
        set((state) => ({
          backups: (state.backups || []).filter((b) => b.id !== id),
        })),
        
      resetStore: () => {
        setSessionKey(null);
        set(() => ({
          profile: {
            personalInfo: defaultPersonalInfo,
            experience: [],
            projects: [],
            education: [],
            skills: [],
            miscellaneous: [],
          },
          apiKeys: emptyApiKeys(),
          preferences: DEFAULT_PREFERENCES,
          resumes: [],
          backups: [],
          vault: { meta: null, unlocked: false },
        }));
        enqueue(() => db.files.clear());
      },

      hydrate: async () => {
        const data = await loadAll();
        hydrating = true;
        try {
          set((state) => ({
            profile: data.profile ? normalizeProfile(data.profile) : state.profile,
            apiKeys: data.apiKeys,
            resumes: data.resumes,
            preferences: data.preferences ? { ...state.preferences, ...data.preferences } : state.preferences,
            backups: data.backups.map((b) => ({ ...b, profile: normalizeProfile(b.profile) })),
            vault: { meta: data.vaultMeta ?? null, unlocked: false },
          }));
        } finally {
          hydrating = false;
        }
      },

      enableVault: async (passphrase, iterations) => {
        if (get().vault.meta) return;
        const { meta, key } = await createVault(passphrase, iterations);
        setSessionKey(key);
        // Changing meta re-saves the keys, now sealed.
        set({ vault: { meta, unlocked: true } });
      },

      unlockVault: async (passphrase) => {
        const { meta } = get().vault;
        if (!meta) return;
        const key = await deriveVaultKey(passphrase, meta);
        const apiKeys = await openAll(get().apiKeys, key);
        setSessionKey(key);
        silently(() => set({ apiKeys, vault: { meta, unlocked: true } }));
      },

      lockVault: async () => {
        const { meta } = get().vault;
        const key = getSessionKey();
        if (!meta || !key) return;
        await whenPersisted();
        const apiKeys = await mapKeys(get().apiKeys, (k) => (isEncrypted(k) ? Promise.resolve(k) : sealKey(key, k)));
        setSessionKey(null);
        silently(() => set({ apiKeys, vault: { meta, unlocked: false } }));
      },

      changeVaultPassphrase: async (current, next) => {
        const { meta } = get().vault;
        if (!meta) return;
        const oldKey = await deriveVaultKey(current, meta);
        const apiKeys = await openAll(get().apiKeys, oldKey);
        const fresh = await createVault(next, meta.iterations);
        setSessionKey(fresh.key);
        set({ apiKeys, vault: { meta: fresh.meta, unlocked: true } });
      },

      disableVault: async (passphrase) => {
        const { meta } = get().vault;
        if (!meta) return;
        const key = await deriveVaultKey(passphrase, meta);
        const apiKeys = await openAll(get().apiKeys, key);
        setSessionKey(null);
        set({ apiKeys, vault: { meta: null, unlocked: false } });
      },
    }),
);

const isVaultLocked = () => {
  const { vault } = useStore.getState();
  return !!vault.meta && !vault.unlocked;
};

/** State change that mirrors what Dexie already holds, so nothing is written back. */
const silently = (fn: () => void) => {
  hydrating = true;
  try {
    fn();
  } finally {
    hydrating = false;
  }
};

let unlockWaiters: ((ok: boolean) => void)[] = [];

/**
 * Resolves true once AI calls may use the keys. With the vault locked it opens the
 * unlock prompt (once per session) and resolves false if the user cancels.
 */
export function ensureVaultUnlocked(): Promise<boolean> {
  if (!isVaultLocked()) return Promise.resolve(true);
  return new Promise((resolve) => {
    unlockWaiters.push(resolve);
    useStore.setState({ unlockPromptOpen: true });
  });
}

/** Called by the unlock dialog when it closes. */
export function settleUnlockPrompt(ok: boolean) {
  const waiters = unlockWaiters;
  unlockWaiters = [];
  useStore.setState({ unlockPromptOpen: false });
  waiters.forEach((resolve) => resolve(ok && !isVaultLocked()));
}

let hydrating = false;
let writeQueue: Promise<unknown> = Promise.resolve();

const enqueue = (write: () => Promise<unknown>) => {
  writeQueue = writeQueue.then(write).catch((err) => console.error('Failed to persist to IndexedDB', err));
};

/** Resolves once all pending Dexie writes have settled. */
export const whenPersisted = () => writeQueue.then(() => undefined);

useStore.subscribe((state, prev) => {
  if (hydrating) return;
  if (state.profile !== prev.profile) {
    const profile = state.profile;
    enqueue(() => saveProfile(profile));
  }
  const metaChanged = state.vault.meta !== prev.vault.meta;
  if (metaChanged) {
    const meta = state.vault.meta;
    enqueue(() => saveVaultMeta(meta));
  }
  if (state.apiKeys !== prev.apiKeys || metaChanged) {
    const apiKeys = state.apiKeys;
    // Capture the session key now so a later lock cannot affect this write.
    const vault = state.vault.meta ? { key: getSessionKey() } : undefined;
    enqueue(() => saveApiKeys(apiKeys, vault));
  }
  if (state.resumes !== prev.resumes) {
    const resumes = state.resumes;
    enqueue(() => saveResumes(resumes));
  }
  if (state.preferences !== prev.preferences) {
    const preferences = state.preferences;
    enqueue(() => savePreferences(preferences));
  }
  if (state.backups !== prev.backups) {
    const backups = state.backups;
    enqueue(() => saveBackups(backups));
  }
});
