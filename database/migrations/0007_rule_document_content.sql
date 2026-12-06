-- Store reviewed immutable text separately; no legal/demo rules are seeded here.
CREATE TABLE identity.rule_document_content (
  rule_type TEXT NOT NULL,
  rule_version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 200000),
  PRIMARY KEY (rule_type,rule_version),
  FOREIGN KEY (rule_type,rule_version,content_hash)
    REFERENCES identity.rule_document(rule_type,version,content_hash),
  CHECK (encode(digest(convert_to(content,'UTF8'),'sha256'),'hex')=content_hash)
);
CREATE TRIGGER immutable_rule_document_content BEFORE UPDATE OR DELETE ON identity.rule_document_content
  FOR EACH ROW EXECUTE FUNCTION identity.reject_immutable_rule_change();
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tournament_runtime') THEN
    GRANT SELECT ON identity.rule_document_content TO tournament_runtime;
  END IF;
END
$$;
