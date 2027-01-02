import { createConversation } from "./api/conversation";
import { useState } from "react";
import { streamChat } from "./api/chat";
import ReactMarkdown from "react-markdown";
import AuthGate from "./AuthGate";
import {
  Plus,
  Send,
  PanelLeftClose,
  Bot,
} from "lucide-react";
import "./App.css";

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
};

function App() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function handleNewChat() {
    if (isCreating) return;

    try {
      setIsCreating(true);

      const id = await createConversation();

      setConversationId(id);
      setMessages([]);
      setInput("");
    } catch (error) {
      console.error(error);
      alert("创建会话失败，请检查后端服务");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleSend() {
    const message = input.trim();

    if (!message || isSending) return;

    try {
      setIsSending(true);
      setInput("");

      // 如果当前没有会话，先创建一个
      let currentConversationId = conversationId;

      if (!currentConversationId) {
        currentConversationId = await createConversation();
        setConversationId(currentConversationId);
      }

      // 添加用户消息
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          role: "user",
          content: message,
        },
      ]);

// 创建空的 AI 消息
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: "assistant",
          content: "",
        },
      ]);

      // 请求后端，并逐段更新 AI 消息
      await streamChat(
          currentConversationId,
          message,
          (chunk) => {
            setMessages((prev) => {
              const updated = [...prev];
              const lastMessage = updated[updated.length - 1];

              updated[updated.length - 1] = {
                ...lastMessage,
                content: lastMessage.content + chunk,
              };

              return updated;
            });
          },
      );
    } catch (error) {
      console.error(error);
      alert("发送消息失败，请检查服务状态");
    } finally {
      setIsSending(false);
    }
  }

  return (
      <AuthGate>
        <div className="app">
        <aside className="sidebar">
          <div className="sidebar-header">
            <div className="brand">
              <Bot size={24} />
              <span>Agent Assistant</span>
            </div>
            <button className="icon-button" title="收起侧边栏">
              <PanelLeftClose size={19} />
            </button>
          </div>

          <button
              className="new-chat-button"
              onClick={handleNewChat}
              disabled={isCreating}
          >
            <Plus size={18} />
            <span>新建对话</span>
          </button>

          <div className="history-section">
            <div className="section-title">最近对话</div>
            <div className="empty-history">暂无历史对话</div>
          </div>

          <div className="sidebar-footer">
            Agent Application
          </div>
        </aside>

        <main className="chat-main">
          <header className="chat-header">
            <span>新对话</span>
          </header>

          <section className="chat-content">
            {messages.length === 0 ? (
                <div className="welcome">
                  <div className="welcome-icon">
                    <Bot size={32} />
                  </div>
                  <h1>有什么可以帮你？</h1>
                  <p>开始一段对话，探索 Agent 的能力。</p>
                </div>
            ) : (
                <div className="message-list">
                  {messages.map((message) => (
                      <div
                          key={message.id}
                          className={`message ${message.role}`}
                      >
                        <div className="message-body">
                          <div className="message-text">
                            {message.role === "assistant" ? (
                                message.content ? (
                                    <ReactMarkdown>{message.content}</ReactMarkdown>
                                ) : isSending ? (
                                    <div className="typing-indicator">
                                      <span />
                                      <span />
                                      <span />
                                    </div>
                                ) : null
                            ) : (
                                message.content
                            )}
                          </div>
                        </div>
                      </div>
                  ))}
                </div>
            )}
          </section>

          <footer className="input-area">
            <div className="input-box">
            <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="给 Agent 发送消息..."
                rows={1}
            />
              <button
                  className="send-button"
                  onClick={handleSend}
                  disabled={isSending || !input.trim()}
                  title="发送消息"
              >
                <Send size={18} />
              </button>
            </div>
            <div className="input-hint">
              Enter 发送，Shift + Enter 换行
            </div>
          </footer>
        </main>
      </div>
      </AuthGate>
  );
}

export default App;
