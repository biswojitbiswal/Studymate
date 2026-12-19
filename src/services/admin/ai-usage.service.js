import api from "@/lib/api-client";

const root = "/ai-usage/limits";
const read = (response) => response.data.data;

export const aiUsageAdminService = {
  list: (signal) => api.get(root, { signal }).then(read),
  create: (data) => api.post(root, data).then(read),
  update: (role, data) => api.patch(`${root}/${role}`, data).then(read),
  setEnabled: (role, isEnabled) =>
    api.patch(`${root}/${role}/status`, { isEnabled }).then(read),
};
