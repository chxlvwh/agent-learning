
import { encoding_for_model } from "tiktoken";
import type {
    ChatCompletionMessageParam,
} from "openai/resources/chat/completions";

const encoding = encoding_for_model("gpt-4o");

const MAX_CONTEXT_TOKENS = Number(
    process.env.MAX_CONTEXT_TOKENS ?? 4000
);


function countTokens(
    messages: ChatCompletionMessageParam[]
): number {
    let total = 0;

    for (const message of messages) {
        if ("content" in message && typeof message.content === "string") {
            total += encoding.encode(message.content).length;
        }

        // 额外计算 assistant 发起的工具调用名称和参数
        if (
            message.role === "assistant" &&
            "tool_calls" in message &&
            message.tool_calls
        ) {
            for (const toolCall of message.tool_calls) {
                if (toolCall.type === "function") {
                    total += encoding.encode(toolCall.function.name).length;
                    total += encoding.encode(toolCall.function.arguments).length;
                }
            }
        }
    }

    return total;
}

export function trimMessages(
    messages: ChatCompletionMessageParam[]
): ChatCompletionMessageParam[] {
    if (messages.length === 0) {
        return [];
    }

    const systemMessage = messages[0];

    if (systemMessage.role !== "system") {
        throw new Error("第一条消息必须是 system");
    }

    const conversationMessages = messages.slice(1);

    // 找到最后一条 user 消息
    let latestUserIndex = -1;

    for (let i = conversationMessages.length - 1; i >= 0; i--) {
        if (conversationMessages[i].role === "user") {
            latestUserIndex = i;
            break;
        }
    }

    if (latestUserIndex === -1) {
        throw new Error("没有找到最新的 user 消息");
    }

    // 最新一轮必须完整保留
    let retainedMessages = conversationMessages.slice(latestUserIndex);

    if (
        countTokens([systemMessage, ...retainedMessages]) >
        MAX_CONTEXT_TOKENS
    ) {
        throw new Error("system 和最新对话轮次已经超过 Token 预算");
    }

    let currentStart = latestUserIndex;

    // 从最新一轮往前，逐轮尝试保留
    while (currentStart > 0) {
        let previousUserIndex = -1;

        for (let i = currentStart - 1; i >= 0; i--) {
            if (conversationMessages[i].role === "user") {
                previousUserIndex = i;
                break;
            }
        }

        if (previousUserIndex === -1) {
            break;
        }

        const previousTurn = conversationMessages.slice(
            previousUserIndex,
            currentStart
        );

        const candidate = [
            systemMessage,
            ...previousTurn,
            ...retainedMessages,
        ];

        if (countTokens(candidate) > MAX_CONTEXT_TOKENS) {
            break;
        }

        retainedMessages = [
            ...previousTurn,
            ...retainedMessages,
        ];

        currentStart = previousUserIndex;
    }

    return [systemMessage, ...retainedMessages];
}



export function releaseTokenizer() {
    encoding.free();
}
