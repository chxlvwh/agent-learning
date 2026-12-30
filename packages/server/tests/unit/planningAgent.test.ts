
import { describe, it, expect, vi } from "vitest";
import { runPlanningAgent } from "../../src/agent/planningAgent";

describe("runPlanningAgent", () => {
    it("应该将 Planner 生成的计划交给 Executor 执行", async () => {
        const plan = {
            goal: "获取当前时间",
            steps: [
                {
                    id: 1,
                    description: "获取当前时间",
                    status: "pending" as const,
                },
            ],
        };

        const executionResult = {
            plan,
            completedSteps: 1,
            failedSteps: 0,
            interrupted: false,
        };

        const mockCreatePlan = vi.fn().mockResolvedValue(plan);
        const mockExecutePlan = vi.fn().mockResolvedValue(executionResult);

        const result = await runPlanningAgent("获取当前时间", {
            createPlan: mockCreatePlan,
            executePlan: mockExecutePlan,
        });

        expect(mockCreatePlan).toHaveBeenCalledWith("获取当前时间");
        expect(mockExecutePlan).toHaveBeenCalledWith(plan);
        expect(result).toEqual(executionResult);
    });
});
