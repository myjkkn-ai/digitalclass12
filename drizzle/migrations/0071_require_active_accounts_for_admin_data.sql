DO $migration$
DECLARE
  policy_row record;
  role_list text;
  using_clause text;
  check_clause text;
  function_definition text;
  updated_definition text;
  old_fragment text;
  new_fragment text;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
      AND 'authenticated'::name = ANY(roles)
      AND (
        (qual IS NOT NULL AND qual ILIKE '%has_role%'
          AND (qual ILIKE '%''admin''%' OR qual ILIKE '%''moderator''%')
          AND qual NOT ILIKE '%is_current_user_active%')
        OR
        (with_check IS NOT NULL AND with_check ILIKE '%has_role%'
          AND (with_check ILIKE '%''admin''%' OR with_check ILIKE '%''moderator''%')
          AND with_check NOT ILIKE '%is_current_user_active%')
      )
    ORDER BY schemaname, tablename, policyname
  LOOP
    SELECT string_agg(
      CASE WHEN role_name = 'public'::name THEN 'PUBLIC' ELSE quote_ident(role_name::text) END,
      ', ' ORDER BY role_name
    )
    INTO role_list
    FROM unnest(policy_row.roles) AS role_name;

    IF role_list IS NULL THEN
      RAISE EXCEPTION 'Could not preserve roles for policy %.%.%', policy_row.schemaname, policy_row.tablename, policy_row.policyname;
    END IF;

    using_clause := NULL;
    IF policy_row.qual IS NOT NULL THEN
      IF policy_row.qual ILIKE '%has_role%'
        AND (policy_row.qual ILIKE '%''admin''%' OR policy_row.qual ILIKE '%''moderator''%')
        AND policy_row.qual NOT ILIKE '%is_current_user_active%' THEN
        using_clause := format(' USING ((SELECT public.is_current_user_active()) AND (%s))', policy_row.qual);
      ELSE
        using_clause := format(' USING (%s)', policy_row.qual);
      END IF;
    END IF;

    check_clause := NULL;
    IF policy_row.with_check IS NOT NULL THEN
      IF policy_row.with_check ILIKE '%has_role%'
        AND (policy_row.with_check ILIKE '%''admin''%' OR policy_row.with_check ILIKE '%''moderator''%')
        AND policy_row.with_check NOT ILIKE '%is_current_user_active%' THEN
        check_clause := format(' WITH CHECK ((SELECT public.is_current_user_active()) AND (%s))', policy_row.with_check);
      ELSE
        check_clause := format(' WITH CHECK (%s)', policy_row.with_check);
      END IF;
    END IF;

    EXECUTE format('DROP POLICY %I ON %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      policy_row.permissive,
      policy_row.cmd,
      role_list,
      coalesce(using_clause, ''),
      coalesce(check_clause, '')
    );
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
      AND 'authenticated'::name = ANY(roles)
      AND (
        (qual IS NOT NULL AND qual ILIKE '%has_role%'
          AND (qual ILIKE '%''admin''%' OR qual ILIKE '%''moderator''%')
          AND qual NOT ILIKE '%is_current_user_active%')
        OR
        (with_check IS NOT NULL AND with_check ILIKE '%has_role%'
          AND (with_check ILIKE '%''admin''%' OR with_check ILIKE '%''moderator''%')
          AND with_check NOT ILIKE '%is_current_user_active%')
      )
  ) THEN
    RAISE EXCEPTION 'An administrator policy still lacks an active-account check.';
  END IF;

  SELECT pg_get_functiondef('public.import_college_directory_batch(jsonb)'::regprocedure) INTO function_definition;
  old_fragment := 'IF NOT (select public.has_role((select auth.uid()), ''admin''::public.app_role)) THEN';
  new_fragment := 'IF NOT (select public.is_current_user_active()) OR NOT (select public.has_role((select auth.uid()), ''admin''::public.app_role)) THEN';
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to the college import function.'; END IF;
  EXECUTE updated_definition;

  SELECT pg_get_functiondef('public.review_college_directory_request(uuid,text,text)'::regprocedure) INTO function_definition;
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to the college review function.'; END IF;
  EXECUTE updated_definition;

  SELECT pg_get_functiondef('public.protect_recruiter_account_review_fields()'::regprocedure) INTO function_definition;
  old_fragment := 'OR (SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role)) THEN';
  new_fragment := 'OR ((SELECT public.is_current_user_active()) AND (SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role))) THEN';
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to recruiter account review checks.'; END IF;
  EXECUTE updated_definition;

  SELECT pg_get_functiondef('public.protect_recruiter_job_review_fields()'::regprocedure) INTO function_definition;
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to recruiter job review checks.'; END IF;
  EXECUTE updated_definition;

  SELECT pg_get_functiondef('public.validate_job_application_sharing()'::regprocedure) INTO function_definition;
  old_fragment := 'AND NOT (SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role))';
  new_fragment := 'AND NOT ((SELECT public.is_current_user_active()) AND (SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role)))';
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to application-sharing checks.'; END IF;
  EXECUTE updated_definition;

  SELECT pg_get_functiondef('public.complete_invited_admin_registration(uuid,text,text,text)'::regprocedure) INTO function_definition;
  old_fragment := 'AND email_confirmed_at IS NOT NULL';
  new_fragment := 'AND email_confirmed_at IS NOT NULL
      AND (banned_until IS NULL OR banned_until <= now())';
  updated_definition := replace(function_definition, old_fragment, new_fragment);
  IF updated_definition = function_definition THEN RAISE EXCEPTION 'Could not add active-account protection to invitation completion.'; END IF;
  EXECUTE updated_definition;
END
$migration$;