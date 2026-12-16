-- Sign-in is by a 6-digit code now (#47 review): drop the link hand-off. Its table and
-- functions were applied to production on 16 Dec 2026 before the review found that a hand-off
-- lets whoever asked for a link collect the session when the owner taps it.
drop function if exists public.handoff_put(text, text);
drop function if exists public.handoff_take(text);
drop table if exists public.sign_in_handoffs;
