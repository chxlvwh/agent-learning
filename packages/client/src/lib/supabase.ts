import { createClient } from "@supabase/supabase-js";

// 前端只使用公开的 Publishable Key，绝不能使用服务端 Secret Key。
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing Supabase environment variables");
}

// 浏览器端 Client 负责管理用户 Session，并在登录后持久化认证状态。
export const supabase = createClient(
    supabaseUrl,
    supabaseKey,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
        },
    }
);