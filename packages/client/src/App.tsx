
import { useState } from "react";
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");

  function handleSend() {
    const content = input.trim();

    if (!content) return;

    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        role: "user",
        content,
      },
    ]);

    setInput("");
  }

  return (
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

          <button className="new-chat-button">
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
                            {message.content}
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
                  disabled={!input.trim()}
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
  );
}

export default App;
