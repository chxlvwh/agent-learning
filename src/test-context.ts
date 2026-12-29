import { trimMessages } from "./context";
import type {
    ChatCompletionMessageParam,
} from "openai/resources/chat/completions";


const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: "你是一个 AI 助手。" },

    { role: "user", content: "帮我计算 100 + 200。" },

    {
        role: "assistant",
        content: null,
        tool_calls: [
            {
                id: "call_001",
                type: "function",
                function: {
                    name: "calculate",
                    arguments: '{"a":100,"b":200,"operator":"+"}',
                },
            },
        ],
    },

    {
        role: "tool",
        tool_call_id: "call_001",
        content: '{"result":300}',
    },

    {
        role: "assistant",
        content: "计算结果是 300。",
    },

    {
        role: "user",
        content: "现在帮我计算 500 + 500。",
    },

    {
        role: "assistant",
        content: "结果是 1000。",
    },
];


const result = trimMessages(messages);

console.log("裁剪前消息数量：", messages.length);
console.log("裁剪后消息数量：", result.length);
console.log("裁剪后的消息：");

console.log(result);