
import { supabase } from "../lib/supabase";

const API_BASE_URL = "http://localhost:3000";

export async function streamChat(
    conversationId: string,
    message: string,
    onChunk: (content: string) => void,
): Promise<void> {
    // 获取当前登录用户的 Session，确保请求携带真实的身份凭证。
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
        throw new Error("请先登录后再发送消息");
    }

    const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            // 将用户身份凭证交给后端验证。
            Authorization: `Bearer ${data.session.access_token}`,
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

                const eventData = lines
                    .filter((line) => line.startsWith("data:"))
                    .map((line) => line.slice(5).trim())
                    .join("\n");

                if (eventData === "[DONE]") return;

                if (!eventData) continue;

                if (eventType === "error") {
                    throw new Error(eventData);
                }

                const parsed = JSON.parse(eventData) as {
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
