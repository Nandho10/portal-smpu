export type DepartmentId = 'decater' | 'degeo';

export type UserRole = 'admin' | 'gestor' | 'servidor';

export type ActivityStatus = 'pendente' | 'em_andamento' | 'concluida' | 'arquivada';

export type ToolIntegrationMode = 'internal' | 'embed' | 'external';

export type ToolIconName =
  | 'clipboard'
  | 'map'
  | 'layers'
  | 'database'
  | 'file-search'
  | 'compass'
  | 'wrench';

export interface UserProfile {
  uid: string;
  nome: string;
  email: string;
  matricula: string;
  cargo: string;
  role: UserRole;
  departments: DepartmentId[];
  disabledTools: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface CreateUserInput {
  nome: string;
  email: string;
  password: string;
  matricula?: string;
  cargo?: string;
  role: UserRole;
  departments: DepartmentId[];
  active?: boolean;
}

export interface UpdateUserInput {
  nome?: string;
  matricula?: string;
  cargo?: string;
  role?: UserRole;
  departments?: DepartmentId[];
  disabledTools?: string[];
  active?: boolean;
}

export interface ExtraColumnDefinition {
  key: string;
  label: string;
  type: 'text' | 'select' | 'number' | 'date';
  options?: string[];
  placeholder?: string;
  mono?: boolean;
}

export interface ActivityRecord {
  id: string;
  departmentId: DepartmentId;
  data: string; // YYYY-MM-DD
  atividade: string;
  origem: string;
  numero: string;
  inscricao: string;
  funcionarioId: string;
  funcionarioNome: string;
  status: ActivityStatus;
  descricao: string;
  observacoes: string;
  customFields: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type ActivityInput = Omit<ActivityRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>;

export interface ToolDefinition {
  id: string;
  departmentId: DepartmentId;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  category: string;
  iconName: ToolIconName;
  integrationMode: ToolIntegrationMode;
  routeOrUrl: string;
  enabled: boolean;
  badge?: string;
  sortOrder: number;
  isCore?: boolean;
}

export interface DepartmentModuleConfig {
  id: DepartmentId;
  sigla: string;
  name: string;
  tagline: string;
  description: string;
  coverImage: string;
  highlights: string[];
  suggestedActivities: string[];
  suggestedOrigens: string[];
  extraColumns: ExtraColumnDefinition[];
  defaultTools: ToolDefinition[];
}

export const ACTIVITY_STATUS_META: Record<
  ActivityStatus,
  { label: string; bgClass: string; textClass: string; dotClass: string }
> = {
  pendente: {
    label: 'Pendente',
    bgClass: 'bg-status-warning-bg border-status-warning-border',
    textClass: 'text-status-warning',
    dotClass: 'bg-status-warning-dot',
  },
  em_andamento: {
    label: 'Em andamento',
    bgClass: 'bg-status-info-bg border-status-info-border',
    textClass: 'text-status-info',
    dotClass: 'bg-status-info-dot',
  },
  concluida: {
    label: 'Concluída',
    bgClass: 'bg-status-success-bg border-status-success-border',
    textClass: 'text-status-success',
    dotClass: 'bg-status-success-dot',
  },
  arquivada: {
    label: 'Arquivada',
    bgClass: 'bg-status-neutral-bg border-status-neutral-border',
    textClass: 'text-status-neutral',
    dotClass: 'bg-status-neutral-dot',
  },
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  gestor: 'Gestor Departamental',
  servidor: 'Servidor Técnico',
};
