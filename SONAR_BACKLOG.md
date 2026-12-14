# Sonar backlog reduction plan

This document keeps the SonarCloud backlog visible and defines how it is
burned down without mixing risky refactors with day-to-day fixes. It complements
the quality gates already enforced by the `Sonar Backend` and `Sonar Frontend`
workflows.

## Current status

Baseline reviewed on 2026-12-12 at `main` `430105507`. The first low-risk batch
(B0, `Web:S6819`) is delivered together with this document, so both projects
reach 0 open findings once it is analysed.

| Project | Open findings | Bugs | Vulnerabilities | Coverage | Duplication | Ratings |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `kendo-tournament-backend` | 0 | 0 | 0 | 90.2 % | 2.4 % | A / A / A |
| `kendo-tournament-frontend` | 1 -> 0 after B0 | 0 | 0 | 83.4 % | 0.0 % | A / A / A |

Both quality gates are green. The last remaining finding was `Web:S6819` in the
WebSocket connection indicator; B0 replaces the explicit `role="status"` with
the semantic `<output>` element and is covered by the existing
`WebSocketStatusComponent` tests.

## Baseline inventory

The inventory was captured with a one-off comprehensive profile on the
`diag/sonar-overall-issues` branch (revision `c4c4454`, 2026-11-26). It is kept
as the reference for rules that are outside the hotfix scope, so future batches
can be sized and prioritised consistently.

### Backend (86 findings, all resolved)

| Rule | Findings | Severity | Batch |
| --- | ---: | --- | --- |
| `java:S9439` | 27 | MINOR | Mechanical |
| `java:S9395` | 12 | MAJOR | Behaviour review |
| `java:S1130` | 10 | MINOR | Mechanical |
| `java:S8924` | 8 | MINOR | Mechanical |
| `java:S9435` | 8 | MINOR | Mechanical |
| `java:S9438` | 3 | MINOR | Mechanical |
| `java:S107` | 3 | MAJOR | API design |
| `java:S3776` | 2 | CRITICAL | Complexity |
| `java:S8688` | 2 | INFO | Behaviour review |
| `java:S112` | 2 | MAJOR | Correctness |
| 9 single-rule findings (`S6809`, `S3358`, `S9357`, `S5778`, `S2160`, `S4144`, `S4449`, `S5738`, `S9412`) | 9 | CRITICAL / MAJOR / MINOR | Mixed |

### Frontend (587 findings, 586 resolved)

| Group | Rules (findings) | Total | Risk | Batch |
| --- | --- | ---: | --- | --- |
| Read-only members | `S2933` (356) | 356 | Medium: never apply to `@Input`, template-bound or Angular-mutated members | Mechanical |
| Standalone migration | `S7648` (81) | 81 | Low after the Angular standalone migration | Mechanical |
| Negated conditions | `S7735` (25) | 25 | Low | Mechanical |
| `globalThis` | `S7764` (21) | 21 | Low | Mechanical |
| Multiple array pushes | `S7778` (13) | 13 | Low | Mechanical |
| Cognitive complexity | `S3776` (10) | 10 | High: cover with tests before refactoring | Complexity |
| Optional chaining | `S6582` (10) | 10 | Medium: preserve short-circuit semantics | Behaviour review |
| `else` with a single `if` | `S6660` (6) | 6 | Low | Mechanical |
| Nested ternaries | `S3358` (6) | 6 | Medium | Complexity |
| Hotfix string/regex rules | `S7781` (6), `S7652` (5), `S8786` (2), `S7773` (2), `S7758` (2), `S7723` (2) | 19 | Low | Mechanical |
| Other style rules | `S7759` (5), `S7765` (4), `S6606` (4), `S4043` (3), `S7751` (3), `S4138` (2), `S6571` (2), commented-out code (2) | 25 | Low, except in-place `sort`/`reverse` (`S4043`) | Mixed |
| Remaining single findings | `S6819`, `S7651`, `S5906`, `S1128`, `S1874`, `S6325`, `S7780`, `S2486`, `S1444`, `S1854`, `S6644`, `S7786`, `S7747`, `S7726`, `S7772` | 15 | Low | Mechanical |

## Prioritisation

Findings are worked on in this order:

1. **P0 - correctness and security.** Rules that can change runtime behaviour
   (`S6809`, `S112`, `S4144`, `S4449`, `S5778`, `S5738`, `S2160`, `S7648`,
   `S6582`, `S4043`, `S8688`, `S9395`). Each rule gets its own PR with a test
   that fails before the change.
2. **P1 - complexity.** `S3776` and `S3358`. Characterisation tests are written
   first; refactors must not change observable behaviour.
3. **P2 - mechanical style.** `S2933`, `S9439`, `S1130`, `S8924`, `S9435`,
   `S9438`, `S9412`, `S7735`, `S7764`, `S7778` and the remaining low-risk
   rules. These can be batched per module, but still in small PRs.

Ownership is shared by the maintainers. Sizes are estimates in story points:

| Batch | Scope | Estimate | Owner |
| --- | --- | ---: | --- |
| B1 | Backend mechanical rules (`S9439`, `S1130`, `S8924`, `S9435`, `S9438`, `S9412`) | 3 | Maintainers |
| B2 | Frontend mechanical rules (`S2933` safe members, `S7648` leftovers, `S7735`, `S7764`, `S7778`, hotfix rules) | 8 | Maintainers |
| B3 | Frontend/backend complexity (`S3776`, `S3358`) with tests | 5 | Maintainers |
| B4 | Correctness and API design (`S6809`, `S112`, `S4144`, `S4449`, `S5778`, `S5738`, `S2160`, `S107`, `S6582`, `S4043`, `S8688`, `S9395`) | 13 | Maintainers |

The first low-risk batch (B0) is the `Web:S6819` fix in the WebSocket status
indicator. It touches presentation only and is covered by the existing
`WebSocketStatusComponent` tests.

## Guardrails

- **Never** add `readonly` to `@Input()` members, members bound in templates or
  members mutated by Angular. `S2933` is applied only to values that are
  assigned once in the constructor or at declaration.
- Mechanical PRs must not change behaviour. If a rule cannot be fixed without a
  behaviour change, it moves to a P0/P1 batch with tests.
- One rule or one module per PR. Do not mix refactors with hotfixes or with
  unrelated dependency updates.
- Any change touching live scoring, draws, registration or WebSockets runs the
  isolated E2E suite (`backend/kendo-tournament-e2e/run-e2e.sh`).
- Every PR carries one of the labels required by the release drafter
  (`bug`, `feature`, `refactor`, `test`, `chore`, `docs`, `ci`, ...).

## Quality gate target

The target is the existing gate plus a zero-growth policy:

- 0 new issues on new code.
- Reliability, security and maintainability ratings A.
- New-code coverage >= 80 % (both projects are already above it).
- New-code duplication <= 3 %.
- 100 % of security hotspots reviewed.
- Total open findings stay at 0. Any new finding is fixed in the milestone that
  introduced it, so technical debt does not grow again.

## Process

1. Refresh the inventory from SonarCloud (`api/issues/search`) or with a
   comprehensive-profile scan on a short-lived diagnostic branch.
2. Classify every finding with the priority, batch and estimate above.
3. Work the batch in small PRs, running unit tests, CI and Sonar on each one.
4. Re-measure after each batch and update this table. A batch is done when its
   findings are closed and both quality gates remain green.
