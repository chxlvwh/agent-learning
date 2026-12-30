
import "dotenv/config";
import OpenAI from "openai";
import type {
    ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import { tools, executeTool } from "./tools";

const client = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: process.env.DEEPSEEK_BASE_URL,
});


async function main() {
    const messages: ChatCompletionMessageParam[] = [
        {
            role: "user",
            content: `
        请调用 calculate 工具计算 100 除以 0。
      `,
        },
    ];

    // 三种安全限制
    const MAX_ITERATIONS = 5;
    const MAX_TOOLS_PER_ROUND = 3;
    const MAX_TOTAL_TOOL_CALLS = 5;

    // 记录整个任务已经执行了多少次工具
    let totalToolCalls = 0;

    for (let i = 0; i < MAX_ITERATIONS; i++) {
        console.log(`\n===== Agent 第 ${i + 1} 轮 =====`);

        const response = await client.chat.completions.create({
            model: process.env.DEEPSEEK_MODEL!,
            messages,
            tools,
            tool_choice: "auto",
        });

        const assistantMessage = response.choices[0].message;

        // 保存模型回复，包括它的工具调用请求
        messages.push(assistantMessage);

        // 没有工具调用，说明模型完成任务
        if (!assistantMessage.tool_calls?.length) {
            console.log("\nAgent 最终回答：");
            console.log(assistantMessage.content);
            return;
        }

        const toolCalls = assistantMessage.tool_calls;

        console.log(`本轮请求工具数量：${toolCalls.length}`);

        for (const toolCall of toolCalls) {
            if (toolCall.type !== "function") {
                continue;
            }

            let result: string;

            // 限制单轮工具调用数量
            if (
                toolCalls.indexOf(toolCall) >= MAX_TOOLS_PER_ROUND
            ) {
                result = JSON.stringify({
                    error: `单轮最多允许调用 ${MAX_TOOLS_PER_ROUND} 个工具`,
                });
            }
            // 限制整个任务的工具执行次数
            else if (totalToolCalls >= MAX_TOTAL_TOOL_CALLS) {
                result = JSON.stringify({
                    error: `整个任务最多允许执行 ${MAX_TOTAL_TOOL_CALLS} 次工具`,
                });
            } else {
                totalToolCalls++;

                console.log("调用工具：", toolCall.function.name);

                try {
                    result = executeTool(
                        toolCall.function.name,
                        toolCall.function.arguments
                    );

                    console.log("工具执行结果：", result);
                } catch (error) {
                    const message =
                        error instanceof Error ? error.message : "未知错误";

                    result = JSON.stringify({ error: message });

                    console.log("工具执行失败：", message);
                }
            }

            // 无论成功还是失败，都把结果关联到对应的 tool_call_id
            messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: result,
            });
        }
    }

    throw new Error(
        `Agent 超过最大模型请求轮数 ${MAX_ITERATIONS}，已停止`
    );
}

main().catch((error) => {
    console.error("Agent 执行失败：", error);
});
