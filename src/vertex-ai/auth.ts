import "server-only";

import { GoogleAuth } from "google-auth-library";

/**
 * Discovery Engine（`@google-cloud/discoveryengine` の各クライアント）が使うのと同一スコープ。
 * REST で Discovery Engine を叩く場合もこのスコープで Bearer トークンを取得する。
 */
const DISCOVERY_ENGINE_AUTH_SCOPES = [
  "https://www.googleapis.com/auth/cloud-platform",
] as const;

/**
 * ADC（Application Default Credentials）用の `GoogleAuth` を 1 つ保持する。
 *
 * アクセストークン文字列を自前でキャッシュする必要はない。`google-auth-library` の
 * クライアントが有効期限までトークンを再利用する。ローカルは
 * `GOOGLE_APPLICATION_CREDENTIALS`、GKE / Cloud Run 等では Workload Identity や
 * メタデータサーバが ADC として選ばれる（このモジュールの API は変えずに移行できる）。
 */
const googleAuth = new GoogleAuth({
  scopes: [...DISCOVERY_ENGINE_AUTH_SCOPES],
});

/**
 * Discovery Engine API 用のアクセストークンを取得する。
 * 認証の前提は `AGENTS.md` の環境変数（`GOOGLE_APPLICATION_CREDENTIALS` 等）を参照。
 */
export async function getAccessToken(): Promise<string> {
  const client = await googleAuth.getClient();
  const res = await client.getAccessToken();
  const token = res.token;
  if (!token) {
    throw new Error(
      "Google access token was empty (getAccessToken returned no token)",
    );
  }
  return token;
}
