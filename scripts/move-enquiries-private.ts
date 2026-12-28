/**
 * One-off: move enquiries saved before the private-ID fix (root IDs, readable through the public
 * API) to `private.enquiry.<uuid>` IDs, which only signed-in users and tokens can read.
 *
 *   npx tsx scripts/move-enquiries-private.ts           # dry run: counts only
 *   npx tsx scripts/move-enquiries-private.ts --apply   # copy each to a private ID, delete the original
 *
 * Each batch is one transaction (create the private copy + delete the original), so an enquiry is
 * never lost or duplicated. Prints counts only, never customer details. Safe to re-run: once
 * everything is moved there is nothing left to do.
 */
import { createClient, type SanityDocument } from "@sanity/client";
import { config as loadEnv } from "dotenv";
import { isPrivateId, newEnquiryId } from "../lib/enquiry";

loadEnv({ path: ".env.local" });

const APPLY = process.argv.includes("--apply");
const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "hwnpm4a8";
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
const token = process.env.SANITY_API_WRITE_TOKEN;
if (!token) throw new Error("Set SANITY_API_WRITE_TOKEN in .env.local");

const sanity = createClient({ projectId, dataset, apiVersion: "2026-11-01", token, useCdn: false, perspective: "raw" });
const BATCH = 50;

const all = await sanity.fetch<SanityDocument[]>(`*[_type == "enquiry"]`);
const exposed = all.filter((doc) => !isPrivateId(doc._id));
console.log(`${dataset}: ${all.length} enquiries, ${exposed.length} with a public ID, ${all.length - exposed.length} already private.`);

if (!exposed.length) process.exit(0);
if (!APPLY) {
  console.log("Dry run: nothing changed. Re-run with --apply to move them.");
  process.exit(0);
}

let moved = 0;
for (let i = 0; i < exposed.length; i += BATCH) {
  const tx = sanity.transaction();
  for (const doc of exposed.slice(i, i + BATCH)) {
    const { _id, _rev, _createdAt, _updatedAt, ...fields } = doc;
    void _rev;
    void _updatedAt;
    tx.create({ ...fields, _id: newEnquiryId(), _type: "enquiry", submittedAt: fields.submittedAt ?? _createdAt });
    tx.delete(_id);
  }
  await tx.commit({ visibility: "sync" });
  moved += Math.min(BATCH, exposed.length - i);
  console.log(`Moved ${moved}/${exposed.length}`);
}

const left = (await sanity.fetch<{ _id: string }[]>(`*[_type == "enquiry"]{_id}`)).filter((d) => !isPrivateId(d._id)).length;
console.log(left ? `Warning: ${left} enquiries still have a public ID.` : "Done: every enquiry is private.");
