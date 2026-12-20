-- Backfill once. Reads use a maintained counter instead of counting the room's
-- entire history on every search. The lock prevents writes between backfill
-- and trigger installation; the surrounding migration transaction is atomic.
LOCK TABLE chat_messages IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE chat_room_message_counts (
    room_id UUID PRIMARY KEY REFERENCES chat_rooms(id) ON DELETE CASCADE,
    total BIGINT NOT NULL CHECK (total >= 0)
);

INSERT INTO chat_room_message_counts (room_id, total)
SELECT room_id, COUNT(*) FROM chat_messages WHERE deleted_at IS NULL GROUP BY room_id;

CREATE FUNCTION track_chat_message_count() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.deleted_at IS NULL THEN
        UPDATE chat_room_message_counts SET total = total - 1 WHERE room_id = OLD.room_id;
    END IF;
    IF TG_OP <> 'DELETE' AND NEW.deleted_at IS NULL THEN
        INSERT INTO chat_room_message_counts (room_id, total) VALUES (NEW.room_id, 1)
        ON CONFLICT (room_id) DO UPDATE SET total = chat_room_message_counts.total + 1;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER chat_message_count_changed
AFTER INSERT OR DELETE OR UPDATE OF deleted_at, room_id ON chat_messages
FOR EACH ROW EXECUTE FUNCTION track_chat_message_count();

CREATE INDEX chat_messages_visible_cursor_idx
    ON chat_messages (room_id, created_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX chat_messages_room_expiry_idx
    ON chat_messages (room_id, expires_at) WHERE deleted_at IS NULL AND expires_at IS NOT NULL;
CREATE INDEX chat_message_hides_user_message_idx ON chat_message_hides (user_id, message_id);
