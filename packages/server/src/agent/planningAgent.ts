import {type AgentPlan, agentPlanSchema,} from "./planSchema";
import OpenAI from "openai";
import {executePlan} from "./executor";

export async function runPlanningAgent(
    goal: string,
    dependencies = {
        createPlan,
        executePlan,
    }
) {
    const plan = await dependencies.createPlan(goal);
    return dependencies.executePlan(plan);
}

export async function createPlan(
    goal: string
): Promise<AgentPlan> {
    const response = await client.chat.completions.create({
        model: process.env.DEEPSEEK_MODEL!,
        messages: [
            {
                role: "system",
                content: `
                    你是一个任务规划器。
                    
                    你的职责是：
                    1. 分析用户目标。
                    2. 将复杂目标拆分为合理的执行步骤。
                    3. 每个步骤应该明确、可执行。
                    4. 按照执行依赖确定步骤顺序。
                    // 约束计划拆分，避免多个步骤重复完成相同工作。
                    5. 每个步骤必须有独立、明确的产出，避免重复计算或重复获取相同数据。
                    6. 如果一个步骤已经完成了目标所需的计算，后续步骤应直接复用结果，不得再次计算。
                    7. 尽量合并紧密相关的操作，避免过度拆分简单任务。
                    
                    只返回 JSON，不要返回 Markdown。
                    
                    JSON 格式：
                    {
                      "goal": "用户目标",
                      "steps": [
                        {
                          "id": 1,
                          "description": "执行步骤",
                          "status": "pending"
                        }
                      ]
                    }
                `,
            },
            {
                role: "user",
                content: goal,
            },
        ],
        response_format: {
            type: "json_object",
        },
        reasoning_effort: "high",
    });

    const content = response.choices[0].message.content;

    if (!content) {
        throw new Error("Planner 未返回计划");
    }

    return agentPlanSchema.parse(JSON.parse(content));
}

const client = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: process.env.DEEPSEEK_BASE_URL,
});