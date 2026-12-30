import type { AgentPlan } from "./planSchema";
import { runAgent } from "./agent";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export type ExecutionStatus =
    | "completed"
    | "failed"
    | "interrupted";

export type ExecutionResult = {
    plan: AgentPlan;
    status: ExecutionStatus;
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

        // 中断的步骤允许重试。
        // 当前不支持步骤内部断点恢复，因此重试会从步骤开头重新执行。
        if (step.status === "interrupted") {
            step.status = "pending";
        }

        // 将步骤标记为正在执行，随后交给 Agent 处理。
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
                        请遵守以下执行规则：

                        1. 执行当前步骤前，必须先检查之前步骤的执行结果。
                        2. 如果历史结果已经包含当前步骤所需的数据，直接复用，不得重复调用工具获取相同数据。
                        3. 当前步骤需要获取历史结果中不存在的实时数据时，必须调用对应工具。
                        4. 当前步骤需要进行数学计算时，必须调用 calculate 工具。
                        5. 必须优先使用之前步骤的真实执行结果，不得自行编造数据。
                        6. 如果无法完成当前步骤，应明确说明原因，不得假装成功。
                        7. 只完成当前步骤，不要提前执行后续步骤。
                    `,
                },
                {
                    role: "user",
                    content: step.description,
                },
            ];

            const result = await runAgent({ messages });

            if (result.status === "interrupted") {
                step.status = "interrupted";
                step.result = result.error ?? "Agent 执行被中断";
                interrupted = true;
                break;
            }

            if (result.status === "failed") {
                throw new Error(
                    result.error ?? "Agent 执行失败"
                );
            }

            // Agent 正常完成后，保存步骤状态和执行结果。
            step.status = "completed";
            step.result = result.content;

            executionHistory.push(
                `步骤 ${step.id}：${step.description}\n执行结果：${result.content}`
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
        status: interrupted
            ? "interrupted"
            : failedSteps > 0
                ? "failed"
                : "completed",
        completedSteps,
        failedSteps,
        interrupted,
    };
}