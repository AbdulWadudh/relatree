CREATE MIGRATION m1d7lypief7t6tsluvn2hnao23yzt3dn7fkn6kwoxe2gbysygzm5wq
    ONTO initial
{
  CREATE EXTENSION pg_trgm VERSION '1.6';
  CREATE SCALAR TYPE default::ChatRole EXTENDING enum<user, assistant, tool>;
  CREATE SCALAR TYPE default::DatePrecision EXTENDING enum<exact, about, before, after, between, estimated, calculated, unknown>;
  CREATE SCALAR TYPE default::DraftEdgeKind EXTENDING enum<parentage, partnership>;
  CREATE SCALAR TYPE default::DraftOrigin EXTENDING enum<vision, agent, gedcom, manual>;
  CREATE SCALAR TYPE default::DraftResolution EXTENDING enum<unresolved, create_new, merge, ignore>;
  CREATE SCALAR TYPE default::DraftStatus EXTENDING enum<uploaded, parsing, review, committing, committed, discarded, failed>;
  CREATE SCALAR TYPE default::EventKind EXTENDING enum<baptism, burial, cremation, immigration, emigration, naturalization, residence, occupation, education, military, religion, other>;
  CREATE SCALAR TYPE default::ParentageKind EXTENDING enum<biological, adoptive, step, foster, guardian, surrogate, unknown>;
  CREATE SCALAR TYPE default::RelationshipKind EXTENDING enum<marriage, civil_union, partnership, engagement, unknown>;
  CREATE SCALAR TYPE default::RelationshipStatus EXTENDING enum<active, separated, divorced, annulled, widowed, unknown>;
  CREATE SCALAR TYPE default::Sex EXTENDING enum<male, female, intersex, unknown>;
  CREATE SCALAR TYPE default::TreeRole EXTENDING enum<owner, admin, editor, contributor, viewer>;
  CREATE SCALAR TYPE default::TreeVisibility EXTENDING enum<private, link_shared, public>;
  CREATE GLOBAL default::current_user_id -> std::uuid;
  CREATE ABSTRACT TYPE default::Timestamped {
      CREATE REQUIRED PROPERTY created_at: std::datetime {
          SET default := (std::datetime_of_statement());
          SET readonly := true;
      };
      CREATE REQUIRED PROPERTY updated_at: std::datetime {
          SET default := (std::datetime_of_statement());
          CREATE REWRITE
              INSERT 
              USING (std::datetime_of_statement());
          CREATE REWRITE
              UPDATE 
              USING (std::datetime_of_statement());
      };
  };
  CREATE TYPE default::User EXTENDING default::Timestamped {
      CREATE REQUIRED PROPERTY display_name: std::str {
          CREATE CONSTRAINT std::max_len_value(120);
      };
      CREATE REQUIRED PROPERTY email: std::str {
          CREATE CONSTRAINT std::exclusive;
          CREATE CONSTRAINT std::max_len_value(320);
          CREATE CONSTRAINT std::min_len_value(3);
      };
      CREATE REQUIRED PROPERTY email_verified: std::bool {
          SET default := false;
      };
      CREATE REQUIRED PROPERTY is_admin: std::bool {
          SET default := false;
      };
      CREATE REQUIRED PROPERTY locale: std::str {
          SET default := 'en-US';
      };
      CREATE REQUIRED PROPERTY password_hash: std::str;
  };
  CREATE GLOBAL default::current_user := (std::assert_single((SELECT
      default::User
  FILTER
      (.id = GLOBAL default::current_user_id)
  )));
  CREATE TYPE default::Event EXTENDING default::Timestamped {
      CREATE PROPERTY gedcom_xref: std::str;
      CREATE PROPERTY date: std::cal::local_date;
      CREATE PROPERTY date_end: std::cal::local_date;
      CREATE PROPERTY date_raw: std::str;
      CREATE REQUIRED PROPERTY kind: default::EventKind;
      CREATE PROPERTY label: std::str;
      CREATE PROPERTY note: std::str;
      CREATE PROPERTY place: std::str;
      CREATE REQUIRED PROPERTY precision: default::DatePrecision {
          SET default := (default::DatePrecision.unknown);
      };
  };
  CREATE TYPE default::Tree EXTENDING default::Timestamped {
      CREATE REQUIRED LINK owner: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED PROPERTY visibility: default::TreeVisibility {
          SET default := (default::TreeVisibility.private);
      };
      CREATE ACCESS POLICY owner_has_full_access
          ALLOW ALL USING ((.owner ?= GLOBAL default::current_user));
      CREATE ACCESS POLICY public_trees_are_readable
          ALLOW SELECT USING ((.visibility = default::TreeVisibility.public));
      CREATE PROPERTY description: std::str;
      CREATE REQUIRED PROPERTY name: std::str {
          CREATE CONSTRAINT std::max_len_value(160);
      };
      CREATE REQUIRED PROPERTY slug: std::str {
          CREATE CONSTRAINT std::exclusive;
          CREATE CONSTRAINT std::regexp('^[a-z0-9][a-z0-9-]{2,63}$');
      };
  };
  ALTER TYPE default::Event {
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
  };
  CREATE TYPE default::TreeMembership EXTENDING default::Timestamped {
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED LINK user: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED PROPERTY role: default::TreeRole {
          SET default := (default::TreeRole.viewer);
      };
      CREATE ACCESS POLICY owner_manages_membership
          ALLOW ALL USING ((.tree.owner ?= GLOBAL default::current_user));
      CREATE CONSTRAINT std::exclusive ON ((.user, .tree));
  };
  ALTER TYPE default::Tree {
      CREATE MULTI LINK editors := (DISTINCT ((((SELECT
          .<tree[IS default::TreeMembership]
      FILTER
          (.role IN {default::TreeRole.owner, default::TreeRole.admin, default::TreeRole.editor})
      )).user UNION .owner)));
      CREATE MULTI LINK members := (DISTINCT ((.<tree[IS default::TreeMembership].user UNION .owner)));
      CREATE ACCESS POLICY members_can_read
          ALLOW SELECT USING (((GLOBAL default::current_user IN .members) ?? false));
      CREATE MULTI LINK memberships := (.<tree[IS default::TreeMembership]);
  };
  ALTER TYPE default::Event {
      CREATE ACCESS POLICY editors_can_write
          ALLOW UPDATE, DELETE, INSERT USING (((GLOBAL default::current_user IN .tree.editors) ?? false));
      CREATE ACCESS POLICY readable_by_tree_audience
          ALLOW SELECT USING ((((GLOBAL default::current_user IN .tree.members) ?? false) OR (.tree.visibility = default::TreeVisibility.public)));
      CREATE CONSTRAINT std::exclusive ON ((.tree, .gedcom_xref));
  };
  CREATE TYPE default::MediaAsset EXTENDING default::Timestamped {
      CREATE LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY tree_members_can_read
          ALLOW SELECT USING (((GLOBAL default::current_user IN .tree.members) ?? false));
      CREATE REQUIRED LINK uploader: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY uploader_has_full_access
          ALLOW ALL USING ((.uploader ?= GLOBAL default::current_user));
      CREATE REQUIRED PROPERTY checksum_sha256: std::str {
          CREATE CONSTRAINT std::max_len_value(64);
      };
      CREATE CONSTRAINT std::exclusive ON ((.tree, .checksum_sha256));
      CREATE REQUIRED PROPERTY byte_size: std::int64 {
          CREATE CONSTRAINT std::min_value(1);
      };
      CREATE PROPERTY height: std::int32;
      CREATE REQUIRED PROPERTY mime_type: std::str;
      CREATE PROPERTY original_filename: std::str;
      CREATE REQUIRED PROPERTY storage_key: std::str {
          CREATE CONSTRAINT std::exclusive;
      };
      CREATE PROPERTY width: std::int32;
  };
  CREATE TYPE default::Person EXTENDING default::Timestamped {
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY editors_can_write
          ALLOW UPDATE, DELETE, INSERT USING (((GLOBAL default::current_user IN .tree.editors) ?? false));
      CREATE REQUIRED PROPERTY is_deceased: std::bool {
          SET default := false;
      };
      CREATE PROPERTY is_living := (NOT (.is_deceased));
      CREATE ACCESS POLICY living_people_are_hidden_from_the_public
          DENY SELECT USING (((.is_living AND (.tree.visibility = default::TreeVisibility.public)) AND NOT (((GLOBAL default::current_user IN .tree.members) ?? false))));
      CREATE ACCESS POLICY readable_by_tree_audience
          ALLOW SELECT USING ((((GLOBAL default::current_user IN .tree.members) ?? false) OR (.tree.visibility = default::TreeVisibility.public)));
      CREATE LINK photo: default::MediaAsset {
          ON TARGET DELETE ALLOW;
      };
      CREATE PROPERTY gedcom_xref: std::str;
      CREATE CONSTRAINT std::exclusive ON ((.tree, .gedcom_xref));
      CREATE PROPERTY birth_date: std::cal::local_date;
      CREATE INDEX ON (.birth_date);
      CREATE PROPERTY family_name: std::str {
          CREATE CONSTRAINT std::max_len_value(120);
      };
      CREATE INDEX ON ((.tree, .family_name));
      CREATE REQUIRED PROPERTY given_name: std::str {
          CREATE CONSTRAINT std::max_len_value(120);
      };
      CREATE PROPERTY display_name := ((.given_name ++ (' ' ++ (.family_name ?? ''))));
      CREATE INDEX ext::pg_trgm::gin ON (.display_name);
      CREATE MULTI LINK parents: default::Person {
          CREATE PROPERTY note: std::str;
          CREATE REQUIRED PROPERTY parentage: default::ParentageKind {
              SET default := (default::ParentageKind.biological);
          };
      };
      CREATE MULTI LINK children := (.<parents[IS default::Person]);
      CREATE MULTI PROPERTY also_known_as: std::str;
      CREATE PROPERTY birth_date_end: std::cal::local_date;
      CREATE PROPERTY birth_date_raw: std::str;
      CREATE PROPERTY birth_place: std::str;
      CREATE REQUIRED PROPERTY birth_precision: default::DatePrecision {
          SET default := (default::DatePrecision.unknown);
      };
      CREATE PROPERTY death_date: std::cal::local_date;
      CREATE PROPERTY death_date_end: std::cal::local_date;
      CREATE PROPERTY death_date_raw: std::str;
      CREATE PROPERTY death_place: std::str;
      CREATE REQUIRED PROPERTY death_precision: default::DatePrecision {
          SET default := (default::DatePrecision.unknown);
      };
      CREATE PROPERTY gender: std::str;
      CREATE PROPERTY name_prefix: std::str;
      CREATE PROPERTY name_suffix: std::str;
      CREATE PROPERTY nickname: std::str;
      CREATE PROPERTY notes: std::str;
      CREATE REQUIRED PROPERTY sex: default::Sex {
          SET default := (default::Sex.unknown);
      };
  };
  CREATE TYPE default::Relationship EXTENDING default::Timestamped {
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY editors_can_write
          ALLOW UPDATE, DELETE, INSERT USING (((GLOBAL default::current_user IN .tree.editors) ?? false));
      CREATE ACCESS POLICY readable_by_tree_audience
          ALLOW SELECT USING ((((GLOBAL default::current_user IN .tree.members) ?? false) OR (.tree.visibility = default::TreeVisibility.public)));
      CREATE REQUIRED MULTI LINK partners: default::Person {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE PROPERTY gedcom_xref: std::str;
      CREATE CONSTRAINT std::exclusive ON ((.tree, .gedcom_xref));
      CREATE PROPERTY end_date: std::cal::local_date;
      CREATE PROPERTY end_date_raw: std::str;
      CREATE REQUIRED PROPERTY end_precision: default::DatePrecision {
          SET default := (default::DatePrecision.unknown);
      };
      CREATE REQUIRED PROPERTY kind: default::RelationshipKind {
          SET default := (default::RelationshipKind.unknown);
      };
      CREATE PROPERTY place: std::str;
      CREATE PROPERTY start_date: std::cal::local_date;
      CREATE PROPERTY start_date_raw: std::str;
      CREATE REQUIRED PROPERTY start_precision: default::DatePrecision {
          SET default := (default::DatePrecision.unknown);
      };
      CREATE REQUIRED PROPERTY status: default::RelationshipStatus {
          SET default := (default::RelationshipStatus.unknown);
      };
  };
  CREATE TYPE default::DraftTree EXTENDING default::Timestamped {
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY editors_manage_drafts
          ALLOW ALL USING (((GLOBAL default::current_user IN .tree.editors) ?? false));
      CREATE REQUIRED PROPERTY status: default::DraftStatus {
          SET default := (default::DraftStatus.uploaded);
      };
      CREATE INDEX ON ((.tree, .status));
      CREATE REQUIRED LINK created_by: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE LINK source_media: default::MediaAsset {
          ON TARGET DELETE ALLOW;
      };
      CREATE PROPERTY committed_at: std::datetime;
      CREATE PROPERTY error_message: std::str;
      CREATE PROPERTY model: std::str;
      CREATE REQUIRED PROPERTY origin: default::DraftOrigin;
      CREATE PROPERTY raw_extraction: std::json;
  };
  CREATE TYPE default::ChatMessage {
      CREATE REQUIRED PROPERTY created_at: std::datetime {
          SET default := (std::datetime_of_statement());
          SET readonly := true;
      };
      CREATE INDEX ON (.created_at);
      CREATE MULTI LINK cited: default::Person;
      CREATE LINK proposal: default::DraftTree {
          ON TARGET DELETE ALLOW;
      };
      CREATE REQUIRED PROPERTY content: std::str;
      CREATE REQUIRED PROPERTY role: default::ChatRole;
      CREATE PROPERTY tool_calls: std::json;
  };
  CREATE TYPE default::Conversation EXTENDING default::Timestamped {
      CREATE REQUIRED LINK user: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY owner_only
          ALLOW ALL USING ((.user ?= GLOBAL default::current_user));
      CREATE LINK focal_person: default::Person {
          ON TARGET DELETE ALLOW;
      };
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE PROPERTY title: std::str;
  };
  ALTER TYPE default::ChatMessage {
      CREATE REQUIRED LINK conversation: default::Conversation {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY inherits_conversation_access
          ALLOW ALL USING ((.conversation.user ?= GLOBAL default::current_user));
  };
  CREATE TYPE default::DraftPerson EXTENDING default::Timestamped {
      CREATE REQUIRED LINK draft: default::DraftTree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY inherits_draft_access
          ALLOW ALL USING (((GLOBAL default::current_user IN .draft.tree.editors) ?? false));
      CREATE LINK committed_person: default::Person {
          ON TARGET DELETE ALLOW;
      };
      CREATE LINK match_candidate: default::Person {
          ON TARGET DELETE ALLOW;
      };
      CREATE PROPERTY birth_date_raw: std::str;
      CREATE PROPERTY bounding_box: std::json;
      CREATE REQUIRED PROPERTY confidence: std::float64 {
          SET default := 0;
          CREATE CONSTRAINT std::max_value(1);
          CREATE CONSTRAINT std::min_value(0);
      };
      CREATE PROPERTY death_date_raw: std::str;
      CREATE PROPERTY family_name: std::str;
      CREATE REQUIRED PROPERTY given_name: std::str;
      CREATE PROPERTY match_confidence: std::float64 {
          CREATE CONSTRAINT std::max_value(1);
          CREATE CONSTRAINT std::min_value(0);
      };
      CREATE PROPERTY note: std::str;
      CREATE REQUIRED PROPERTY resolution: default::DraftResolution {
          SET default := (default::DraftResolution.unresolved);
      };
      CREATE REQUIRED PROPERTY sex: default::Sex {
          SET default := (default::Sex.unknown);
      };
  };
  CREATE TYPE default::DraftRelationship EXTENDING default::Timestamped {
      CREATE REQUIRED LINK draft: default::DraftTree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE ACCESS POLICY inherits_draft_access
          ALLOW ALL USING (((GLOBAL default::current_user IN .draft.tree.editors) ?? false));
      CREATE REQUIRED LINK source_person: default::DraftPerson {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED LINK target_person: default::DraftPerson {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED PROPERTY confidence: std::float64 {
          SET default := 0;
          CREATE CONSTRAINT std::max_value(1);
          CREATE CONSTRAINT std::min_value(0);
      };
      CREATE REQUIRED PROPERTY edge_kind: default::DraftEdgeKind;
      CREATE PROPERTY parentage: default::ParentageKind;
      CREATE PROPERTY relationship_kind: default::RelationshipKind;
      CREATE REQUIRED PROPERTY resolution: default::DraftResolution {
          SET default := (default::DraftResolution.unresolved);
      };
  };
  ALTER TYPE default::TreeMembership {
      CREATE ACCESS POLICY members_can_read
          ALLOW SELECT USING (((GLOBAL default::current_user IN .tree.members) ?? false));
      CREATE LINK anchor: default::Person {
          ON TARGET DELETE ALLOW;
      };
  };
  ALTER TYPE default::Conversation {
      CREATE MULTI LINK messages := (.<conversation[IS default::ChatMessage]);
  };
  ALTER TYPE default::DraftTree {
      CREATE MULTI LINK persons := (.<draft[IS default::DraftPerson]);
      CREATE MULTI LINK relationships := (.<draft[IS default::DraftRelationship]);
  };
  ALTER TYPE default::Event {
      CREATE REQUIRED LINK subject: default::Person {
          ON TARGET DELETE DELETE SOURCE;
      };
  };
  ALTER TYPE default::Person {
      CREATE MULTI LINK events := (.<subject[IS default::Event]);
      CREATE MULTI LINK partners := (SELECT
          .<partners[IS default::Relationship].partners
      FILTER
          (.id != __source__.id)
      );
      CREATE MULTI LINK unions := (.<partners[IS default::Relationship]);
  };
  CREATE TYPE default::Invite EXTENDING default::Timestamped {
      CREATE REQUIRED PROPERTY expires_at: std::datetime;
      CREATE INDEX ON (.expires_at);
      CREATE MULTI LINK accepted_by: default::User;
      CREATE LINK anchor: default::Person {
          ON TARGET DELETE ALLOW;
      };
      CREATE REQUIRED LINK created_by: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED LINK tree: default::Tree {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED PROPERTY granted_role: default::TreeRole {
          SET default := (default::TreeRole.contributor);
      };
      CREATE REQUIRED PROPERTY max_uses: std::int32 {
          SET default := 1;
          CREATE CONSTRAINT std::min_value(1);
      };
      CREATE PROPERTY revoked_at: std::datetime;
      CREATE REQUIRED PROPERTY token_hash: std::str {
          CREATE CONSTRAINT std::exclusive;
      };
      CREATE REQUIRED PROPERTY use_count: std::int32 {
          SET default := 0;
          CREATE CONSTRAINT std::min_value(0);
      };
  };
  ALTER TYPE default::User {
      CREATE LINK avatar: default::MediaAsset {
          ON TARGET DELETE ALLOW;
      };
      CREATE MULTI LINK trees := (.<user[IS default::TreeMembership].tree);
      CREATE MULTI LINK memberships := (.<user[IS default::TreeMembership]);
  };
  CREATE TYPE default::Session {
      CREATE REQUIRED PROPERTY expires_at: std::datetime;
      CREATE INDEX ON (.expires_at);
      CREATE REQUIRED LINK user: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE REQUIRED PROPERTY created_at: std::datetime {
          SET default := (std::datetime_of_statement());
          SET readonly := true;
      };
      CREATE PROPERTY ip: std::str;
      CREATE REQUIRED PROPERTY token_hash: std::str {
          CREATE CONSTRAINT std::exclusive;
      };
      CREATE PROPERTY user_agent: std::str;
  };
};
