import { z } from "zod";

export const planStepSchema = z.object({
    id: z.number().int().positive(),
    description: z.string().min(1),
    status: z.enum([
        "pending",
        "in_progress",
        "completed",
        "failed",
        "interrupted",
    ]),
    result: z.string().optional(),
});

export const agentPlanSchema = z.object({
    goal: z.string().min(1),
    steps: z.array(planStepSchema).min(1),
});

export type PlanStep = z.infer<typeof planStepSchema>;

export type AgentPlan = z.infer<typeof agentPlanSchema>;