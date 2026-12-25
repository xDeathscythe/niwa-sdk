export interface ChatGPTRunner {
  /** Stops asking for work, lets running answers finish and resolves like `done`. */
  stop(): Promise<string>
  /** Why it ended: "stopped", "ended" (disconnected in Niwa), "replaced" (runs elsewhere now), "not_connected" or "failed". Never rejects. */
  done: Promise<string>
}
/** Answers for Niwa with the ChatGPT sign-in made by `npx niwa-ai chatgpt`. For a Node.js server that keeps running. */
export function startChatGPT(options?: {file?: string, log?: (line: string) => void}): ChatGPTRunner
