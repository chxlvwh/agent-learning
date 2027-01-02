import { supabase } from '../lib/supabase';

export async function createConversation(
    userId: string,
    title = "New conversation",
) {
    // userId 来自后端认证中间件，确保新会话归属于当前登录用户。
    const { data, error } = await supabase
        .from("conversations")
        .insert({
            title,
            user_id: userId,
        })
        .select()
        .single();

    if (error) {
        throw new Error(`Failed to create conversation: ${error.message}`);
    }

    return data;
}

export async function getConversationForUser(
    id: string,
    userId: string,
) {
    // maybeSingle 在没有匹配记录时返回 null，而不是抛出查询错误。
    const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();

    if (error) {
        throw new Error(`Failed to get conversation: ${error.message}`);
    }

    return data;
}

type MessageRole = 'system' | 'user' | 'assistant';

export async function addMessage(
    conversationId: string,
    role: MessageRole,
    content: string
) {
    const { data, error } = await supabase
        .from('messages')
        .insert({
            conversation_id: conversationId,
            role,
            content,
        })
        .select()
        .single();

    if (error) {
        throw new Error(`Failed to add message: ${error.message}`);
    }

    return data;
}

export async function getMessages(conversationId: string) {
    const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('id', { ascending: true });

    if (error) {
        throw new Error(`Failed to get messages: ${error.message}`);
    }

    return data;
}