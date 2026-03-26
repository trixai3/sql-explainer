-- dialect: postgres
-- Test 09: Recursive CTE should create a self-loop and annotate base vs recursive branches.

WITH RECURSIVE org_tree AS (
  SELECT
    employee_id,
    manager_id,
    employee_name,
    0 AS depth
  FROM hr.employees
  WHERE manager_id IS NULL

  UNION ALL

  SELECT
    e.employee_id,
    e.manager_id,
    e.employee_name,
    ot.depth + 1 AS depth
  FROM hr.employees e
  JOIN org_tree ot
    ON e.manager_id = ot.employee_id
)
SELECT
  employee_id,
  manager_id,
  employee_name,
  depth
FROM org_tree
ORDER BY depth, employee_id;
