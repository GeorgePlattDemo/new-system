import { attachToHome } from "./shared/home-record-handoff.mjs";
import { admit, inquire } from "./shared/tile-host-admission-contract.mjs";
import { STATUS } from "./shared/definition-contract.mjs";

// This is a registered tool using the existing definition admission mechanism, not a sixth tile.
const toolId = "registered-components",
  scope = "CUT_PACKAGE_V1";
const profiles = {
  [toolId]: {
    version: "1",
    scopes: {
      [scope]: {
        requestType: scope,
        requires: [
          {
            id: "component-definition",
            owner: "PROJECT",
            kind: "object",
            title: "Complete registered definition",
            form: {
              fields: {
                configurationId: "text",
                configurationVersion: "text",
                cutPackages: "nonempty-list",
              },
            },
          },
          {
            id: "component-manifest",
            owner: "PROJECT",
            kind: "object",
            title: "Independent source manifest",
          },
        ],
      },
    },
  },
};
const $ = (id) => document.getElementById(id);
const flow = window.STBTermsFlow.create({
  projectId: toolId,
  title: "Registered component work",
  demoCommerce: true,
});
window.STBTermsFlow.installStyle(document);
const record = {
  schema: "STB-COMPONENT-TOOL-1",
  revisions: [],
  inquiries: [],
  commercialStates: [],
  accepted: [],
};
let tools = [],
  generation = 0,
  current = null;
// Assistance supplies evidence for the registered form. No alternative
// definition, pricing, admission or Store request is constructed here.
let assisted = false,
  previousInputs = {},
  metadata = null,
  pending = null,
  draftKey = "",
  proposal = null;
// Two attempts maximum for this pilot. Keep the first unresolved evidence
// outside the replaceable proposal until explicit discard or idle expiry.
let previousRequirements = [];
const decisions = () => [...$("remaining").querySelectorAll("select")].map((s, index) => ({
  sourceIndex: index,
  category: previousRequirements[index].field,
  disposition: s.value,
}));
const needsDecision = () => decisions().some((entry) => !entry.disposition);
function previousScope() {
  $("remaining").replaceChildren();
  $("prior").hidden = true;
  if (originalDescription === lastDescription || !previousRequirements.length) return;
  $("prior").hidden = false;
  for (const requirement of previousRequirements) {
    const label = document.createElement("label");
    label.textContent = requirement.raw;
    const choice = document.createElement("select");
    choice.append(
      new Option("Unresolved — stop here", ""),
      new Option("I will handle this separately", "CUSTOMER"),
      new Option("Seek a separate service", "SERVICE_UNCONFIRMED"),
      new Option("Withdraw this requirement", "WITHDRAWN"),
    );
    choice.addEventListener("change", edited);
    label.append(choice);
    $("remaining").append(label);
  }
}
let originalDescription = "",
  lastDescription = "",
  idleTimer,
  requestSerial = 0,
  attempts = 0;
const fieldValues = () =>
  Object.fromEntries([...$("inputs").querySelectorAll("[name]")].map((el) => [el.name, el.value]));
function assignFields(values) {
  for (const el of $("inputs").querySelectorAll("[name]")) el.value = values[el.name] ?? "";
}
const unsupported = () =>
  proposal?.draft.openItems.some((i) => !["MISSING_INPUT", "CONFLICT"].includes(i.reason));
