-- Shared fixed-window request counter for bearer API keys.
ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS rate_window_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rate_window_count INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_key_hash ON public.api_keys (key_hash);

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
