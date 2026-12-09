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

export const portalBackend: PortalBackend = {
  provider: activeProvider,
  auth: {
    getCurrentUser: () => loadBackend().then((b) => b.auth.getCurrentUser()),
    onAuthStateChange: (callback) => {
      let unsubscribed = false;
      let innerUnsub: (() => void) | null = null;

      loadBackend()
        .then((b) => {
          if (unsubscribed) return;
          innerUnsub = b.auth.onAuthStateChange(callback);
        })
        .catch((err) => {
          console.error('Erro ao inicializar provedor de autenticação:', err);
          if (!unsubscribed) callback(null);
        });

      return () => {
        unsubscribed = true;
        innerUnsub?.();
      };
    },
    signIn: (email, password) => loadBackend().then((b) => b.auth.signIn(email, password)),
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
    subscribeByDepartment: (departmentId, onData, onError) => {
      let unsubscribed = false;
      let innerUnsub: (() => void) | null = null;

      loadBackend()
        .then((b) => {
          if (unsubscribed) return;
          innerUnsub = b.activities.subscribeByDepartment(departmentId, onData, onError);
        })
        .catch((err) => {
          console.error('Erro ao iniciar sincronização de atividades:', err);
          if (!unsubscribed) {
            onError?.(err instanceof Error ? err : new Error('Erro ao sincronizar atividades.'));
          }
        });

      return () => {
        unsubscribed = true;
        innerUnsub?.();
      };
    },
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