const complete = () => Object.values(fieldValues()).every((v) => v.trim() !== "");
function resetReview() {
  $("confirmed").disabled = false;
  $("confirmed").checked = false;
  $("review-panel").hidden = true;
}
function refreshAssistance() {
  if (!assisted) return;
  const size = new TextEncoder().encode($("description").value).length;
  $("budget").textContent =
    size +
    " / 350 UTF-8 bytes · " +
    Math.max(0, 2 - attempts) +
    (attempts === 1 ? " attempt left. " : " attempts left. ") +
    "Discarded after 30 idle minutes.";
  if (size > 350) $("budget").textContent += " Shorten your description to continue. Nothing was truncated.";
  $("propose").disabled =
    !metadata?.machine ||
    metadata.mode === "disabled" ||
    !size ||
    !$("description").value.trim() ||
    size > 350 ||
    !$("consent").checked ||
    !!pending ||
    attempts >= 2 ||
    !!proposal;
  $("stop").hidden = !pending;
  $("prepare").disabled = !!pending || !proposal || !!unsupported() || needsDecision() || !complete();
  if (proposal) {
    const corrections = Object.entries(fieldValues())
      .filter(([id, v]) => v !== String(proposal.draft.inputs[id] ?? ""))
      .map(
        ([id, v]) =>
          $("input-" + id).labels[0].firstChild.textContent + " → " + (v || "unresolved"),
      );
    $("corrections").textContent = corrections.length
      ? "Your changes: " + corrections.join(" · ")
      : "";
    if (needsDecision())
      $("intake-status").textContent = "Resolve each earlier requirement before preparing.";
    else if (!unsupported())
      $("intake-status").textContent = complete()
        ? "Check the proposed values below. Prepare to see the derived parts."
        : "Fill the blank fields below before preparing the definition.";
  }
}
function touch() {
  clearTimeout(idleTimer);
  if (assisted) idleTimer = setTimeout(discard, 30 * 60 * 1000);
}
function stopRequest() {
  requestSerial++;
  // Invalidate locally even if the service has already finished or is unreachable.
  if (pending)
    void fetch("/api/intake", {
      method: "DELETE",
      headers: { "X-Intake-Request": pending },
      keepalive: true,
    }).catch(() => {});

  pending = null;
  $("stop").hidden = true;
}
function clearProposal() {
  stopRequest();
  proposal = null;
  $("remaining").replaceChildren();
  $("prior").hidden = true;
  invalidate();
  assignFields({});
  $("findings").hidden = true;
  for (const id of [
    "evidence",
    "issues",
    "corrections",
    "original",
    "intake-status",
    "review-summary",
  ])
    $(id).replaceChildren();
  if (originalDescription) {
    $("findings").hidden = false;
    $("original").textContent = "Initial request: " + originalDescription;
  }
  $("consent").checked = false;
  refreshAssistance();
}
function discard() {
  if (!assisted) return;
  clearTimeout(idleTimer);
  clearProposal();
  assisted = false;
  $("description").value = "";
  $("findings").hidden = true;
  $("original").replaceChildren();
  originalDescription = lastDescription = "";
  previousRequirements = [];
  $("assist-panel").hidden = true;
  $("assist").hidden = false;
  $("assist").setAttribute("aria-expanded", "false");
  $("recipe").disabled = false;
  metadata = null;
  renderInputs();
  assignFields(previousInputs);
  previousInputs = {};
  $("prepare").disabled = false;
  $("result").textContent = "Manual values restored. Prepare a fresh definition.";
}
$("assist").addEventListener("click", async () => {
  if (assisted || !tools.length) return;
  previousInputs = fieldValues();
  assisted = true;
  draftKey = crypto.randomUUID();
  attempts = 0;
  $("assist").hidden = true;
  $("assist").setAttribute("aria-expanded", "true");
  $("recipe").disabled = true;
  $("assist-panel").hidden = false;
  $("recipient").textContent = "";
  $("consent-row").hidden = true;
  $("provider").textContent = "Checking registration…";
  $("registration").textContent = "";
  renderInputs();
  clearProposal();
  touch();
  $("description").focus();
  $("limits").open = false;
  const key = draftKey;
  try {
    const r = await fetch("/api/intake", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const info = await r.json();
    if (!assisted || key !== draftKey) return;
    if (!r.ok || info.toolId !== $("recipe").value || !info.machine) throw Error();
    metadata = info;
    $("registration").textContent =
      "Store Zero · " +
      info.machine.machineConfigId +
      " · release " +
      info.machine.release +
      " · registration " +
      info.machine.machineConfigHash +
      " · " +
      info.machine.requestTypes.join(", ") +
      ". Physical release blocked.";
    const fixture = info.mode === "fixture";
    $("provider").textContent = fixture
      ? "Simulation · synthetic examples only. No live AI."
      : info.mode === "openai"
        ? "Optional AI suggestions · OpenAI " + info.model
        : "AI is off. Nothing will be sent. Return to manual entry to continue.";
    $("consent-row").hidden = info.mode === "disabled";
    $("recipient").textContent = fixture
      ? "Use this synthetic description with the local test service."
      : "Send only this description to OpenAI for suggestions. Provider abuse monitoring may retain content for up to 30 days. No Store inquiry yet.";
    refreshAssistance();
  } catch {
    if (assisted && draftKey === key) {
      metadata = null;
      $("provider").textContent =
        "Registration unavailable. Suggestions are off. Manual entry remains available.";
    }
  }
});
$("cancel").addEventListener("click", discard);
$("stop").addEventListener("click", () => {
  stopRequest();
  refreshAssistance();
  $("intake-status").textContent = "Suggestions stopped. Your description is unchanged. A sent request cannot be recalled.";
});
$("description").addEventListener("input", clearProposal);
$("consent").addEventListener("change", () => {
  if (!$("consent").checked) stopRequest();
  refreshAssistance();
});
for (const event of ["input", "click", "keydown"]) document.addEventListener(event, touch);
window.addEventListener("pagehide", discard);
$("propose").addEventListener("click", async () => {
  if (!assisted || $("propose").disabled) return;
  const text = $("description").value;
  originalDescription ||= text;
  lastDescription = text;
  invalidate();
  const serial = ++requestSerial;
  pending = crypto.randomUUID();
  attempts++;
  refreshAssistance();
  $("intake-status").textContent = "Checking your description against the registered tool…";
  try {
    const r = await fetch("/api/intake", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", "X-Intake-Request": pending },
      body: JSON.stringify({
        description: text,
        consent: $("consent").checked,
        draft: draftKey,
        toolId: $("recipe").value,
        mode: metadata.mode,
      }),
      signal: AbortSignal.timeout(12500),
    });
    const data = await r.json();
    if (serial !== requestSerial || !assisted || text !== $("description").value) return;
    if (!r.ok) throw new Error(data.error);
    if (
      data.mode !== metadata.mode ||
      data.machine.release !== metadata.machine.release ||
      data.machine.machineConfigHash !== metadata.machine.machineConfigHash ||
      data.draft.status !== "CANDIDATE" ||
      data.spans.some((e) => text.slice(e.start, e.end) !== e.raw)
    )
      throw Error();
    proposal = data;
    if (attempts === 1 && unsupported()) {
      previousRequirements = data.spans.filter((entry) =>
        data.draft.unassignedSpans.some((item) => item.sourceId === entry.sourceId),
      );
      if (!previousRequirements.length)
        previousRequirements = [{ field: "other", raw: text }];
    }
    previousScope();
    // The review copy stays in this page only. Never attach raw text to a Store request.
    $("original").textContent =
      originalDescription === text
        ? text
        : "Initial request: " + originalDescription + "\nRevised request: " + text;
    $("evidence").replaceChildren();
    const displayedNames = Object.fromEntries(
      tools.find((t) => t.recipeId === $("recipe").value).inputs.map((i) => [i.id, i.label]),
    );
    displayedNames.squareBlankCount = "Square blanks";
    for (const e of data.spans) {
      const li = document.createElement("li");
      const fact = data.draft.normalized.find((n) =>
        data.draft.claims.some((c) => c.sourceId === e.sourceId && c.claimId === n.claimId),
      );
      li.textContent =
        e.raw +
        " — " +
        (fact ? displayedNames[fact.fieldId] + " = " + fact.value : e.field + " · unresolved");
      $("evidence").append(li);
    }
    $("issues").textContent = data.draft.openItems
      .map((i) => i.reason + " · " + i.question)
      .join(" ");
    $("findings").hidden = false;
    assignFields(data.draft.inputs);
    if (unsupported()) {
      $("intake-status").textContent =
        "Some requested work is unresolved. Revise the description and request a new review. Nothing has been dropped or assigned.";
      $("limits").open = true;
    }
  } catch (error) {
    if (serial !== requestSerial) return;
    $("intake-status").textContent =
      (error.message === "PROVIDER_TIMEOUT" || error.name === "TimeoutError"
        ? "Suggestion timed out."
        : error.message === "USAGE_LIMIT"
          ? "Usage limit reached."
          : "No verified suggestion was returned.") +
      " Your text is still here. Retry if available or return to manual entry.";
  } finally {
    if (serial === requestSerial) {
      pending = null;
      $("consent").checked = false;
      refreshAssistance();
    }
  }
});
function reviewMatches() {
  return (
    current &&
    !needsDecision() &&
    JSON.stringify(current.remaining) === JSON.stringify(decisions()) &&
    JSON.stringify(current.snapshot) === JSON.stringify(fieldValues()) &&
    current.source === $("description").value &&
    $("confirmed").checked
  );
}
$("confirmed").addEventListener("change", () => {
  $("ask").disabled = !reviewMatches();
});
function edited() {
  if (assisted) {
    stopRequest();
    refreshAssistance();
  }
  invalidate();
}

