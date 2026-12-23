import type { PaseoApi } from "@getpaseo/client";
import { UserFacingError } from "./errors.ts";

type Agent = ReturnType<PaseoApi["agents"]["ref"]>;
export type ResumeAgent = (agentId: string) => Promise<void>;

const RESUME_ERROR =
  "The linked Paseo chat could not be resumed. Check its provider and workspace in Paseo before retrying.";

/** A stored `closed` snapshot is not necessarily an unavailable chat. Ask
 * Paseo to resume the saved session without sending a prompt. Older daemons
 * resume it as a side effect of reading the timeline. */
export async function refreshLinkedAgent(
  agent: Agent,
  resumeAgent?: ResumeAgent,
) {
  let snapshot = await agent.refresh();
  if (
    snapshot &&
    !snapshot.agent.archivedAt &&
    snapshot.agent.status === "closed"
  ) {
    try {
      if (resumeAgent) await resumeAgent(agent.id);
      else {
        const timeline = await agent.timeline.refetch({
          direction: "tail",
          limit: 1,
        });
        if (timeline.error) throw new Error(timeline.error);
      }
    } catch {
      throw new UserFacingError(RESUME_ERROR);
    }
    snapshot = await agent.refresh();
  }
  return snapshot;
}
