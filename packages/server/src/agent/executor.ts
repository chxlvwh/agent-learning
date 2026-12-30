import type { AgentPlan } from "./planSchema";
import { runAgent } from "./agent";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export type ExecutionResult = {
    plan: AgentPlan;
    completedSteps: number;
    failedSteps: number;
    interrupted: boolean;
};

export async function executePlan(
    plan: AgentPlan
): Promise<ExecutionResult> {
    let completedSteps = 0;
    let failedSteps = 0;
    let interrupted = false;

    const executionHistory: string[] = [];
    for (const step of plan.steps) {
        // 已完成的步骤直接跳过
        if (step.status === "completed") {
            executionHistory.push(
                `步骤 ${step.id}：${step.description}\n执行结果：${step.result ?? "无结果"}`
            );
            completedSteps++;
            continue;
        }

        // 遇到失败或正在执行的步骤，停止执行
        if (step.status === "failed") {
            failedSteps++;
            break;
        }

        if (step.status === "in_progress") {
            interrupted = true;
            break;
        }

        step.status = "in_progress";

        try {
            const messages: ChatCompletionMessageParam[] = [
                {
                    role: "system",
                    content: `
                        你是一个任务执行助手，请完成用户指定的任务。
                        
                        以下是之前步骤的执行结果：
                        ${executionHistory.length > 0
                                                ? executionHistory.join("\n")
                                                : "暂无历史执行结果"}
                        
                        请结合历史结果完成当前任务。
                    `,
                },
                {
                    role: "user",
                    content: step.description,
                },
            ];

            const result = await runAgent({ messages });

            step.status = "completed";
            step.result = result;
            executionHistory.push(
                `步骤 ${step.id}：${step.description}\n执行结果：${result}`
            );

            completedSteps++;
        } catch (error) {
            step.status = "failed";
            step.result =
                error instanceof Error
                    ? error.message
                    : String(error);

            failedSteps++;

            // 当前步骤失败，停止后续步骤
            break;
        }
    }

    return {
        plan,
        completedSteps,
        failedSteps,
        interrupted,
    };
}