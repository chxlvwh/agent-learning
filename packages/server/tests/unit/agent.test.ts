import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock 工具执行器，避免单元测试依赖真实工具实现。
vi.mock("../../src/tools", () => ({
    tools: [],
    executeTool: vi.fn(),
}));
// 提前创建共享 Mock，确保测试和 Agent 使用同一个模型请求函数。
const { mockCreate } = vi.hoisted(() => ({
    mockCreate: vi.fn(),
}));
// Mock OpenAI，避免测试发送真实 API 请求。
vi.mock("openai", () => ({
    default: class OpenAI {
        chat = {
            completions: {
                create: mockCreate,
            },
        };
    },
}));

import { executeTool } from "../../src/tools";
import { runAgent } from "../../src/agent/agent";

describe("runAgent", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("应该执行工具，并在模型最终回复后正常完成", async () => {
        const createMock = mockCreate;

        // 第一次模型响应：请求执行 calculate 工具。
        createMock.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_1",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 1,
                                        b: 2,
                                        operator: "+",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第二次模型响应：读取工具结果后给出最终回答。
        createMock.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: "计算结果是 3。",
                    },
                },
            ],
        } as never);

        vi.mocked(executeTool).mockReturnValueOnce(
            JSON.stringify({ result: 3 })
        );

        const result = await runAgent({
            messages: [
                // Agent 的 system 消息必须放在上下文第一条。
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "计算 1 + 2" },
            ],
        });

        expect(executeTool).toHaveBeenCalledTimes(1);
        expect(createMock).toHaveBeenCalledTimes(2);

        expect(result).toMatchObject({
            status: "completed",
            content: "计算结果是 3。",
            toolCallsCount: 1,
            toolErrorsCount: 0,
        });
    });
    it("工具执行失败后，模型修正参数并重试，最终成功完成", async () => {
        // 第一次模型响应：请求执行除数为零的计算。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_1",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 10,
                                        b: 0,
                                        operator: "/",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第二次模型响应：根据错误信息修正参数，重新请求工具。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_2",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 10,
                                        b: 2,
                                        operator: "/",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第三次模型响应：根据成功的工具结果返回最终答案。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: "计算结果是 5。",
                    },
                },
            ],
        } as never);

        // 第一次工具调用失败，第二次工具调用成功。
        vi.mocked(executeTool)
            .mockImplementationOnce(() => {
                throw new Error("除数不能为零");
            })
            .mockReturnValueOnce(
                JSON.stringify({
                    a: 10,
                    b: 2,
                    operator: "/",
                    result: 5,
                })
            );

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "计算 10 / 2" },
            ],
        });

        // 验证模型收到了第一次工具调用的错误信息。
        const secondModelRequest = mockCreate.mock.calls[1][0];
        const toolErrorMessage = secondModelRequest.messages.find(
            (message) =>
                message.role === "tool" &&
                message.tool_call_id === "call_1"
        );

        expect(toolErrorMessage?.content).toContain("除数不能为零");

        expect(executeTool).toHaveBeenCalledTimes(2);
        expect(mockCreate).toHaveBeenCalledTimes(3);

        expect(result).toMatchObject({
            status: "completed",
            content: "计算结果是 5。",
            toolCallsCount: 2,
            toolErrorsCount: 1,
        });
    });
    it("工具执行失败且模型无法恢复时，应该返回 failed", async () => {
        // 第一次模型响应：请求执行一个会失败的计算。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_1",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 10,
                                        b: 0,
                                        operator: "/",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第二次模型响应：模型不再调用工具，直接说明任务失败。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: "计算失败，无法完成任务。",
                    },
                },
            ],
        } as never);

        // 模拟工具执行失败。
        vi.mocked(executeTool).mockImplementationOnce(() => {
            throw new Error("除数不能为零");
        });

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "计算 10 / 0" },
            ],
        });

        // 确认错误信息确实被交还给模型。
        const secondModelRequest = mockCreate.mock.calls[1][0];
        const toolErrorMessage = secondModelRequest.messages.find(
            (message) =>
                message.role === "tool" &&
                message.tool_call_id === "call_1"
        );

        expect(toolErrorMessage?.content).toContain("除数不能为零");

        expect(result).toMatchObject({
            status: "failed",
            content: "计算失败，无法完成任务。",
            toolCallsCount: 1,
            toolErrorsCount: 1,
        });
    });
    it("工具连续执行失败两次，模型放弃后应该返回 failed", async () => {
        // 第一次模型响应：请求第一次工具调用。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_1",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 10,
                                        b: 0,
                                        operator: "/",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第二次模型响应：收到错误后再次调用工具，但仍使用错误参数。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [
                            {
                                id: "call_2",
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: 10,
                                        b: 0,
                                        operator: "/",
                                    }),
                                },
                            },
                        ],
                    },
                },
            ],
        } as never);

        // 第三次模型响应：模型放弃，返回失败说明。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: "计算失败，无法完成任务。",
                    },
                },
            ],
        } as never);

        // 两次工具调用都失败，验证错误不会被错误地抵消。
        vi.mocked(executeTool).mockImplementation(() => {
            throw new Error("除数不能为零");
        });

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "计算 10 / 0" },
            ],
        });

        expect(executeTool).toHaveBeenCalledTimes(2);
        expect(mockCreate).toHaveBeenCalledTimes(3);

        expect(result).toMatchObject({
            status: "failed",
            content: "计算失败，无法完成任务。",
            toolCallsCount: 2,
            toolErrorsCount: 2,
        });
    });
});
