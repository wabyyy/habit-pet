# 待套用：D 日記 RLS 變更

狀態：**尚未套用線上資料庫**。必須先取得使用者對 `202611300001_d_journal_rls.sql` 的明確確認，並取得 Supabase Dashboard、CLI access token 或資料庫連線其中之一。

## 影響範圍

只修改既有 `public.journals` 的欄位約束、grants、RLS policies 與 table comment；不修改 Auth、profiles、user_consents 或其他資料表，也不重建 journals。

Migration 會移除 journals 所有既有 policy 後建立 owner-only SELECT/INSERT/UPDATE/DELETE。這是刻意的安全作法，因為 PostgreSQL permissive policies 會以 `OR` 合併，保留未知舊 policy 無法保證跨帳號隔離。

## 套用前 preflight

管理者應先保存並檢查：

```sql
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'journals'
order by ordinal_position;

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.journals'::regclass;

select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'journals';

select count(*) filter (where user_id is null or entry_date is null or mood is null or content is null) as null_rows,
       count(*) filter (where char_length(btrim(mood)) not between 1 and 32) as invalid_mood_rows,
       count(*) filter (where char_length(btrim(content)) not between 1 and 5000) as invalid_content_rows
from public.journals;
```

任一資料檢查結果不相容時停止套用，先回報而不自動刪改既有日記。
