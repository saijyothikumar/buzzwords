import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import {
  ApplicabilitySchema,
  EdgeTypeSchema,
  NodeKindSchema,
  PrioritySchema,
  SeveritySchema,
  StatusSchema,
} from "../../src/schemas/graph.js";
import { NodeTypeSchema } from "../../src/schemas/graph.js";

describe("schema.yaml parity with Zod enums", () => {
  const schemaYaml = parseYaml(
    fs.readFileSync(path.resolve("../spec/yaml/schema.yaml"), "utf8"),
  ) as Record<string, string[]>;

  it("matches every closed list in spec/yaml/schema.yaml", () => {
    expect([...NodeTypeSchema.options].sort()).toEqual([...(schemaYaml.types ?? [])].sort());
    expect([...NodeKindSchema.options].sort()).toEqual([...(schemaYaml.kinds ?? [])].sort());
    expect([...PrioritySchema.options].sort()).toEqual([...(schemaYaml.priority ?? [])].sort());
    expect([...ApplicabilitySchema.options].sort()).toEqual([...(schemaYaml.applicability ?? [])].sort());
    expect([...StatusSchema.options].sort()).toEqual([...(schemaYaml.status ?? [])].sort());
    expect([...SeveritySchema.options].sort()).toEqual([...(schemaYaml.severity ?? [])].sort());

    const specRelations = new Set(schemaYaml.relations ?? []);
    for (const rel of specRelations) {
      expect(EdgeTypeSchema.options).toContain(rel);
    }
  });
});
