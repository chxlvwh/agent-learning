import "dotenv/config";
import express from "express";
import cors from "cors";
import type { Message } from "./conversations";
import { streamChatWithLLM } from "./chat";
import { runAgent } from "./agent/agent";
import { authenticateUser } from "./middleware/auth";
import {
    createConversation,
    getConversationForUser,
    addMessage,
    getMessages,
} from "./repositories/conversationRepository";

const app = express();

app.use(cors());
app.use(express.json());

// 创建会话
app.post("/conversations", authenticateUser, async (req, res) => {
    try {
        if (!req.userId) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }

        const conversation = await createConversation(req.userId);

        res.status(201).json({
            conversationId: conversation.id,
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "创建会话失败",
        });
    }
});

// 发送消息
app.post("/chat", authenticateUser, async (req, res) => {
    try {
        const { conversationId, message } = req.body;

        if (
            typeof conversationId !== "string" ||
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                error: "conversationId 和 message 是必填项",
            });
        }

        // 1. 验证当前用户，并检查会话归属。
        if (!req.userId) {
            return res.status(401).json({
                error: "Unauthorized",
            });
        }

        // 查询不到会话时，说明会话不存在或不属于当前用户。
        const conversation = await getConversationForUser(
            conversationId,
            req.userId,
        );

        if (!conversation) {
            return res.status(404).json({
                error: "会话不存在",
            });
        }

        // 2. 保存用户消息
        await addMessage(
            conversationId,
            "user",
            message
        );

        // 3. 读取完整历史消息
        const history = await getMessages(conversationId);

        // 4. 组装 LLM 所需的 messages
        const messages: Message[] = [
            {
                role: "system",
                content: "你是一名专业的 AI 助手，请使用中文回答。",
            },
            ...history.map((item) => ({
                role: item.role as "user" | "assistant",
                content: item.content,
            })),
        ];

        // 5. 调用模型
        const reply = await runAgent({
            messages,
        });

        // 6. 保存 AI 回答
        await addMessage(
            conversationId,
            "assistant",
            reply.content
        );

        // 7. 返回结果
        res.json({
            conversationId,
            reply,
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "聊天请求失败",
        });
    }
});

app.post("/chat/stream", authenticateUser, async (req, res) => {
    try {
        const { conversationId, message } = req.body;

        if (
            typeof conversationId !== "string" ||
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                error: "conversationId 和 message 是必填项",
            });
        }

        // 验证当前用户，并检查会话归属。
        if (!req.userId) {
            return res.status(401).json({
                error: "Unauthorized",
            });
        }

        // 查询不到会话时，说明会话不存在或不属于当前用户。
        const conversation = await getConversationForUser(
            conversationId,
            req.userId,
        );

        if (!conversation) {
            return res.status(404).json({
                error: "会话不存在",
            });
        }

        // 保存用户消息
        await addMessage(conversationId, "user", message);

        // 获取完整历史
        const history = await getMessages(conversationId);

        const messages: Message[] = [
            {
                role: "system",
                content: "你是一名专业的 AI 助手，请使用中文回答。",
            },
            ...history.map((item) => ({
                role: item.role,
                content: item.content,
            })),
        ];

        // 设置 SSE 响应头
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders();

        let fullReply = "";

        const stream = await streamChatWithLLM(messages);

        // 逐段接收模型输出
        for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content;

            if (content) {
                fullReply += content;

                res.write(
                    `data: ${JSON.stringify({ content })}\n\n`
                );
            }
        }

        // 保存完整回答
        await addMessage(conversationId, "assistant", fullReply);

        // 通知客户端生成结束
        res.write("data: [DONE]\n\n");
        res.end();

    } catch (error) {
        console.error("Streaming error:", error);

        if (res.headersSent) {
            res.write(
                `event: error\ndata: ${JSON.stringify({
                    error: "流式生成失败",
                })}\n\n`
            );
            res.end();
        } else {
            res.status(500).json({
                error: "流式生成失败",
            });
        }
    }
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
    console.log(`Agent server running at http://localhost:${port}`);
});