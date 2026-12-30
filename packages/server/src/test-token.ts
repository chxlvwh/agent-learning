
import { encoding_for_model } from "tiktoken";

const encoding = encoding_for_model("gpt-4o");

const messages = [
    {
        role: "system",
        content: "你是一名专业的 AI 助手，请使用中文回答。",
    },
    {
        role: "user",
        content: "我是一名前端工程师，主要使用 TypeScript。",
    },
    {
        role: "assistant",
        content: "了解，你主要使用 TypeScript 进行前端开发。",
    },
    {
        role: "user",
        content: "请解释一下什么是 Agent Loop。",
    },
];

let totalTokens = 0;

for (const message of messages) {
    const tokens = encoding.encode(message.content);

    console.log(
        `${message.role}: ${tokens.length} tokens`
    );

    totalTokens += tokens.length;
}

console.log("--------------------");
console.log("文本 Token 总数：", totalTokens);

encoding.free();
