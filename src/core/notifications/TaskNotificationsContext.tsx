import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useAuth } from '../auth/AuthContext';
import { isActivityClosed } from '../auth/rbac';
import { getFirebaseServices } from '../config/firebase';
import { portalBackend } from '../repositories';
import type { ActivityRecord, DepartmentId } from '../types';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

interface TaskNotificationsContextValue {
  assignedTasks: ActivityRecord[];
  unreadIds: Set<string>;
  unreadCount: number;
  browserPermission: BrowserNotificationPermission;
  requestBrowserPermission: () => Promise<BrowserNotificationPermission>;
  markTaskSeen: (taskId: string) => void;
  markAllSeen: () => void;
  latestToast: ActivityRecord | null;
  dismissToast: () => void;
}

const TaskNotificationsContext = createContext<TaskNotificationsContextValue | null>(null);

function getBrowserPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function getSeenStorageKey(uid: string): string {
  return `portal_smpu_seen_task_ids_${uid}`;
}

function loadSeenIds(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(getSeenStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignora erro de localStorage
  }
  return new Set();
}

function saveSeenIds(uid: string, ids: Set<string>) {
  try {
    // Limita a 300 IDs mais recentes para não inflar o localStorage
    const arr = Array.from(ids).slice(-300);
    localStorage.setItem(getSeenStorageKey(uid), JSON.stringify(arr));
  } catch {
    // ignora erro de localStorage
  }
}

function fireNativeDesktopNotification(task: ActivityRecord) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const deptLabel = task.departmentId.toUpperCase();
    const details = [task.atividade, task.numero ? `Nº ${task.numero}` : '', task.origem]
      .filter(Boolean)
      .join(' • ');

    const notification = new Notification(`Nova tarefa atribuída (${deptLabel})`, {
      body: details || 'Você recebeu uma nova tarefa no Portal SMPU.',
      icon: '/assets/branding/brasao-pmi.png',
      badge: '/assets/branding/brasao-pmi.png',
      tag: `smpu-task-${task.id}`,
    });

    notification.onclick = () => {
      window.focus();
      window.location.href = `/${task.departmentId}/atividades?mine=1`;
      notification.close();
    };
  } catch {
    // Alguns navegadores móveis bloqueiam `new Notification` sem Service Worker
  }
}