function download(name, value) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function invalidate() {
  resetReview();
  generation++;
  current = null;
  flow.invalidate();
  $("packet").disabled = true;
  $("ask").disabled = true;
  $("parts").replaceChildren();
  $("revision").textContent = "";
  $("result").textContent = "Definition changed. Prepare and review this revision before inquiry.";
}
function renderTerms() {
  const state = flow.state();
  if (state.commercial) record.commercialStates.push(structuredClone(state));
  const host = $("terms");
  host.innerHTML = flow.renderChain() + flow.renderControls("call");
  $("packet").disabled = !state.commercial?.events?.some(
    (event) =>
      event.eventType === "CustomerDecisionRecorded" && event.payload.decision === "ACCEPTED",
  );
}
flow.bind($("terms"));
flow.onChange(renderTerms);
function renderInputs() {
  invalidate();
  const recipe = tools.find((tool) => tool.recipeId === $("recipe").value);
  $("scope").textContent = recipe.narrative;
  const host = $("inputs");
  host.replaceChildren();
  for (const input of recipe.inputs) {
    const label = document.createElement("label");
    label.append(input.label);
    const control = document.createElement(input.kind === "choice" ? "select" : "input");
    control.name = input.id;
    control.id = "input-" + input.id;
    if (input.choices && assisted) control.append(new Option("Choose…", ""));
    if (input.choices)
      for (const choice of input.choices) {
        const option = document.createElement("option");
        option.value = choice.value;
        option.textContent = choice.label;
        control.append(option);
      }
    else {
      control.type = input.kind === "number" ? "number" : "text";
      if (control.type === "number") control.step = "any";
    }
    control.value = assisted ? "" : (recipe.defaults[input.id] ?? "");
    label.append(control);
    host.append(label);
  }
}
$("recipe").addEventListener("change", renderInputs);
$("inputs").addEventListener("input", edited);
$("inputs").addEventListener("change", edited);
$("definition").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (
    assisted &&
    (lastDescription !== $("description").value ||
      $("prepare").disabled ||
      !proposal ||
      unsupported() ||
      needsDecision() ||
      !complete())
  )
    return;
  resetReview();
  const snapshot = fieldValues();
  const started = ++generation;
  current = null;
  flow.invalidate();
  $("packet").disabled = true;
  $("ask").disabled = true;
  $("prepare").disabled = true;
  try {
    const recipe = tools.find((tool) => tool.recipeId === $("recipe").value),
      inputs = {};
    for (const input of recipe.inputs) {
      const raw = $("input-" + input.id).value;
      inputs[input.id] = input.kind === "number" && raw !== "" ? Number(raw) : raw;
    }
    const response = await fetch("/api/component-definition", {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ recipeId: recipe.recipeId, inputs }),
    });
    const definition = await response.json();
    if (generation !== started) return;
    record.revisions.push(definition);
    $("parts").replaceChildren();
    if (!response.ok || !definition.payload || definition.blockers.length) {
      $("result").textContent =
        definition.error ||
        definition.blockers.map((block) => block.code + ": " + block.fact).join("; ");
      return;
    }
    $("revision").textContent = "Definition revision: " + definition.revision;
    for (const group of definition.payload.definition.cutPackages)
      for (const part of group.parts) {
        const row = document.createElement("tr");
        for (const value of [
          part.partId,
          group.material.nominalT + "×" + group.material.nominalW,
          part.lengthIn,
          "Square · parallel",
        ]) {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.append(cell);
        }
        $("parts").append(row);
      }
    current = { definition, body: null, snapshot, remaining: decisions(), source: assisted ? $("description").value : "" };
    if (assisted) {
      $("review-panel").hidden = false;
      $("review-summary").textContent =
        (originalDescription !== lastDescription
          ? "You revised the request. Only the revised scope will be evaluated. "
          : "") +
        "This revision uses " +
        inputs.grade +
        " " +
        inputs.species +
        ". " +
        $("parts").children.length +
        " square blanks only. No hardware, installation or additional services are included." +
        [...$("remaining").querySelectorAll("select")].map((s) =>
          " " + s.parentElement.firstChild.textContent + " — " + s.selectedOptions[0].textContent
        ).join("");
      $("result").textContent =
        "Check the derived parts and confirm this exact revision before asking.";
      return;
    }
    $("ask").disabled = false;
    $("result").textContent =
      "Review every component blank, its material and length. Confirm to request a fresh Store answer.";
  } catch (error) {
    if (generation === started) $("result").textContent = error.message;
  } finally {
    $("prepare").disabled = false;
    refreshAssistance();
  }
});
$("ask").addEventListener("click", async () => {
  const selected = current,
    started = generation;
  if (!selected || $("ask").disabled || (assisted && !reviewMatches())) return;
  if (assisted) {
    record.intakeReviews ??= [];
    record.intakeReviews.push({
      revision: selected.definition.revision,
      mode: proposal.mode,
      providerModel: proposal.model,
      registration: proposal.machine.machineConfigHash,
      toolId: selected.definition.recipeId,
      release: proposal.machine.release,
      remaining: selected.remaining,
      proposed: proposal.draft.inputs,
      reviewed: selected.definition.inputs,
      confirmedAt: new Date().toISOString(),
    });
    $("confirmed").disabled = true;
  }
  const definition = selected.definition;
  flow.invalidate();
  $("packet").disabled = true;
  $("ask").disabled = true;
  try {
    const admission = admit({
      profiles,
      revision: {
        definitionRevisionId: definition.revision,
        tileId: toolId,
        facts: {
          "component-definition": {
            status: STATUS.CONFIRMED,
            value: definition.payload.definition,
          },
          "component-manifest": { status: STATUS.DERIVED, value: definition.manifest },
        },
      },
      inquiryScope: scope,
    });
    const result = await inquire(admission, (admitted) =>
      window.STBStoreClient.sendAdmittedJob({ admitted, payload: definition.payload }),
    );
    record.inquiries.push({ definitionRevision: definition.revision, result });
    if (generation !== started) return;
    if (!result.reachedStore) throw new Error("COMPONENT_ADMISSION_BLOCKED");
    const body = result.answer.body || result.answer;
    current = { ...selected, body };
    const status = body.rawEvaluation?.status,
      total = body.rawEvaluation?.totals?.Q;
    $("result").textContent =
      status === "SUPPORTABLE"
        ? "Store answer: $" + total.toFixed(2)
        : status + " · " + (body.rawEvaluation?.reasonCodes || body.reasonCodes || []).join(", ");
    if (assisted && status !== "SUPPORTABLE") {
      for (const reason of body.rawEvaluation?.reasonRecords ?? []) {
        if (reason.message) $("result").textContent += " " + reason.message;
      }
      $("result").textContent += " No complete price. No material substitution was made.";
    }
    flow.setAnswer({
      version: definition.revision,
      status,
      total,
      reasons: body.rawEvaluation?.reasonRecords || [],
      body,
    });
  } catch (error) {
    if (generation === started) $("result").textContent = error.message;
  } finally {
    if (generation === started) {
      $("confirmed").disabled = false;
      $("ask").disabled = assisted && !reviewMatches();
    }
  }
});
$("packet").addEventListener("click", async () => {
  const selected = current,
    result = await flow.acceptedPacket();
  if (current !== selected || result.status !== "ACCEPTED_PACKET_READY") {
    $("result").textContent = "A current accepted definition is required.";
    return;
  }
  record.accepted.push({
    definitionRevision: selected.definition.revision,
    packet: result.packet,
    commercial: flow.state().commercial,
  });
  download("component-accepted-packet.json", result.packet);
});
$("record").addEventListener("click", () => download("component-owner-record.json", record));
$("attach-home").addEventListener("click", () => {
  const status = text => $("attach-status").textContent = text;
  if (!current || JSON.stringify(current.snapshot) !== JSON.stringify(fieldValues()) ||
      JSON.stringify(current.remaining) !== JSON.stringify(decisions())) {
    status("Prepare the current component definition first. No Store answer is required.");
    return;
  }
  const d = current.definition;
  attachToHome({tile: toolId, revision: {definitionRevisionId:d.revision,
    tileId:toolId, facts:{"component-definition":{value:d.payload.definition,status:"CONFIRMED"},
      "component-manifest":{value:d.manifest,status:"DERIVED"}}},
    definition:d, answer:current.body ? {definitionRevisionId:d.revision,body:current.body}:null,
    services:[]}, status);
});
try {
  const response = await fetch("/api/component-definition", { cache: "no-store" });
  if (!response.ok) throw new Error("COMPONENT_REGISTRATION_UNAVAILABLE");
  tools = (await response.json()).tools;
  for (const tool of tools) {
    const option = document.createElement("option");
    option.value = tool.recipeId;
    option.textContent = tool.title;
    $("recipe").append(option);
  }
  renderInputs();
  // Only an explicit request from the guide opens a separate component draft.
  let manual = false;
  try { manual = sessionStorage.getItem("stb-manual") === "yes"; } catch {}
  $("assist").hidden = manual;
  if (!manual && location.hash === "#assist-panel") $("assist").click();
} catch (error) {
  $("result").textContent = error.message;
  $("ask").disabled = true;
}
