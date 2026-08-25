CREATE MIGRATION m16d2tlvhrmdvz6lbla673iqnoeq7qmbtlzrsiomkecbznn3yt36ya
    ONTO m1nrosboevlrofvbbtnwvogprv3raphwv6jgdqro2rymhm23ehsthq
{
  ALTER TYPE default::Person {
      ALTER LINK parents {
          ON TARGET DELETE ALLOW;
      };
      ALTER PROPERTY display_name {
          USING ((.given_name ++ ((' ' ++ .family_name) ?? '')));
      };
  };
};
