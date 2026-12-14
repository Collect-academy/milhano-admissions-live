import test from "node:test";
import assert from "node:assert/strict";
import { createReadGuard } from "../lib/dashboard-read-guard.ts";

test("concurrent reads share one loader; a subsequent read is live", async () => {
  let calls = 0;
  const read = createReadGuard({maxEntries: 2, fallbackMs: 100});
  const load = async () => ++calls;
  const [a,b] = await Promise.all([read("same",load),read("same",load)]);
  assert.equal(a.data,1); assert.deepEqual(a,b);
  assert.equal((await read("same",load)).data,2);
});
test("fallback is labelled, expires, and never crosses date/range keys", async () => {
  let clock=1000;
  const read=createReadGuard({maxEntries:2,fallbackMs:100,now:()=>clock});
  const fail=async()=>{throw Error("failure")};
  await read("day1",async()=>42);
  clock+=50;
  const old=await read("day1",fail);
  assert.equal(old.data,42);assert.equal(old.stale,true);assert.equal(old.readAt,new Date(1000).toISOString());
  await assert.rejects(read("day2",fail));
  clock+=51;await assert.rejects(read("day1",fail));
  assert.equal((await read("day1",async()=>43)).stale,false);
});
test("bounded snapshots evict older keys",async()=>{
  const read=createReadGuard({maxEntries:1,fallbackMs:100});
  await read("a",async()=>1);await read("b",async()=>2);
  await assert.rejects(read("a",async()=>{throw Error("failure")}));
});
