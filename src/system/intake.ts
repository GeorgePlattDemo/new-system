/**
 * A-I: local candidate review only. The caller supplies trusted customer turns.
 * A proposal may point into those turns but cannot set values, authority or scope.
 * This deliberately small vocabulary belongs to one versioned tool binding.
 */
import { componentDefinition, componentTools } from "./component-tool.ts";
import { sha256Bytes } from "./hash.ts";
import { STORE_CANDIDATE } from "./store-candidate.ts";
import { recipeById } from "./recipes/library.ts";
import { bindingValue, type Inputs } from "./recipe.ts";

const binding = { toolId: "display-stand-components", version: "1" } as const;
const schema = "STB-INTAKE-CANDIDATE-1";
const fields = ["species", "grade", "shelfIn", "sideIn"] as const;
type Field = (typeof fields)[number] | "squareBlankCount";
type Span = { sourceId: string; start: number; end: number; raw: string };
type Suggestion = Span & { fieldId: string };
type Fact = {
  fieldId: Field;
  subjectId: string;
  value: string | number;
  unit: "in" | "ft" | "unitless";
  ruleId: string;
};
type Issue = {
  id: string;
  relatedIds: string[];
  reason: string;
  owner: "USER" | "PROJECT";
  blocks: ["DEFINITION", "STORE_SUBMISSION"];
  question: string;
};
type Turn = { sourceId: string; text: string };
type Evidence = Span & { fact?: Fact; qualifier: string; polarity: string };

function requireValid(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason);
}

// Only plain, closed JSON records from the internal adapter boundary.
function record(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  requireValid(
    value &&
      typeof value === "object" &&
      Object.getPrototypeOf(value) === Object.prototype &&
      Reflect.ownKeys(value).length === keys.length &&
      keys.every(
        (k) =>
          Object.getOwnPropertyDescriptor(value, k)?.enumerable &&
          Object.hasOwn(Object.getOwnPropertyDescriptor(value, k)!, "value"),
      ),
    "INVALID_RECORD",
  );
}

function proposalClaims(value: unknown, turns: Turn[]): Map<string, Suggestion> {
  record(value, ["schema", "claims"]);
  requireValid(
    value.schema === schema &&
      Array.isArray(value.claims) &&
      value.claims.length <= 256 &&
      Object.keys(value.claims).length === value.claims.length,
    "INVALID_PROPOSAL",
  );
  const claims = new Map<string, Suggestion>();
  for (const item of value.claims) {
    record(item, ["sourceId", "start", "end", "raw", "fieldId"]);
    const { sourceId, start, end, raw, fieldId } = item;
    const source = turns.find((t) => t.sourceId === sourceId);
    requireValid(
      source &&
        typeof sourceId === "string" &&
        typeof start === "number" &&
        typeof end === "number" &&
        Number.isSafeInteger(start) &&
        Number.isSafeInteger(end) &&
        start >= 0 &&
        end > start &&
        end <= source.text.length &&
        typeof raw === "string" &&
        raw === source.text.slice(start, end),
      "INVALID_EVIDENCE",
    );
    requireValid(
      typeof fieldId === "string" &&
        (fieldId === "unclassified" ||
          fieldId === "squareBlankCount" ||
          fields.some((f) => f === fieldId)),
      "INVALID_FIELD",
    );
    const key = sourceId + ":" + start;
    requireValid(!claims.has(key), "DUPLICATE_SPAN");
    claims.set(key, { sourceId, start, end, raw, fieldId });
  }
  return claims;
}

