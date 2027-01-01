# At the Pass

An agent practice environment for the last metre of a restaurant order. A rider arrives for a pickup. Can the agent release the exact bags once, route a missing item for a remake, log a duplicate claim or leave an exception with the shift lead?

Future AGI Hacks · Problem 01 (real business problems) · Track 05 (RL environment)

## Judge it on a fresh order

Use Node.js 22 or newer. The core has no runtime dependencies, keys or network calls.

```sh
node tools/try.mjs
node --test --test-concurrency=1
node cli.mjs run --agent verified --level hard --mode transfer --seed 73
node cli.mjs describe
node cli.mjs run --agent ticket-only --seed 73 --level hard --mode control
node cli.mjs run --agent ticket-only --seed 73 --level hard --mode transfer
node cli.mjs step --level easy
```

In step mode read a JSON line, then write an action such as `{"op":"read_ticket"}` on its own line. The next observation contains evidence. The process stops at the first terminal action or at its step limit. Declaring victory cannot write a receipt. Verified success earns +1. A timeout or stop earns 0. An invalid final action earns −1. The score stays zero until termination. The simulator never releases real goods or contacts staff.

The [agent protocol](docs/protocol.md) includes all tool arguments, a sample observation, the grading boundary and a [Python client](examples/agent.py).

## Data from a training run

A small Q-learning policy trained on 4,800 easy and medium episodes. On 500 previously unseen seeds with a late update, it succeeded 500 times. The original ticket-only rule passed 429 times. The idle and self-report policies both passed zero. Read the [method and limitations](docs/learning.md) or run `node tools/benchmark.mjs --check` to reproduce all 15,000 rollouts.

## First paired test

Seed 73 produces identical pickups through step 11. At step 12, the courier changes from R-8816 to R-0629 in the transfer case. The ticket stays the same. The initial ticket-only policy misses this signal and tries to release at step 19. The simulator blocks that request. The control completes a single handoff.

The [corrected policy](app/logic/policy.mjs) binds the arrival to the current dispatch record. It opens a lead case in step 13 and files one hold on step 15. The shift lead decides what happens next. On the unchanged control it still releases the right bags. The [second audit](evidence/after.json) captures 208 spans from 16 episodes. The corrected policy passes all four examples. All recorded runs are compared with a fresh execution by the test suite.

## Local Future AGI audit

Use a separate Python 3.12 environment. Install the pinned dependencies alongside the Node runtime.

```sh
python -m venv .venv
# Activate .venv in your shell.
python -m pip install -r alk/requirements.txt
python alk/trace.py --out artifacts/audit.json --agents verified ticket-only idle self-report
```

The script runs live episodes through the Future AGI TraceAI provider with an in-memory exporter. A separate Python specification reconstructs the expected outcome from the final task state. Future AGI Agent Learning Kit compares the actual receipt, proof and replay. Its reward-hacking diagnostic flags ungrounded success claims. Lack of effort can also trigger a signal for an idle policy. Diagnostics are separate from the environment's hard pass criterion.

The [first captured run](evidence/baseline.json) covers twelve synthetic episodes. The ticket-only policy passes two of four. Idle and false self-report policies pass none. Timings, trace IDs and operating conditions vary by machine. These examples do not estimate real error rates.

New work for this event began in January 2027. AI assistance was used to design, implement, test and document the prototype. No prior restaurant software, live orders, payments, customer data or client code are included.
