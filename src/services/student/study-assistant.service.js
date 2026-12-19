import api from "@/lib/api-client";
import { API } from "@/lib/endpoint";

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
  sendMessage: (id, message, requestId) =>
    api
      .post(
        `${conversationPath(id)}/messages`,
        {
          message,
          requestId,
        },
        { timeout: 180_000 },
      )
      .then(read),
  getUsage: (signal) =>
    api.get(API.STUDY_ASSISTANT.USAGE, { signal }).then(read),
  getActivity: (signal) =>
    api.get(`${API.STUDY_ASSISTANT.USAGE}/activity`, { signal }).then(read),
};