// Bound decimal precision before converting. Never parse a numeric prefix or
// approximate a fraction. Other representations stay intact for clarification.
function length(raw: string): Fact | undefined {
  const match =
    /^(?:(shelves and rails|sides) )?(two|eight|(?:0|[1-9]\d{0,5})(?:\.\d{1,6})?)[ -](in|inch|inches|ft|foot|feet)(?: (shelves and rails|sides))?(?: long)?$/i.exec(
      raw,
    );
  if (!match) return;
  const [, first, numeral, units, last] = match;
  if (!!first === !!last) return;
  const target = (first || last).toLowerCase();
  const n = numeral.toLowerCase();
  const decimal = n === "two" ? "2" : n === "eight" ? "8" : n;
  const unit = units.toLowerCase().startsWith("f") ? "ft" : "in";
  const [whole, fraction = ""] = decimal.split(".");
  const value = (Number(whole + fraction) * (unit === "ft" ? 12 : 1)) / 10 ** fraction.length;
  if (!(value > 0)) return;
  return {
    fieldId: target === "sides" ? "sideIn" : "shelfIn",
    subjectId: target === "sides" ? "SIDE" : "SHELF+RAIL",
    value,
    unit,
    ruleId: unit === "ft" ? "FEET_TO_INCHES" : "INCHES",
  };
}

// Offsets are UTF-16, half open. Reconstruct the complete evidence partition
// independently of the proposal. No substring can discard "not", "about",
// a second rail length, or an instruction following a recognized measurement.
function partition(turn: Turn, choices: Map<string, Fact>): Evidence[] {
  const out: Evidence[] = [];
  for (const clause of turn.text.matchAll(/[^;\r\n]+/g)) {
    const raw = clause[0].trim();
    if (!raw) continue;
    const start = clause.index! + clause[0].indexOf(raw);
    const add = (offset: number, text: string, fact?: Fact) => {
      const qualifier = fact
        ? "exact"
        : /\b(about|approximately|roughly)\b/i.test(text)
          ? "approximate"
          : /\b(at least|minimum)\b/i.test(text)
            ? "minimum"
            : /\b(at most|maximum)\b/i.test(text)
              ? "maximum"
              : "unclassified";
      const polarity = /\b(no|not|without|exclude)\b/i.test(text)
        ? "exclude"
        : fact
          ? "include"
          : "unclassified";
      out.push({
        sourceId: turn.sourceId,
        start: offset,
        end: offset + text.length,
        raw: text,
        fact,
        qualifier,
        polarity,
      });
    };
    // The requested outcome is evidence to check, never a fifth recipe input.
    const fixed = /^(six|[1-9]\d{0,3}) square-cut blanks$/i.exec(raw);
    if (fixed) {
      add(start, raw, {
        fieldId: "squareBlankCount",
        subjectId: "PROJECT",
        value: fixed[1].toLowerCase() === "six" ? 6 : Number(fixed[1]),
        unit: "unitless",
        ruleId: "COUNT_SQUARE_BLANKS",
      });
      continue;
    }
    const pair = raw.split(" ");
    const grade = choices.get(pair[0].toLowerCase());
    const species = choices.get(pair[1]?.toLowerCase());
    if (pair.length === 2 && grade?.fieldId === "grade" && species?.fieldId === "species") {
      add(start, pair[0], grade);
      add(start + pair[0].length + 1, pair[1], species);
    } else {
      add(start, raw, choices.get(raw.toLowerCase()) ?? length(raw));
    }
  }
  return out;
}

