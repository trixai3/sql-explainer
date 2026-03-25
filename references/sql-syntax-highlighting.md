# SQL Syntax Highlighting Reference

CSS classes and color assignments for syntax-highlighting SQL code in the side panel and any SQL code blocks. Based on the Catppuccin-inspired palette used on the dark `--color-bg-code` (#1E1E2E) background.

## Color Assignments

```css
/* SQL syntax highlighting tokens */
.sql-keyword   { color: #CBA6F7; font-weight: 600; }  /* purple — SELECT, FROM, WHERE, JOIN, GROUP BY, ORDER BY, HAVING, LIMIT, INSERT, UPDATE, DELETE, MERGE, CREATE, ALTER, DROP, WITH, AS, ON, AND, OR, NOT, IN, EXISTS, BETWEEN, LIKE, CASE, WHEN, THEN, ELSE, END, BEGIN, DECLARE, PROCEDURE, UNION, ALL, DISTINCT, IS, NULL, TRUE, FALSE, INNER, LEFT, RIGHT, FULL, OUTER, CROSS, RECURSIVE, LATERAL, PIVOT */
.sql-function  { color: #89B4FA; }  /* blue — SUM, COUNT, AVG, MIN, MAX, COALESCE, NULLIF, CAST, EXTRACT, DATE_TRUNC, ROW_NUMBER, RANK, DENSE_RANK, LAG, LEAD, FIRST_VALUE, LAST_VALUE, STRING_AGG, ARRAY_AGG, UNNEST, IFNULL, IF, IIF, NVL, CONCAT, LENGTH, UPPER, LOWER, TRIM, SUBSTRING, REPLACE, ROUND, FLOOR, CEIL, ABS, OVER, PARTITION BY, ROWS, RANGE */
.sql-string    { color: #A6E3A1; }  /* green — 'single-quoted strings' */
.sql-number    { color: #FAB387; }  /* peach — numeric literals: 42, 3.14, -1 */
.sql-comment   { color: #6C7086; font-style: italic; }  /* muted gray — -- line comments, /* block comments */ */
.sql-operator  { color: #94E2D5; }  /* teal — =, <>, !=, <, >, <=, >=, +, -, *, /, ||, :: */
.sql-identifier { color: #CDD6F4; }  /* default text color — table names, column names, aliases */
.sql-table     { color: #F9E2AF; font-weight: 500; }  /* yellow — referenced table/view names (when identifiable) */
.sql-alias     { color: #EBA0AC; }  /* flamingo — AS aliases */
.sql-type      { color: #89DCEB; }  /* sky — data types: INT, VARCHAR, BOOLEAN, TIMESTAMP, DATE, FLOAT, NUMERIC, TEXT, BIGINT, ARRAY, STRUCT, JSON */
.sql-special   { color: #F38BA8; }  /* pink — *, special symbols */
```

## Token Matching Rules

When generating syntax-highlighted SQL, apply these rules in priority order:

1. **Comments first** — `--` to end of line, or `/* ... */` blocks → `.sql-comment`
2. **Strings** — single-quoted: `'...'` → `.sql-string`
3. **Numbers** — integer/decimal literals → `.sql-number`
4. **Keywords** — SQL reserved words (case-insensitive match) → `.sql-keyword`
5. **Functions** — known function names followed by `(` → `.sql-function`
6. **Data types** — type names in CAST, column definitions → `.sql-type`
7. **Operators** — mathematical, comparison, concatenation operators → `.sql-operator`
8. **Table names** — identifiable source table references → `.sql-table`
9. **Everything else** — column names, aliases, general identifiers → `.sql-identifier`

## Multi-Word Keywords

These multi-word sequences should be highlighted as a single keyword span:

- `GROUP BY`, `ORDER BY`, `PARTITION BY`
- `INNER JOIN`, `LEFT JOIN`, `RIGHT JOIN`, `FULL OUTER JOIN`, `CROSS JOIN`, `LEFT OUTER JOIN`, `RIGHT OUTER JOIN`
- `LEFT JOIN LATERAL`, `CROSS JOIN LATERAL`
- `IS NULL`, `IS NOT NULL`
- `NOT IN`, `NOT EXISTS`, `NOT BETWEEN`, `NOT LIKE`
- `UNION ALL`, `EXCEPT ALL`, `INTERSECT ALL`
- `INSERT INTO`, `DELETE FROM`, `MERGE INTO`, `CREATE TABLE`, `CREATE VIEW`, `CREATE PROCEDURE`, `ALTER TABLE`, `DROP TABLE`
- `WITH RECURSIVE`

## BigQuery-Specific Tokens

For BigQuery SQL dialect, also handle:

```css
.sql-bq-backtick { color: #F9E2AF; }  /* yellow — `project.dataset.table` backtick-quoted identifiers */
.sql-bq-struct   { color: #89DCEB; }  /* sky — STRUCT, ARRAY types */
```

## Example: Highlighted SQL Block

```html
<pre class="sql-block"><code><span class="sql-keyword">WITH</span> raw_orders <span class="sql-keyword">AS</span> (
  <span class="sql-keyword">SELECT</span>
    customer_id,
    order_date,
    amount,
    status
  <span class="sql-keyword">FROM</span> <span class="sql-table">orders</span>
  <span class="sql-keyword">WHERE</span> order_date <span class="sql-operator">&gt;=</span> <span class="sql-function">DATE_TRUNC</span>(<span class="sql-string">'month'</span>, <span class="sql-function">CURRENT_DATE</span>())
    <span class="sql-keyword">AND</span> status <span class="sql-operator">=</span> <span class="sql-string">'completed'</span>
),
customer_totals <span class="sql-keyword">AS</span> (
  <span class="sql-keyword">SELECT</span>
    customer_id,
    <span class="sql-function">SUM</span>(amount) <span class="sql-keyword">AS</span> total_spend,
    <span class="sql-function">COUNT</span>(<span class="sql-special">*</span>) <span class="sql-keyword">AS</span> order_count
  <span class="sql-keyword">FROM</span> raw_orders
  <span class="sql-keyword">GROUP BY</span> customer_id
)
<span class="sql-keyword">SELECT</span>
  ct.customer_id,
  ct.total_spend,
  ct.order_count,
  <span class="sql-function">RANK</span>() <span class="sql-function">OVER</span> (<span class="sql-keyword">ORDER BY</span> ct.total_spend <span class="sql-keyword">DESC</span>) <span class="sql-keyword">AS</span> spend_rank
<span class="sql-keyword">FROM</span> customer_totals ct
<span class="sql-keyword">ORDER BY</span> spend_rank
<span class="sql-keyword">LIMIT</span> <span class="sql-number">10</span></code></pre>
```

## JS Helper: highlightSQL()

A helper function to apply syntax highlighting to raw SQL strings. Include this in the generated HTML:

```javascript
function highlightSQL(sql) {
  function escapeHtml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Always tokenize the raw SQL and restore placeholders at the end.
  // Never run later regex passes over already-inserted <span> markup.
  let s = escapeHtml(sql);
  const tokens = [];

  function stash(html) {
    const key = `@@SQLTOK_${tokens.length}@@`;
    tokens.push({ key, html });
    return key;
  }

  function replaceAllChunks(input, regex, render) {
    return input.replace(regex, (...args) => stash(render(args[0])));
  }

  // Protect comments and strings first.
  s = replaceAllChunks(s, /(--[^\n]*)/g, (match) => `<span class="sql-comment">${match}</span>`);
  s = replaceAllChunks(s, /('(?:[^'\\]|\\.)*')/g, (match) => `<span class="sql-string">${match}</span>`);

  // Multi-word keywords (must come before single keywords)
  const multiKeywords = [
    'GROUP BY', 'ORDER BY', 'PARTITION BY',
    'INNER JOIN', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'FULL OUTER JOIN',
    'LEFT JOIN LATERAL', 'CROSS JOIN LATERAL',
    'LEFT JOIN', 'RIGHT JOIN', 'CROSS JOIN',
    'IS NOT NULL', 'IS NULL',
    'NOT IN', 'NOT EXISTS', 'NOT BETWEEN', 'NOT LIKE',
    'UNION ALL', 'EXCEPT ALL', 'INTERSECT ALL',
    'INSERT INTO', 'DELETE FROM', 'MERGE INTO', 'CREATE TABLE', 'CREATE VIEW', 'CREATE PROCEDURE', 'ALTER TABLE', 'DROP TABLE',
    'WITH RECURSIVE'
  ];
  multiKeywords.forEach(kw => {
    const regex = new RegExp('\\b(' + kw + ')\\b', 'gi');
    s = replaceAllChunks(s, regex, (match) => `<span class="sql-keyword">${match}</span>`);
  });

  // Single keywords
  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'EXISTS',
    'BETWEEN', 'LIKE', 'AS', 'ON', 'JOIN', 'WITH', 'HAVING', 'LIMIT',
    'OFFSET', 'DISTINCT', 'ALL', 'UNION', 'EXCEPT', 'INTERSECT',
    'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'BEGIN', 'OVER', 'ROWS', 'RANGE',
    'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'CREATE', 'ALTER', 'DROP', 'SET',
    'VALUES', 'INTO', 'TABLE', 'VIEW', 'INDEX', 'IF', 'RECURSIVE',
    'ASC', 'DESC', 'NULLS', 'FIRST', 'LAST', 'LATERAL', 'PIVOT', 'UNNEST',
    'TRUE', 'FALSE', 'NULL', 'DEFAULT', 'CASCADE', 'RETURNS', 'PROCEDURE', 'DECLARE',
    'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL'
  ];
  keywords.forEach(kw => {
    const regex = new RegExp('\\b(' + kw + ')\\b', 'gi');
    s = replaceAllChunks(s, regex, (match) => `<span class="sql-keyword">${match}</span>`);
  });

  // Functions (word followed by parenthesis)
  const functions = [
    'SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'COALESCE', 'NULLIF', 'CAST',
    'EXTRACT', 'DATE_TRUNC', 'DATE_DIFF', 'DATE_ADD', 'DATE_SUB',
    'ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD',
    'FIRST_VALUE', 'LAST_VALUE', 'NTH_VALUE',
    'STRING_AGG', 'ARRAY_AGG', 'LISTAGG',
    'IFNULL', 'IIF', 'NVL', 'NVL2', 'DECODE',
    'CONCAT', 'LENGTH', 'UPPER', 'LOWER', 'TRIM', 'LTRIM', 'RTRIM',
    'SUBSTRING', 'SUBSTR', 'REPLACE', 'REGEXP_REPLACE', 'REGEXP_EXTRACT',
    'ROUND', 'FLOOR', 'CEIL', 'CEILING', 'ABS', 'MOD', 'POWER',
    'CURRENT_DATE', 'CURRENT_TIMESTAMP', 'NOW', 'GETDATE',
    'TO_CHAR', 'TO_DATE', 'TO_NUMBER', 'PARSE_DATE', 'FORMAT_DATE'
  ];
  functions.forEach(fn => {
    const regex = new RegExp('\\b(' + fn + ')\\b', 'gi');
    s = replaceAllChunks(s, regex, (match) => `<span class="sql-function">${match}</span>`);
  });

  // Numbers and operators come after keywords/functions but still use placeholders,
  // so they cannot corrupt class="..." attributes in generated markup.
  s = replaceAllChunks(s, /\b(\d+\.?\d*)\b/g, (match) => `<span class="sql-number">${match}</span>`);
  s = replaceAllChunks(s, /(&lt;&gt;|!=|&lt;=|&gt;=|&lt;|&gt;|::|=|\|\|)/g, (match) => `<span class="sql-operator">${match}</span>`);

  tokens.forEach(({ key, html }) => {
    s = s.replaceAll(key, html);
  });

  // Final invariant check: highlighting must not change the underlying SQL text.
  if (typeof document !== 'undefined') {
    const probe = document.createElement('div');
    probe.innerHTML = s;
    if (probe.textContent !== sql) {
      return escapeHtml(sql);
    }
  }

  return s;
}
```

**Validation guardrail:** After highlighting, stripping all HTML tags from the rendered SQL block must reproduce the original SQL text exactly. If that invariant fails, the highlighter is mutating content and should not ship.

**Note:** This regex-based highlighter is still a best-effort solution for inline highlighting in a self-contained HTML file. It handles the vast majority of SQL patterns correctly. Edge cases (nested quotes, complex BigQuery backtick expressions) may occasionally mis-highlight — but it must never corrupt the SQL text itself.
