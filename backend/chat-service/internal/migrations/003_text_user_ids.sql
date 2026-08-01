ALTER TABLE chat_rooms
    ALTER COLUMN created_by TYPE TEXT USING created_by::text;

ALTER TABLE chat_room_members
    ALTER COLUMN user_id TYPE TEXT USING user_id::text;

ALTER TABLE chat_messages
    ALTER COLUMN sender_id TYPE TEXT USING sender_id::text;
