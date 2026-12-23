import api from "@/lib/api-client";
import { API } from "@/lib/endpoint";
import { useAuthStore } from "@/store/auth";
import { readAIStream, streamError } from "@/lib/ai-stream.mjs";

const root = API.STUDY_ASSISTANT.CONVERSATIONS;
const conversationPath = (id) => `${root}/${encodeURIComponent(id)}`;
const read = (response) => {
  if (response.data?.error !== 0 || response.data?.data == null) {
    throw new Error(
      "The study assistant returned an unexpected response. Please try again.",
    );
  }
  return response.data.data;
};

async function sendStream(id, message, requestId, { userId, onDelta }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180_000);
  try {
    const send = async () => {
      const auth = useAuthStore.getState();
      if (auth.user?.id !== userId)
        throw streamError("Your session changed. Please sign in again.", 401);
      return fetch(`/api/v1${conversationPath(id)}/messages/stream`, {
        method: "POST",
        credentials: "include",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        },
        body: JSON.stringify({ message, requestId }),
      });
    };
    let response = await send();
    if (response.status === 401) {
      await response.body?.cancel();
      const auth = await useAuthStore.getState().tryRefresh();
      if (auth?.user?.id !== userId)
        throw streamError("Your session expired. Please sign in again.", 401);
      response = await send();
    }
    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      throw streamError(
        Array.isArray(details.message)
          ? details.message.join(" ")
          : details.message || "The answer could not be confirmed.",
        response.status,
        details,
      );
    }
    return await readAIStream(response, {
      conversationId: id,
      requestId,
      onDelta,
    });
  } catch (error) {
    if (error?.response) throw error;
    if (controller.signal.aborted)
      throw streamError(
        "The answer could not be confirmed in time. Retry safely with the same question.",
      );
    if (error instanceof TypeError)
      throw streamError(
        "The connection was interrupted. Retry safely to check for your answer.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const studyAssistantService = {
  listConversations: (params, signal) =>
    api.get(root, { params, signal }).then(read),
  getConversation: (id, signal) =>
    api.get(conversationPath(id), { signal }).then(read),
  createConversation: (title) => api.post(root, { title }).then(read),
  renameConversation: (id, title) =>
    api.patch(conversationPath(id), { title }).then(read),
  deleteConversation: (id) => api.delete(conversationPath(id)).then(read),
  listMessages: (id, params, signal) =>
    api
      .get(`${conversationPath(id)}/messages`, {
        params: { ...params, order: "desc" },
        signal,
      })
      .then(read),
  // No automatic mutation retries. The caller persists and reuses requestId
  // when a response is uncertain, including across navigation and reloads.
  sendMessage: sendStream,
  getUsage: (signal) =>
    api.get(API.STUDY_ASSISTANT.USAGE, { signal }).then(read),
  getActivity: (signal) =>
    api.get(`${API.STUDY_ASSISTANT.USAGE}/activity`, { signal }).then(read),
};
