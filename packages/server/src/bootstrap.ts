import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
    path: path.resolve(__dirname, "../../../.env"),
});

// 环境变量加载完成后，再加载应用
import("./index.js");