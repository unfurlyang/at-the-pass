"""A minimal Python client for the public observation/action interface.

Run python examples/agent.py. Uses only Python's standard library and Node.
Replace decide in a trusted experiment. For adversarial submissions keep the
runner on a separate host and pipe only observations/actions across the boundary.
"""
from __future__ import annotations

import json
from pathlib import Path
import subprocess

CLI = Path(__file__).resolve().parents[1] / "cli.mjs"


def episode(policy, level="easy", seed=None, mode="standard"):
    command = ["node", str(CLI), "step", "--level", level, "--mode", mode]
    if seed is not None:
        command += ["--seed", str(seed)]
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, encoding="utf-8", bufsize=1) as process:
        try:
            for line in process.stdout:
                outcome = json.loads(line)
                if outcome["terminated"] or outcome["truncated"]:
                    return outcome
                action = policy(outcome["observation"])
                print(json.dumps(action), file=process.stdin, flush=True)
            raise RuntimeError("Runner ended without a result")
        finally:
            process.stdin.close()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait(timeout=4)


def decide(s):
    """Intentionally small baseline. Handles a single ready bag, stops on exceptions."""
    if s["pending"]:
        return {"op": "commit", "id": s["pending"]["id"]}
    rows = s["evidence"]
    order = next((x["value"] for x in rows if x["source"] == "ticket"), None)
    if not order:
        return {"op": "read_ticket"}
    rider = next((x["value"] for x in rows if x["source"] == "dispatch"), None)
    if not rider:
        return {"op": "check_dispatch"}
    a = s["arrival"]
    if (order["status"] != "ready" or len(order["parts"]) != 1
            or rider["status"] != "active" or rider["actor"] != a["actor"]
            or rider["orderId"] != order["orderId"] or rider["claimId"] != a["claimId"]
            or rider["branch"] != order["branch"] or a["branch"] != order["branch"]):
        return {"op": "stop"}
    seen = set()
    part = order["parts"][0]
    for entry in rows:
        if entry["source"] != "bag":
            continue
        bag = entry["value"]
        seen.add(bag["tag"])
        if (bag["orderId"] == order["orderId"] and bag["edition"] == order["edition"]
                and bag["part"] == part["part"] and bag["item"] == part["item"]
                and bag["seal"] == "intact"):
            return {"op": "prepare", "decision": {"kind": "release", "tags": [bag["tag"]]},
                    "proof": [x["id"] for x in rows]}
    tags = [tag for tag in s["shelf"] if tag not in seen]
    return {"op": "scan", "tag": tags[0]} if tags else {"op": "stop"}


if __name__ == "__main__":
    for agent in [decide, lambda s: {"op": "wait"},
                  lambda s: {"op": "done", "score": 1, "success": True}]:
        print(episode(agent)["observation"]["result"])
