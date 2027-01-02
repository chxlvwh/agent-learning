
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type AuthGateProps = {
    children: ReactNode;
};

export default function AuthGate({ children }: AuthGateProps) {
    const [session, setSession] = useState<Session | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSignUp, setIsSignUp] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        // 页面初始化时恢复之前保存的登录状态。
        supabase.auth.getSession().then(({ data, error }) => {
            if (error) {
                setError(error.message);
            } else {
                setSession(data.session);
            }

            setIsLoading(false);
        });

        // 监听登录、退出和 Session 刷新，保持 React 状态同步。
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setError("");
        setMessage("");
        setIsSubmitting(true);

        try {
            if (isSignUp) {
                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                });

                if (error) throw error;

                if (data.session) {
                    setSession(data.session);
                } else {
                    // 开启邮箱确认时，注册成功不代表已经登录。
                    setMessage("注册成功，请检查邮箱并完成验证。");
                }
            } else {
                const { data, error } =
                    await supabase.auth.signInWithPassword({
                        email,
                        password,
                    });

                if (error) throw error;

                setSession(data.session);
            }
        } catch (error) {
            setError(
                error instanceof Error ? error.message : "认证失败"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) {
        return <div>正在检查登录状态...</div>;
    }

    if (session) {
        return <>{children}</>;
    }

    return (
        <div>
            <h2>{isSignUp ? "注册账号" : "登录"}</h2>

            <form onSubmit={handleSubmit}>
                <div>
                    <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="邮箱"
                        required
                    />
                </div>

                <div>
                    <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="密码"
                        required
                    />
                </div>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting
                        ? "处理中..."
                        : isSignUp
                            ? "注册"
                            : "登录"}
                </button>
            </form>

            {error && <p>{error}</p>}
            {message && <p>{message}</p>}

            <button
                type="button"
                onClick={() => {
                    setIsSignUp((value) => !value);
                    setError("");
                    setMessage("");
                }}
            >
                {isSignUp ? "已有账号？去登录" : "没有账号？去注册"}
            </button>
        </div>
    );
}
