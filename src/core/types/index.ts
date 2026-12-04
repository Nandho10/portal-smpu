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
  accentColor: string;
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
    bgClass: 'bg-amber-50 border-amber-200',
    textClass: 'text-amber-800',
    dotClass: 'bg-amber-500',
  },
  em_andamento: {
    label: 'Em andamento',
    bgClass: 'bg-blue-50 border-blue-200',
    textClass: 'text-brand-dark',
    dotClass: 'bg-brand-primary',
  },
  concluida: {
    label: 'Concluída',
    bgClass: 'bg-emerald-50 border-emerald-200',
    textClass: 'text-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  arquivada: {
    label: 'Arquivada',
    bgClass: 'bg-slate-100 border-slate-200',
    textClass: 'text-slate-700',
    dotClass: 'bg-slate-400',
  },
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  gestor: 'Gestor Departamental',
  servidor: 'Servidor Técnico',
};
