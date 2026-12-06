REVOKE ALL ON SCHEMA office_prospect FROM PUBLIC, anon, authenticated;

CREATE TABLE office_prospect.ai_usage (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX ai_usage_id ON office_prospect.ai_usage ((doc->>'id'));

CREATE INDEX ai_usage_ws ON office_prospect.ai_usage ((doc->>'ws'));

ALTER TABLE office_prospect.ai_usage ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.approaches (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX approaches_id ON office_prospect.approaches ((doc->>'id'));

CREATE INDEX approaches_ws ON office_prospect.approaches ((doc->>'ws'));

ALTER TABLE office_prospect.approaches ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.audit (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX audit_id ON office_prospect.audit ((doc->>'id'));

CREATE INDEX audit_ws ON office_prospect.audit ((doc->>'ws'));

ALTER TABLE office_prospect.audit ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.contacts (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX contacts_id ON office_prospect.contacts ((doc->>'id'));

CREATE INDEX contacts_ws ON office_prospect.contacts ((doc->>'ws'));

ALTER TABLE office_prospect.contacts ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.conversations (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX conversations_id ON office_prospect.conversations ((doc->>'id'));

CREATE INDEX conversations_ws ON office_prospect.conversations ((doc->>'ws'));

ALTER TABLE office_prospect.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.dealerships (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX dealerships_id ON office_prospect.dealerships ((doc->>'id'));

CREATE INDEX dealerships_ws ON office_prospect.dealerships ((doc->>'ws'));

ALTER TABLE office_prospect.dealerships ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.groups (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX groups_id ON office_prospect.groups ((doc->>'id'));

CREATE INDEX groups_ws ON office_prospect.groups ((doc->>'ws'));

ALTER TABLE office_prospect.groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.history (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX history_id ON office_prospect.history ((doc->>'id'));

CREATE INDEX history_ws ON office_prospect.history ((doc->>'ws'));

ALTER TABLE office_prospect.history ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.integration_tests (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX integration_tests_id ON office_prospect.integration_tests ((doc->>'id'));

CREATE INDEX integration_tests_ws ON office_prospect.integration_tests ((doc->>'ws'));

ALTER TABLE office_prospect.integration_tests ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.invites (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX invites_id ON office_prospect.invites ((doc->>'id'));

CREATE INDEX invites_ws ON office_prospect.invites ((doc->>'ws'));

ALTER TABLE office_prospect.invites ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.knowledge (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX knowledge_id ON office_prospect.knowledge ((doc->>'id'));

CREATE INDEX knowledge_ws ON office_prospect.knowledge ((doc->>'ws'));

ALTER TABLE office_prospect.knowledge ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.materials (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX materials_id ON office_prospect.materials ((doc->>'id'));

CREATE INDEX materials_ws ON office_prospect.materials ((doc->>'ws'));

ALTER TABLE office_prospect.materials ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.members (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX members_id ON office_prospect.members ((doc->>'id'));

CREATE INDEX members_ws ON office_prospect.members ((doc->>'ws'));

ALTER TABLE office_prospect.members ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.messages (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX messages_id ON office_prospect.messages ((doc->>'id'));

CREATE INDEX messages_ws ON office_prospect.messages ((doc->>'ws'));

ALTER TABLE office_prospect.messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.my_office (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX my_office_id ON office_prospect.my_office ((doc->>'id'));

CREATE INDEX my_office_ws ON office_prospect.my_office ((doc->>'ws'));

ALTER TABLE office_prospect.my_office ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.notifications (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX notifications_id ON office_prospect.notifications ((doc->>'id'));

CREATE INDEX notifications_ws ON office_prospect.notifications ((doc->>'ws'));

ALTER TABLE office_prospect.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.proposals (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX proposals_id ON office_prospect.proposals ((doc->>'id'));

CREATE INDEX proposals_ws ON office_prospect.proposals ((doc->>'ws'));

ALTER TABLE office_prospect.proposals ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.research_jobs (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX research_jobs_id ON office_prospect.research_jobs ((doc->>'id'));

CREATE INDEX research_jobs_ws ON office_prospect.research_jobs ((doc->>'ws'));

ALTER TABLE office_prospect.research_jobs ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.search_cache (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX search_cache_id ON office_prospect.search_cache ((doc->>'id'));

CREATE INDEX search_cache_ws ON office_prospect.search_cache ((doc->>'ws'));

ALTER TABLE office_prospect.search_cache ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.status_checks (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX status_checks_id ON office_prospect.status_checks ((doc->>'id'));

CREATE INDEX status_checks_ws ON office_prospect.status_checks ((doc->>'ws'));

ALTER TABLE office_prospect.status_checks ENABLE ROW LEVEL SECURITY;

CREATE TABLE office_prospect.tasks (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doc jsonb NOT NULL CHECK (jsonb_typeof(doc) = 'object')
);

CREATE UNIQUE INDEX tasks_id ON office_prospect.tasks ((doc->>'id'));

CREATE INDEX tasks_ws ON office_prospect.tasks ((doc->>'ws'));

ALTER TABLE office_prospect.tasks ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX members_key ON office_prospect.members ((doc->>'user_id'));

CREATE UNIQUE INDEX invites_key ON office_prospect.invites ((doc->>'email'));

CREATE UNIQUE INDEX my_office_key ON office_prospect.my_office ((doc->>'user_id'));

CREATE UNIQUE INDEX integration_tests_key ON office_prospect.integration_tests ((doc->>'ws'), (doc->>'key'));

CREATE INDEX groups_lookup ON office_prospect.groups ((doc->>'ws'), (doc->>'slug'));

CREATE INDEX dealerships_lookup ON office_prospect.dealerships ((doc->>'ws'), (doc->>'group_id'));

CREATE INDEX contacts_lookup ON office_prospect.contacts ((doc->>'ws'), (doc->>'group_id'));

CREATE INDEX history_lookup ON office_prospect.history ((doc->>'ws'), (doc->>'group_id'), (doc->>'created_at'));

CREATE INDEX tasks_lookup ON office_prospect.tasks ((doc->>'status'), (doc->>'due'));

CREATE INDEX messages_lookup ON office_prospect.messages ((doc->>'conversation_id'), (doc->>'created_at'));

CREATE INDEX conversations_lookup ON office_prospect.conversations ((doc->>'user_id'), (doc->>'updated_at'));

CREATE INDEX ai_usage_lookup ON office_prospect.ai_usage ((doc->>'ws'), (doc->>'at'));

CREATE INDEX search_cache_lookup ON office_prospect.search_cache ((doc->>'ws'), (doc->>'key'), (doc->>'at'));

CREATE INDEX research_jobs_lookup ON office_prospect.research_jobs ((doc->>'ws'), (doc->>'created_at'));


ALTER TABLE office_prospect.materials
    ADD COLUMN workspace text GENERATED ALWAYS AS (doc->>'ws') STORED NOT NULL,
    ADD COLUMN material_id text GENERATED ALWAYS AS (doc->>'id') STORED NOT NULL,
    ADD UNIQUE (workspace, material_id);

CREATE TABLE office_prospect.material_contents (
    workspace text NOT NULL,
    material_id text NOT NULL,
    content bytea NOT NULL,
    PRIMARY KEY (workspace, material_id),
    FOREIGN KEY (workspace, material_id)
        REFERENCES office_prospect.materials (workspace, material_id) ON DELETE CASCADE
);
ALTER TABLE office_prospect.material_contents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA office_prospect FROM PUBLIC, anon, authenticated;

ALTER TABLE office_prospect.groups
    ADD COLUMN workspace text GENERATED ALWAYS AS (doc->>'ws') STORED NOT NULL,
    ADD COLUMN group_id text GENERATED ALWAYS AS (doc->>'id') STORED NOT NULL,
    ADD UNIQUE (workspace, group_id);

ALTER TABLE office_prospect.dealerships
    ADD COLUMN workspace text GENERATED ALWAYS AS (doc->>'ws') STORED NOT NULL,
    ADD COLUMN group_id text GENERATED ALWAYS AS (doc->>'group_id') STORED NOT NULL,
    ADD FOREIGN KEY (workspace, group_id) REFERENCES office_prospect.groups (workspace, group_id) ON DELETE CASCADE;

ALTER TABLE office_prospect.contacts
    ADD COLUMN workspace text GENERATED ALWAYS AS (doc->>'ws') STORED NOT NULL,
    ADD COLUMN group_id text GENERATED ALWAYS AS (doc->>'group_id') STORED NOT NULL,
    ADD FOREIGN KEY (workspace, group_id) REFERENCES office_prospect.groups (workspace, group_id) ON DELETE CASCADE;

ALTER TABLE office_prospect.history
    ADD COLUMN workspace text GENERATED ALWAYS AS (doc->>'ws') STORED NOT NULL,
    ADD COLUMN group_id text GENERATED ALWAYS AS (doc->>'group_id') STORED,
    ADD FOREIGN KEY (workspace, group_id) REFERENCES office_prospect.groups (workspace, group_id) ON DELETE CASCADE;

ALTER TABLE office_prospect.conversations
    ADD COLUMN conversation_id text GENERATED ALWAYS AS (doc->>'id') STORED NOT NULL UNIQUE;
ALTER TABLE office_prospect.messages
    ADD COLUMN conversation_id text GENERATED ALWAYS AS (doc->>'conversation_id') STORED NOT NULL,
    ADD FOREIGN KEY (conversation_id) REFERENCES office_prospect.conversations (conversation_id) ON DELETE CASCADE;
