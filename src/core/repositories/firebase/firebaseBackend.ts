import {
  EmailAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices, withSecondaryAuth, withSecondaryFirebase } from '../../config/firebase';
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

const COLLECTIONS = {
  users: 'portal_users',
  activities: 'portal_activities',
  tools: 'portal_tools',
} as const;

async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const { db } = getFirebaseServices();
  const snap = await getDoc(doc(db, COLLECTIONS.users, uid));
  if (!snap.exists()) return null;
  const data = snap.data() as UserProfile;
  return { ...data, uid: snap.id };
}

export const firebaseBackend: PortalBackend = {
  provider: 'firebase',

  auth: {
    async getCurrentUser() {
      const { auth } = getFirebaseServices();
      if (!auth.currentUser) return null;
      const profile = await fetchUserProfile(auth.currentUser.uid);
      return profile && profile.active ? profile : null;
    },

    onAuthStateChange(callback) {
      const { auth } = getFirebaseServices();
      return onAuthStateChanged(auth, async (fbUser) => {
        if (!fbUser) {
          callback(null);
          return;
        }
        try {
          const profile = await fetchUserProfile(fbUser.uid);
          if (!profile || !profile.active) {
            await firebaseSignOut(auth);
            callback(null);
            return;
          }
          callback(profile);
        } catch (err) {
          console.error('Erro ao carregar perfil RBAC no Firestore:', err);
          callback(null);
        }
      });
    },

    async signIn(email, password, rememberMe = true) {
      const { auth } = getFirebaseServices();
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const profile = await fetchUserProfile(credential.user.uid);
      if (!profile) {
        await firebaseSignOut(auth);
        throw new Error(
          'Conta autenticada, mas sem perfil cadastrado em portal_users. Solicite liberação ao administrador.'
        );
      }
      if (!profile.active) {
        await firebaseSignOut(auth);
        if (profile.approvalStatus === 'pending') {
          throw new Error(
            'Seu cadastro ainda está aguardando aprovação do Diretor. Assim que for aprovado, seu acesso será liberado.'
          );
        }
        if (profile.approvalStatus === 'rejected') {
          throw new Error(
            'Sua solicitação de cadastro não foi aprovada. Contate a diretoria da SMPU para mais informações.'
          );
        }
        throw new Error('Usuário inativo. Contate o diretor ou administrador da SMPU.');
      }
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

      await withSecondaryFirebase(async ({ auth: secondaryAuth, db: secondaryDb }) => {
        let createdUser = null as Awaited<ReturnType<typeof createUserWithEmailAndPassword>>['user'] | null;
        try {
          const cred = await createUserWithEmailAndPassword(
            secondaryAuth,
            normalizedEmail,
            input.password
          );
          createdUser = cred.user;
          const now = new Date().toISOString();
          const pendingProfile: UserProfile = {
            uid: cred.user.uid,
            nome: trimmedName,
            email: normalizedEmail,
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
            createdBy: cred.user.uid,
          };

          await setDoc(doc(secondaryDb, COLLECTIONS.users, cred.user.uid), pendingProfile);
        } catch (err) {
          // Evita conta órfã no Auth se o documento em portal_users falhar
          if (createdUser) {
            await deleteUser(createdUser).catch(() => {});
          }
          const code = (err as { code?: string })?.code;
          if (code === 'auth/email-already-in-use') {
            throw new Error(
              'Este e-mail já possui cadastro. Caso ainda aguarde liberação, contate o Diretor ou utilize a opção de login.',
              { cause: err }
            );
          }
          if (code === 'auth/invalid-email') {
            throw new Error('O endereço de e-mail informado não é válido.', { cause: err });
          }
          if (code === 'auth/weak-password') {
            throw new Error('A senha é muito fraca. Utilize pelo menos 6 caracteres.', {
              cause: err,
            });
          }
          throw err;
        } finally {
          await firebaseSignOut(secondaryAuth).catch(() => {});
        }
      });
    },

    async signOut() {
      const { auth } = getFirebaseServices();
      await firebaseSignOut(auth);
    },

    async sendPasswordReset(email: string) {
      const { auth } = getFirebaseServices();
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
    },

    async changePassword(currentPassword: string, newPassword: string) {
      const { auth } = getFirebaseServices();
      const fbUser = auth.currentUser;
      if (!fbUser || !fbUser.email) {
        throw new Error('Sessão expirada. Faça login novamente para alterar sua senha.');
      }
      if (newPassword.length < 6) {
        throw new Error('A nova senha deve possuir no mínimo 6 caracteres.');
      }
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
    },
  },

  users: {
    async list() {
      const { db } = getFirebaseServices();
      const snap = await getDocs(collection(db, COLLECTIONS.users));
      return snap.docs
        .map((d) => ({ ...(d.data() as UserProfile), uid: d.id }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },

    async getById(uid) {
      return fetchUserProfile(uid);
    },

    async create(input: CreateUserInput, actorUid: string) {
      const { db } = getFirebaseServices();
      const newUid = await withSecondaryAuth(async (secondaryAuth) => {
        const cred = await createUserWithEmailAndPassword(
          secondaryAuth,
          input.email.trim().toLowerCase(),
          input.password
        );
        await firebaseSignOut(secondaryAuth);
        return cred.user.uid;
      });

      const now = new Date().toISOString();
      const departments: DepartmentId[] =
        input.role === 'admin' ? ['decater', 'degeo'] : Array.from(new Set(input.departments));

      const profile: UserProfile = {
        uid: newUid,
        nome: input.nome.trim(),
        email: input.email.trim().toLowerCase(),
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

      await setDoc(doc(db, COLLECTIONS.users, newUid), profile);
      return profile;
    },

    async update(uid: string, patch: UpdateUserInput) {
      const { db } = getFirebaseServices();
      const current = await fetchUserProfile(uid);
      if (!current) throw new Error('Usuário não encontrado.');

      const nextRole = patch.role ?? current.role;
      const nextDepartments =
        nextRole === 'admin'
          ? (['decater', 'degeo'] as DepartmentId[])
          : patch.departments
            ? Array.from(new Set(patch.departments))
            : current.departments;

      const updated: UserProfile = {
        ...current,
        ...patch,
        role: nextRole,
        departments: nextDepartments,
        updatedAt: new Date().toISOString(),
      };

      const updatePayload: Record<string, unknown> = {
        nome: updated.nome,
        matricula: updated.matricula,
        cargo: updated.cargo,
        role: updated.role,
        departments: updated.departments,
        disabledTools: updated.disabledTools,
        active: updated.active,
        updatedAt: updated.updatedAt,
      };

      if (updated.serverType) updatePayload.serverType = updated.serverType;
      if (updated.approvalStatus) updatePayload.approvalStatus = updated.approvalStatus;
      if (updated.approvedBy) updatePayload.approvedBy = updated.approvedBy;
      if (updated.approvedAt) updatePayload.approvedAt = updated.approvedAt;

      await updateDoc(doc(db, COLLECTIONS.users, uid), updatePayload);

      return updated;
    },

    async remove(uid: string) {
      const { db } = getFirebaseServices();
      await deleteDoc(doc(db, COLLECTIONS.users, uid));
    },
  },

  activities: {
    async listByDepartment(departmentId: DepartmentId) {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, COLLECTIONS.activities),
        where('departmentId', '==', departmentId)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...(d.data() as Omit<ActivityRecord, 'id'>), id: d.id }))
        .sort((a, b) => {
          if (a.data !== b.data) return b.data.localeCompare(a.data);
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
    },

    subscribeByDepartment(departmentId: DepartmentId, onData, onError) {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, COLLECTIONS.activities),
        where('departmentId', '==', departmentId)
      );
      return onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ ...(d.data() as Omit<ActivityRecord, 'id'>), id: d.id }))
            .sort((a, b) => {
              if (a.data !== b.data) return b.data.localeCompare(a.data);
              return (b.createdAt || '').localeCompare(a.createdAt || '');
            });
          onData(list);
        },
        (err) => {
          onError?.(err);
        }
      );
    },

    subscribeAssignedTasks(uid: string, onData, onError) {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, COLLECTIONS.activities),
        where('funcionarioId', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const list: ActivityRecord[] = snap.docs.map((d) => ({
            ...(d.data() as Omit<ActivityRecord, 'id'>),
            id: d.id,
          }));
          onData(list);
        },
        (err) => {
          onError?.(err);
        }
      );
    },

    async countByDepartment(departmentId: DepartmentId) {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, COLLECTIONS.activities),
        where('departmentId', '==', departmentId)
      );
      const snapshot = await getCountFromServer(q);
      return snapshot.data().count;
    },

    async create(input: ActivityInput, actorUid: string) {
      const { db } = getFirebaseServices();
      const now = new Date().toISOString();
      const payload = {
        ...input,
        createdAt: now,
        updatedAt: now,
        createdBy: actorUid,
      };
      const ref = await addDoc(collection(db, COLLECTIONS.activities), payload);
      return { ...payload, id: ref.id };
    },

    async createBatch(inputs: ActivityInput[], actorUid: string) {
      if (inputs.length === 0) return [];
      const { db } = getFirebaseServices();
      const colRef = collection(db, COLLECTIONS.activities);
      const now = new Date().toISOString();
      const created: ActivityRecord[] = [];
      const CHUNK_SIZE = 450;

      for (let offset = 0; offset < inputs.length; offset += CHUNK_SIZE) {
        const chunk = inputs.slice(offset, offset + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((input) => {
          const docRef = doc(colRef);
          const payload = {
            ...input,
            createdAt: now,
            updatedAt: now,
            createdBy: actorUid,
          };
          batch.set(docRef, payload);
          created.push({ ...payload, id: docRef.id });
        });
        await batch.commit();
      }

      return created;
    },

    async update(id: string, patch: Partial<ActivityInput>) {
      const { db } = getFirebaseServices();
      const ref = doc(db, COLLECTIONS.activities, id);
      const updatedAt = new Date().toISOString();
      await updateDoc(ref, { ...patch, updatedAt });
      const snap = await getDoc(ref);
      return { ...(snap.data() as Omit<ActivityRecord, 'id'>), id: snap.id };
    },

    async archiveMany(ids: string[]) {
      if (ids.length === 0) return;
      const { db } = getFirebaseServices();
      const updatedAt = new Date().toISOString();
      const CHUNK_SIZE = 450;

      for (let offset = 0; offset < ids.length; offset += CHUNK_SIZE) {
        const chunk = ids.slice(offset, offset + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.update(doc(db, COLLECTIONS.activities, id), {
            status: 'arquivada',
            updatedAt,
          });
        });
        await batch.commit();
      }
    },

    async remove(id: string) {
      const { db } = getFirebaseServices();
      await deleteDoc(doc(db, COLLECTIONS.activities, id));
    },
  },

  tools: {
    async listAll(defaults: ToolDefinition[], accessibleDepartments?: DepartmentId[]) {
      const { db } = getFirebaseServices();
      const colRef = collection(db, COLLECTIONS.tools);
      const map = new Map<string, ToolDefinition>();
      defaults.forEach((tool) => map.set(tool.id, tool));

      const docsById = new Map<string, Partial<ToolDefinition>>();

      if (!accessibleDepartments) {
        const snap = await getDocs(colRef);
        snap.docs.forEach((d) => {
          docsById.set(d.id, d.data() as Partial<ToolDefinition>);
        });
      } else {
        const uniqueDepts = Array.from(new Set(accessibleDepartments));
        if (uniqueDepts.length > 0) {
          const queries = uniqueDepts.flatMap((dept) => [
            getDocs(query(colRef, where('departmentId', '==', dept))),
            getDocs(query(colRef, where('departments', 'array-contains', dept))),
          ]);
          const results = await Promise.allSettled(queries);
          let fulfilledCount = 0;
          let firstError: unknown = null;

          results.forEach((res) => {
            if (res.status === 'fulfilled') {
              fulfilledCount += 1;
              res.value.docs.forEach((d) => {
                docsById.set(d.id, d.data() as Partial<ToolDefinition>);
              });
            } else if (!firstError) {
              firstError = res.reason;
            }
          });

          if (fulfilledCount === 0 && firstError) {
            throw firstError;
          }
        }
      }

      docsById.forEach((data, docId) => {
        const base = map.get(docId);
        const departmentId = data.departmentId ?? base?.departmentId ?? 'decater';
        const departments = Array.isArray(data.departments)
          ? data.departments.filter((dept): dept is DepartmentId => dept === 'decater' || dept === 'degeo')
          : base?.departments ?? [departmentId];
        map.set(docId, {
          id: docId,
          departmentId,
          departments,
          slug: data.slug ?? base?.slug ?? docId,
          name: data.name ?? base?.name ?? docId,
          shortName: base?.shortName ?? data.name ?? docId,
          description: data.description ?? base?.description ?? '',
          category: base?.category ?? 'Ferramenta Departamental',
          iconName: base?.iconName ?? 'wrench',
          integrationMode: data.integrationMode ?? base?.integrationMode ?? 'external',
          routeOrUrl: data.routeOrUrl ?? base?.routeOrUrl ?? '',
          enabled: data.enabled ?? base?.enabled ?? true,
          badge: base?.badge,
          sortOrder: data.sortOrder ?? base?.sortOrder ?? 10,
          isCore: base?.isCore ?? false,
        });
      });

      return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
    },

    async upsert(tool: ToolDefinition) {
      const { db } = getFirebaseServices();
      const departments = Array.isArray(tool.departments)
        ? Array.from(new Set(tool.departments.filter((d): d is DepartmentId => d === 'decater' || d === 'degeo')))
        : [tool.departmentId];
      // Serializa estritamente os campos validados por firestore.rules
      await setDoc(doc(db, COLLECTIONS.tools, tool.id), {
        id: tool.id,
        departmentId: tool.departmentId,
        departments,
        slug: tool.slug,
        name: tool.name,
        description: tool.description,
        integrationMode: tool.integrationMode,
        routeOrUrl: tool.routeOrUrl,
        enabled: tool.enabled,
        sortOrder: tool.sortOrder,
        updatedAt: new Date().toISOString(),
      });
      return { ...tool, departments };
    },

    async toggleEnabled(toolId: string, enabled: boolean, defaults: ToolDefinition[]) {
      const all = await this.listAll(defaults);
      const target = all.find((t) => t.id === toolId);
      if (!target) throw new Error('Ferramenta não encontrada.');
      const updated: ToolDefinition = { ...target, enabled };
      await this.upsert(updated);
      return updated;
    },

    async remove(toolId: string) {
      const { db } = getFirebaseServices();
      await deleteDoc(doc(db, COLLECTIONS.tools, toolId));
    },
  },
};
