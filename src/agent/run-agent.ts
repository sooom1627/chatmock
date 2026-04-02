import "server-only";

/**
 * OpenAI Responses API のストリームと tool ループを集約する。
 * 実装はマイルストーン（scrum E05 / E06）で肉付けする。
 */
export async function runAgent(_input: { userMessage: string }): Promise<{
  text: string;
}> {
  void _input;
  throw new Error("runAgent is not implemented yet");
}
