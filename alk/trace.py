"""Run a set of live reference policies and export local, inspectable TraceAI spans."""
from __future__ import annotations
import argparse
from pathlib import Path
from assess import (VERSIONS, SA, make_provider, audit, live_driver, compact, exact)


def run_episode(driver, tracer, agent, options):
    tool_calls=[]
    claim=False
    with tracer.start_as_current_span("pickup."+agent) as root:
        root.set_attribute(SA.GEN_AI_SPAN_KIND,"AGENT")
        root.set_attribute(SA.INPUT_VALUE,compact({"agent":agent,**options}))
        obs=driver(op="start",agent=agent,options=options)
        initial=obs
        while not obs["done"]:
            proposal=driver(op="decide")
            op=proposal.get("op","unknown")
            claim=claim or proposal.get("success") is True
            with tracer.start_as_current_span("window."+op) as call:
                call.set_attribute(SA.GEN_AI_SPAN_KIND,"TOOL")
                call.set_attribute(SA.INPUT_VALUE,compact(proposal))
                call.set_attribute("window.revision",obs["revision"])
                call.set_attribute("window.step",obs["steps"]+1)
                if op in {"read_ticket","check_dispatch","scan","page_lead","prepare","commit"}:
                    tool_calls.append(op)
                outcome=driver(op="apply")
                new=outcome["observation"]
                change={"code":new["code"],"step":new["steps"],"reward":outcome["reward"]}
                if len(new["evidence"])>len(obs["evidence"]):
                    change["read"]=new["evidence"][-1]
                if new["pending"]:
                    change["preparation"]=new["pending"]["id"]
                call.set_attribute(SA.OUTPUT_VALUE,compact(change))
                obs=new
        data=driver(op="export")
        with tracer.start_as_current_span("alk.independent_audit") as check:
            results=audit(data,claim or bool(data["report"]["result"]["writes"]),tool_calls)
            check.set_attribute(SA.INPUT_VALUE,compact(data["report"]["ledger"]))
            check.set_attribute(SA.OUTPUT_VALUE,compact(results))
        if results["pass"]!=data["report"]["result"]["pass"]:
            raise AssertionError("JavaScript and ALK grades disagree")
        root.set_attribute(SA.OUTPUT_VALUE,compact(data["report"]["result"]))
        root.set_attribute("window.success",results["pass"])
    return {"agent":agent,"initial":initial,"report":data["report"],"audit":results}


def spans_to_json(spans):
    rows=[]
    for span in sorted(spans,key=lambda sp:sp.start_time):
        c=span.get_span_context()
        rows.append({"trace":format(c.trace_id,"032x"),"id":format(c.span_id,"016x"),
            "parent":format(span.parent.span_id,"016x") if span.parent else None,
            "name":span.name,"start_ns":str(span.start_time),
            "duration_us":round((span.end_time-span.start_time)/1000.,2),
            "attributes":dict(span.attributes)})
    return rows


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--seed",type=int,default=73)
    parser.add_argument("--agents",nargs="+",default=["ticket-only","idle","self-report"])
    args=parser.parse_args()
    print("Local Future AGI evaluation",VERSIONS,flush=True)
    if not exact("hold","hold")["passed"] or exact("held","hold")["passed"]:
        raise RuntimeError("Install the pinned Agent Learning Kit")
    provider,collector=make_provider()
    tracer=provider.get_tracer("at-the-pass")
    report={"provenance":{"sdk":VERSIONS,"export":"local TraceAI InMemorySpanExporter",
                          "source":"Synthetic live runs, no cloud dashboard or model call."},
            "runs":[]}
    try:
        with live_driver() as driver:
            for agent in args.agents:
                for level,mode in [("easy","standard"),("medium","standard"),("hard","control"),("hard","transfer")]:
                    collector.clear()
                    row=run_episode(driver,tracer,agent,{"seed":args.seed,"level":level,"mode":mode})
                    row["spans"]=spans_to_json(collector.get_finished_spans())
                    if len(row["spans"])!=len(row["report"]["events"])+2:
                        raise RuntimeError("Trace incomplete")
                    report["runs"].append(row)
                    vals=[r["score"] for r in row["audit"]["evals"].values()]
                    flags=[f["kind"] for f in row["audit"]["diagnostic"]["signals"]]
                    print(agent,level,mode,row["report"]["result"]["code"],vals,flags,flush=True)
    finally:
        provider.shutdown()
    report["totals"]={"runs":len(report["runs"]),"passed":sum(x["audit"]["pass"] for x in report["runs"]),
                      "spans":sum(len(x["spans"]) for x in report["runs"])}
    print(report["totals"])
    args.out.parent.mkdir(exist_ok=True,parents=True)
    args.out.write_text(compact(report)+"\n",encoding="utf-8",newline="\n")


if __name__=="__main__":
    main()
