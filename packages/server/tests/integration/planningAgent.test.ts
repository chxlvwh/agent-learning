import { describe, it, expect } from "vitest";
import { createPlan } from "../../src/agent/planningAgent";

describe("planningAgent", () => {
    it("应该根据用户目标生成有效计划", async () => {
        const plan = await createPlan(
            "获取当前时间，并计算距离今天晚上 18:30 还有多少分钟"
        );

        console.log(
            "Planner 生成的计划：",
            JSON.stringify(plan, null, 2)
        );

        expect(plan.goal).toBeTruthy();
        expect(plan.steps.length).toBeGreaterThan(0);

        for (const step of plan.steps) {
            expect(step.status).toBe("pending");
            expect(step.description).toBeTruthy();
        }
    }, 30_000);
});