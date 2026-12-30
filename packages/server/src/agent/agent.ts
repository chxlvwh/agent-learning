
import "dotenv/config";
import { trimMessages } from "../context";

import OpenAI from "openai";
import type {
    ChatCompletionMessageParam,
} from "openai/resources/chat/completions";

import { tools, executeTool } from "../tools";

const client = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: process.env.DEEPSEEK_BASE_URL,
});

const MAX_ITERATIONS = 5;
const MAX_TOOLS_PER_ROUND = 3;
const MAX_TOTAL_TOOL_CALLS = 5;

type AgentOptions = {
    messages: ChatCompletionMessageParam[];
};

export type AgentStatus =
    | "completed"
    | "failed"
    | "interrupted";

export type AgentResult = {
    status: AgentStatus;
    content: string;
    toolCallsCount: number;
    toolLimitReached: boolean;
    error?: string;
};

export async function runAgent(
    { messages }: AgentOptions
): Promise<AgentResult> {
    let totalToolCalls = 0;
    let toolLimitReached = false;

    for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
        // 每次请求模型前，重新裁剪上下文
        const contextMessages = trimMessages(messages);

        const response = await client.chat.completions.create({
            model: process.env.DEEPSEEK_MODEL!,
            messages: contextMessages,
            tools,
            tool_choice: "auto",
            reasoning_effort: "high",
        });

        const assistantMessage = response.choices[0].message;

        // 保存模型回复，包括工具调用请求
        messages.push(assistantMessage);

        // 没有工具调用，说明 Agent 已经完成任务
        if (!assistantMessage.tool_calls?.length) {
            return {
                status: "completed",
                content: assistantMessage.content ?? "",
                toolCallsCount: totalToolCalls,
                toolLimitReached: false,
            };
        }

        const toolCalls = assistantMessage.tool_calls;

        // 逐个执行模型请求的工具
        for (let index = 0; index < toolCalls.length; index++) {
            const toolCall = toolCalls[index];

            if (toolCall.type !== "function") {
                throw new Error("暂不支持 custom tool call");
            }

            let result: string;

            // 限制单轮工具调用数量
            if (index >= MAX_TOOLS_PER_ROUND) {
                return {
                    status: "interrupted",
                    content: "",
                    toolCallsCount: totalToolCalls,
                    toolLimitReached: true,
                    error: `单轮最多允许调用 ${MAX_TOOLS_PER_ROUND} 个工具`,
                };
            // 限制整个任务的工具执行次数
            } else if (totalToolCalls >= MAX_TOTAL_TOOL_CALLS) {
                return {
                    status: "interrupted",
                    content: "",
                    toolCallsCount: totalToolCalls,
                    toolLimitReached: true,
                    error: `整个任务最多允许执行 ${MAX_TOTAL_TOOL_CALLS} 次工具`,
                };
            } else {
                totalToolCalls++;

                try {
                    result = executeTool(
                        toolCall.function.name,
                        toolCall.function.arguments
                    );
                } catch (error) {
                    const errorMessage =
                        error instanceof Error ? error.message : "未知错误";

                    result = JSON.stringify({
                        error: errorMessage,
                    });
                }
            }

            // 将工具结果交还给模型
            messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: result,
            });
        }
    }

    return {
        status: "interrupted",
        content: "",
        toolCallsCount: totalToolCalls,
        toolLimitReached: false,
        error: `Agent 超过最大模型请求轮数 ${MAX_ITERATIONS}，已停止`,
    };
}
