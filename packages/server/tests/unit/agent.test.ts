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
    it("达到最大模型请求次数后，应该返回 interrupted", async () => {
        // 模拟模型连续 5 次请求工具，验证达到请求上限后的行为。
        for (let i = 1; i <= 5; i++) {
            mockCreate.mockResolvedValueOnce({
                choices: [
                    {
                        message: {
                            role: "assistant",
                            content: null,
                            tool_calls: [
                                {
                                    id: `call_${i}`,
                                    type: "function",
                                    function: {
                                        name: "calculate",
                                        arguments: JSON.stringify({
                                            a: i,
                                            b: 1,
                                            operator: "+",
                                        }),
                                    },
                                },
                            ],
                        },
                    },
                ],
            } as never);
        }

        // 每次工具调用都成功，确保中断原因是模型请求次数达到上限。
        vi.mocked(executeTool).mockReturnValue(
            JSON.stringify({ result: "success" })
        );

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "连续执行计算任务" },
            ],
        });

        // 验证模型和工具都只执行了 5 次。
        expect(mockCreate).toHaveBeenCalledTimes(5);
        expect(executeTool).toHaveBeenCalledTimes(5);

        expect(result).toMatchObject({
            status: "interrupted",
            toolCallsCount: 5,
            toolErrorsCount: 0,
            toolLimitReached: false,
        });

        expect(result.error).toContain("超过最大模型请求轮数");
    });
    it("单轮工具调用超过限制时，应该返回 interrupted", async () => {
        // 模拟模型一次性请求 4 个工具，超过单轮允许的 3 个。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: Array.from({ length: 4 }, (_, index) => ({
                            id: `call_${index + 1}`,
                            type: "function",
                            function: {
                                name: "calculate",
                                arguments: JSON.stringify({
                                    a: index + 1,
                                    b: 1,
                                    operator: "+",
                                }),
                            },
                        })),
                    },
                },
            ],
        } as never);

        // 前三个工具成功，第四个工具不应该执行。
        vi.mocked(executeTool).mockReturnValue(
            JSON.stringify({ result: "success" })
        );

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "执行四次计算" },
            ],
        });

        expect(executeTool).toHaveBeenCalledTimes(3);
        expect(mockCreate).toHaveBeenCalledTimes(1);

        expect(result).toMatchObject({
            status: "interrupted",
            toolCallsCount: 3,
            toolErrorsCount: 0,
            toolLimitReached: true,
        });

        expect(result.error).toContain("单轮最多允许调用 3 个工具");
    });
    it("整个任务的工具调用次数超过限制时，应该返回 interrupted", async () => {
        // 第一轮请求 3 个工具，第二轮再请求 3 个工具。
        // 第二轮执行前两个后，总调用次数达到 5，第 3 个应被拦截。
        for (let round = 0; round < 2; round++) {
            mockCreate.mockResolvedValueOnce({
                choices: [
                    {
                        message: {
                            role: "assistant",
                            content: null,
                            tool_calls: Array.from({ length: 3 }, (_, index) => ({
                                id: `call_${round}_${index}`,
                                type: "function",
                                function: {
                                    name: "calculate",
                                    arguments: JSON.stringify({
                                        a: index + 1,
                                        b: 1,
                                        operator: "+",
                                    }),
                                },
                            })),
                        },
                    },
                ],
            } as never);
        }

        // 所有实际执行的工具都成功，确保中断原因是总调用次数达到上限。
        vi.mocked(executeTool).mockReturnValue(
            JSON.stringify({ result: "success" })
        );

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "执行多次计算" },
            ],
        });

        expect(mockCreate).toHaveBeenCalledTimes(2);
        expect(executeTool).toHaveBeenCalledTimes(5);

        expect(result).toMatchObject({
            status: "interrupted",
            toolCallsCount: 5,
            toolErrorsCount: 0,
            toolLimitReached: true,
        });

        expect(result.error).toContain("整个任务最多允许执行 5 次工具");
    });
    it("工具执行失败后触发总调用次数限制，应该保留错误统计", async () => {
        // 第一轮请求 3 个工具，全部成功。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: Array.from({ length: 3 }, (_, index) => ({
                            id: `call_1_${index}`,
                            type: "function",
                            function: {
                                name: "calculate",
                                arguments: JSON.stringify({
                                    a: index + 1,
                                    b: 1,
                                    operator: "+",
                                }),
                            },
                        })),
                    },
                },
            ],
        } as never);

        // 第二轮请求 3 个工具：前两个会执行，第三个会被总量限制拦截。
        mockCreate.mockResolvedValueOnce({
            choices: [
                {
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: Array.from({ length: 3 }, (_, index) => ({
                            id: `call_2_${index}`,
                            type: "function",
                            function: {
                                name: "calculate",
                                arguments: JSON.stringify({
                                    a: index + 1,
                                    b: 1,
                                    operator: "+",
                                }),
                            },
                        })),
                    },
                },
            ],
        } as never);

        // 前四次工具执行成功，第五次失败。
        vi.mocked(executeTool)
            .mockReturnValueOnce(JSON.stringify({ result: 1 }))
            .mockReturnValueOnce(JSON.stringify({ result: 2 }))
            .mockReturnValueOnce(JSON.stringify({ result: 3 }))
            .mockReturnValueOnce(JSON.stringify({ result: 4 }))
            .mockImplementationOnce(() => {
                throw new Error("工具执行失败");
            });

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "执行多次计算" },
            ],
        });

        expect(executeTool).toHaveBeenCalledTimes(5);
        expect(mockCreate).toHaveBeenCalledTimes(2);

        expect(result).toMatchObject({
            status: "interrupted",
            toolCallsCount: 5,
            toolErrorsCount: 1,
            toolLimitReached: true,
        });

        expect(result.error).toContain("整个任务最多允许执行 5 次工具");
    });
    it("最后一轮工具执行失败后达到模型请求上限，应该返回 interrupted", async () => {
        // 模拟模型连续 5 次请求工具，触发 MAX_ITERATIONS。
        for (let i = 1; i <= 5; i++) {
            mockCreate.mockResolvedValueOnce({
                choices: [
                    {
                        message: {
                            role: "assistant",
                            content: null,
                            tool_calls: [
                                {
                                    id: `call_${i}`,
                                    type: "function",
                                    function: {
                                        name: "calculate",
                                        arguments: JSON.stringify({
                                            a: i,
                                            b: 1,
                                            operator: "+",
                                        }),
                                    },
                                },
                            ],
                        },
                    },
                ],
            } as never);
        }

        // 前四次工具执行成功，最后一次失败。
        vi.mocked(executeTool)
            .mockReturnValueOnce(JSON.stringify({ result: 2 }))
            .mockReturnValueOnce(JSON.stringify({ result: 3 }))
            .mockReturnValueOnce(JSON.stringify({ result: 4 }))
            .mockReturnValueOnce(JSON.stringify({ result: 5 }))
            .mockImplementationOnce(() => {
                throw new Error("最后一次工具执行失败");
            });

        const result = await runAgent({
            messages: [
                { role: "system", content: "你是一个计算助手。" },
                { role: "user", content: "连续执行计算任务" },
            ],
        });

        expect(mockCreate).toHaveBeenCalledTimes(5);
        expect(executeTool).toHaveBeenCalledTimes(5);

        expect(result).toMatchObject({
            status: "interrupted",
            toolCallsCount: 5,
            toolErrorsCount: 1,
            toolLimitReached: false,
        });

        expect(result.error).toContain("超过最大模型请求轮数");
    });
});
