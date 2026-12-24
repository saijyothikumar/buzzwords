---
id: SEC-04
slug: fail-secure-defaults
name: Fail securely instead of using permissive fallback defaults
type: entry
kind: principle
domain: security
priority: situational
applicability: mandatory
status: active
summary: Missing secrets, auth config, or policy checks must fail closed (refuse startup or deny access), never fall back to hardcoded credentials, permissive CORS, or disabled validation.
aliases: [fail-closed, fail-secure, insecure defaults, fallback secret]
signals: "app boots with default JWT secret, missing env var disables auth, permissive wildcard CORS fallback"
facets:
  technologies: [http, node.js, typescript]
  concerns: [security, reliability]
  intents: [plan, implement, review]
  artifacts: [service, api, config]
  environments: [server]
source:
  url: https://cheatsheetseries.owasp.org/cheatsheets/Business_Logic_Security_Cheat_Sheet.html
  license: CC-BY-SA-4.0
  fetched: "2026-12-23"
---
Fail-secure defaults stop configuration mistakes from silently widening access in staging or production. Never commit or emit fallback signing keys like `process.env.SECRET ?? "dev"`.

Skill pointer: `trailofbits/skills` (`insecure-defaults`).
