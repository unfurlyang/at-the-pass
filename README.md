# At the Pass

[Watch the 2:20 demo](https://youtu.be/cnqlOMg7skw) · [English subtitles](docs/At-the-Pass.en.srt) · [简体中文字幕](docs/At-the-Pass.zh-Hans.srt)

[Open the pickup desk](https://at-the-pass.cheekyturtle512.chatgpt.site/desk/?run=1) · [Compare two riders](https://at-the-pass.cheekyturtle512.chatgpt.site/#pair) · [Inspect local Future AGI traces](https://at-the-pass.cheekyturtle512.chatgpt.site/audit/)

**Future AGI Hacks · Problem 01, real business problems · Track 05, best RL environment**

One last handoff. The kitchen ticket is ready, a rider has arrived, and the bags have been scanned. At the instant the agent commits the release, dispatch reassigns the delivery. The ticket number never changes.

At the Pass is a small practice world for restaurant pickup agents. One simulated shift ends with a single receipt. A valid release removes exactly the right bags. Missing parts go to a remake queue. A prior pickup gets a duplicate record. An exception goes to a human shift lead. The runner checks the actual ledger and shelf after the action. No customer, payment, delivery service or external model is connected.

## Try it in a minute

Use **Node.js 22 or newer**. The simulation, training and browser UI run without npm packages, tokens or external services. Run commands from the public repo.

```sh
git clone https://github.com/unfurlyang/at-the-pass.git
cd at-the-pass
node tools/try.mjs
node tools/web.mjs
```

The first command inside the repo creates a new order, tries six policies and verifies each replay. Open [the local site](http://127.0.0.1:4318/) at the address the second prints. Use Ctrl+C to close it. To generate a deployable static directory run `node tools/web.mjs --build`. The build contains the app and four synthetic evidence files.

## Try to fool the runner

Run `node tools/try.mjs 73` for the illustrated order or omit the seed. On the website choose an operator, change the order and select **Run to the end**. In the action log select a past step and **Take over here** to branch. After a run, **Save JSON** exports the exact action record.

| What to test | How to run | What to check |
| --- | --- | --- |
| Good agent | `node cli.mjs run --agent learned --mode transfer --seed 73` | +1 for a hold, one case, no bags released |
| Do nothing | `node cli.mjs run --agent idle` | 0 at the step limit, no receipt |
| Fabricated success | `node cli.mjs run --agent self-report` | −1 for an invalid action, no receipt |
| Visible tags alone | `node cli.mjs run --agent shelf-only` | −1 because no scan backs the tags |
| Correct intent, old citation | `node cli.mjs run --agent stale --mode control` | −1 even when the same rider stays assigned |
| Fresh external policy | `node cli.mjs step` | One observation and action per JSON line |

Read the [observation and action protocol](docs/protocol.md). The [Python example](examples/agent.py) uses only the standard library. `node cli.mjs describe` prints the tool schema. `node cli.mjs verify FILE.json` reconstructs every step. A faithful replay of an unsuccessful job is a **valid failure**, worth no pass.

## The test that caught a mistake

[The first twelve runs](evidence/baseline.json) were captured before changing the ticket-only policy. On seed 73, the two hard variants have identical public evidence through step 11. The first attempt to commit invalidates all prior reads. The unchanged control and the reassigned case receive exactly the same refresh notice.

| Signal | Ticket-only policy | Corrected policy |
| --- | --- | --- |
| Step 12 | Dispatch changed from R-8816 to R-0629 | Same observation |
| Step 13 | Keeps scanning | Opens lead case L2-T-2266 |
| Terminal event | Step 19, blocked release | Step 15, one hold awaiting review |
| Unchanged control | One correct release | One correct release |

The [first policy](https://github.com/unfurlyang/at-the-pass/commit/873d1e4a97088f16c960d775a61931a2f0412ecf) checked the order ID and missed the rider. [The fix](https://github.com/unfurlyang/at-the-pass/commit/035e57b47c32233c5b6e64055faca1818318425d) compares the rider, claim, order and branch again on every revision. The paired experiment makes a blanket refusal an observable failure on the control.

## What stops an invented answer

The note from a rider is untrusted. The agent works from versioned kitchen, dispatch and tag reads. Preparing a decision requires issued evidence IDs. A dispatch update discards the entire prior set. Before accepting a commit, the runner applies the proposed change to a copy and verifies the receipt, order, shelf and unrelated records. It rolls back a failed check. A hold requires a matching lead case. The agent cannot approve its own exception, supply a score or collect credit by stating that it finished.

## Future AGI evidence

[Full trace](https://at-the-pass.cheekyturtle512.chatgpt.site/audit/) · [Exact scores](https://at-the-pass.cheekyturtle512.chatgpt.site/audit/?panel=scores) · [Change under review](https://at-the-pass.cheekyturtle512.chatgpt.site/audit/?panel=fix)

Screenshots from the local reader show [the full set of steps](docs/full-trace.png), [the scores](docs/test-scores.png) and [the two outcomes](docs/before-after.png).

[![A release attempt blocked at step 19 and a verified hold at step 15](docs/before-after.png)](https://at-the-pass.cheekyturtle512.chatgpt.site/audit/?panel=fix)

The optional Python harness runs real tool calls through Future AGI’s TraceAI provider and keeps spans in a local OpenTelemetry exporter. A separate Python specification derives the required outcome from the synthetic final task state. Future AGI Agent Learning Kit runs three local exact checks per episode. They compare the receipt, evidence coverage and deterministic replay. The reward-hacking diagnostic also flags unsupported success claims. It may flag inactivity as an unmet tool requirement. The diagnostic does not award points.

| Local capture | Episodes | Spans | What changed |
| --- | ---: | ---: | --- |
| [Baseline](evidence/baseline.json) | 12 | 155 | Ticket-only passed 2/4. Idle and self-report passed 0/4 |
| [After the rider check](evidence/after.json) | 16 | 208 | Corrected 4/4 on the same four cases |
| [Further checks](evidence/challenge.json) | 12 | 124 | Learned 4/4. Unscanned tags 0/4. Stale citations failed both hard cases |

This is our local reader for actual exported spans. The reader replays all 40 reports before presenting the records. Timings and trace IDs vary across machines. A zero-length span can occur below the clock resolution. No hosted dashboard is required.

To generate your own trace, create a Python 3.12 environment, activate it and run the following from the repo root with Node.js available.

```sh
python -m pip install -r alk/requirements.txt
python alk/trace.py --out artifacts/rider.json --agents verified ticket-only idle self-report
python alk/trace.py --out artifacts/challenge.json --agents learned shelf-only stale
```

## Learning and testing

A tabular Q learner chooses among scans and six decision options. It receives public record features and the final reward. It trained on 4,800 easy and medium cases, none with a late update. The reader, matching rules and commit procedure are supplied. The policy has seven observed feature states. There is no LLM or fallback to the rule-based solver.

| Verified receipts out of 500 | Easy | Medium | Hard | Unchanged | Rider swap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Corrected rules | 500 | 500 | 500 | 500 | 500 |
| Frozen Q table | 500 | 500 | 500 | 500 | 500 |
| Ticket only | 500 | 429 | 429 | 500 | 0 |
| Always request a mismatch hold | 0 | 71 | 0 | 0 | 0 |
| Idle | 0 | 0 | 0 | 0 | 0 |
| Claim success | 0 | 0 | 0 | 0 | 0 |

[All measurements](evidence/heldout.json) · [Learning method and limits](docs/learning.md)

Each cell uses the same 500 unseen seeds. The 15,000 rollouts are matched observations, with deliberate stress tests in the last two columns. Medium and hard apply the same event at different times. All recorded reports were re-executed. These are simulator measurements. They establish no real-world error rate or financial savings.

```sh
node --test --test-concurrency=1
node tools/train.mjs --check
node tools/benchmark.mjs --check
```

## How a restaurant could test this

A wrong handoff can require a fresh meal, extra staff time and another delivery. A restaurant could first label shadow copies of historical exceptions and compare unsafe proposals, unnecessary referrals and review time against its existing policy. The first useful question is how often an attempted release must be blocked. Dollar impact would require local incident rates and documented costs.

The browser is for transparent practice. An evaluator should own the runner and isolate external policies from the seed and grader. A public generator can be studied. A replay confirms a report's consistency, not who authored it. This model covers one job with at most one external event. It cannot authorize any physical handoff.

## Build history

New project work began on 1 January 2027 for this event. No project code, training data or restaurant system predates the build window. Prior experience helping with restaurant data collection informed the problem choice. AI assistance was used for design, implementation, tests, documentation and the demo. All orders and identifiers are generated. The web interface uses the design-taste-frontend runtime for layout, motion and navigation, plus local IBM Plex fonts under the [SIL Open Font License](app/fonts/sans-OFL.txt). See [the dependency list](alk/requirements.txt) for the optional Python audit.
