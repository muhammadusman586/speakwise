ALTER TABLE "user_profiles" ADD COLUMN "goal" text;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "first_spoken_at" timestamp with time zone;--> statement-breakpoint
INSERT INTO user_profiles (user_id, first_spoken_at)
SELECT s.user_id, min(s.created_at + t.start_sec * interval '1 second')
FROM sessions s
JOIN transcript_segments t ON t.session_id = s.id
WHERE t.speaker = 'user' AND t.text ~ '[^[:space:]]'
GROUP BY s.user_id
ON CONFLICT (user_id) DO UPDATE
SET first_spoken_at = least(user_profiles.first_spoken_at, excluded.first_spoken_at);
