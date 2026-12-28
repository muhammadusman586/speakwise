import { computeMetrics, normalise } from "../analysis/metrics.js";
import type { TranscriptSegment } from "../analysis/types.js";
import { getScenario, type ScenarioId } from "../scenarios/data.js";
import type { Session, SessionStore } from "./store.js";

const fixedOpenings: ScenarioId[] = ["job-interview", "client-call", "viva", "visa-interview", "placement"];
const plain = (text: string) => normalise(text).replace(/'/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function firstAnswer(question: string, segments: TranscriptSegment[]) {
  const opening = segments.findIndex((s) => s.speaker === "agent");
  if (opening < 0 || plain(segments[opening]!.text) !== plain(question)) return null;

  const answer: TranscriptSegment[] = [];
  for (const segment of segments.slice(opening + 1)) {
    if (segment.speaker === "agent") break;
    answer.push(segment);
  }
  const metrics = computeMetrics(answer);
  if (metrics.totalWords < 8 || metrics.speakingTimeSec <= 0) return null;
  const start = answer[0]!.start;
  return {
    start,
    end: Math.min(answer.at(-1)!.end, start + 60),
    text: answer.map((s) => s.text.trim()).join(" "),
    fillersPerMinute: metrics.fillers.perMinute,
  };
}

async function clip(store: SessionStore, session: Session, question: string) {
  const { id, completedAt, recording } = session;
  if (!recording || !completedAt || session.status !== "completed") return null;
  const answer = firstAnswer(question, await store.getTranscript(id));
  if (!answer || answer.start + recording.offsetSec < 0 || answer.start + recording.offsetSec >= recording.durationSec) return null;
  return { sessionId: id, completedAt, recording, ...answer };
}

export async function comparisonFor(store: SessionStore, session: Session) {
  const { scenarioId, userId } = session;
  if (!fixedOpenings.includes(scenarioId)) return null;
  const question = getScenario(scenarioId)!.openingLine;
  const latest = await clip(store, session, question);
  if (!latest) return null;
  const candidates = await store.earlierRecordings(userId, scenarioId, latest.completedAt, 5);
  for (const candidate of candidates) {
    const first = await clip(store, candidate, question);
    if (first) return { question, first, latest };
  }
  return null;
}
