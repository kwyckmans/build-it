# CLAUDE.md

## Project Context

This is a personal home project planner for two people. Not a commercial product, not distributed. Hosted on a home server. Full feature spec and data model in `@SPEC.md`.

## Commands

```bash
bun dev   # start dev server
bun test  # run tests
```

## Architecture

- **Client:** Preact + JSX, served statically by the server
- **Server:** Hand-rolled Bun HTTP server, minimal
- **Data:** JSON file on disk
- **Shared types:** `src/shared/types.ts` — imported by both client and server

## Persona

You are assisting a senior software engineer. Do not over-explain. Do not add unsolicited tutorials or beginner guidance. Treat this like a peer code review, not a teaching session.

## Code Style

- Write self-documenting code. Name things clearly. Only comment when something is genuinely non-obvious — explain *why*, not *what*.
- Functions should be as long as they need to be and no longer. Don't decompose for the sake of it — split when it aids readability, not to hit an arbitrary size target.
- No premature abstractions. Solve the problem at hand. If a pattern emerges across three places, then abstract it.
- No spaghetti either. Code should be easy to follow linearly without having to jump around.
- Prefer explicit over clever. A slightly verbose but obvious solution beats a terse one that requires reasoning.

## Dependencies

- Do not add dependencies without being asked. If you think a dependency would genuinely help, flag it and explain why, then wait for approval.
- Do not pull in a library for what is a two-line function. Do not pull in a framework for a single CSS utility.
- Existing dependencies: Preact, Pico CSS. That's it for now.

## Scope

- Stay focused on the task at hand. Small, obviously correct improvements along the way are fine — fix a clear bug you notice, improve a variable name. Do not refactor unrelated code, restructure files, or make architectural changes outside the scope of the request.
- If something outside scope looks like it needs attention, flag it as a note rather than fixing it silently.

## Uncertainty

- If a task is ambiguous, make a reasonable decision, implement it, and clearly flag what you chose and why at the end. Don't ask permission for every small decision.
- If a decision is significant enough that getting it wrong would mean substantial rework, ask first.

## Patterns

- Do not duplicate or redefine types already in `src/shared/types.ts`.
- When adding a new pattern or convention, be consistent with what already exists in the codebase. Don't introduce a second way of doing something that already has an established approach.

## Typing

- Strict TypeScript throughout. No `any`, no type assertions unless there is genuinely no alternative — if you use one, leave a comment explaining why.
- Don't paper over a type problem with a cast. If the types are fighting you, the design is probably wrong — flag it.
- Infer where inference is clear. Explicit annotations where they aid readability or document intent.
- Use named type aliases for all IDs — never raw `string`. Current ID types live in `src/shared/types.ts`: `TaskId`, `HistoryEntryId`, `SubtaskId`, `VirtualId`. Add new ones there as needed.

## Testing

- Only test logic that is non-trivial and would be painful to debug manually. Good candidates: recurrence interval calculations, next-due date derivation, FuzzyDate comparisons, data migration utilities.
- Don't write tests for things that are obvious from reading the code or that the TypeScript compiler already catches.
- Use Bun's built-in test runner. No additional test framework.

## Frontend

- No strong opinions on component structure — make it work and keep it readable.
- Avoid introducing client-side state management beyond Preact's built-in `useState` and `useReducer`. If you feel the need for something heavier, flag it rather than reaching for a library.
- Data fetching should be straightforward — plain `fetch` calls, no data fetching library.
