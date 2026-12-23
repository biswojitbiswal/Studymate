export const ASSISTANT_PATH = "/dashboard/student/study-assistant";
export const isConversationId = (id) =>
  typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
export const outboxKey = (userId, conversationId) =>
  `${userId}:${conversationId}`;

export function allowanceError(error) {
  if (error?.response?.status === 404)
    return "Your AI allowance has not been configured. Please contact an administrator.";
  return "We couldn’t check your daily AI allowance. Refresh the allowance to try again.";
}

export function errorMessage(
  error,
  fallback = "Something went wrong. Please try again.",
) {
  const message = error?.response?.data?.message ?? error?.message;
  return Array.isArray(message)
    ? message.join(" ")
    : typeof message === "string"
      ? message
      : fallback;
}

export function failureMessage(status) {
  if (status === 429)
    return "Your AI allowance or request limit was reached. Please try again later.";
  if (status === 403)
    return "The study assistant is not available for your account right now.";
  if (status === 422)
    return "The assistant could not answer this question. Try rephrasing it.";
  if (status === 400)
    return "This question could not be processed. Try a shorter or more specific question.";
  if ([502, 503, 504].includes(status))
    return "The AI service could not complete this answer. Retry the question to make a new attempt.";
  return "This answer could not be completed. You can ask the question again.";
}

export function failureState(error) {
  const status = error?.response?.status;
  // A missing response, timeout, conflict or server error does not prove that
  // generation failed. Never silently turn it into a new request ID.
  return !status || [408, 409, 425].includes(status) || status >= 500
    ? "uncertain"
    : "failed";
}

export function sortedMessages(pages = []) {
  const byId = new Map();
  for (const page of pages)
    for (const message of page.data ?? []) {
      if (!byId.has(message.id)) byId.set(message.id, message);
    }
  return [...byId.values()].sort(
    (a, b) =>
      (a.sequence ?? 0) - (b.sequence ?? 0) ||
      new Date(a.createdAt) - new Date(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function mergeReply(old, reply) {
  const updated = [reply.assistantMessage, reply.userMessage];
  const byId = new Map(updated.map((message) => [message.id, message]));
  if (!old)
    return {
      pages: [{ data: updated, meta: { hasMore: false, nextCursor: null } }],
      pageParams: [undefined],
    };
  const known = new Set(
    old.pages.flatMap((page) => page.data.map((message) => message.id)),
  );
  return {
    ...old,
    pages: old.pages.map((page, index) => ({
      ...page,
      data: [
        ...(index === 0
          ? updated.filter((message) => !known.has(message.id))
          : []),
        ...page.data.map((message) => byId.get(message.id) ?? message),
      ],
    })),
  };
}

export function mergeConversation(old, conversation) {
  if (!old)
    return {
      pages: [
        { data: [conversation], meta: { hasMore: false, nextCursor: null } },
      ],
      pageParams: [undefined],
    };
  return {
    ...old,
    pages: old.pages.map((page, index) => ({
      ...page,
      data: [
        ...(index === 0 ? [conversation] : []),
        ...page.data.filter((item) => item.id !== conversation.id),
      ],
    })),
  };
}

export function withOutbox(messages, entry) {
  if (!entry) return messages;
  const result = messages.map((message) =>
    message.role === "ASSISTANT" &&
    message.requestId === entry.requestId &&
    !["COMPLETED", "FAILED"].includes(message.status) &&
    entry.partialText
      ? { ...message, content: entry.partialText, partial: true }
      : message,
  );
  const common = {
    requestId: entry.requestId,
    conversationId: entry.conversationId,
    status: entry.status === "failed" ? "FAILED" : "PENDING",
    createdAt: entry.createdAt,
    local: true,
  };
  const lastSequence = Math.max(
    0,
    ...messages.map((message) => message.sequence ?? 0),
  );
  if (
    !messages.some(
      (message) =>
        message.requestId === entry.requestId && message.role === "USER",
    )
  ) {
    result.push({
      ...common,
      id: `local-user-${entry.requestId}`,
      role: "USER",
      content: entry.message,
      sequence: lastSequence + 1,
    });
  }
  if (
    !messages.some(
      (message) =>
        message.requestId === entry.requestId && message.role === "ASSISTANT",
    )
  ) {
    result.push({
      ...common,
      id: `local-answer-${entry.requestId}`,
      role: "ASSISTANT",
      content: entry.partialText ?? "",
      partial: !!entry.partialText,
      sequence: lastSequence + 2,
    });
  }
  return result;
}
