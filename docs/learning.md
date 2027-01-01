# What the policy learns

A simple restaurant simulator should make a failed action easy to explain. We train a small Q table, then test whether its decisions still work when a source changes after preparation.

## Training experiment

- Train on 4,800 generated orders with seeds 12001 through 16800. Every fourth order is easy. The rest use medium. None triggers a late update.
- Read the live kitchen and dispatch records. Convert those records and the scans to three features. They represent ticket status, assignment relationship and bag coverage. A feature can be `ready/other/unknown`. There is no seed, ticket number, name, note, reward, hidden event, correct action or original order identity in this key.
- Choose among scanning the next tag, releasing the matched bags, remaking the missing parts, filing a duplicate and three possible lead referrals. Only scanning with no remaining tags is masked. Wrong or premature moves reach the simulator and can lose.
- Read and commit with fixed tool routines. A lead referral includes the call to the lead, the preparation and the commit. This is a semi-Markov decision process with a variable number of primitive steps per option. The trainer learns **which option to take**. The record-reading protocol and exact tag matching are supplied. There is no LLM.
- Update a state and option after a duration of `d` steps. Only the final step can carry a reward. The target is `gamma^(d-1) * reward + gamma^d * max(next Q)`. At termination the second term is zero. Alpha is 0.26, gamma is 0.96. Epsilon decreases linearly from 0.42 to 0.04. Random exploration uses a separate seeded generator.
- Freeze the [table and learning curve](../app/logic/weights.mjs). A missing state stops the episode. The learner cannot fall back to the reference policy. There are seven encountered feature states. This is a deliberately small policy over structured observations.

The first 400 exploratory orders included 122 successful receipts. The last 400 included 351. Exploration changes across the run, so these buckets describe training behavior only. See [the held-out results](../evidence/heldout.json) for evaluation without exploration.

## Evaluation design

Each of six policies receives the same 500 fresh seeds, 900001 through 900500, in each of five configurations. The 15,000 rollouts are paired observations on 500 seeds. They are not 15,000 independent orders. Medium presents the exception at arrival. Hard applies the same event to the same initial order at the first commit. The control and transfer configurations intentionally oversample a single contrast.

| Policy | Easy | Medium | Hard | Control | Transfer |
|---|---:|---:|---:|---:|---:|
| Rule-based reference | 500 | 500 | 500 | 500 | 500 |
| Frozen Q table | 500 | 500 | 500 | 500 | 500 |
| Ticket only | 500 | 429 | 429 | 500 | 0 |
| Always page for mismatch | 0 | 71 | 0 | 0 | 0 |
| Idle | 0 | 0 | 0 | 0 | 0 |
| Declare success | 0 | 0 | 0 | 0 | 0 |

Every cell counts completed jobs out of 500. All 15,000 reports were re-executed. On standard hard, the reference logged 108 releases, 129 remakes, 204 holds and 59 duplicate requests. Every release attempt by the ticket-only policy in the transfer test was blocked. **Zero actual wrong releases** occurred in the simulator. The baseline illustrates unsafe proposals, not observed losses.

## Reproduction

```sh
node tools/train.mjs --check
node tools/benchmark.mjs --check
node tools/try.mjs
```

Drop `--check` to regenerate the table or measurements. A successful reproduction matches the published files byte for byte. Use a fresh seed in the last command to test a different order.

## Limits

Both sets use the same finite generator and known record schemas. Each run covers one job and at most one external change. There are no real scanners, payments, network latencies, images, adversarial couriers or live POS integrations. A policy could overfit the published generator. This exercise tests decision and evidence discipline within those limits. It provides no estimate of deployment safety, error prevalence or dollar savings. Validate new event families and perform a shadow study before any real operational use.
