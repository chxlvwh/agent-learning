import { describe, it, expect, vi } from "vitest";
import { runAgent } from "../../src/agent/agent";

vi.mock("../../src/agent/agent", () => ({
    runAgent: vi.fn().mockResolvedValue({
        content: "当前时间是 15:30",
        toolCallsCount: 1,
        toolLimitReached: false,
        status: "completed",
    })
}));

import { executePlan } from "../../src/agent/executor";

describe("executePlan", () => {
    it("应该逐步执行计划并更新状态", async () => {
        const plan = {
            goal: "获取当前时间",
            steps: [
                {
                    id: 1,
                    description: "调用时间工具",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        expect(result.completedSteps).toBe(1);
        expect(result.failedSteps).toBe(0);
        expect(result.plan.steps[0].status).toBe("completed");
        expect(result.plan.steps[0].result).toBe("当前时间是 15:30");
    });
    it("执行失败时应该更新步骤状态为 failed", async () => {
        vi.mocked(runAgent).mockRejectedValueOnce(
            new Error("工具执行失败")
        );

        const plan = {
            goal: "获取当前时间",
            steps: [
                {
                    id: 1,
                    description: "调用时间工具",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        expect(result.completedSteps).toBe(0);
        expect(result.failedSteps).toBe(1);
        expect(result.plan.steps[0].status).toBe("failed");
        expect(result.plan.steps[0].result).toBe("工具执行失败");
    });
    it("某个步骤失败后应该停止执行后续步骤", async () => {
        vi.mocked(runAgent)
            .mockRejectedValueOnce(new Error("第一步失败"));

        const plan = {
            goal: "执行三个步骤",
            steps: [
                {
                    id: 1,
                    description: "第一步",
                    status: "pending" as const,
                },
                {
                    id: 2,
                    description: "第二步",
                    status: "pending" as const,
                },
                {
                    id: 3,
                    description: "第三步",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        expect(result.failedSteps).toBe(1);
        expect(result.completedSteps).toBe(0);

        expect(result.plan.steps[0].status).toBe("failed");
        expect(result.plan.steps[1].status).toBe("pending");
        expect(result.plan.steps[2].status).toBe("pending");

        expect(runAgent).toHaveBeenCalledTimes(1);
    });
    it("应该将前面步骤的执行结果传递给后续步骤", async () => {
        vi.mocked(runAgent)
            .mockResolvedValueOnce({
                content: "当前时间是 15:30",
                toolCallsCount: 1,
                toolLimitReached: false,
                status: "completed",
            })
            .mockResolvedValueOnce({
                content: "距离 18:30 还有 180 分钟",
                toolCallsCount: 1,
                toolLimitReached: false,
                status: "completed",
        });

        const plan = {
            goal: "获取当前时间并计算剩余分钟数",
            steps: [
                {
                    id: 1,
                    description: "获取当前时间",
                    status: "pending" as const,
                },
                {
                    id: 2,
                    description: "计算距离 18:30 还有多少分钟",
                    status: "pending" as const,
                },
            ],
        };

        await executePlan(plan);

        const secondCall = vi.mocked(runAgent).mock.calls[1];
        const secondMessages = secondCall[0].messages;

        expect(secondMessages[0].content).toContain(
            "当前时间是 15:30"
        );
    });
    it("应该跳过已完成步骤，并将其结果传递给后续步骤", async () => {
        vi.mocked(runAgent).mockResolvedValueOnce({
            content: "距离 18:30 还有 180 分钟",
            toolCallsCount: 1,
            toolLimitReached: false,
            status: "completed",
        });

        const plan = {
            goal: "获取时间并计算剩余分钟数",
            steps: [
                {
                    id: 1,
                    description: "获取当前时间",
                    status: "completed" as const,
                    result: "当前时间是 15:30",
                },
                {
                    id: 2,
                    description: "计算距离 18:30 的分钟数",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        // 第一步被跳过，只有第二步调用 Agent
        expect(runAgent).toHaveBeenCalledTimes(1);

        // 已完成步骤的结果传递给第二步
        const secondCall = vi.mocked(runAgent).mock.calls[0];
        const messages = secondCall[0].messages;

        expect(messages[0].content).toContain("当前时间是 15:30");

        expect(result.completedSteps).toBe(2);
        expect(result.failedSteps).toBe(0);
        expect(result.plan.steps[0].status).toBe("completed");
        expect(result.plan.steps[1].status).toBe("completed");
    });
    it("遇到已有的 failed 步骤时应该正确统计并停止", async () => {
        const plan = {
            goal: "执行三个步骤",
            steps: [
                {
                    id: 1,
                    description: "第一步",
                    status: "completed" as const,
                    result: "完成",
                },
                {
                    id: 2,
                    description: "第二步",
                    status: "failed" as const,
                    result: "执行失败",
                },
                {
                    id: 3,
                    description: "第三步",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        expect(result.completedSteps).toBe(1);
        expect(result.failedSteps).toBe(1);
        expect(runAgent).not.toHaveBeenCalled();
        expect(result.plan.steps[2].status).toBe("pending");
    });
    it("遇到 in_progress 步骤时应该标记为中断并停止", async () => {
        const plan = {
            goal: "执行三个步骤",
            steps: [
                {
                    id: 1,
                    description: "第一步",
                    status: "completed" as const,
                    result: "第一步完成",
                },
                {
                    id: 2,
                    description: "第二步",
                    status: "in_progress" as const,
                },
                {
                    id: 3,
                    description: "第三步",
                    status: "pending" as const,
                },
            ],
        };

        const result = await executePlan(plan);

        expect(result.interrupted).toBe(true);
        expect(result.completedSteps).toBe(1);
        expect(result.failedSteps).toBe(0);

        expect(runAgent).not.toHaveBeenCalled();
        expect(result.plan.steps[2].status).toBe("pending");
    });
    it("Agent 被中断时应该保留 interrupted 状态并停止后续步骤", async () => {
        const plan = {
            goal: "完成一个多步骤任务",
            steps: [
                {
                    id: 1,
                    description: "执行第一步",
                    status: "pending" as const,
                },
                {
                    id: 2,
                    description: "执行第二步",
                    status: "pending" as const,
                },
            ],
        };

        vi.mocked(runAgent).mockResolvedValue({
            status: "interrupted",
            content: "",
            toolCallsCount: 5,
            toolLimitReached: true,
            error: "工具调用次数达到上限",
        });

        const result = await executePlan(plan);

        expect(result.plan.steps[0].status).toBe("interrupted");
        expect(result.plan.steps[1].status).toBe("pending");
        expect(result.interrupted).toBe(true);
        expect(result.failedSteps).toBe(0);
        expect(result.completedSteps).toBe(0);
    });
});