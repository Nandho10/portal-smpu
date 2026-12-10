import {
  SERVER_TYPE_LABELS,
  type ActivityInput,
  type ActivityRecord,
  type CreateUserInput,
  type DepartmentId,
  type SelfRegisterInput,
  type ToolDefinition,
  type UpdateUserInput,
  type UserProfile,
} from '../../types';
import type { PortalBackend } from '../interfaces';
import { DEMO_ACTIVITIES_SEED, DEMO_USERS_SEED, type LocalUserRecord } from './seedData';

const KEYS = {
  users: 'smpu_portal_v1_users',
  activities: 'smpu_portal_v1_activities',
  tools: 'smpu_portal_v2_tools',
  sessionUid: 'smpu_portal_v1_session_uid',
} as const;

type AuthListener = (user: UserProfile | null) => void;
const authListeners = new Set<AuthListener>();
const ACTIVITIES_EVENT = 'smpu_portal_activities_changed';

function notifyActivitiesChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ACTIVITIES_EVENT));
  }
}

function stripPassword(record: LocalUserRecord): UserProfile {
  const copy: Partial<LocalUserRecord> = { ...record };
  delete copy.password;
  return copy as UserProfile;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function ensureUsers(): LocalUserRecord[] {
  const existing = readJson<LocalUserRecord[] | null>(KEYS.users, null);
  if (!existing || existing.length === 0) {
    writeJson(KEYS.users, DEMO_USERS_SEED);
    return [...DEMO_USERS_SEED];
  }
  return existing;
}

function ensureActivities(): ActivityRecord[] {
  const existing = readJson<ActivityRecord[] | null>(KEYS.activities, null);
  if (!existing) {
    writeJson(KEYS.activities, DEMO_ACTIVITIES_SEED);
    return [...DEMO_ACTIVITIES_SEED];
  }
  return existing;
}

function emitAuthChange(user: UserProfile | null): void {
  authListeners.forEach((listener) => listener(user));
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function subscribeLocalActivities(
  select: (records: ActivityRecord[]) => ActivityRecord[],
  onData: (records: ActivityRecord[]) => void,
  intervalMs: number
): () => void {
  const emit = () => {
    onData(select(ensureActivities()));
  };

  emit();

  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleLocalChange = () => emit();
  const handleStorage = (e: StorageEvent) => {
    if (e.key === KEYS.activities) emit();
  };
  window.addEventListener(ACTIVITIES_EVENT, handleLocalChange);
  window.addEventListener('storage', handleStorage);
  const timer = window.setInterval(emit, intervalMs);

  return () => {
    window.removeEventListener(ACTIVITIES_EVENT, handleLocalChange);
    window.removeEventListener('storage', handleStorage);
    window.clearInterval(timer);
  };
}

export const localBackend: PortalBackend = {
  provider: 'local',

  auth: {
    async getCurrentUser() {
      const uid = sessionStorage.getItem(KEYS.sessionUid) || localStorage.getItem(KEYS.sessionUid);
      if (!uid) return null;
      const users = ensureUsers();
      const found = users.find((u) => u.uid === uid && u.active);
      return found ? stripPassword(found) : null;
    },

    onAuthStateChange(callback) {
      authListeners.add(callback);
      this.getCurrentUser().then((user) => callback(user));
      return () => {
        authListeners.delete(callback);
      };
    },

    async signIn(email, password, rememberMe = true) {
      const normalizedEmail = email.trim().toLowerCase();
      const users = ensureUsers();
      const match = users.find((u) => u.email.toLowerCase() === normalizedEmail);

      if (!match || match.password !== password) {
        throw new Error('E-mail ou senha inválidos. Verifique suas credenciais.');
      }

      if (!match.active) {
        if (match.approvalStatus === 'pending') {
          throw new Error(
            'Seu cadastro ainda está aguardando aprovação do Diretor. Assim que for aprovado, seu acesso será liberado.'
          );
        }
        if (match.approvalStatus === 'rejected') {
          throw new Error(
            'Sua solicitação de cadastro não foi aprovada. Contate a diretoria da SMPU para mais informações.'
          );
        }
        throw new Error('Seu usuário está desativado. Contate o diretor ou administrador da SMPU.');
      }

      if (rememberMe) {
        localStorage.setItem(KEYS.sessionUid, match.uid);
        sessionStorage.removeItem(KEYS.sessionUid);
      } else {
        sessionStorage.setItem(KEYS.sessionUid, match.uid);
        localStorage.removeItem(KEYS.sessionUid);
      }
      const profile = stripPassword(match);
      emitAuthChange(profile);
      return profile;
    },

    async register(input: SelfRegisterInput) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const trimmedName = input.nome.trim();
      if (!trimmedName) {
        throw new Error('Informe seu nome completo.');
      }
      if (!normalizedEmail) {
        throw new Error('Informe um e-mail válido.');
      }
      if (input.password.length < 6) {
        throw new Error('A senha deve possuir no mínimo 6 caracteres.');
      }

      const users = ensureUsers();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error(
          'Este e-mail já possui cadastro. Caso ainda aguarde liberação, contate o Diretor ou utilize a opção de login.'
        );
      }

      const now = new Date().toISOString();
      const uid = generateId('usr');
      const record: LocalUserRecord = {
        uid,
        nome: trimmedName,
        email: normalizedEmail,
        password: input.password,
        matricula: '',
        cargo: SERVER_TYPE_LABELS[input.serverType],
        serverType: input.serverType,
        role: 'servidor',
        departments: [],
        disabledTools: [],
        active: false,
        approvalStatus: 'pending',
        createdAt: now,
        updatedAt: now,
        createdBy: uid,
      };

      writeJson(KEYS.users, [...users, record]);
    },

    async signOut() {
      localStorage.removeItem(KEYS.sessionUid);
      sessionStorage.removeItem(KEYS.sessionUid);
      emitAuthChange(null);
    },

    async sendPasswordReset(email: string) {
      const normalized = email.trim().toLowerCase();
      const users = ensureUsers();
      const exists = users.some((u) => u.email.toLowerCase() === normalized);
      if (!exists) {
        throw new Error('Nenhum servidor encontrado com este e-mail no modo local.');
      }
    },

    async changePassword(currentPassword: string, newPassword: string) {
      const uid =
        sessionStorage.getItem(KEYS.sessionUid) || localStorage.getItem(KEYS.sessionUid);
      if (!uid) throw new Error('Sessão expirada. Faça login novamente.');
      if (newPassword.length < 6) {
        throw new Error('A nova senha deve possuir no mínimo 6 caracteres.');
      }
      const users = ensureUsers();
      const index = users.findIndex((u) => u.uid === uid);
      if (index === -1) throw new Error('Usuário não encontrado.');
      if (users[index].password !== currentPassword) {
        throw new Error('A senha atual informada está incorreta.');
      }
      users[index] = {
        ...users[index],
        password: newPassword,
        updatedAt: new Date().toISOString(),
      };
      writeJson(KEYS.users, users);
    },
  },

  users: {
    async list() {
      return ensureUsers()
        .map(stripPassword)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },

    async getById(uid) {
      const found = ensureUsers().find((u) => u.uid === uid);
      return found ? stripPassword(found) : null;
    },

    async create(input: CreateUserInput, actorUid: string) {
      const users = ensureUsers();
      const normalizedEmail = input.email.trim().toLowerCase();

      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error('Já existe um usuário cadastrado com este e-mail.');
      }

      const now = new Date().toISOString();
      const departments =
        input.role === 'admin'
          ? (['decater', 'degeo'] as DepartmentId[])
          : Array.from(new Set(input.departments));

      const record: LocalUserRecord = {
        uid: generateId('usr'),
        nome: input.nome.trim(),
        email: normalizedEmail,
        password: input.password,
        matricula: input.matricula?.trim() || '',
        cargo:
          input.cargo?.trim() ||
          (input.serverType ? SERVER_TYPE_LABELS[input.serverType] : ''),
        ...(input.serverType ? { serverType: input.serverType } : {}),
        role: input.role,
        departments,
        disabledTools: [],
        active: input.active ?? true,
        approvalStatus: 'approved',
        approvedBy: actorUid,
        approvedAt: now,
        createdAt: now,
        updatedAt: now,
        createdBy: actorUid,
      };

      writeJson(KEYS.users, [...users, record]);
      return stripPassword(record);
    },

    async update(uid: string, patch: UpdateUserInput) {
      const users = ensureUsers();
      const index = users.findIndex((u) => u.uid === uid);
      if (index === -1) {
        throw new Error('Usuário não encontrado.');
      }

      const current = users[index];
      const nextRole = patch.role ?? current.role;
      const nextDepartments =
        nextRole === 'admin'
          ? (['decater', 'degeo'] as DepartmentId[])
          : patch.departments
            ? Array.from(new Set(patch.departments))
            : current.departments;

      const updated: LocalUserRecord = {
        ...current,
        ...patch,
        role: nextRole,
        departments: nextDepartments,
        updatedAt: new Date().toISOString(),
      };

      users[index] = updated;
      writeJson(KEYS.users, users);

      // Se o usuário atualizado for o usuário logado, atualiza a sessão ao vivo
      const activeUid =
        sessionStorage.getItem(KEYS.sessionUid) || localStorage.getItem(KEYS.sessionUid);
      if (activeUid === uid) {
        emitAuthChange(updated.active ? stripPassword(updated) : null);
      }

      return stripPassword(updated);
    },

    async remove(uid: string) {
      const users = ensureUsers();
      const remaining = users.filter((u) => u.uid !== uid);
      writeJson(KEYS.users, remaining);
    },
  },

  activities: {
    async listByDepartment(departmentId: DepartmentId) {
      return ensureActivities()
        .filter((a) => a.departmentId === departmentId)
        .sort((a, b) => {
          if (a.data !== b.data) return b.data.localeCompare(a.data);
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
    },

    subscribeByDepartment(departmentId: DepartmentId, onData) {
      return subscribeLocalActivities(
        (all) =>
          all
            .filter((a) => a.departmentId === departmentId)
            .sort((a, b) => {
              if (a.data !== b.data) return b.data.localeCompare(a.data);
              return (b.createdAt || '').localeCompare(a.createdAt || '');
            }),
        onData,
        10000
      );
    },

    subscribeAssignedTasks(uid: string, onData) {
      return subscribeLocalActivities(
        (all) => all.filter((a) => a.funcionarioId === uid),
        onData,
        15000
      );
    },

    async countByDepartment(departmentId: DepartmentId) {
      return ensureActivities().filter((a) => a.departmentId === departmentId).length;
    },

    async create(input: ActivityInput, actorUid: string) {
      const all = ensureActivities();
      const now = new Date().toISOString();
      const record: ActivityRecord = {
        ...input,
        id: generateId('act'),
        createdAt: now,
        updatedAt: now,
        createdBy: actorUid,
      };
      writeJson(KEYS.activities, [record, ...all]);
      notifyActivitiesChanged();
      return record;
    },

    async createBatch(inputs: ActivityInput[], actorUid: string) {
      if (inputs.length === 0) return [];
      const all = ensureActivities();
      const now = new Date().toISOString();
      const created: ActivityRecord[] = inputs.map((input) => ({
        ...input,
        id: generateId('act'),
        createdAt: now,
        updatedAt: now,
        createdBy: actorUid,
      }));
      writeJson(KEYS.activities, [...created, ...all]);
      notifyActivitiesChanged();
      return created;
    },

    async update(id: string, patch: Partial<ActivityInput>) {
      const all = ensureActivities();
      const index = all.findIndex((a) => a.id === id);
      if (index === -1) {
        throw new Error('Registro de atividade não encontrado.');
      }
      const updated: ActivityRecord = {
        ...all[index],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      all[index] = updated;
      writeJson(KEYS.activities, all);
      notifyActivitiesChanged();
      return updated;
    },

    async archiveMany(ids: string[]) {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const updatedAt = new Date().toISOString();
      const all = ensureActivities().map((item) =>
        idSet.has(item.id) ? { ...item, status: 'arquivada' as const, updatedAt } : item
      );
      writeJson(KEYS.activities, all);
      notifyActivitiesChanged();
    },

    async remove(id: string) {
      const all = ensureActivities();
      writeJson(
        KEYS.activities,
        all.filter((a) => a.id !== id)
      );
      notifyActivitiesChanged();
    },
  },

  tools: {
    async listAll(defaults: ToolDefinition[], accessibleDepartments?: DepartmentId[]) {
      const stored = readJson<ToolDefinition[] | null>(KEYS.tools, null);
      if (!stored) {
        writeJson(KEYS.tools, defaults);
      }
      // Garante que novas ferramentas registradas no código apareçam automaticamente
      const map = new Map<string, ToolDefinition>();
      defaults.forEach((tool) => map.set(tool.id, tool));
      (stored || []).forEach((tool) => map.set(tool.id, tool));
      const merged = Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
      if (!accessibleDepartments) return merged;
      const allowed = new Set(accessibleDepartments);
      return merged.filter((tool) => {
        const toolDepts = Array.isArray(tool.departments) ? tool.departments : [tool.departmentId];
        return toolDepts.some((d) => allowed.has(d));
      });
    },

    async upsert(tool: ToolDefinition) {
      const stored = readJson<ToolDefinition[]>(KEYS.tools, []);
      const idx = stored.findIndex((t) => t.id === tool.id);
      if (idx >= 0) {
        stored[idx] = tool;
      } else {
        stored.push(tool);
      }
      writeJson(KEYS.tools, stored);
      return tool;
    },

    async toggleEnabled(toolId: string, enabled: boolean, defaults: ToolDefinition[]) {
      const all = await this.listAll(defaults);
      const target = all.find((t) => t.id === toolId);
      if (!target) {
        throw new Error('Ferramenta não encontrada.');
      }
      const updated: ToolDefinition = { ...target, enabled };
      await this.upsert(updated);
      return updated;
    },

    async remove(toolId: string) {
      const stored = readJson<ToolDefinition[]>(KEYS.tools, []);
      writeJson(
        KEYS.tools,
        stored.filter((t) => t.id !== toolId)
      );
    },
  },
};
