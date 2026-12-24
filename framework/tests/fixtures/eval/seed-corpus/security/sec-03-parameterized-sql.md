---
id: SEC-03
slug: parameterized-sql-allowlisted-identifiers
name: Bind SQL data values and allowlist dynamic identifiers
type: entry
kind: rule
domain: security
priority: always
applicability: mandatory
status: active
summary: Use parameterized queries/prepared statements for all untrusted data values, and map dynamic column names, sort orders, or table identifiers through explicit allowlists (never string interpolation).
aliases: [parameterized queries, prepared statements, SQL injection prevention, SQLi, allowlist sort column]
signals: "user input reaches SQL query, dynamic ORDER BY concatenates string, sort parameter injected"
facets:
  technologies: [sql, postgresql, http]
  concerns: [security]
  intents: [implement, debug, review, test]
  artifacts: [api, query, report]
  environments: [server]
when: Building SQL queries incorporating any client-supplied filter, value, sort column, or direction.
then: Bind all data values via query parameters and map dynamic identifiers/directions (ASC/DESC, column names) through an explicit server-side allowlist.
source:
  url: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
  license: CC-BY-SA-4.0
  fetched: "2026-12-23"
---
Input validation complements parameterization — it does not replace it. Remember dynamic SQL identifiers cannot be bound as `$1` parameters.

Skill pointer: `semgrep/skills` (`code-security`), `OWASP/secure-agent-playbook`.
