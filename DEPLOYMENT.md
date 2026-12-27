# Deploy NoteHub for review

This production build uses Vite and Vercel Node functions. It is not the original standalone synthetic preview. Import the repository with the Vite preset; run the normal `npm run build` (not the fixture build). Set the following for the production environment:

- `NOTEHUB_TOKEN`: dedicated disposable GoIT NoteHub test-account token. Do not use an account with personal notes.
- `NOTEHUB_ACCESS_CODE`: random, at least 24 characters. Give only to the authorized evaluator through a private course channel. It grants read/create/delete access to the same disposable dataset. Do not publish it with the site URL.
- `NOTEHUB_SESSION_SECRET`: independent random value, at least 32 characters. Rotating it invalidates issued sessions. Rotate both it and the code to revoke reviewer access after grading.
- `NOTEHUB_ORIGIN`: canonical HTTPS site origin, without trailing slash. Writes and sessions from another origin are rejected.

Do not use `VITE_NOTEHUB_TOKEN` or put values in source or chat. The same-origin app obtains a signed eight-hour Secure, HttpOnly, SameSite=Strict cookie after code verification. All note routes verify it; mutations also verify Origin. There is no anonymous or fallback production fixture route. The restricted token is used only for the fixed GoIT notes host and supported homework endpoints. This is intentionally one shared disposable reviewer workspace, not separate user data partitions. Keep production secrets out of previews, and test with the exact configured production domain.

Run locally without credentials using `npm run dev:fixture`, or build with `npm run build:fixture` before `npm run test:e2e`. For production proof, use `npm run build`, `npm test`, and `npm run format:check`. Production auth/CRUD tests use a local HTTP server and mocked upstream; they do not establish live GoIT access or Vercel routing. Before submission verify signed-out denial, evaluator login, list/search/pagination, create/delete of one labeled throwaway note, and that no token appears in client network requests/bundle. The literal LMS VITE-token instruction is not followed; keep the server-only choice explicit at handoff.

Older README, HANDOFF, SAFE-ACCESS and evidence files in the source archive describe the original fixture implementation; this file supersedes their deployment instructions.
