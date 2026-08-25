CREATE MIGRATION m1nrosboevlrofvbbtnwvogprv3raphwv6jgdqro2rymhm23ehsthq
    ONTO m1d7lypief7t6tsluvn2hnao23yzt3dn7fkn6kwoxe2gbysygzm5wq
{
  CREATE SCALAR TYPE default::OAuthProvider EXTENDING enum<google>;
  CREATE TYPE default::OAuthIdentity EXTENDING default::Timestamped {
      CREATE REQUIRED PROPERTY provider: default::OAuthProvider;
      CREATE REQUIRED PROPERTY subject: std::str;
      CREATE CONSTRAINT std::exclusive ON ((.provider, .subject));
      CREATE REQUIRED LINK user: default::User {
          ON TARGET DELETE DELETE SOURCE;
      };
      CREATE PROPERTY email: std::str;
      CREATE PROPERTY last_login_at: std::datetime;
  };
  ALTER TYPE default::User {
      CREATE MULTI LINK identities := (.<user[IS default::OAuthIdentity]);
      ALTER PROPERTY password_hash {
          RESET OPTIONALITY;
      };
  };
};
