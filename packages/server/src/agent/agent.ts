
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
    // Agent 执行期间发生的工具调用错误次数。
    toolErrorsCount: number;
    toolLimitReached: boolean;
    error?: string;
};

export async function runAgent(
    { messages }: AgentOptions
): Promise<AgentResult> {
    let totalToolCalls = 0;
    // 记录 Agent 执行期间发生的工具调用错误次数。
    let totalToolErrors = 0;
    // 记录尚未通过后续工具执行成功而恢复的错误数量。
    let unresolvedToolErrors = 0;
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

        // 模型不再请求工具，Agent 即将结束。
        // 如果仍有未恢复的工具错误，则不能将任务标记为成功。
        if (!assistantMessage.tool_calls?.length) {
            const hasUnresolvedErrors = unresolvedToolErrors > 0;

            return {
                status: hasUnresolvedErrors ? "failed" : "completed",
                content: assistantMessage.content ?? "",
                toolCallsCount: totalToolCalls,
                toolLimitReached: false,
                toolErrorsCount: totalToolErrors,
                ...(hasUnresolvedErrors && {
                    error: `仍有 ${unresolvedToolErrors} 次工具错误未恢复`,
                }),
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
                    toolErrorsCount: totalToolErrors,
                };
            // 限制整个任务的工具执行次数
            } else if (totalToolCalls >= MAX_TOTAL_TOOL_CALLS) {
                return {
                    status: "interrupted",
                    content: "",
                    toolCallsCount: totalToolCalls,
                    toolLimitReached: true,
                    error: `整个任务最多允许执行 ${MAX_TOTAL_TOOL_CALLS} 次工具`,
                    toolErrorsCount: totalToolErrors,
                };
            } else {
                totalToolCalls++;

                try {
                    result = executeTool(
                        toolCall.function.name,
                        toolCall.function.arguments
                    );

                    // 工具执行成功，说明可以恢复之前的一次工具错误。
                    if (unresolvedToolErrors > 0) {
                        unresolvedToolErrors--;
                    }
                } catch (error) {
                    // 累计错误数不会因后续恢复而减少。
                    totalToolErrors++;

                    // 同时记录尚未恢复的错误。
                    unresolvedToolErrors++;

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
        toolErrorsCount: totalToolErrors,
    };
}
