import type { ChatCompletionTool } from "openai/resources/chat/completions";

// 1. 真正执行工具的函数
export function getCurrentTime() {
    const now = new Date();

    return {
        iso: now.toISOString(),
        localTime: new Intl.DateTimeFormat("zh-CN", {
            timeZone: process.env.APP_TIME_ZONE || "Asia/Shanghai",
            dateStyle: "full",
            timeStyle: "long",
        }).format(now),
        timezone: process.env.APP_TIME_ZONE || "Asia/Shanghai",
    };
}

// 2. 告诉模型：我们提供了什么工具
export const tools: ChatCompletionTool[] = [
    {
        type: "function",
        function: {
            name: "getCurrentTime",
            description: "获取当前日期和时间。当用户询问现在几点、今天日期或当前时间时调用。",
            parameters: {
                type: "object",
                properties: {},
                required: [],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "calculate",
            description: "执行两个数字之间的四则运算。",
            parameters: {
                type: "object",
                properties: {
                    a: {
                        type: "number",
                        description: "第一个数字",
                    },
                    b: {
                        type: "number",
                        description: "第二个数字",
                    },
                    operator: {
                        type: "string",
                        enum: ["+", "-", "*", "/"],
                        description: "运算符",
                    },
                },
                required: ["a", "b", "operator"],
                additionalProperties: false,
            },
        },
    },
];

// 3. 工具执行器：根据模型返回的工具名称，执行对应函数

export function executeTool(name: string, args: string): string {
    const parsedArgs = JSON.parse(args || "{}");

    switch (name) {
        case "getCurrentTime": {
            return JSON.stringify(getCurrentTime());
        }

        case "calculate": {
            return JSON.stringify(calculate(parsedArgs));
        }

        default:
            throw new Error(`未知工具：${name}`);
    }
}

type CalculateArgs = {
    a: number;
    b: number;
    operator: "+" | "-" | "*" | "/";
};

export function calculate(args: CalculateArgs) {
    const { a, b, operator } = args;

    if (!Number.isFinite(a) || !Number.isFinite(b)) {
        throw new Error("参数必须是有效数字");
    }

    let result: number;

    switch (operator) {
        case "+":
            result = a + b;
            break;
        case "-":
            result = a - b;
            break;
        case "*":
            result = a * b;
            break;
        case "/":
            if (b === 0) {
                throw new Error("除数不能为零");
            }
            result = a / b;
            break;
        default:
            throw new Error("不支持的运算符");
    }

    return {
        a,
        b,
        operator,
        result,
    };
}


