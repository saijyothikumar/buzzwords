import type { ParserName } from "../schemas/config.js";
import { familyTableParser } from "./family-table.js";
import { frontmatterNodeParser } from "./frontmatter-node.js";
import { genericMarkdownParser } from "./generic-markdown.js";
import { structuredDataParser } from "./structured-data.js";
import type { FormatParser, ParserContext } from "./types.js";

const PARSERS: Record<ParserName, FormatParser> = {
  "structured-data": structuredDataParser,
  "family-table": familyTableParser,
  "frontmatter-node": frontmatterNodeParser,
  "generic-markdown": genericMarkdownParser,
};

const AUTO_ORDER: FormatParser[] = [
  structuredDataParser,
  familyTableParser,
  frontmatterNodeParser,
  genericMarkdownParser,
];

function globToRegExp(glob: string): RegExp {
  const escaped = glob
    .replace(/\\/g, "/")
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "__DOUBLE_STAR__")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]")
    .replace(/__DOUBLE_STAR__/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}

export interface ParserOverride {
  glob: string;
  parser: ParserName;
}

export function selectParser(
  ctx: ParserContext,
  overrides: ParserOverride[] = [],
): FormatParser | null {
  const normalizedRel = ctx.relPath.replace(/\\/g, "/");
  for (const ov of overrides) {
    if (globToRegExp(ov.glob).test(normalizedRel)) {
      return PARSERS[ov.parser];
    }
  }
  for (const parser of AUTO_ORDER) {
    if (parser.canParse(ctx)) return parser;
  }
  return null;
}

export { PARSERS };
