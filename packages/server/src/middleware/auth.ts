
import type { Request, Response, NextFunction } from "express";
import { supabase } from "../lib/supabase";

// 扩展 Express Request，让后续路由可以读取经过验证的用户 ID。
declare global {
    namespace Express {
        interface Request {
            userId?: string;
        }
    }
}

export async function authenticateUser(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    // 从请求头中读取 Bearer Token，不能从请求 body 接收 userId 作为身份依据。
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "缺少身份认证凭证",
        });
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
        return res.status(401).json({
            error: "身份认证凭证无效",
        });
    }

    try {
        // 通过 Supabase Auth 服务验证 Token，不能只解码 JWT 就信任其中的 userId。
        const { data, error } = await supabase.auth.getUser(accessToken);

        if (error || !data.user) {
            return res.status(401).json({
                error: "身份认证失败，请重新登录",
            });
        }

        // 只有验证成功后，才把可信的用户 ID 交给后续路由。
        req.userId = data.user.id;

        next();
    } catch (error) {
        console.error("Authentication error:", error);

        return res.status(500).json({
            error: "身份认证服务暂时不可用",
        });
    }
}
