
import { supabase } from "../lib/supabase";

const API_BASE_URL = "http://localhost:3000";

type CreateConversationResponse = {
    conversationId: string;
};

export async function createConversation(): Promise<string> {
    // 从 Supabase 恢复的登录 Session 中获取当前用户的身份凭证。
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
        throw new Error("请先登录后再创建会话");
    }

    const response = await fetch(`${API_BASE_URL}/conversations`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            // Bearer 方案用于向后端传递用户的 Access Token。
            Authorization: `Bearer ${data.session.access_token}`,
        },
    });

    if (!response.ok) {
        throw new Error("创建会话失败");
    }

    const result: CreateConversationResponse = await response.json();

    return result.conversationId;
}