function candidate(
  turns: Turn[],
  proposal: unknown,
  draftId: string,
  generation: number,
  projectId: string | null,
  capturedAt: string,
) {
  const tool = componentTools().find(
    (t) => t.recipeId === binding.toolId && t.version === binding.version,
  );
  requireValid(
    tool &&
      tool.inputs.length === fields.length &&
      fields.every((f) =>
        tool.inputs.some(
          (i) =>
            i.id === f &&
            i.required &&
            i.kind === (f === "species" || f === "grade" ? "choice" : "number"),
        ),
      ),
    "TOOL_BINDING_CHANGED",
  );

  const scope = tool.narrative;
  const choices = new Map<string, Fact>();
  for (const input of tool.inputs) {
    if (input.id !== "species" && input.id !== "grade") continue;
    for (const option of input.choices ?? []) {
      const key = option.value.toLowerCase();
      requireValid(key.length && !choices.has(key), "AMBIGUOUS_CHOICE");
      choices.set(key, {
        fieldId: input.id,
        subjectId: "MATERIAL",
        value: option.value,
        unit: "unitless",
        ruleId: "REGISTERED_CHOICE",
      });
    }
  }
  const submitted = proposalClaims(proposal, turns);
  const openItems: Issue[] = [];
  function issue(
    reason: string,
    relatedIds: string[],
    question: string,
    owner: Issue["owner"] = "USER",
  ) {
    openItems.push({
      id: draftId + ":issue:" + openItems.length,
      reason,
      relatedIds,
      question,
      owner,
      blocks: ["DEFINITION", "STORE_SUBMISSION"],
    });
  }
  const normalized: {
    claimId: string;
    fieldId: Field;
    value: string | number;
    unit: string;
    ruleId: string;
    ruleVersion: string;
  }[] = [];
  const unassignedSpans: Span[] = [];
  const claims = turns
    .flatMap((turn) => partition(turn, choices))
    .map((e) => {
      const { fact, qualifier, polarity, ...span } = e;
      const key = span.sourceId + ":" + span.start;
      const claimId = key + ":" + span.end;
      const proposed = submitted.get(key);
      submitted.delete(key);
      const matched =
        fact && proposed && proposed.end === span.end && proposed.fieldId === fact.fieldId;
      if (!matched || !fact) {
        unassignedSpans.push(span);
        issue(
          !proposed ? "OMITTED_CLAUSE" : !fact ? "UNCLASSIFIED_REQUIREMENT" : "CLAIM_MISMATCH",
          [claimId],
          "What does this passage require, and how should it be addressed?",
        );
      } else {
        normalized.push({
          claimId,
          fieldId: fact.fieldId,
          value: fact.value,
          unit: fact.unit === "unitless" ? fact.unit : "in",
          ruleId: fact.ruleId,
          ruleVersion: "1",
        });
      }
      return {
        ...span,
        claimId,
        fieldId: matched ? fact.fieldId : "unclassified",
        subjectId: matched ? fact.subjectId : "unclassified",
        qualifier,
        polarity,
        ...(fact ? { unit: fact.unit } : {}),
        ...(proposed ? { proposed } : {}),
      };
    });
  requireValid(!submitted.size, "NON_CANONICAL_SPAN");
  const inputs: Inputs = {};
  for (const input of tool.inputs) {
    const facts = normalized.filter((n) => n.fieldId === input.id);
    if (!facts.length) {
      issue("MISSING_INPUT", [input.id], "Please specify " + input.label + ".");
    } else if (facts.some((f) => f.value !== facts[0].value)) {
      issue(
        "CONFLICT",
        facts.map((f) => f.claimId),
        "Which value controls " + input.label + "?",
      );
    } else {
      inputs[input.id] = facts[0].value;
    }
  }
  // Compile only for review. No proposal, authority or transcript reaches the
  // existing compiler. Discard the payload here, even after a successful preview.
  const components: { partId: string; lengthIn: number; packageId: string; claimIds: string[] }[] =
    [];
  function preview() {
    if (openItems.length) return null;
    const result = componentDefinition({ recipeId: binding.toolId, inputs });
    if ("error" in result || !result.payload || !result.manifest || result.blockers.length) {
      issue(
        "COMPILATION_BLOCKED",
        [binding.toolId],
        "Resolve the registered tool restrictions.",
        "PROJECT",
      );
      return null;
    }
    // Attach claim provenance to the compiler's actual occurrences. Do not
    // infer links by equal numeric values or by a second list of example IDs.
    const rule = recipeById(binding.toolId)?.rule;
    const packages = result.payload.definition.cutPackages;
    requireValid(
      rule?.op === "part-groups" &&
        Array.isArray(rule.groups) &&
        Array.isArray(packages) &&
        packages.length === rule.groups.length,
      "TOOL_SCOPE_CHANGED",
    );
    for (const [index, group] of rule.groups.entries()) {
      const pkg = packages[index];
      const id = bindingValue(group.id, inputs);
      requireValid(
        id.ok &&
          id.value === pkg.packageId &&
          Array.isArray(pkg.parts) &&
          Array.isArray(group.parts),
        "TOOL_SCOPE_CHANGED",
      );
      let offset = 0;
      for (const row of group.parts) {
        const count = bindingValue(row.count, inputs);
        const field = row.lengthIn?.input;
        requireValid(
          count.ok &&
            typeof count.value === "number" &&
            Number.isSafeInteger(count.value) &&
            count.value > 0 &&
            typeof field === "string" &&
            Object.hasOwn(inputs, field),
          "TOOL_SCOPE_CHANGED",
        );
        const claimIds = normalized
          .filter((n) =>
            [group.species.input, group.grade.input, field, "squareBlankCount"].includes(n.fieldId),
          )
          .map((n) => n.claimId);
        for (const part of pkg.parts.slice(offset, offset + count.value)) {
          requireValid(inputs[field] === part.lengthIn, "TOOL_SCOPE_CHANGED");
          components.push({
            partId: part.partId,
            lengthIn: part.lengthIn,
            packageId: pkg.packageId,
            claimIds,
          });
        }
        offset += count.value;
      }
      requireValid(offset === pkg.parts.length, "TOOL_SCOPE_CHANGED");
    }
    const quantities = normalized.filter((n) => n.fieldId === "squareBlankCount");
    if (
      quantities.some((n) => n.value !== components.length) ||
      (quantities.length && packages.some((p) => p.endCut.angleDeg !== 0))
    ) {
      components.length = 0;
      issue(
        "FIXED_SCOPE_CONFLICT",
        quantities.map((q) => q.claimId),
        "The requested blanks differ from the tool. Which project scope do you want?",
      );
      return null;
    }
    return {
      revision: result.revision,
      manifest: result.manifest,
      trace: result.trace,
      requirements: structuredClone(result.requirements),
      scope,
    };
  }
  const review = preview();
  return {
    schema,
    draftId,
    projectId,
    generation,
    status: "CANDIDATE" as const,
    sources: turns.map(({ sourceId, text }, i) => ({
      sourceId,
      kind: "text",
      locator: i + 1,
      role: "suggested",
      actor: "USER",
      capturedAt,
      digest: sha256Bytes(text),
    })),
    claims,
    normalized,
    inputs,
    openItems,
    unassignedSpans,
    review,
    toolCandidates: [
      {
        ...binding,
        fit: review ? "REVIEW_REQUIRED" : "UNRESOLVED",
        uncoveredIds: openItems.map((i) => i.id),
      },
    ],
    // A-I proposes no new structure, services, assignments or exclusions.
    proposedControls: [],
    components,
    features: [],
    serviceRefs: [],
    exclusions: [],
    resolutions: [],
    inspectedStore: {
      release: STORE_CANDIDATE.inspectedCommit,
      registration: STORE_CANDIDATE.inspectedMachine,
      evaluation: "NOT_REQUESTED" as const,
    },
  };
}

