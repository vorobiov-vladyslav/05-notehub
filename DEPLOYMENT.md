# Deploy the public NoteHub coursework demo

Import the repository with the Vite preset and Node.js 24, and run the normal
`npm run build`. Production uses Vercel Node functions, not the local fixture API.
Set the following server-side variables in Vercel Production:

- `NOTEHUB_TOKEN`: server-only GoIT token for a dedicated, disposable account
  containing synthetic coursework notes only. Never prefix with `VITE_`.
- `NOTEHUB_ORIGIN`: canonical HTTPS origin of the public production URL,
  without trailing slash.
- `NOTEHUB_PUBLIC_DEMO=true`: opt in to anonymous access to the shared demo.
  Unset or false leaves the notes API unavailable. Missing token or invalid
  origin also fails closed.

This shared collection is public: anyone who visits can see, create, or delete
notes. Do not enter personal information or point the server at a private
collection. The app shows this warning. The token stays on the server and is
used only for the fixed GoIT notes endpoint. Writes require the configured
Origin, and method, route, query, and body validation still apply. Origin
checking prevents cross-site browser writes; it does not authenticate visitors.

For local fixture work use `npm run dev:fixture`. Run `npm run build`,
`npm test`, and `npm run format:check`; run `npm run build:fixture` before
`npm run test:e2e`. Tests use synthetic data. After deploying, verify the public
URL opens without sign-in, list/search and pagination work, and a labeled
throwaway note can be created, reloaded, and removed. Verify the production
bundle and requests do not expose the GoIT token. The literal LMS VITE-token
instruction is not followed because that would expose the credential.
