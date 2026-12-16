-- Drop tables that no code reads or writes.
--
-- They belonged to features that were removed or never wired up: the LLM router telemetry,
-- the "genome" vector store, the synthetic action-ranker training log, model checkers,
-- drift alerts, an audit ledger, and a database-side benchmark that the file-based
-- benchmark (scripts/benchmark.ts) replaced. Checked against app/, lib/ and scripts/ on
-- 2026-12-17: no query names any of them.
--
-- Better Auth's organization, member and invitation tables stay: the organization plugin
-- is enabled in lib/auth.ts.

DROP TABLE IF EXISTS public.agent_event_traces CASCADE;
DROP TABLE IF EXISTS public.audit_trajectories CASCADE;
DROP TABLE IF EXISTS public.barrier_genomes CASCADE;
DROP TABLE IF EXISTS public.benchmark_results CASCADE;
DROP TABLE IF EXISTS public.benchmark_cases CASCADE;
DROP TABLE IF EXISTS public.causal_certificates CASCADE;
DROP TABLE IF EXISTS public.configuration CASCADE;
DROP TABLE IF EXISTS public.drift_alerts CASCADE;
DROP TABLE IF EXISTS public.edges CASCADE;
DROP TABLE IF EXISTS public.states CASCADE;
DROP TABLE IF EXISTS public.fixes CASCADE;
DROP TABLE IF EXISTS public.llm_calls CASCADE;
DROP TABLE IF EXISTS public.poa_ledger_blocks CASCADE;
