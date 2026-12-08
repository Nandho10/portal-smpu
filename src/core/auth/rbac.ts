import { getToolDepartments, type ActivityRecord, type DepartmentId, type ToolDefinition, type UserProfile } from '../types';

export function isAdmin(user: UserProfile | null): boolean {
  return Boolean(user && user.active && user.role === 'admin');
}

export function isDirector(user: UserProfile | null): boolean {
  return Boolean(user && user.active && (user.role === 'admin' || user.serverType === 'diretor'));
}

export function canManageUsers(user: UserProfile | null): boolean {
  return isAdmin(user);
}

export function canViewIndicators(user: UserProfile | null): boolean {
  return isDirector(user);
}

export function canCreateActivity(user: UserProfile | null): boolean {
  return isDirector(user);
}

export function canCloseActivity(user: UserProfile | null): boolean {
  return isDirector(user);
}

export function canReopenActivity(user: UserProfile | null): boolean {
  return isDirector(user);
}

export function canArchiveActivity(user: UserProfile | null): boolean {
  return isDirector(user);
}

export function isActivityAssignedToUser(
  user: UserProfile | null,
  activity: Pick<ActivityRecord, 'funcionarioId' | 'funcionarioNome'>
): boolean {
  if (!user) return false;
  if (activity.funcionarioId) {
    return activity.funcionarioId === user.uid;
  }
  return (
    Boolean(activity.funcionarioNome) &&
    activity.funcionarioNome.trim().toLowerCase() === user.nome.trim().toLowerCase()
  );
}

export function isActivityClosed(status: ActivityRecord['status']): boolean {
  return status === 'concluida' || status === 'arquivada';
}

export function canDeliverActivity(user: UserProfile | null, activity: ActivityRecord): boolean {
  if (!user || !user.active) return false;
  if (isActivityClosed(activity.status)) return false;
  if (!canAccessDepartment(user, activity.departmentId)) return false;
  if (isDirector(user)) return true;
  return isActivityAssignedToUser(user, activity);
}

export function getAccessibleDepartments(user: UserProfile | null): DepartmentId[] {
  if (!user || !user.active) return [];
  if (user.role === 'admin') return ['decater', 'degeo'];
  return user.departments.filter((d): d is DepartmentId => d === 'decater' || d === 'degeo');
}

export function canAccessDepartment(user: UserProfile | null, departmentId: DepartmentId): boolean {
  return getAccessibleDepartments(user).includes(departmentId);
}

export function canAccessTool(user: UserProfile | null, tool: ToolDefinition): boolean {
  if (!user || !user.active) return false;
  if (!tool.enabled && user.role !== 'admin') return false;
  const toolDepts = getToolDepartments(tool);
  if (toolDepts.length === 0) return false;
  if (!toolDepts.some((dept) => canAccessDepartment(user, dept))) return false;
  if (user.disabledTools?.includes(tool.id)) return false;
  return true;
}

export function canDeleteActivity(user: UserProfile | null, activity: ActivityRecord): boolean {
  if (!user || !user.active) return false;
  if (!isDirector(user)) return false;
  return canAccessDepartment(user, activity.departmentId);
}

export function canEditActivity(user: UserProfile | null, activity: ActivityRecord): boolean {
  if (!user || !user.active) return false;
  if (!canAccessDepartment(user, activity.departmentId)) return false;
  if (isDirector(user)) return true;
  return !isActivityClosed(activity.status) && isActivityAssignedToUser(user, activity);
}
