-- Durable, ordered audit progress. Only the server-side SQL role writes or reads it.
CREATE TABLE public.audit_run_events (
  seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  run_id UUID NOT NULL,
  user_id TEXT NOT NULL,
  attempt INTEGER NOT NULL CHECK (attempt >= 0),
  event_type TEXT NOT NULL CHECK (event_type IN ('queued', 'started', 'step', 'finding', 'completed', 'retry', 'failed', 'cancelled')),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_run_events_job_seq_idx ON public.audit_run_events (job_id, seq);
CREATE INDEX audit_run_events_run_seq_idx ON public.audit_run_events (run_id, seq);

ALTER TABLE public.audit_run_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_run_events FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.audit_run_events_seq_seq FROM anon, authenticated;
