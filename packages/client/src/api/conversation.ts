
const API_BASE_URL = "http://localhost:3000";

type CreateConversationResponse = {
    conversationId: string;
};

export async function createConversation(): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/conversations`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
    });

    if (!response.ok) {
        throw new Error("创建会话失败");
    }

    const data: CreateConversationResponse = await response.json();

    return data.conversationId;
}
