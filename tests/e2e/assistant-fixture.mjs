export const ROOT = "/dashboard/student/study-assistant";
export const CONVERSATION = "111111111111111111111111";
export const OTHER_CONVERSATION = "222222222222222222222222";
const user = {
  id: "aaaaaaaaaaaaaaaaaaaaaaaa",
  role: "STUDENT",
  signupIntent: "STUDENT",
  name: "Aarav Student",
};

export async function assistantFixture(page, options = {}) {
  const now = "2026-12-19T10:00:00.000Z";
  let nextId = 30;
  const state = {
    user: { ...user },
    sends: [],
    generations: 0,
    lost: false,
    conversations: options.empty
      ? []
      : [
          {
            id: CONVERSATION,
            userId: user.id,
            title: "Algebra revision",
            feature: "STUDY_ASSISTANT",
            createdAt: now,
            updatedAt: now,
          },
          {
            id: OTHER_CONVERSATION,
            userId: user.id,
            title: "Science notes",
            feature: "STUDY_ASSISTANT",
            createdAt: now,
            updatedAt: now,
          },
        ],
    messages: options.messages ? [...options.messages] : [],
    usage: {
      isEnabled: true,
      remaining: options.exhausted ? 0 : 18000,
      dailyLimit: 20000,
      consumed: options.exhausted ? 20000 : 2000,
      reserved: 0,
      resetAt: "2026-12-20T00:00:00Z",
    },
  };
  const id = () => (++nextId).toString(16).padStart(24, "0");
  const complete = (requestId) => {
    const records = state.messages.filter((row) => row.requestId === requestId);
    for (const row of records) {
      row.status = "COMPLETED";
      if (row.role === "ASSISTANT")
        row.content =
          options.answer ??
          "## A clearer explanation\n\nA quadratic equation has degree **two**.\n\n$$\nx^2 + 5x + 6 = 0\n$$\n\n1. Find two numbers that multiply to 6.\n2. Check that they add to 5.";
    }
    return {
      conversationId: records[0].conversationId,
      requestId,
      userMessage: records.find((row) => row.role === "USER"),
      assistantMessage: records.find((row) => row.role === "ASSISTANT"),
    };
  };
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ error: 0, message: "Request successful", data }),
      });
    const fail = (status, message) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ error: 1, message }),
      });
    if (path === "/auth/refresh")
      return send({ user: state.user, accessToken: "isolated-test-token" });
    if (path.startsWith("/notification"))
      return send(path.endsWith("/count") ? 0 : []);
    if (path === "/ai-usage/me") return send(state.usage);
    if (path === "/study-assistant/conversations") {
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        const row = {
          id: id(),
          title: body.title,
          userId: state.user.id,
          feature: "STUDY_ASSISTANT",
          createdAt: now,
          updatedAt: now,
        };
        state.conversations.unshift(row);
        return send(row, 201);
      }
      const rows = state.conversations.filter(
        (row) => !row.deleted && row.userId === state.user.id,
      );
      const cursor = url.searchParams.get("cursor");
      const start = cursor ? rows.findIndex((row) => row.id === cursor) + 1 : 0;
      const limit = Number(url.searchParams.get("limit") || 20);
      const data = rows.slice(start, start + limit);
      return send({
        data,
        meta: {
          hasMore: start + limit < rows.length,
          nextCursor: start + limit < rows.length ? data.at(-1).id : null,
        },
      });
    }
    const match = path.match(
      /^\/study-assistant\/conversations\/([^/]+)(\/messages(?:\/stream)?)?$/,
    );
    if (match) {
      const conversation = state.conversations.find(
        (row) =>
          row.id === match[1] && !row.deleted && row.userId === state.user.id,
      );
      if (!conversation) return fail(404, "Conversation not found.");
      if (!match[2]) {
        if (req.method() === "PATCH")
          conversation.title = req.postDataJSON().title;
        if (req.method() === "DELETE") {
          conversation.deleted = true;
          return send({ id: conversation.id, deleted: true });
        }
        return send(conversation);
      }
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        state.sends.push({ ...body, conversationId: conversation.id });
        const existing = state.messages.find(
          (row) =>
            row.requestId === body.requestId &&
            row.conversationId === conversation.id,
        );
        if (!existing) {
          state.generations++;
          const sequence = Math.max(
            0,
            ...state.messages
              .filter((row) => row.conversationId === conversation.id)
              .map((row) => row.sequence),
          );
          state.messages.push(
            {
              id: id(),
              role: "USER",
              content: body.message,
              sequence: sequence + 1,
              status: "PENDING",
              requestId: body.requestId,
              conversationId: conversation.id,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: id(),
              role: "ASSISTANT",
              content: "",
              sequence: sequence + 2,
              status: "PENDING",
              requestId: body.requestId,
              conversationId: conversation.id,
              createdAt: now,
              updatedAt: now,
            },
          );
        }
        if (options.lostOnce && !state.lost) {
          state.lost = true;
          if (options.saveBeforeLoss) complete(body.requestId);
          return route.abort("failed");
        }
        if (options.holdAnswer) await options.holdAnswer;
        const reply = complete(body.requestId);
        state.usage.remaining -= existing ? 0 : 150;
        state.usage.consumed += existing ? 0 : 150;
        if (match[2]?.endsWith("/stream")) {
          const identity = {
            conversationId: conversation.id,
            requestId: body.requestId,
          };
          return route.fulfill({
            status: 200,
            contentType: "text/event-stream",
            body: `event: start\ndata: ${JSON.stringify(identity)}\n\nevent: delta\ndata: ${JSON.stringify({ ...identity, text: reply.assistantMessage.content })}\n\nevent: complete\ndata: ${JSON.stringify(reply)}\n\n`,
          });
        }
        return send(reply, 201);
      }
      let rows = state.messages
        .filter((row) => row.conversationId === conversation.id)
        .sort((a, b) => b.sequence - a.sequence);
      const cursor = url.searchParams.get("cursor");
      if (cursor)
        rows = rows.slice(rows.findIndex((row) => row.id === cursor) + 1);
      const limit = Number(url.searchParams.get("limit") || 40);
      const data = rows.slice(0, limit);
      return send({
        data,
        meta: {
          hasMore: rows.length > limit,
          nextCursor: rows.length > limit ? data.at(-1).id : null,
        },
      });
    }
    return fail(404, "Unknown test route.");
  });
  return { state, complete };
}

export function history(count = 21, content) {
  return Array.from({ length: count * 2 }, (_, index) => ({
    id: (index + 100).toString(16).padStart(24, "0"),
    conversationId: CONVERSATION,
    requestId: `history-${Math.floor(index / 2)}`,
    sequence: index + 1,
    status: "COMPLETED",
    role: index % 2 === 0 ? "USER" : "ASSISTANT",
    content:
      index % 2 === 0
        ? `Question ${Math.floor(index / 2) + 1}`
        : (content ?? `Answer ${Math.floor(index / 2) + 1}`),
    createdAt: "2026-12-19T10:00:00Z",
    updatedAt: "2026-12-19T10:00:00Z",
  }));
}
