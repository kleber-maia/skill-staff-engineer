---
name: solid
description: Senior-engineer quality rules for implementation, refactoring, architecture, review, tests, and debugging in any language. Use while building or changing code, and when reviewing a diff for design quality.
license: MIT
metadata:
  version: "1.0.0"
  upstream:
    source: ramziddin/solid-skills
    path: skills/solid/SKILL.md
    revision: "94978c9cb06da1cb643ee4fe8a83bc8bac97c0a8"
    adapted: true
    reason: Rewritten as a language-neutral design contract; focused regression tests belong to merge preparation after acceptance; necessary diagnostic checks may run during implementation, and value objects or fixed method-length limits are not mandated.
---

# SOLID Engineering Contract

Use this skill for every code change or code review. The goal is software another
engineer can quickly discover, understand, change, test, debug, and release.

## Before code

1. State the operator-visible outcome and the acceptance checks from the brief.
2. Define inputs, outputs, failure behavior, and important edge cases.
3. Apply the decision ladder in `../staff-engineer/SKILL.md` ("Before implementation")
   to choose the smallest complete solution and the tests that will prove it.
4. Prefer the existing owner and pattern. Add an abstraction only for a demonstrated
   need, never a hypothetical future.

## Design rules

- Give each module, type, and function one reason to change. Keep policy separate
  from infrastructure and point dependencies toward the owning domain.
- Preserve feature ownership and narrow public entry points. Avoid broad shared
  helpers, global state, and cross-feature knowledge.
- Prefer composition and small explicit contracts. Substitutable implementations
  must preserve their callers' expectations; consumers depend only on what they use.
- Encapsulate domain values when doing so protects a real invariant. Do not add
  wrapper types or patterns merely to satisfy ceremony.
- Validate untrusted boundaries explicitly: user input, files, network, environment.
  Check membership against a known set rather than trusting the shape of the input.

## Code rules

- Use consistent, specific domain names. Optimize first for understanding, then
  brevity.
- Keep control flow shallow with early returns. Split long functions and large owners
  when they mix responsibilities.
- Remove duplication after the third real occurrence; a little local duplication is
  preferable to the wrong shared abstraction.
- Do not add debug output, unfinished markers, unexplained suppressions, weakened
  types, dead code, speculative fallbacks, or comments that restate the code.
- Comment only non-obvious intent, safety boundaries, or workflow constraints.

## Tests

Run existing tests and write focused bug-reproduction or regression tests during implementation
when they shorten feedback. Keep all required coverage in the same batch as the code. Tests are
engineering evidence; the operator's preview acceptance remains a separate requirement.

- Keep tests close to the behavior they protect and name concrete outcomes.
- Use the smallest useful layer: unit tests for isolated behavior, integration tests
  for collaborating parts, end-to-end tests for operator-visible contracts.
- Cover success, meaningful failure, authorization or boundary behavior, and the
  regression this change fixes. Never reduce existing coverage to make a change pass.
- Before adding an assertion, name the observable regression it catches. Establish
  the initial state, perform the action, and require the expected transition: the
  assertion must fail if the action becomes a no-op.
- Avoid incidental wording, whole styling/class strings, and absence checks for
  obsolete routes. Assert current behavior, geometry, accessibility state, or a
  deliberate semantic class. Critical warnings and declared compatibility text
  can be valid exact contracts.
- Before removing or merging tests, inventory unique failure coverage and name its
  remaining owner. Preserve authorization, workspace isolation, approval, rollback,
  save-conflict, and production-startup protection. Never add hollow assertions to
  satisfy the changed-test gate; use a justified waiver when no useful test applies.
- For web apps, keep complete business journeys in the appropriate primary suite;
  mobile coverage must retain touch, navigation, viewport fit, menus, representative
  editing, and leave-and-return location restoration. Trim duplicated business
  steps only after preserving device-specific failures.
- Read `references/testing.md` for test-value review and the lifecycle guard's scope.
- Use deterministic fixtures and isolated, disposable data. Each test file and
  scenario must provision its own fresh data. A test that fails alone but passes in the suite has a setup bug; fix the setup, never add retries.

## Final review

Before handoff, confirm:

- all relevant tests pass;
- the solution expresses intent with minimal accidental complexity;
- ownership and names remain obvious;
- no debug, dead, suppressed, or unfinished work remains;
- documentation impact is handled;
- a future engineer can change the behavior without reading unrelated areas.

## References

Read the reference that matches the decision in front of you; do not read them all.

- `references/solid-principles.md` — when deciding how to split responsibilities or
  whether an abstraction, interface, or dependency direction is right.
- `references/architecture.md` — when a change crosses module or layer boundaries,
  or introduces a new module, adapter, or integration.
- `references/object-design.md` — when modelling domain types, invariants, and the
  relationships between objects.
- `references/design-patterns.md` — when a recurring problem suggests a pattern and
  you need to confirm it fits rather than adding ceremony.
- `references/clean-code.md` — when naming, structuring, or formatting code that
  others will read.
- `references/code-smells.md` — when reviewing a diff and something feels wrong but
  you cannot yet name it.
- `references/complexity.md` — when a function or module has grown and you need to
  decide how and where to split it.
- `references/testing.md` — when choosing the test layer, fixture strategy, or how to
  make a test deterministic.
