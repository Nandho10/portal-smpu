export type DepartmentId = 'decater' | 'degeo';

export type UserRole = 'admin' | 'gestor' | 'servidor';

export type ServerType = 'cadastrador' | 'estagiario' | 'frente_de_trabalho' | 'diretor';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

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
  serverType?: ServerType;
  role: UserRole;
  departments: DepartmentId[];
  disabledTools: string[];
  active: boolean;
  approvalStatus?: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface SelfRegisterInput {
  nome: string;
  email: string;
  password: string;
  serverType: ServerType;
}

export interface CreateUserInput {
  nome: string;
  email: string;
  password: string;
  matricula?: string;
  cargo?: string;
  serverType?: ServerType;
  role: UserRole;
  departments: DepartmentId[];
  active?: boolean;
}

export interface UpdateUserInput {
  nome?: string;
  matricula?: string;
  cargo?: string;
  serverType?: ServerType;
  role?: UserRole;
  departments?: DepartmentId[];
  disabledTools?: string[];
  active?: boolean;
  approvalStatus?: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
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
  data: string; // YYYY-MM-DD (data de abertura/criação da tarefa)
  dataEntrega?: string; // YYYY-MM-DD (data em que a tarefa foi finalizada/entregue)
  entreguePor?: string; // UID do servidor que finalizou a tarefa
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
  departments?: DepartmentId[];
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

export function getToolDepartments(tool: Pick<ToolDefinition, 'departmentId' | 'departments'>): DepartmentId[] {
  if (Array.isArray(tool.departments)) {
    return tool.departments.filter((d): d is DepartmentId => d === 'decater' || d === 'degeo');
  }
  return [tool.departmentId];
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
    label: 'Finalizada',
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

export const SERVER_TYPE_LABELS: Record<ServerType, string> = {
  cadastrador: 'Cadastrador',
  estagiario: 'Estagiário',
  frente_de_trabalho: 'Frente de Trabalho',
  diretor: 'Diretor',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Diretor / Administrador',
  gestor: 'Gestor Departamental',
  servidor: 'Servidor Técnico',
};
