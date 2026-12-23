"use client";

import { useEffect } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { studyAssistantService as service } from "@/services/student/study-assistant.service";
import { useAuthStore } from "@/store/auth";
import { useAssistantOutbox } from "@/store/study-assistant";
import {
  errorMessage,
  failureMessage,
  failureState,
  isConversationId,
  mergeConversation,
  mergeReply,
  outboxKey,
  sortedMessages,
} from "@/lib/study-assistant.mjs";

export const assistantKeys = {
  conversations: (userId) => ["study-assistant", userId, "conversations"],
  conversation: (userId, id) => ["study-assistant", userId, "conversation", id],
  messages: (userId, id) => ["study-assistant", userId, "messages", id],
  usage: (userId) => ["study-assistant", userId, "usage"],
};
const queryRetry = (count, error) =>
  count < 1 &&
  ![400, 401, 403, 404, 409, 429].includes(error?.response?.status);
const outbox = () => useAssistantOutbox.getState();

export function useStudyAssistant(conversationId) {
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const ready = !!userId && user?.role === "STUDENT";
  const validId = isConversationId(conversationId);
  const queryClient = useQueryClient();
  const pendingSends = useMutationState({
    filters: {
      mutationKey: ["study-assistant", userId, "send"],
      status: "pending",
    },
    select: (mutation) => mutation.state.variables,
  });
  const entry = useAssistantOutbox(
    (state) => state.entries[outboxKey(userId, conversationId)],
  );

  useEffect(() => {
    useAssistantOutbox.persist.rehydrate();
  }, []);

  const conversations = useInfiniteQuery({
    queryKey: assistantKeys.conversations(userId),
    enabled: ready,
    queryFn: ({ pageParam, signal }) =>
      service.listConversations({ cursor: pageParam, limit: 20 }, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.meta?.nextCursor ?? undefined,
    staleTime: 30000,
    retry: queryRetry,
  });
  const conversation = useQuery({
    queryKey: assistantKeys.conversation(userId, conversationId),
    enabled: ready && validId,
    queryFn: ({ signal }) => service.getConversation(conversationId, signal),
    retry: queryRetry,
    staleTime: 30000,
  });
  const messages = useInfiniteQuery({
    queryKey: assistantKeys.messages(userId, conversationId),
    enabled: ready && validId && conversation.isSuccess,
    queryFn: ({ pageParam, signal }) =>
      service.listMessages(
        conversationId,
        { cursor: pageParam, limit: 40 },
        signal,
      ),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.meta?.nextCursor ?? undefined,
    retry: queryRetry,
    staleTime: 15000,
    refetchInterval: (query) => {
      if (query.state.error?.response?.status === 429) return 60000;
      if ([401, 403, 404].includes(query.state.error?.response?.status))
        return false;
      const rows = query.state.data?.pages.flatMap((page) => page.data) ?? [];
      return rows.some((row) => row.status === "PENDING") ||
        (entry && entry.status !== "failed")
        ? 15000
        : rows.some((row) => row.status === "UNKNOWN")
          ? 60000
          : false;
    },
    refetchIntervalInBackground: false,
  });
  const usage = useQuery({
    queryKey: assistantKeys.usage(userId),
    enabled: ready,
    queryFn: ({ signal }) => service.getUsage(signal),
    retry: queryRetry,
    staleTime: 30000,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
  });

  const create = useMutation({
    mutationFn: ({ title }) => service.createConversation(title),
    retry: false,
    onSuccess: (value, { userId: owner }) => {
      queryClient.setQueryData(
        assistantKeys.conversation(owner, value.id),
        value,
      );
      queryClient.setQueryData(assistantKeys.messages(owner, value.id), {
        pages: [{ data: [], meta: { hasMore: false, nextCursor: null } }],
        pageParams: [undefined],
      });
      queryClient.setQueryData(assistantKeys.conversations(owner), (old) =>
        mergeConversation(old, value),
      );
    },
  });
  const rename = useMutation({
    mutationFn: ({ id, title }) => service.renameConversation(id, title),
    retry: false,
    onSuccess: (value, { userId: owner }) => {
      queryClient.setQueryData(
        assistantKeys.conversation(owner, value.id),
        value,
      );
      queryClient.setQueryData(assistantKeys.conversations(owner), (old) =>
        mergeConversation(old, value),
      );
    },
  });
  const remove = useMutation({
    mutationFn: ({ id }) => service.deleteConversation(id),
    retry: false,
    onSuccess: (_, { id, userId: owner }) => {
      outbox().remove(owner, id);
      queryClient.removeQueries({
        queryKey: assistantKeys.conversation(owner, id),
      });
      queryClient.removeQueries({
        queryKey: assistantKeys.messages(owner, id),
      });
      queryClient.resetQueries({
        queryKey: assistantKeys.conversations(owner),
        exact: true,
      });
    },
  });
  const send = useMutation({
    mutationKey: ["study-assistant", userId, "send"],
    mutationFn: ({ conversationId: id, message, requestId, userId: owner }) =>
      service.sendMessage(id, message, requestId, {
        userId: owner,
        onDelta: (partialText) =>
          outbox().patch(owner, id, { partialText }, requestId),
      }),
    retry: false,
    onMutate: (variables) => {
      const previous =
        outbox().entries[outboxKey(variables.userId, variables.conversationId)];
      outbox().put({
        ...variables,
        status: "sending",
        error: null,
        partialText:
          previous?.requestId === variables.requestId
            ? previous.partialText
            : undefined,
        createdAt:
          outbox().entries[
            outboxKey(variables.userId, variables.conversationId)
          ]?.createdAt ?? new Date().toISOString(),
      });
    },
    onSuccess: (reply, variables) => {
      const { userId: owner, conversationId: id } = variables;
      queryClient.setQueryData(assistantKeys.messages(owner, id), (old) =>
        mergeReply(old, reply),
      );
      outbox().remove(owner, id, variables.requestId);
      const detail = queryClient.getQueryData(
        assistantKeys.conversation(owner, id),
      );
      if (detail)
        queryClient.setQueryData(assistantKeys.conversations(owner), (old) =>
          mergeConversation(old, {
            ...detail,
            updatedAt: reply.assistantMessage.updatedAt,
          }),
        );
      queryClient.invalidateQueries({ queryKey: assistantKeys.usage(owner) });
    },
    onError: (error, variables) => {
      outbox().patch(
        variables.userId,
        variables.conversationId,
        {
          status: failureState(error),
          error: errorMessage(error),
          ...([400, 403, 422, 429].includes(error?.response?.status)
            ? { partialText: "" }
            : {}),
        },
        variables.requestId,
      );
      queryClient.invalidateQueries({
        queryKey: assistantKeys.messages(
          variables.userId,
          variables.conversationId,
        ),
      });
      queryClient.invalidateQueries({
        queryKey: assistantKeys.usage(variables.userId),
      });
    },
  });

  useEffect(() => {
    if (!entry || !messages.data) return;
    const answer = sortedMessages(messages.data.pages).find(
      (row) => row.role === "ASSISTANT" && row.requestId === entry.requestId,
    );
    if (answer?.status === "COMPLETED") {
      outbox().remove(userId, conversationId, entry.requestId);
      queryClient.invalidateQueries({ queryKey: assistantKeys.usage(userId) });
    } else if (answer?.status === "FAILED" && entry.status !== "failed") {
      outbox().patch(
        userId,
        conversationId,
        {
          status: "failed",
          error: entry.error || failureMessage(answer.failureStatus),
        },
        entry.requestId,
      );
    } else if (answer?.status === "UNKNOWN" && entry.status !== "uncertain") {
      outbox().patch(
        userId,
        conversationId,
        {
          status: "uncertain",
          error:
            "We could not confirm this answer yet. Retry safely before sending it again.",
        },
        entry.requestId,
      );
    }
  }, [entry, messages.data, userId, conversationId, queryClient]);

  const startSend = (variables) => {
    const previous =
      outbox().entries[outboxKey(variables.userId, variables.conversationId)];
    outbox().put({
      ...variables,
      status: "sending",
      error: null,
      partialText:
        previous?.requestId === variables.requestId
          ? previous.partialText
          : undefined,
      createdAt:
        outbox().entries[outboxKey(variables.userId, variables.conversationId)]
          ?.createdAt ?? new Date().toISOString(),
    });
    send.mutate(variables);
  };
  return {
    userId,
    user,
    entry,
    validId,
    conversations,
    conversation,
    messages,
    usage,
    create,
    rename,
    remove,
    send,
    isSending: pendingSends.some(
      (variables) => variables?.conversationId === conversationId,
    ),
    startSend,
  };
}
