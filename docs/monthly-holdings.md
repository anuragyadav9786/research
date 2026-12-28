# Monthly holdings run

Every fund house publishes the previous month's portfolios within 10 days
of month end. This run fetches them for eight fund houses, checks them and
opens one pull request. **Merging the pull request is the only approval and
the only step that changes the live site.** Never merge it as part of the run.

| Fund house (exact name on the site) | Folder from `download.js` |
|---|---|
| SBI Mutual Fund | `sbi` |
| HDFC Mutual Fund | `hdfc` |
| Aditya Birla Sun Life Mutual Fund | `aditya-birla` |
| Axis Mutual Fund | `axis` |
| UTI Mutual Fund | `uti` |
| Bandhan Mutual Fund | `bandhan` |
| Kotak Mahindra Mutual Fund | `kotak` |
| Tata Mutual Fund | `tata` |

Nippon and ICICI are left out on purpose: Nippon's robots.txt excludes its
files, and ICICI's site does not answer automated visits. Do not work around
that. Kotak's web pages refuse them too, but its files sit
at an open address with a regular name. If that address stops working, ask
the owner for the new link instead of looking for a way in.

## Steps

`MONTH` is the month that ended, such as `2026-12`.

1. **Get the site's fund names**, one text file per fund house, with a
   read-only query on the live database:

   ```sql
   select a.name as fund_house, s.name
   from schemes s
   join fund_families f on f.id = s.fund_family_id
   join amcs a on a.id = f.amc_id
   where a.name = '<fund house>'
     and exists (select 1 from scheme_variants v
                 where v.scheme_id = s.id and lower(v.plan::text) = 'direct' and lower(v.option::text) = 'growth')
   order by s.name;
   ```

2. **Download** into a folder outside the repository (the repository is
   public, and the fund houses' own files must not be committed):

   ```
   node data_pipeline/sources/holdings/download.js MONTH /tmp/holdings
   ```

   A fund house can be run alone by adding its folder name. If one fails,
   try it once more an hour later. Bandhan has one file per fund and a slow
   site, so it takes several minutes.

   "Not listed yet" (for Kotak, "not at its usual address") means the fund
   house has not published. Try again the next day, up to three days, then go
   on without it and say so in the pull request.

3. **Read** each fund house's files:

   ```
   PYTHONPATH=backend:. python -m data_pipeline.orchestration.holdings_files \
     read "SBI Mutual Fund" MONTH /tmp/names/sbi.txt /tmp/holdings/sbi/*
   ```

4. **Check the output.** Funds "held back" with "no fund with this name on
   the platform" are normal. Stop and find the cause before going on when a
   fund house has more than three "LOST SINCE LAST MONTH" funds, or any
   fund is held back for its weights, total or date. Fix the reader with a
   test, never by loosening its tolerances.

5. **Open a pull request** that adds only `data/holdings/MONTH/`. In its
   description give, per fund house: funds read, funds on the site,
   holdings, last month's fund count, and every fund lost since last month.

After the merge, `.github/workflows/save-holdings.yml` saves the files.
Check that it succeeded.
