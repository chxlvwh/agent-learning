import OpenAI from "openai";
import type { Message } from "./conversations";

const client = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: process.env.DEEPSEEK_BASE_URL || undefined,
});

export async function chatWithLLM(
    messages: Message[],
): Promise<string> {
    const response = await client.chat.completions.create({
        model: process.env.DEEPSEEK_MODEL!,
        messages,
        // thinking: {"type": "enabled"},
        reasoning_effort: "high",
        // stream: false,
    });

    return response.choices[0]?.message.content ?? "";
}

export async function streamChatWithLLM(messages: Message[]) {
    const stream = await client.chat.completions.create({
        model: process.env.DEEPSEEK_MODEL!,
        messages,
        reasoning_effort: "high",
        stream: true,
    });

    return stream;
}
