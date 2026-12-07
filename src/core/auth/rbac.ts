import { getToolDepartments, type ActivityRecord, type DepartmentId, type ToolDefinition, type UserProfile } from '../types';

export function isAdmin(user: UserProfile | null): boolean {
  return Boolean(user && user.active && user.role === 'admin');
}

export function canManageUsers(user: UserProfile | null): boolean {
  return isAdmin(user);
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
  if (user.role === 'admin') return true;
  if (!canAccessDepartment(user, activity.departmentId)) return false;
  return user.role === 'gestor' || activity.createdBy === user.uid;
}
