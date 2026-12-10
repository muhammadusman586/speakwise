import { Router } from "express";
import { getScenario, scenarios } from "./data.js";
import { notFound } from "../../lib/errors.js";

// The agent prompt is internal; the public shape leaves it out.
const toPublic = ({ agentPrompt: _p, ...rest }: (typeof scenarios)[number]) => rest;

export const scenariosRouter = Router();

scenariosRouter.get("/", (_req, res) => {
  res.json({ scenarios: scenarios.map(toPublic) });
});

scenariosRouter.get("/:id", (req, res) => {
  const s = getScenario(req.params.id);
  if (!s) throw notFound("Scenario");
  res.json({ scenario: toPublic(s) });
});
