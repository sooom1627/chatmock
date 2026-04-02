/**
 * 環境変数・設定の単一入口。Zod 等での検証はマイルストーンで足す。
 * サーバ専用の変数はクライアントバンドルに含めないこと。
 */
export const config = {
  appName: "chatmock",
} as const;
