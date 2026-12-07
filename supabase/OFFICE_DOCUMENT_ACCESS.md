# Office-specific supporting documents

Apply migration 023_office_document_access.sql in the existing Supabase SQL Editor before deploying the matching application update. The migration changes only functions/policies; it does not delete or move documents or modify the client checklist.

Engineering: plans, technical analyses, bills of materials, application-form documents, professional documents, completion/inspection certificates, structure images, and other existing technical categories.

MPDC: Barangay Clearance Certificate; Land Title; Tax Declaration or Deed of Sale; Lot Sketch Plan; Notarized Contract of Lease or Affidavit of Consent; Issued Locational Clearance.

Legacy Other Supporting Documents and uncategorized names default to Engineering. This prevents blanket sharing of unknown files; a zoning file must use the corresponding zoning category. This grouping is an application access policy and must be confirmed against the municipality's workflow; it is not a statutory checklist.

Clients retain access to all their own uploaded files, and administrators retain existing authorized access. Engineering/MPDC must still have application routing access. Payments and official electronic permits do not become staff supporting documents. Shared application details, evaluations and routing history are unchanged.

RLS restricts application_documents and document_versions. Storage reads and signed URLs follow the same scope; directly supplying a hidden document UUID does not grant file access. The existing verification workflow cannot verify another office's document. URLs issued before the policy change can remain usable until their existing 60-second expiry.

The application adds the same filters as defense in depth, but UI/API changes alone are not sufficient: the migration is mandatory. Do not claim role separation is active on an old database until it has been applied and tested with separate accounts.
