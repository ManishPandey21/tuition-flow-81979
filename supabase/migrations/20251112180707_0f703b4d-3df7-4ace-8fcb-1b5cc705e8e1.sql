-- Add edited_at column to messages table
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at timestamp with time zone;

-- Add RLS policies for updating and deleting own messages
CREATE POLICY "Users can update their own messages within time limit"
ON messages
FOR UPDATE
USING (
  sender_id = auth.uid() AND
  created_at > now() - interval '15 minutes'
);

CREATE POLICY "Users can delete their own messages within time limit"
ON messages
FOR DELETE
USING (
  sender_id = auth.uid() AND
  created_at > now() - interval '15 minutes'
);