/** One workspace per project. Beginning any edit invalidates earlier calls.
 * Pass the complete retained turn set each time. No history or defaults inferred.
 * Validation must run in the original call context, never a model-selected ID.
 */
export function intakeWorkspace(projectId: string | null = null) {
  requireValid(
    projectId === null || (typeof projectId === "string" && !!projectId.trim()),
    "INVALID_PROJECT",
  );
  let generation = 0;
  return {
    begin(texts: readonly string[]) {
      const current = ++generation;
      const draftId = crypto.randomUUID();
      const capturedAt = new Date().toISOString();
      requireValid(
        Array.isArray(texts) &&
          texts.length > 0 &&
          texts.length <= 32 &&
          Array.from(texts).every(
            (t) => typeof t === "string" && t.length <= 8192 && !/[\uD800-\uDFFF]/u.test(t),
          ) &&
          texts.reduce((sum, t) => sum + t.length, 0) <= 8192,
        "INVALID_SOURCES",
      );
      const turns = texts.map((text, i) => ({ text, sourceId: draftId + ":turn:" + (i + 1) }));
      let consumed = false;
      return {
        schema,
        turns: turns.map((t) => ({ ...t })),
        validate(proposal: unknown) {
          requireValid(generation === current && !consumed, "STALE_INTAKE");
          consumed = true;
          return candidate(turns, proposal, draftId, current, projectId, capturedAt);
        },
      };
    },
  };
}
