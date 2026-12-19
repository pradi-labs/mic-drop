-- #81: the Siren's copy for design v2 (Exercise-Intro, Stage-Today): three sirens, not five.
-- The check is unchanged (10 or more semitones of range).
update public.exercises
set instruction = 'Glide from your lowest note to your highest and back, three times.',
    steps = '["Take a breath. Start on your lowest comfortable note.", "Glide up to your highest note on “ooo”, smooth, no jumps.", "Glide back down. That’s one siren.", "Do three in a row."]'::jsonb
where id = 'M1-siren';
