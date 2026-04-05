import { AgentDashboard } from "@/features/agent-dashboard";

export default function Home() {
  return (
    <main className="flex h-full flex-col overflow-hidden bg-white dark:bg-zinc-950">
      <AgentDashboard />
    </main>
  );
}
