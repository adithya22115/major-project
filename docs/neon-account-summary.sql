-- Run in the Neon SQL Editor for the database used by the backend.
-- Show both roles even when one has no accounts. Exclude personal details.
WITH activity AS (
    SELECT 'DONOR' AS role_name, donor_id AS user_id, count(*) AS records
    FROM public.medicine_donations
    GROUP BY donor_id
    UNION ALL
    SELECT 'RECIPIENT', recipient_id, count(*)
    FROM public.medicine_requests
    GROUP BY recipient_id
)
SELECT expected.role_name,
       count(u.id) AS accounts,
       count(u.id) FILTER (WHERE u.is_verified) AS verified_accounts,
       count(a.user_id) AS accounts_with_activity,
       coalesce(sum(a.records), 0) AS donations_or_requests
FROM (VALUES ('DONOR'), ('RECIPIENT')) AS expected(role_name)
LEFT JOIN public.roles r ON r.role_name::text = expected.role_name
LEFT JOIN public.users u ON u.role_id = r.id
LEFT JOIN activity a ON a.role_name = expected.role_name AND a.user_id = u.id
GROUP BY expected.role_name
ORDER BY expected.role_name;
