import { getActiveBackendProvider } from '../config/env';
import type { PortalBackend } from './interfaces';

const activeProvider = getActiveBackendProvider();

let backendPromise: Promise<PortalBackend> | null = null;

function loadBackend(): Promise<PortalBackend> {
  if (!backendPromise) {
    backendPromise =
      activeProvider === 'firebase'
        ? import('./firebase/firebaseBackend').then((m) => m.firebaseBackend)
        : import('./local/localBackend').then((m) => m.localBackend);
  }
  return backendPromise;
}

function createLazySubscription(
  subscribeFn: (backend: PortalBackend) => () => void,
  onError?: (err: unknown) => void
): () => void {
  let unsubscribed = false;
  let innerUnsub: (() => void) | null = null;

  loadBackend()
    .then((b) => {
      if (unsubscribed) return;
      innerUnsub = subscribeFn(b);
    })
    .catch((err) => {
      if (!unsubscribed) onError?.(err);
    });

  return () => {
    unsubscribed = true;
    innerUnsub?.();
  };
}

export const portalBackend: PortalBackend = {
  provider: activeProvider,
  auth: {
    getCurrentUser: () => loadBackend().then((b) => b.auth.getCurrentUser()),
    onAuthStateChange: (callback) =>
      createLazySubscription(
        (b) => b.auth.onAuthStateChange(callback),
        (err) => {
          console.error('Erro ao inicializar provedor de autenticação:', err);
          callback(null);
        }
      ),
    signIn: (email, password, rememberMe = true) =>
      loadBackend().then((b) => b.auth.signIn(email, password, rememberMe)),
    register: (input) => loadBackend().then((b) => b.auth.register(input)),
    signOut: () => loadBackend().then((b) => b.auth.signOut()),
    sendPasswordReset: (email) => loadBackend().then((b) => b.auth.sendPasswordReset(email)),
    changePassword: (currentPassword, newPassword) =>
      loadBackend().then((b) => b.auth.changePassword(currentPassword, newPassword)),
  },
  users: {
    list: () => loadBackend().then((b) => b.users.list()),
    getById: (uid) => loadBackend().then((b) => b.users.getById(uid)),
    create: (input, actorUid) => loadBackend().then((b) => b.users.create(input, actorUid)),
    update: (uid, patch) => loadBackend().then((b) => b.users.update(uid, patch)),
    remove: (uid) => loadBackend().then((b) => b.users.remove(uid)),
  },
  activities: {
    listByDepartment: (departmentId) =>
      loadBackend().then((b) => b.activities.listByDepartment(departmentId)),
    subscribeByDepartment: (departmentId, onData, onError) =>
      createLazySubscription(
        (b) => b.activities.subscribeByDepartment(departmentId, onData, onError),
        (err) => {
          console.error('Erro ao iniciar sincronização de atividades:', err);
          onError?.(err instanceof Error ? err : new Error('Erro ao sincronizar atividades.'));
        }
      ),
    subscribeAssignedTasks: (uid, onData, onError) =>
      createLazySubscription(
        (b) => b.activities.subscribeAssignedTasks(uid, onData, onError),
        (err) => {
          console.error('Erro ao iniciar sincronização de tarefas atribuídas:', err);
          onError?.(err instanceof Error ? err : new Error('Erro ao sincronizar tarefas atribuídas.'));
        }
      ),
    countByDepartment: (departmentId) =>
      loadBackend().then((b) => b.activities.countByDepartment(departmentId)),
    create: (input, actorUid) => loadBackend().then((b) => b.activities.create(input, actorUid)),
    createBatch: (inputs, actorUid) =>
      loadBackend().then((b) => b.activities.createBatch(inputs, actorUid)),
    update: (id, patch) => loadBackend().then((b) => b.activities.update(id, patch)),
    archiveMany: (ids) => loadBackend().then((b) => b.activities.archiveMany(ids)),
    remove: (id) => loadBackend().then((b) => b.activities.remove(id)),
  },
  tools: {
    listAll: (defaults, accessibleDepartments) =>
      loadBackend().then((b) => b.tools.listAll(defaults, accessibleDepartments)),
    upsert: (tool) => loadBackend().then((b) => b.tools.upsert(tool)),
    toggleEnabled: (toolId, enabled, defaults) =>
      loadBackend().then((b) => b.tools.toggleEnabled(toolId, enabled, defaults)),
    remove: (toolId) => loadBackend().then((b) => b.tools.remove(toolId)),
  },
};
