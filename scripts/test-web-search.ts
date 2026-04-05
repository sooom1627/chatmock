import { webSearchHandler } from "../src/agent/tools/web-search";

async function runTest() {
  console.log("Testing web_search tool...");
  console.log("API Key configured:", !!process.env.GOOGLE_CUSTOM_SEARCH_API_KEY);
  console.log("Engine ID configured:", !!process.env.GOOGLE_CUSTOM_SEARCH_ENGINE_ID);

  const mockCall = {
    id: "call_test123",
    type: "function" as const,
    name: "web_search",
    arguments: JSON.stringify({ query: "site:mistore.jp 伊勢丹新宿店 駐車場" }),
    call_id: "call_test123",
  };

  const mockContext = {
    collectedSources: [],
  };

  try {
    const result = await webSearchHandler(mockCall, mockContext);
    console.log("\n--- Tool Result ---");
    console.log(JSON.stringify(result, null, 2));
    
    console.log("\n--- Context After Run ---");
    console.log(JSON.stringify(mockContext, null, 2));
  } catch (err) {
    console.error("\n--- Error ---");
    console.error(err);
  }
}

runTest();