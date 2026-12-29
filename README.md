# Scan-to-Build System

Define it once. Nobody downstream should have to redraw it.

<a href="https://system-candidate-production.up.railway.app/"><kbd>▶ OPEN THE APP</kbd></a>

3D Solutions LLC · Greensboro, North Carolina

## What this repository is

Start with something you want to make: a measurement, a drawing or an existing plan. Define the parts, explore the material choices and ask the Store what it can supply and at what price.

Change the project and the Store evaluates the new definition. The customer makes the decisions. The Store answers from its own stock, registered capabilities and economics. Neither has to recreate the other's work.

G0 · System and [Store Zero](https://github.com/GeorgePlattDemo/store-zero) form the stable reference pair demonstrating the information path described in the issued patents.

## Five bounded demonstrations

| Project | What to try |
| --- | --- |
| Start your own | Define a board job. Change the length, miter or spot location and request a fresh price. |
| Critical fit | Fit a shelving unit to an alcove. Change one shelf height and see which machining features move. |
| Space utilization | Follow a window-seat assembly from dimensions to grouped components. |
| Outdoor build | Explore a project prepared from a published picnic-table plan. |
| Playhouse arched window | Explore supported sheet-material operations and their limits. |

Different projects, one common method. The [registered component tool](https://system-candidate-production.up.railway.app/live/component-tool.html?v=public-conformance-20261017) also allows individual parts to be defined.

## One trail

Intent → The bench → The Store answers → Your call → We cut it → Pick up & build

| Stage | Responsibility |
| --- | --- |
| Idea | Bring what you know or want to make (unnumbered intake). |
| Intent | Establish the scope of the job. |
| The bench | Refine the dimensions, materials and requested features. |
| The Store answers | Evaluate the confirmed requirements against declared stock and capability. |
| Your call | Decide whether to proceed, revise or decline. |
| We cut it | Demonstrate the translation of the accepted definition into ordered virtual operations. |
| Pick up & build | Show the intended assembly and handoff. |

The six numbered stages retain the same order of decisions regardless of the number of screens a project needs. The [trail contract](public/live/stb-trail-contract.js) governs the sequence. Start your own opens at Intent; Window Seat can be viewed in one continuous scroll.

<a id="how-the-definition-reaches-the-command"></a>

## From your definition to machine instructions

Try the two-brace specimen. Changing the length from 16 to 18 inches, while retaining the eight-inch span, changes the miter angle, feature positions and selected parent board. The modeled Store answer changes from $8.62 to $9.13.

The [maintained digital manufacturing proof](https://github.com/GeorgePlattDemo/store-zero/blob/main/PROJECT-1-CURRENT-DIGITAL-MANUFACTURING-PROOF.md) follows the confirmed definition through stock selection, Store evaluation, simulated acceptance and virtual machine replay.

The definition controls the required result. Local release permits execution. Inspection establishes conformance.

## The Store boundary

System does not own inventory, manufacturing capability or price. Store supplies its own answer under the [inspected Store revision](src/system/store-candidate.ts). An unsupported requirement must remain unsupported. A changed definition requires a fresh answer. A Store `SUPPORTABLE` answer is not fabrication authorization.

<a id="what-the-evidence-register-establishes"></a>

## Inspect the evidence

The [System Master](SYSTEM-MASTER.md) is the technical reference. This reference pair follows [Program's document-led approach](https://github.com/GeorgePlattDemo/3d-solutions-program): changing code must preserve shared requirements, authority boundaries and reproducible verification.

| Inspect | Purpose |
| --- | --- |
| [Program definitions](https://github.com/GeorgePlattDemo/3d-solutions-program/blob/main/docs/DEFINITIONS.md) | The controlling shared vocabulary. |
| [Architecture and deployment](SYSTEM-MASTER.md#13-application-architecture-and-deployment) | Publication source, Store pin and limits. |
| [Customer journey](SYSTEM-MASTER.md#2-the-customer-journey) | New, returning and professional paths. |
| [Store boundary](SYSTEM-MASTER.md#9-the-store-communication-boundary) | Request, answer and fresh-evaluation rules. |
| [Records and custody](SYSTEM-MASTER.md#11-records-identity-and-custody) | What is preserved, shared or unresolved. |
| [Verification](SYSTEM-MASTER.md#14-testing-and-verification) · [Conformance register](SYSTEM-MASTER.md#155-manufacturing-contract-conformance-register) | Recorded results and remaining obligations. |
| [Five-project browser acceptance](scripts/browser-five-jobs.mjs) | Repeatable checks of the published journey. |

<a id="limits"></a>

## What is simulated or modeled

The application evaluates mathematical relationships using declared reference inventory, prices, machine capabilities and modeled times. The project examples use prepared source information; live scan ingestion and live AI are not established by these demonstrations. Commercial events and virtual manufacturing are simulated. Physical production, live inventory, binding quotations and real payment remain outside this reference pair. A valid software result does not authorize physical execution.

<a id="where-the-support-lives"></a>

## Ecosystem map

| Repository | Responsibility |
| --- | --- |
| [Program](https://github.com/GeorgePlattDemo/3d-solutions-program) | Research, shared definitions and the economic case. |
| G0 · [System](https://github.com/GeorgePlattDemo/new-system) | Customer definition and decisions. |
| G0 · [Store Zero](https://github.com/GeorgePlattDemo/store-zero) | Reference material, manufacturing and price evaluation. |
| G1 / G2 · [User-1](https://github.com/GeorgePlattDemo/user-1) | The persistent owner-controlled record and selected disclosure. |
| G1 · [Store One](https://github.com/GeorgePlattDemo/store-one) | Independent supplier answers under local rules. |
| G2 · [Store Two](https://github.com/GeorgePlattDemo/Store-2) | Professional yard fulfillment and the business case. |

Try the [two-brace specimen](https://system-candidate-production.up.railway.app/) and follow the changed definition through to the Store answer.

NO BLOOD ON WOOD.

<sub>Maintainers and agents: [AGENTS.md](AGENTS.md). System's [predecessor definitions](docs/DEFINITIONS.md) remain historical. Historical [START-HERE.md](https://github.com/GeorgePlattDemo/scan-to-build-system/blob/07ba288c197289f269ff01a081f4b3e6b836d4f6/START-HERE.md), [STB-CURRENT-BASELINE.md](https://github.com/GeorgePlattDemo/scan-to-build-system/blob/07ba288c197289f269ff01a081f4b3e6b836d4f6/STB-CURRENT-BASELINE.md) and [branch/PR genealogy](https://github.com/GeorgePlattDemo/scan-to-build-system/blob/07ba288c197289f269ff01a081f4b3e6b836d4f6/docs/project/BRANCH-PR-GENEALOGY.md) remain available at their original revision.</sub>
