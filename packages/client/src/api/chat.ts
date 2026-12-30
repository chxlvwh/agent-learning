const API_BASE_URL = "http://localhost:3000";

export async function streamChat(
    conversationId: string,
    message: string,
    onChunk: (content: string) => void,
): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            conversationId,
            message,
        }),
    });

    if (!response.ok) {
        throw new Error("发送消息失败");
    }

    if (!response.body) {
        throw new Error("浏览器不支持流式响应");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            buffer = buffer.replace(/\r\n/g, "\n");
            const events = buffer.split("\n\n");
            buffer = events.pop() ?? "";

            for (const event of events) {
                const lines = event.split("\n");

                const eventType = lines
                    .find((line) => line.startsWith("event:"))
                    ?.slice(6)
                    .trim();

                const data = lines
                    .filter((line) => line.startsWith("data:"))
                    .map((line) => line.slice(5).trim())
                    .join("\n");

                if (data === "[DONE]") return;

                if (!data) continue;

                if (eventType === "error") {
                    throw new Error(data);
                }

                const parsed = JSON.parse(data) as {
                    content?: string;
                    error?: string;
                };

                if (parsed.error) {
                    throw new Error(parsed.error);
                }

                if (parsed.content) {
                    onChunk(parsed.content);
                }
            }
        }
    } finally {
        reader.releaseLock();
    }
}