export const TaskNotificationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, provider } = useAuth();
  const [assignedTasks, setAssignedTasks] = useState<ActivityRecord[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());
  const [browserPermission, setBrowserPermission] = useState<BrowserNotificationPermission>(
    getBrowserPermission
  );
  const [latestToast, setLatestToast] = useState<ActivityRecord | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const triggerToast = useCallback((task: ActivityRecord) => {
    setLatestToast(task);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setLatestToast((curr) => (curr?.id === task.id ? null : curr));
    }, 9000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Sincroniza permissão do navegador caso o usuário altere nas configurações
  useEffect(() => {
    const syncPermission = () => setBrowserPermission(getBrowserPermission());
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  // Carrega IDs já vistos ao trocar de usuário
  useEffect(() => {
    if (!user) {
      setAssignedTasks([]);
      setSeenIds(new Set());
      knownIdsRef.current = new Set();
      initializedRef.current = false;
      setLatestToast(null);
      return;
    }
    setSeenIds(loadSeenIds(user.uid));
    knownIdsRef.current = new Set();
    initializedRef.current = false;
  }, [user?.uid]);

  // Processa lista de tarefas atribuídas ao usuário e dispara notificações para novidades em tempo real
  const handleSnapshotTasks = useCallback(
    (rawTasks: ActivityRecord[]) => {
      if (!user) return;
      const openTasks = rawTasks
        .filter((t) => !isActivityClosed(t.status))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      if (!initializedRef.current) {
        initializedRef.current = true;
        knownIdsRef.current = new Set(openTasks.map((t) => t.id));
        setAssignedTasks(openTasks);
        return;
      }

      const newlyArrived = openTasks.filter(
        (t) => !knownIdsRef.current.has(t.id) && t.createdBy !== user.uid
      );

      knownIdsRef.current = new Set(openTasks.map((t) => t.id));
      setAssignedTasks(openTasks);

      if (newlyArrived.length > 0) {
        // Notifica cada nova tarefa atribuída em tempo real
        newlyArrived.slice(0, 3).forEach((task) => {
          fireNativeDesktopNotification(task);
        });
        triggerToast(newlyArrived[0]);
      }
    },
    [triggerToast, user]
  );

  // Listener em tempo real (Firestore onSnapshot no modo Firebase; polling leve no modo Local)
  useEffect(() => {
    if (!user || !user.active) return;

    if (provider === 'firebase') {
      const { db } = getFirebaseServices();
      const q = query(
        collection(db, 'portal_activities'),
        where('funcionarioId', '==', user.uid)
      );

      const unsubscribe = onSnapshot(
        q,
        (snap) => {
          const list: ActivityRecord[] = snap.docs.map((d) => ({
            ...(d.data() as Omit<ActivityRecord, 'id'>),
            id: d.id,
          }));
          handleSnapshotTasks(list);
        },
        (err) => {
          console.warn('Listener de notificações de tarefas indisponível:', err.message);
        }
      );

      return () => unsubscribe();
    }

    // Fallback no modo local (demo)
    let cancelled = false;
    const pollLocal = async () => {
      try {
        const depts: DepartmentId[] =
          user.role === 'admin' ? ['decater', 'degeo'] : user.departments;
        const lists = await Promise.all(
          depts.map((dept) => portalBackend.activities.listByDepartment(dept))
        );
        if (cancelled) return;
        const mine = lists.flat().filter((a) => a.funcionarioId === user.uid);
        handleSnapshotTasks(mine);
      } catch {
        // ignora erro no modo demo
      }
    };
    pollLocal();
    const interval = window.setInterval(pollLocal, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [handleSnapshotTasks, provider, user]);

  const requestBrowserPermission = useCallback(async (): Promise<BrowserNotificationPermission> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    setBrowserPermission(result);
    if (result === 'granted') {
      try {
        new Notification('Notificações do Portal SMPU ativadas', {
          body: 'Você será avisado aqui no Windows sempre que a Diretoria direcionar uma nova tarefa para você.',
          icon: '/assets/branding/brasao-pmi.png',
          tag: 'smpu-welcome',
        });
      } catch {
        // ignora se navegador restringir
      }
    }
    return result;
  }, []);

  const markTaskSeen = useCallback(
    (taskId: string) => {
      if (!user) return;
      setSeenIds((prev) => {
        if (prev.has(taskId)) return prev;
        const next = new Set(prev);
        next.add(taskId);
        saveSeenIds(user.uid, next);
        return next;
      });
    },
    [user]
  );

  const markAllSeen = useCallback(() => {
    if (!user) return;
    setSeenIds((prev) => {
      const next = new Set(prev);
      assignedTasks.forEach((t) => next.add(t.id));
      saveSeenIds(user.uid, next);
      return next;
    });
  }, [assignedTasks, user]);

  const unreadIds = useMemo(() => {
    const set = new Set<string>();
    assignedTasks.forEach((t) => {
      if (!seenIds.has(t.id)) set.add(t.id);
    });
    return set;
  }, [assignedTasks, seenIds]);

  const value = useMemo<TaskNotificationsContextValue>(
    () => ({
      assignedTasks,
      unreadIds,
      unreadCount: unreadIds.size,
      browserPermission,
      requestBrowserPermission,
      markTaskSeen,
      markAllSeen,
      latestToast,
      dismissToast: () => setLatestToast(null),
    }),
    [
      assignedTasks,
      unreadIds,
      browserPermission,
      requestBrowserPermission,
      markTaskSeen,
      markAllSeen,
      latestToast,
    ]
  );

  return (
    <TaskNotificationsContext.Provider value={value}>
      {children}
    </TaskNotificationsContext.Provider>
  );
};

export function useTaskNotifications(): TaskNotificationsContextValue {
  const ctx = useContext(TaskNotificationsContext);
  if (!ctx) {
    throw new Error('useTaskNotifications deve ser utilizado dentro de TaskNotificationsProvider.');
  }
  return ctx;
}
