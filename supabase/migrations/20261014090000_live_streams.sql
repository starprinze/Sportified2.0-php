-- ============================================================================
-- YouTube Live integration
--
-- One optional YouTube broadcast per match. Sportified only EMBEDS a video the
-- broadcaster already started on YouTube; the status column is set manually by
-- organizers and is never derived from YouTube.
--
-- Purely additive: no existing table, policy, function or trigger is altered.
-- Stream state lives in its own table so that:
--   * matches stays world-readable without leaking disabled streams, and
--   * stream lifecycle and match lifecycle cannot affect each other
--     (nothing here touches matches, standings or predictions).
-- ============================================================================

CREATE TABLE public.live_streams (
  id               uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id         uuid        NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  -- Derived from matches.event_id by trigger (never trusted from the client).
  -- Lets RLS reuse can_manage_event() and lets realtime filter per event.
  event_id         uuid        NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  youtube_video_id text        NOT NULL,
  youtube_url      text        NOT NULL,
  -- text + CHECK (not an enum) so adding a state later is a one-line change.
  status           text        NOT NULL DEFAULT 'scheduled',
  is_enabled       boolean     NOT NULL DEFAULT false,
  created_by       uuid        DEFAULT auth.uid(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  -- At most one stream per match.
  CONSTRAINT live_streams_match_id_key UNIQUE (match_id),

  -- Trusted-boundary validation: even a hand-crafted API call cannot store
  -- anything other than a well-formed 11-char YouTube id and the canonical URL.
  CONSTRAINT live_streams_video_id_format
    CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  CONSTRAINT live_streams_url_matches_video
    CHECK (youtube_url = 'https://www.youtube.com/watch?v=' || youtube_video_id),
  CONSTRAINT live_streams_status_valid
    CHECK (status IN ('scheduled', 'live', 'offline', 'ended'))
);

CREATE INDEX live_streams_event_id_idx ON public.live_streams (event_id);

-- ----------------------------------------------------------------------------
-- Write guard
--   * event_id always comes from the match (client value is overwritten)
--   * created_by is stamped server-side and immutable
--   * a stream cannot be re-pointed at a different match
--   * updated_at is maintained here and doubles as the optimistic-concurrency
--     token used by the organizer UI
-- Runs BEFORE the RLS WITH CHECK, so policies see the derived event_id.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.live_streams_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  SELECT m.event_id INTO NEW.event_id FROM public.matches m WHERE m.id = NEW.match_id;
  IF NEW.event_id IS NULL THEN
    RAISE EXCEPTION 'Match not found' USING ERRCODE = '23503';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
  ELSE
    IF NEW.match_id IS DISTINCT FROM OLD.match_id THEN
      RAISE EXCEPTION 'A stream cannot be moved to a different match' USING ERRCODE = '23514';
    END IF;
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER live_streams_before_write
BEFORE INSERT OR UPDATE ON public.live_streams
FOR EACH ROW EXECUTE FUNCTION public.live_streams_before_write();

-- ----------------------------------------------------------------------------
-- Row-level security — reuses the existing can_manage_event() helper, which
-- already resolves Super Admin, organization owner and organizer/staff members.
-- ----------------------------------------------------------------------------
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;

-- Anyone (including signed-out visitors) may read ENABLED streams only.
CREATE POLICY "Enabled live streams are publicly viewable"
ON public.live_streams
FOR SELECT
USING (is_enabled = true);

-- Managers can also see disabled streams of events they manage.
CREATE POLICY "Event managers can view their live streams"
ON public.live_streams
FOR SELECT
TO authenticated
USING (public.can_manage_event(event_id));

CREATE POLICY "Event managers can add live streams"
ON public.live_streams
FOR INSERT
TO authenticated
WITH CHECK (public.can_manage_event(event_id));

CREATE POLICY "Event managers can update live streams"
ON public.live_streams
FOR UPDATE
TO authenticated
USING (public.can_manage_event(event_id))
WITH CHECK (public.can_manage_event(event_id));

CREATE POLICY "Event managers can remove live streams"
ON public.live_streams
FOR DELETE
TO authenticated
USING (public.can_manage_event(event_id));

GRANT SELECT ON public.live_streams TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_streams TO authenticated;
GRANT ALL ON public.live_streams TO service_role;

-- ----------------------------------------------------------------------------
-- Realtime (FULL identity so DELETE payloads carry event_id for the filter).
-- Note: Realtime applies RLS, so signed-out viewers receive INSERT/UPDATE only
-- while the row is enabled. DELETE events are delivered regardless.
-- ----------------------------------------------------------------------------
ALTER TABLE public.live_streams REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_streams;
