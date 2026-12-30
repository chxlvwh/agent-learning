
import { describe, it, expect } from "vitest";
import { runPlanningAgent } from "../../src/agent/planningAgent";

describe("runPlanningAgent integration", () => {
    it("应该生成计划并逐步执行完整任务", async () => {
        const result = await runPlanningAgent(
            "获取当前时间，并计算距离今天晚上 18:30 还有多少分钟"
        );

        console.log(
            "完整执行结果：",
            JSON.stringify(result, null, 2)
        );

        expect(result.plan.steps.length).toBeGreaterThan(0);
        expect(result.completedSteps).toBeGreaterThan(0);
        expect(result.failedSteps).toBe(0);
        // 完整任务集成测试必须验证所有步骤成功完成，不能把中断当作成功。
        expect(result.status).toBe("completed");
        expect(result.interrupted).toBe(false);
    }, 120_000);
});
