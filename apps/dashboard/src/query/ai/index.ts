import { useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteAiConnection,
  deleteAiConversation,
  getAiConnections,
  getAiConversation,
  getAiConversations,
  getAiModels,
  saveAiConnection,
  updateAiConnection,
  updateAiConversation,
} from '@/services/ai';
import { getIdleRun, getRun, NEW_CHAT, subscribeRuns } from '@/lib/assistant-runs';
import { QueryKey } from '@/types/query-key.enum';
import type { AiChat, AiConversation } from '@/types/ai';

export const useAiConnections = () =>
  useQuery({ queryKey: [QueryKey.AI_CONNECTIONS], queryFn: getAiConnections });

export const useAiModels = (connectionId: string) =>
  useQuery({
    queryKey: [QueryKey.AI_MODELS, connectionId],
    queryFn: () => getAiModels(connectionId),
    staleTime: 60 * 60 * 1000,
  });

export const useSaveAiConnection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { showsError: true },
    mutationFn: saveAiConnection,
    onSuccess: ({ connection, models }) => {
      queryClient.setQueryData([QueryKey.AI_MODELS, connection.id], models);
      return queryClient.invalidateQueries({ queryKey: [QueryKey.AI_CONNECTIONS] });
    },
  });
};

export const useUpdateAiConnection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; model?: string; isActive?: true }) =>
      updateAiConnection(id, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [QueryKey.AI_CONNECTIONS] }),
  });
};

export const useDeleteAiConnection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAiConnection,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [QueryKey.AI_CONNECTIONS] }),
  });
};

export const useAiConversations = () =>
  useQuery({ queryKey: [QueryKey.AI_CONVERSATIONS], queryFn: getAiConversations });

export const useAiConversation = (id: string | null) =>
  useQuery({
    queryKey: [QueryKey.AI_CONVERSATION, id],
    queryFn: () => getAiConversation(id!),
    enabled: !!id,
  });

export const useUpdateAiConversation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; title?: string; autoApprove?: boolean }) =>
      updateAiConversation(id, body),
    onSuccess: (conversation) => {
      queryClient.setQueryData<AiChat>(
        [QueryKey.AI_CONVERSATION, conversation.id],
        (chat) => chat && { ...chat, conversation }
      );
      queryClient.setQueryData<AiConversation[]>([QueryKey.AI_CONVERSATIONS], (list) =>
        list?.map((c) => (c.id === conversation.id ? conversation : c))
      );
    },
  });
};

export const useDeleteAiConversation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAiConversation,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: [QueryKey.AI_CONVERSATION, id] });
      queryClient.setQueryData<AiConversation[]>([QueryKey.AI_CONVERSATIONS], (list) =>
        list?.filter((c) => c.id !== id)
      );
    },
  });
};

/** What the assistant is doing in this chat right now. */
export const useAssistantRun = (chatId: string | null) =>
  useSyncExternalStore(subscribeRuns, () => getRun(chatId ?? NEW_CHAT), getIdleRun);
