import "server-only";

import { GoogleAuth } from "google-auth-library";

let _authClient: GoogleAuth | null = null;

function getAuthClient(): GoogleAuth {
  if (!_authClient) {
    _authClient = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
  }
  return _authClient;
}

export async function getAccessToken(): Promise<string> {
  const auth = getAuthClient();
  const token = await auth.getAccessToken();
  if (!token) {
    throw new Error("Failed to obtain GCP access token");
  }
  return token;
}
