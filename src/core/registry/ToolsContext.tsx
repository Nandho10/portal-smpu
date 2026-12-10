import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { portalBackend } from '../repositories';
import { getAllDefaultTools } from './departments';
import { getToolDepartments, type DepartmentId, type ToolDefinition } from '../types';
import { useAuth } from '../auth/AuthContext';
import { getAccessibleDepartments, isAdmin } from '../auth/rbac';

interface ToolsContextValue {
  tools: ToolDefinition[];
  loading: boolean;
  refreshTools: () => Promise<void>;
  getDepartmentTools: (departmentId: DepartmentId, includeDisabled?: boolean) => ToolDefinition[];
  upsertTool: (tool: ToolDefinition) => Promise<void>;
  toggleTool: (toolId: string, enabled: boolean) => Promise<void>;
  removeTool: (toolId: string) => Promise<void>;
}

const ToolsContext = createContext<ToolsContextValue | null>(null);

export const ToolsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [tools, setTools] = useState<ToolDefinition[]>(() => getAllDefaultTools());
  const [loading, setLoading] = useState(false);

  const refreshTools = useCallback(async () => {
    const defaults = getAllDefaultTools();
    if (!user || !user.active) {
      setTools(defaults);
      return;
    }
    setLoading(true);
    try {
      const loaded = isAdmin(user)
        ? await portalBackend.tools.listAll(defaults)
        : await portalBackend.tools.listAll(defaults, getAccessibleDepartments(user));
      setTools(loaded);
    } catch (err) {
      console.error('Erro ao carregar catálogo de ferramentas:', err);
      setTools(defaults);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const defaults = getAllDefaultTools();
    if (!user || !user.active) {
      Promise.resolve().then(() => {
        if (active) setTools(defaults);
      });
      return () => {
        active = false;
      };
    }

    const load = async () => {
      setLoading(true);
      try {
        const loaded = isAdmin(user)
          ? await portalBackend.tools.listAll(defaults)
          : await portalBackend.tools.listAll(defaults, getAccessibleDepartments(user));
        if (active) setTools(loaded);
      } catch (err) {
        console.error('Erro ao carregar catálogo de ferramentas:', err);
        if (active) setTools(defaults);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const getDepartmentTools = useCallback(
    (departmentId: DepartmentId, includeDisabled = false) =>
      tools
        .filter(
          (t) =>
            getToolDepartments(t).includes(departmentId) && (includeDisabled || t.enabled)
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [tools]
  );

  const upsertTool = useCallback(async (tool: ToolDefinition) => {
    await portalBackend.tools.upsert(tool);
    setTools((prev) => {
      const idx = prev.findIndex((t) => t.id === tool.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = tool;
        return next.sort((a, b) => a.sortOrder - b.sortOrder);
      }
      return [...prev, tool].sort((a, b) => a.sortOrder - b.sortOrder);
    });
  }, []);

  const toggleTool = useCallback(async (toolId: string, enabled: boolean) => {
    const updated = await portalBackend.tools.toggleEnabled(toolId, enabled, getAllDefaultTools());
    setTools((prev) => prev.map((t) => (t.id === toolId ? updated : t)));
  }, []);

  const removeTool = useCallback(async (toolId: string) => {
    await portalBackend.tools.remove(toolId);
    setTools((prev) => prev.filter((t) => t.id !== toolId));
  }, []);

  const value = useMemo<ToolsContextValue>(
    () => ({
      tools,
      loading,
      refreshTools,
      getDepartmentTools,
      upsertTool,
      toggleTool,
      removeTool,
    }),
    [tools, loading, refreshTools, getDepartmentTools, upsertTool, toggleTool, removeTool]
  );

  return (
    <ToolsContext.Provider value={value}>
      {children}
    </ToolsContext.Provider>
  );
};

export function useTools(): ToolsContextValue {
  const ctx = useContext(ToolsContext);
  if (!ctx) {
    throw new Error('useTools deve ser utilizado dentro de ToolsProvider.');
  }
  return ctx;
}
