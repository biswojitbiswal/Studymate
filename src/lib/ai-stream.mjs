export function streamError(message, status, details = {}) {
  const error = new Error(message);
  if (status) error.response = { status, data: { message, ...details } };
  return error;
}

// A network read can split SSE frames, JSON strings, or UTF-8 characters.
export async function readAIStream(
  response,
  { conversationId, requestId, onDelta },
) {
  if (
    !response.body ||
    !response.headers.get("content-type")?.includes("text/event-stream")
  )
    throw streamError(
      "The answer stream could not be confirmed. Retry safely.",
    );
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      if (buffer.length > 2_000_000)
        throw streamError(
          "The answer stream exceeded its size limit. Retry safely.",
        );
      let boundary;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const lines = frame.split("\n");
        const event = lines
          .find((line) => line.startsWith("event:"))
          ?.slice(6)
          .trim();
        const json = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (!json || !["start", "delta", "complete", "error"].includes(event))
          continue;
        let data;
        try {
          data = JSON.parse(json);
        } catch {
          throw streamError("The answer stream was interrupted. Retry safely.");
        }
        if (
          data.requestId !== requestId ||
          data.conversationId !== conversationId
        )
          throw streamError(
            "The answer stream could not be matched to your question. Retry safely.",
          );
        if (event === "error") {
          const message = Array.isArray(data.message)
            ? data.message.join(" ")
            : data.message ||
              "The answer could not be confirmed. Retry safely.";
          throw streamError(message, Number(data.status) || 503, data);
        }
        if (event === "delta") {
          if (typeof data.text !== "string")
            throw streamError(
              "The answer stream was interrupted. Retry safely.",
            );
          content += data.text;
          if (content.length > 2_000_000)
            throw streamError(
              "The answer exceeded its size limit. Retry safely.",
            );
          onDelta?.(content);
        }
        if (event === "complete") {
          if (
            data.assistantMessage?.status !== "COMPLETED" ||
            data.assistantMessage?.role !== "ASSISTANT" ||
            data.userMessage?.role !== "USER" ||
            data.assistantMessage?.conversationId !== conversationId ||
            data.userMessage?.conversationId !== conversationId ||
            data.assistantMessage?.requestId !== requestId ||
            data.userMessage?.requestId !== requestId ||
            typeof data.assistantMessage?.content !== "string" ||
            !data.assistantMessage.content.trim()
          )
            throw streamError(
              "The saved answer could not be confirmed. Retry safely.",
            );
          return data;
        }
      }
      if (done) break;
    }
    throw streamError(
      "The answer stream ended before confirmation. Retry safely with the same question.",
    );
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* connection already closed */
    }
    reader.releaseLock();
  }
}
