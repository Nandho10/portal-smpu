import type {
  ActivityInput,
  ActivityRecord,
  CreateUserInput,
  DepartmentId,
  SelfRegisterInput,
  ToolDefinition,
  UpdateUserInput,
  UserProfile,
} from '../types';
import type { BackendProviderType } from '../config/env';

export interface AuthRepository {
  getCurrentUser(): Promise<UserProfile | null>;
  onAuthStateChange(callback: (user: UserProfile | null) => void): () => void;
  signIn(email: string, password: string, rememberMe?: boolean): Promise<UserProfile>;
  register(input: SelfRegisterInput): Promise<void>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
}

export interface UserRepository {
  list(): Promise<UserProfile[]>;
  getById(uid: string): Promise<UserProfile | null>;
  create(input: CreateUserInput, actorUid: string): Promise<UserProfile>;
  update(uid: string, patch: UpdateUserInput): Promise<UserProfile>;
  remove(uid: string): Promise<void>;
}

export interface ActivityRepository {
  listByDepartment(departmentId: DepartmentId): Promise<ActivityRecord[]>;
  subscribeByDepartment(
    departmentId: DepartmentId,
    onData: (records: ActivityRecord[]) => void,
    onError?: (error: Error) => void
  ): () => void;
  subscribeAssignedTasks(
    uid: string,
    onData: (records: ActivityRecord[]) => void,
    onError?: (error: Error) => void
  ): () => void;
  countByDepartment(departmentId: DepartmentId): Promise<number>;
  create(input: ActivityInput, actorUid: string): Promise<ActivityRecord>;
  createBatch(inputs: ActivityInput[], actorUid: string): Promise<ActivityRecord[]>;
  update(id: string, patch: Partial<ActivityInput>): Promise<ActivityRecord>;
  archiveMany(ids: string[]): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface ToolRepository {
  listAll(defaults: ToolDefinition[], accessibleDepartments?: DepartmentId[]): Promise<ToolDefinition[]>;
  upsert(tool: ToolDefinition): Promise<ToolDefinition>;
  toggleEnabled(toolId: string, enabled: boolean, defaults: ToolDefinition[]): Promise<ToolDefinition>;
  remove(toolId: string): Promise<void>;
}

export interface PortalBackend {
  provider: BackendProviderType;
  auth: AuthRepository;
  users: UserRepository;
  activities: ActivityRepository;
  tools: ToolRepository;
}
