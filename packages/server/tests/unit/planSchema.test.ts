import { describe, it, expect } from "vitest";
import { agentPlanSchema } from "../../src/agent/planSchema";

describe("agentPlanSchema", () => {
    it("应该通过合法的 AgentPlan", () => {
        const plan = {
            goal: "获取当前时间",
            steps: [
                {
                    id: 1,
                    description: "调用时间工具",
                    status: "pending",
                },
            ],
        };

        const result = agentPlanSchema.safeParse(plan);

        expect(result.success).toBe(true);
    });

    it("应该拒绝不合法的 status", () => {
        const plan = {
            goal: "获取当前时间",
            steps: [
                {
                    id: 1,
                    description: "调用时间工具",
                    status: "finished",
                },
            ],
        };

        const result = agentPlanSchema.safeParse(plan);

        expect(result.success).toBe(false);
    });

    it("应该拒绝空的 steps", () => {
        const plan = {
            goal: "获取当前时间",
            steps: [],
        };

        const result = agentPlanSchema.safeParse(plan);

        expect(result.success).toBe(false);
    });
});