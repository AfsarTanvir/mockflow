import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  changeProfileRole,
  deleteCompany,
  deleteProfile,
  getCompanies,
  getEndpoints,
  getImpersonations,
  getProfiles,
  getProjects,
  getRequestLogs,
  getStats,
  getTeams,
  getUsers,
  reactivateProfile,
  suspendProfile,
  transferOwnership,
  updateCompany,
} from '@/services/admin';
import { startImpersonation } from '@/lib/impersonation';
import { QueryKey } from '@/types/query-key.enum';
import type { UpdateCompanyInput } from '@/schema/companies';
import type {
  AdminEndpointListParams,
  AdminListParams,
  AdminProfileListParams,
  AdminRequestLogListParams,
} from '@/types/admin';
import type { ProfileRole } from '@/types';

const LIST_STALE_TIME = 30 * 1000;

/* ------------------------------- reads ------------------------------- */
export const useAdminStats = () =>
  useQuery({ queryKey: [QueryKey.ADMIN_STATS], queryFn: getStats, staleTime: LIST_STALE_TIME });

export const useAdminUsers = (params: AdminListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_USERS, params],
    queryFn: () => getUsers(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminCompanies = (params: AdminListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_COMPANIES, params],
    queryFn: () => getCompanies(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminProfiles = (params: AdminProfileListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_PROFILES, params],
    queryFn: () => getProfiles(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminTeams = (params: AdminListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_TEAMS, params],
    queryFn: () => getTeams(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminProjects = (params: AdminListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_PROJECTS, params],
    queryFn: () => getProjects(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminEndpoints = (params: AdminEndpointListParams) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_ENDPOINTS, params],
    queryFn: () => getEndpoints(params),
    staleTime: LIST_STALE_TIME,
  });

export const useAdminImpersonations = (
  params: Pick<AdminListParams, 'page' | 'perPage' | 'search'>
) =>
  useQuery({
    queryKey: [QueryKey.ADMIN_IMPERSONATIONS, params],
    queryFn: () => getImpersonations(params),
    staleTime: LIST_STALE_TIME,
  });

/**
 * The log firehose. Cursor-paginated, so pages accumulate instead of replacing
 * each other — the caller picks which page of `data.pages` to render.
 */
export const useAdminRequestLogs = (params: Omit<AdminRequestLogListParams, 'cursor'>) =>
  useInfiniteQuery({
    queryKey: [QueryKey.ADMIN_REQUEST_LOGS, params],
    queryFn: ({ pageParam }) => getRequestLogs({ ...params, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor,
    staleTime: LIST_STALE_TIME,
  });

/* ---------------------------- mutations ------------------------------ */
export const useAdminUpdateCompany = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCompanyInput }) => updateCompany(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_COMPANIES] }),
  });
};

export const useAdminDeleteCompany = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCompany(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_COMPANIES] });
      qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_STATS] });
    },
  });
};

export const useAdminTransferOwnership = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, newOwnerProfileId }: { id: string; newOwnerProfileId: string }) =>
      transferOwnership(id, { newOwnerProfileId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_COMPANIES] });
      qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_PROFILES] });
    },
  });
};

export const useAdminSuspendProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => suspendProfile(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_PROFILES] }),
  });
};

export const useAdminReactivateProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reactivateProfile(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_PROFILES] }),
  });
};

export const useAdminDeleteProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProfile(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_PROFILES] }),
  });
};

export const useAdminChangeProfileRole = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: Exclude<ProfileRole, 'owner'> }) =>
      changeProfileRole(id, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QueryKey.ADMIN_PROFILES] }),
  });
};

export const useAdminImpersonate = () => useMutation({ mutationFn: startImpersonation });
