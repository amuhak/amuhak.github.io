# Speed test letter box

`/speed.html` posts one JSON per run here (`oboro-speed`, a Worker with a D1 database of the same name, both on the free plan). It keeps the run as sent and the time it came. The sender's IP address is used in memory for the rate limit (about 6 a minute) and is not stored; Worker logs are off. Limits: 24 KB a run, 300 runs a day, 3000 in all, and only pages of this site may post.

- Read: `python .work/review/speed_results.py [RUN]`, or `GET /runs` with `Authorization: Bearer KEY`. The key is in `.work/speed_key.txt`, outside git.
- Deploy: `cd worker/speed && wrangler deploy`. First time on an account: `wrangler d1 create oboro-speed`, `wrangler d1 execute oboro-speed --remote --file schema.sql`, `wrangler secret put KEY`.

## Delete after launch

1. `cd worker/speed && wrangler delete` (the Worker and its key)
2. `wrangler d1 delete oboro-speed` (the runs)
3. Remove `worker/speed`, `src/speed.*`, `src/art/speed`, `tests/speed.spec.js`, the three speed lines in `webpack.config.js`, and `.work/speed_key.txt`.
