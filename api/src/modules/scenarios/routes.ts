import { Router } from "express";
import { z } from "zod";
import { getScenario, scenarios } from "./data.js";
import { notFound } from "../../lib/errors.js";

const toPublic = ({ agentPrompt: _p, ...rest }: (typeof scenarios)[number]) => rest;

const scenarioId = z.string().regex(/^[a-z0-9-]{1,60}$/);

export const scenariosRouter = Router();

scenariosRouter.get("/", (_req, res) => {
  res.json({ scenarios: scenarios.map(toPublic) });
});

scenariosRouter.get("/:id", (req, res) => {
  const s = getScenario(scenarioId.parse(req.params.id));
  if (!s) throw notFound("Scenario");
  res.json({ scenario: toPublic(s) });
});
