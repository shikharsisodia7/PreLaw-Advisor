-- Row-level security for stored document bytes ("database" storage driver).
GRANT SELECT, INSERT, UPDATE, DELETE ON user_document_blobs TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE user_document_blobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_document_blobs_owner ON user_document_blobs FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM user_documents d WHERE d.id = document_id));
