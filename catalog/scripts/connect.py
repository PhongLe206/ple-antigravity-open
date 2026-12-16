"""Opt-in adapters for MCP, model services, document indexes and signed notifications."""
import argparse
import asyncio
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

MODELS={
    "gemini":("GEMINI_API_KEY","https://generativelanguage.googleapis.com/v1beta/openai/"),
    "openrouter":("OPENROUTER_API_KEY","https://openrouter.ai/api/v1/"),
    "minimax":("MINIMAX_API_KEY","https://api.minimax.io/v1/"),
}


def infer(provider,model,content):
    from openai import OpenAI
    env,url=MODELS[provider]
    with OpenAI(api_key=os.environ[env],base_url=url,timeout=60,max_retries=0) as client:
        result=client.chat.completions.create(model=model,messages=[{"role":"user","content":content}])
        return result.choices[0].message.content


async def session(args):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client
    from mcp.client.streamable_http import streamablehttp_client
    from contextlib import AsyncExitStack
    async with AsyncExitStack() as stack:
        if args.url:
            validate_url(args.url)
            streams=await stack.enter_async_context(streamablehttp_client(args.url))
        else:
            if not args.server:
                raise ValueError("Provide --server executable or --url")
            streams=await stack.enter_async_context(stdio_client(
                StdioServerParameters(command=args.server,args=args.arg)))
        client=await stack.enter_async_context(ClientSession(*streams[:2]))
        await client.initialize()
        names=[t.name for t in (await client.list_tools()).tools]
        if not args.tool:
            return {"tools":names}
        if args.tool not in names:
            raise ValueError("Unknown MCP tool")
        results=[]
        for job in read(args.input):
            response=await client.call_tool(args.tool,arguments=job["arguments"])
            output=[x.text for x in response.content if x.type=="text"]
            results.append({"text":output,"ok":not response.isError and job.get("contains","") in "\n".join(output)})
        return results


def read(file):
    if not file:
        raise ValueError("Supply --input JSON")
    return json.loads(file.read_text(encoding="utf-8-sig"))


def validate_url(url):
    parsed=urlsplit(url)
    if parsed.username or parsed.password or not parsed.hostname or parsed.scheme!="https":
        raise ValueError("Provide an HTTPS URL without credentials")


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["ai","mcp","docs","polar","sepay","checkout"])
    p.add_argument("--input",type=Path)
    p.add_argument("--headers",type=Path)
    p.add_argument("--url")
    p.add_argument("--server")
    p.add_argument("--arg",action="append",default=[])
    p.add_argument("--tool")
    p.add_argument("--provider",choices=MODELS)
    p.add_argument("--model")
    p.add_argument("--apply",action="store_true")
    a=p.parse_args()
    if a.action=="docs":
        validate_url(a.url)
        with urlopen(Request(a.url,headers={"Accept":"text/plain,text/markdown"}),timeout=30) as r:
            validate_url(r.geturl())
            data=r.read(2000001)
            if len(data)>2000000:
                raise ValueError("Index exceeds 2 MB")
            return data.decode("utf-8")
    if a.action in ("polar","sepay"):
        headers={k.lower():v for k,v in read(a.headers).items()}
        if a.action=="polar":
            from polar_sdk.webhooks import validate_event
            validate_event(a.input.read_bytes(),headers,os.environ["POLAR_WEBHOOK_SECRET"])
            return {"signature_verified":True}
        import hmac
        key=os.environ["SEPAY_API_KEY"]
        if not key or not hmac.compare_digest(headers.get("authorization",""),"Apikey "+key):
            raise ValueError("Invalid authorization")
        return {"api_key_verified":True}
    if not a.apply:
        return {"dry_run":True,"operation":a.action,"provider":a.provider,"tool":a.tool}
    if a.action=="checkout":
        from polar_sdk import Polar
        with Polar(access_token=os.environ["POLAR_SANDBOX_TOKEN"],server="sandbox") as client:
            return {"url":client.checkouts.create(request=read(a.input)).url}
    if a.action=="ai":
        if not a.model or not a.provider:
            p.error("Supply --model and --provider")
        return [infer(a.provider,a.model,row["content"]) for row in read(a.input)]
    return asyncio.run(asyncio.wait_for(session(a),timeout=120))


if __name__=="__main__":
    result=main()
    if isinstance(result,str):
        print(result)
    else:
        print(json.dumps(result,indent=2))
    if isinstance(result,list) and any(isinstance(i,dict) and i.get("ok")==False for i in result):
        sys.exit(1)
